# Self-Hosted AI Chatbot

A powerful, privacy-focused AI chatbot that runs entirely on your own infrastructure. Chat with AI models locally and query your documents with intelligent document retrieval - all without sending data to external services.

## 🌟 Features

- **🔒 Complete Privacy**: All data stays on your server
- **📄 Document Chat**: Upload and query PDF, DOCX, and TXT files
- **💬 General Chat**: Standard AI conversation capabilities
- **🔍 Smart Retrieval**: Vector-based document search with relevance scoring
- **👥 Multi-User**: User authentication and session management
- **📱 Modern UI**: Clean, responsive web interface
- **🚀 Real-time**: Live chat updates with Convex backend
- **🧠 Local AI**: Runs AI models locally via llama.cpp

## 🏗️ Architecture

This application consists of two main components:

1. **Frontend**: React + Vite + TailwindCSS with Convex for real-time data
2. **Backend**: FastAPI + ChromaDB + llama.cpp for AI processing

## 📋 Prerequisites

### System Requirements

- **OS**: Ubuntu 22.04+ (or similar Linux distribution)
- **RAM**: 8GB minimum, 16GB recommended
- **Storage**: 10GB free space (for models and documents)
- **CPU**: Multi-core processor recommended

### Software Dependencies

- Python 3.8+
- Node.js 18+
- Git
- Build tools (gcc, cmake)

## 🚀 Quick Installation

### Option 1: Automated Installation (Recommended)

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd self-hosted-ai-chatbot
   ```

2. **Run the installation script**:
   ```bash
   chmod +x install.sh
   ./install.sh
   ```

3. **Access the application**:
   Open your browser and go to `http://localhost`

The installation script will:
- Install all system dependencies
- Set up Python virtual environment
- Download the AI model (Phi-2)
- Configure Nginx reverse proxy
- Create systemd services
- Start all services automatically

### Option 2: Manual Installation

#### Step 1: Install System Dependencies

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install required packages
sudo apt install -y \
    python3 \
    python3-pip \
    python3-venv \
    git \
    curl \
    wget \
    build-essential \
    cmake \
    pkg-config \
    libopenblas-dev \
    nginx \
    supervisor \
    nodejs \
    npm
```

#### Step 2: Set Up Application Directory

```bash
# Create application directory
sudo mkdir -p /opt/ai-chatbot
sudo chown $USER:$USER /opt/ai-chatbot
cd /opt/ai-chatbot

