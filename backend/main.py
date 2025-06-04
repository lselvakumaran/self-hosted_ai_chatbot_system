from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import os
import json
import asyncio
from typing import List, Optional
import chromadb
from sentence_transformers import SentenceTransformer
import fitz  # PyMuPDF
from docx import Document
from llama_cpp import Llama
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Self-Hosted AI Chatbot", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variables
llm = None
embedding_model = None
chroma_client = None
collection = None

# Data models
class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    session_id: str
    mode: str = "general"
    document_ids: Optional[List[str]] = None

class ChatResponse(BaseModel):
    response: str
    sources: Optional[List[dict]] = None

# Initialize AI models and database
async def initialize_models():
    global llm, embedding_model, chroma_client, collection
    
    try:
        # Initialize embedding model
        logger.info("Loading embedding model...")
        embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
        
        # Initialize ChromaDB
        logger.info("Initializing ChromaDB...")
        chroma_client = chromadb.PersistentClient(path="./chroma_db")
        collection = chroma_client.get_or_create_collection(
            name="documents",
            metadata={"hnsw:space": "cosine"}
        )
        
        # Initialize LLM (placeholder - would load actual model)
        logger.info("Loading language model...")
        model_path = os.getenv("MODEL_PATH", "./models/phi-2.Q4_K_M.gguf")
        if os.path.exists(model_path):
            llm = Llama(
                model_path=model_path,
                n_ctx=2048,
                n_threads=os.cpu_count(),
                verbose=False
            )
            logger.info("Language model loaded successfully")
        else:
            logger.warning(f"Model file not found at {model_path}. Using placeholder responses.")
            llm = None
            
    except Exception as e:
        logger.error(f"Error initializing models: {e}")
        # Continue without models for development

@app.on_event("startup")
async def startup_event():
    await initialize_models()

# Document processing functions
def extract_text_from_pdf(file_path: str) -> str:
    """Extract text from PDF file"""
    try:
        doc = fitz.open(file_path)
        text = ""
        for page in doc:
            text += page.get_text()
        doc.close()
        return text
    except Exception as e:
        logger.error(f"Error extracting text from PDF: {e}")
        return ""

def extract_text_from_docx(file_path: str) -> str:
    """Extract text from DOCX file"""
    try:
        doc = Document(file_path)
        text = ""
        for paragraph in doc.paragraphs:
            text += paragraph.text + "\n"
        return text
    except Exception as e:
        logger.error(f"Error extracting text from DOCX: {e}")
        return ""

def extract_text_from_txt(file_path: str) -> str:
    """Extract text from TXT file"""
    try:
        with open(file_path, 'r', encoding='utf-8') as file:
            return file.read()
    except Exception as e:
        logger.error(f"Error extracting text from TXT: {e}")
        return ""

def chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> List[str]:
    """Split text into overlapping chunks"""
    chunks = []
    start = 0
    
    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end]
        
        # Try to break at sentence boundary
        if end < len(text):
            last_period = chunk.rfind('.')
            last_newline = chunk.rfind('\n')
            break_point = max(last_period, last_newline)
            
            if break_point > start + chunk_size // 2:
                chunk = text[start:start + break_point + 1]
                end = start + break_point + 1
        
        chunks.append(chunk.strip())
        start = end - overlap
        
        if start >= len(text):
            break
    
    return [chunk for chunk in chunks if chunk.strip()]

