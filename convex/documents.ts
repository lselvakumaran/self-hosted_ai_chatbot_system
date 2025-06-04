import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

export const uploadDocument = mutation({
  args: {
    filename: v.string(),
    content: v.string(),
    fileType: v.string(),
    fileSize: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Must be authenticated to upload documents");
    }

    // Split content into chunks for better retrieval
    const chunks = chunkText(args.content, 1000);
    
    const documentId = await ctx.db.insert("documents", {
      filename: args.filename,
      content: args.content,
      uploadedBy: userId,
      fileType: args.fileType,
      fileSize: args.fileSize,
      chunks: chunks.map((text, index) => ({ text, index })),
    });

    return documentId;
  },
});

export const getUserDocuments = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    return await ctx.db
      .query("documents")
      .withIndex("by_user", (q) => q.eq("uploadedBy", userId))
      .collect();
  },
});

export const deleteDocument = mutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Must be authenticated");
    }

    const document = await ctx.db.get(args.documentId);
    if (!document || document.uploadedBy !== userId) {
      throw new Error("Document not found or access denied");
    }

    await ctx.db.delete(args.documentId);
  },
});

function chunkText(text: string, chunkSize: number): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  
  let currentChunk = "";
  
  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length > chunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.trim());
      currentChunk = sentence;
    } else {
      currentChunk += (currentChunk ? ". " : "") + sentence;
    }
  }
  
  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }
  
  return chunks;
}