# Copy application files
cp -r /path/to/your/project/* .
```

#### Step 3: Set Up Python Backend

```bash
# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install Python dependencies
pip install --upgrade pip
pip install -r backend/requirements.txt

# Create necessary directories
mkdir -p uploads models chroma_db static logs
```

#### Step 4: Download AI Model

```bash
# Download Phi-2 model (about 1.6GB)
wget -O models/phi-2.Q4_K_M.gguf \
    "https://huggingface.co/microsoft/phi-2-gguf/resolve/main/phi-2.Q4_K_M.gguf"
```

#### Step 5: Set Up Frontend

```bash
# Install Node.js dependencies
npm install

# Build frontend
npm run build

# Copy built files to static directory
cp -r dist/* static/
```

#### Step 6: Configure Services

Create systemd service file:

```bash
sudo tee /etc/systemd/system/ai-chatbot.service > /dev/null << EOF
[Unit]
Description=Self-Hosted AI Chatbot
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=/opt/ai-chatbot
Environment=PATH=/opt/ai-chatbot/venv/bin
ExecStart=/opt/ai-chatbot/venv/bin/python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
```

Configure Nginx:

```bash
sudo tee /etc/nginx/sites-available/ai-chatbot > /dev/null << EOF
server {
    listen 80;
    server_name localhost;
    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/ai-chatbot /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
```

#### Step 7: Start Services

```bash
# Enable and start services
sudo systemctl daemon-reload
sudo systemctl enable ai-chatbot
sudo systemctl start ai-chatbot
sudo systemctl restart nginx
```

## 🔧 Development Setup

For development, you can run the frontend and backend separately:

### Frontend Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev:frontend
```

The frontend will be available at `http://localhost:5173`

### Backend Development

```bash
# Activate virtual environment
source venv/bin/activate

# Start FastAPI development server
cd backend
python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

The backend API will be available at `http://localhost:8000`

### Convex Development

```bash
# Start Convex development server
npm run dev:backend
```

## 📖 Usage

### First Time Setup

1. **Access the application**: Open `http://localhost` in your browser
2. **Create an account**: Use the sign-up form to create your first user account
3. **Upload documents**: Go to the Documents tab and upload PDF, DOCX, or TXT files
4. **Start chatting**: Create a new chat session and start asking questions

### Chat Modes

#### General Chat
- Standard AI conversation
- No document context
- Good for general questions and discussions

#### Document Chat
- Select specific documents to query
- AI responses include relevant document excerpts
- Shows source references and relevance scores

### Document Management

- **Supported formats**: PDF, DOCX, TXT
- **File size limit**: 10MB per file
- **Processing**: Documents are automatically chunked and indexed
- **Search**: Uses vector similarity for intelligent retrieval

## 🔧 Configuration

### Environment Variables

Create a `.env` file in the application directory:

```bash
# AI Model Configuration
MODEL_PATH=/opt/ai-chatbot/models/phi-2.Q4_K_M.gguf

# File Storage
UPLOAD_DIR=/opt/ai-chatbot/uploads
CHROMA_DB_PATH=/opt/ai-chatbot/chroma_db

# Server Configuration
HOST=0.0.0.0
PORT=8000
LOG_LEVEL=INFO

# Convex Configuration (for development)
CONVEX_DEPLOYMENT=your-deployment-name
```

### Model Configuration

You can use different AI models by:

1. **Download a compatible GGUF model**:
   ```bash
   wget -O models/your-model.gguf "https://huggingface.co/model-repo/model-file.gguf"
   ```

2. **Update the MODEL_PATH** in your environment configuration

3. **Restart the service**:
   ```bash
   sudo systemctl restart ai-chatbot
   ```

### Recommended Models

- **Phi-2** (1.6GB): Good balance of size and performance
- **DeepSeek-Coder** (3.8GB): Better for code-related questions
- **Mistral-7B** (4.1GB): Higher quality responses, requires more RAM

## 🛠️ Management Commands

### Service Management

```bash
# Check status
sudo systemctl status ai-chatbot

# Start service
sudo systemctl start ai-chatbot

# Stop service
sudo systemctl stop ai-chatbot

# Restart service
sudo systemctl restart ai-chatbot

# View logs
sudo journalctl -u ai-chatbot -f
```

### Database Management

```bash
# Backup ChromaDB
cp -r /opt/ai-chatbot/chroma_db /opt/ai-chatbot/chroma_db.backup

# Clear all documents
rm -rf /opt/ai-chatbot/chroma_db
mkdir /opt/ai-chatbot/chroma_db
sudo systemctl restart ai-chatbot
```

### Updates

```bash
# Pull latest changes
cd /opt/ai-chatbot
git pull

# Update Python dependencies
source venv/bin/activate
pip install -r backend/requirements.txt

# Update Node.js dependencies
npm install

# Restart service
sudo systemctl restart ai-chatbot
```

## 🔍 Troubleshooting

### Common Issues

#### Service Won't Start

```bash
# Check service status
sudo systemctl status ai-chatbot

# Check logs
sudo journalctl -u ai-chatbot -f

# Common fixes:
# 1. Check if model file exists
ls -la /opt/ai-chatbot/models/

# 2. Check permissions
sudo chown -R $USER:$USER /opt/ai-chatbot

# 3. Check Python environment
source /opt/ai-chatbot/venv/bin/activate
python -c "import llama_cpp; print('OK')"
```

#### Model Loading Issues

```bash
# Check model file
file /opt/ai-chatbot/models/phi-2.Q4_K_M.gguf

# Test model loading
cd /opt/ai-chatbot
source venv/bin/activate
python -c "
from llama_cpp import Llama
llm = Llama(model_path='models/phi-2.Q4_K_M.gguf', n_ctx=512)
print('Model loaded successfully')
"
```

#### Memory Issues

If you encounter out-of-memory errors:

1. **Reduce model context size**:
   ```python
   # In backend/main.py, reduce n_ctx
   llm = Llama(model_path=model_path, n_ctx=1024)  # Reduce from 2048
   ```

2. **Use a smaller model**:
   ```bash
   # Download a smaller quantized model
   wget -O models/phi-2.Q8_0.gguf "https://huggingface.co/microsoft/phi-2-gguf/resolve/main/phi-2.Q8_0.gguf"
   ```

#### Network Issues

```bash
# Check if ports are available
sudo netstat -tlnp | grep :8000
sudo netstat -tlnp | grep :80

# Check Nginx configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

### Performance Optimization

#### For Better Response Times

1. **Use GPU acceleration** (if available):
   ```bash
   # Install CUDA-enabled llama-cpp-python
   pip uninstall llama-cpp-python
   CMAKE_ARGS="-DLLAMA_CUBLAS=on" pip install llama-cpp-python
   ```

2. **Increase model threads**:
   ```python
   # In backend/main.py
   llm = Llama(
       model_path=model_path,
       n_threads=os.cpu_count(),  # Use all CPU cores
       n_ctx=2048
   )
   ```

3. **Optimize chunk size**:
   ```python
   # In backend/main.py, adjust chunk_text parameters
   chunks = chunk_text(text, chunk_size=500, overlap=100)  # Smaller chunks
   ```

## 🔐 Security Considerations

### Production Deployment

1. **Use HTTPS**:
   ```bash
   # Install Certbot for Let's Encrypt
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d your-domain.com
   ```

2. **Configure firewall**:
   ```bash
   sudo ufw enable
   sudo ufw allow ssh
   sudo ufw allow 'Nginx Full'
   ```

3. **Secure file uploads**:
   - Limit file types and sizes
   - Scan uploaded files for malware
   - Use separate storage for uploads

4. **Database security**:
   - Regular backups
   - Access controls
   - Encryption at rest

## 📊 Monitoring

### Health Checks

```bash
# Check application health
curl http://localhost:8000/health

# Check document count
curl http://localhost:8000/documents
```

### Log Monitoring

```bash
# Application logs
sudo journalctl -u ai-chatbot -f

# Nginx logs
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log

# System resources
htop
df -h
free -h
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

- **Documentation**: Check this README and inline code comments
- **Issues**: Report bugs and feature requests via GitHub issues
- **Community**: Join our discussions for help and tips

## 🔮 Roadmap

- [ ] Support for more document formats (PowerPoint, Excel)
- [ ] Advanced RAG techniques (re-ranking, query expansion)
- [ ] Multi-modal support (images, audio)
- [ ] API endpoints for external integrations
- [ ] Docker containerization
- [ ] Kubernetes deployment manifests
- [ ] Advanced user management and permissions
- [ ] Chat export and import functionality

---

**Note**: This application is designed for self-hosting and privacy. All AI processing happens locally on your infrastructure, ensuring your data never leaves your control.