# API endpoints
@app.post("/upload", response_model=dict)
async def upload_document(file: UploadFile = File(...)):
    """Upload and process a document"""
    try:
        # Validate file type
        allowed_types = {
            "application/pdf": extract_text_from_pdf,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document": extract_text_from_docx,
            "text/plain": extract_text_from_txt
        }
        
        if file.content_type not in allowed_types:
            raise HTTPException(status_code=400, detail="Unsupported file type")
        
        # Save uploaded file
        upload_dir = "uploads"
        os.makedirs(upload_dir, exist_ok=True)
        file_path = os.path.join(upload_dir, file.filename)
        
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)
        
        # Extract text
        extract_func = allowed_types[file.content_type]
        text = extract_func(file_path)
        
        if not text.strip():
            raise HTTPException(status_code=400, detail="Could not extract text from file")
        
        # Create chunks
        chunks = chunk_text(text)
        
        # Generate embeddings and store in ChromaDB
        if embedding_model and collection:
            embeddings = embedding_model.encode(chunks)
            
            # Create unique IDs for chunks
            chunk_ids = [f"{file.filename}_{i}" for i in range(len(chunks))]
            
            # Store in ChromaDB
            collection.add(
                embeddings=embeddings.tolist(),
                documents=chunks,
                ids=chunk_ids,
                metadatas=[{
                    "filename": file.filename,
                    "chunk_index": i,
                    "file_size": len(content)
                } for i in range(len(chunks))]
            )
        
        # Clean up uploaded file
        os.remove(file_path)
        
        return {
            "message": "Document uploaded successfully",
            "filename": file.filename,
            "chunks": len(chunks),
            "file_size": len(content)
        }
        
    except Exception as e:
        logger.error(f"Error uploading document: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Handle chat requests"""
    try:
        context = ""
        sources = []
        
        # If document mode, retrieve relevant context
        if request.mode == "document" and collection and embedding_model:
            # Generate embedding for the query
            query_embedding = embedding_model.encode([request.message])
            
            # Search for relevant chunks
            results = collection.query(
                query_embeddings=query_embedding.tolist(),
                n_results=3
            )
            
            if results['documents'] and results['documents'][0]:
                context_chunks = results['documents'][0]
                metadatas = results['metadatas'][0]
                distances = results['distances'][0]
                
                context = "\n\n".join(context_chunks)
                sources = [{
                    "filename": meta["filename"],
                    "chunk_index": meta["chunk_index"],
                    "relevance_score": 1 - distance  # Convert distance to similarity
                } for meta, distance in zip(metadatas, distances)]
        
        # Generate response
        if llm:
            # Construct prompt
            if context:
                prompt = f"""Based on the following context, answer the user's question:

Context:
{context}

Question: {request.message}

Answer:"""
            else:
                prompt = f"User: {request.message}\nAssistant:"
            
            # Generate response
            response = llm(
                prompt,
                max_tokens=512,
                temperature=0.7,
                stop=["User:", "\n\n"]
            )
            
            ai_response = response['choices'][0]['text'].strip()
        else:
            # Placeholder response for development
            if context:
                ai_response = f"Based on the provided documents, here's what I found regarding '{request.message}':\n\n{context[:500]}...\n\nThis is a simulated response. In production, this would be generated by a local AI model."
            else:
                ai_response = f"This is a simulated AI response to: '{request.message}'. In production, this would be generated by a local AI model like DeepSeek-Coder or Phi-2 running via llama.cpp."
        
        return ChatResponse(
            response=ai_response,
            sources=sources if sources else None
        )
        
    except Exception as e:
        logger.error(f"Error in chat: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/documents")
async def list_documents():
    """List all uploaded documents"""
    try:
        if not collection:
            return {"documents": []}
        
        # Get all documents from ChromaDB
        results = collection.get()
        
        # Group by filename
        documents = {}
        for metadata in results['metadatas']:
            filename = metadata['filename']
            if filename not in documents:
                documents[filename] = {
                    "filename": filename,
                    "chunks": 0,
                    "file_size": metadata.get('file_size', 0)
                }
            documents[filename]["chunks"] += 1
        
        return {"documents": list(documents.values())}
        
    except Exception as e:
        logger.error(f"Error listing documents: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/documents/{filename}")
async def delete_document(filename: str):
    """Delete a document and its chunks"""
    try:
        if not collection:
            raise HTTPException(status_code=500, detail="Database not initialized")
        
        # Get all chunk IDs for this document
        results = collection.get(
            where={"filename": filename}
        )
        
        if not results['ids']:
            raise HTTPException(status_code=404, detail="Document not found")
        
        # Delete all chunks
        collection.delete(ids=results['ids'])
        
        return {"message": f"Document '{filename}' deleted successfully"}
        
    except Exception as e:
        logger.error(f"Error deleting document: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "llm_loaded": llm is not None,
        "embedding_model_loaded": embedding_model is not None,
        "database_initialized": collection is not None
    }

# Serve static files (for the frontend)
app.mount("/", StaticFiles(directory="static", html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
