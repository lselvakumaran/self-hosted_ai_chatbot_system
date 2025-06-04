import { v } from "convex/values";
import { mutation, query, action } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { api } from "./_generated/api";

export const createChatSession = mutation({
  args: {
    title: v.string(),
    mode: v.union(v.literal("general"), v.literal("document")),
    documentIds: v.optional(v.array(v.id("documents"))),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Must be authenticated");
    }

    return await ctx.db.insert("chatSessions", {
      userId,
      title: args.title,
      mode: args.mode,
      documentIds: args.documentIds,
    });
  },
});

export const getUserChatSessions = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    return await ctx.db
      .query("chatSessions")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
  },
});

export const getSessionMessages = query({
  args: { sessionId: v.id("chatSessions") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    const session = await ctx.db.get(args.sessionId);
    if (!session || session.userId !== userId) {
      throw new Error("Session not found or access denied");
    }

    return await ctx.db
      .query("messages")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .collect();
  },
});

export const sendMessage = action({
  args: {
    sessionId: v.id("chatSessions"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    // Add user message
    await ctx.runMutation(api.chat.addMessage, {
      sessionId: args.sessionId,
      content: args.content,
      role: "user",
    });

    // Get session details for context
    const session = await ctx.runQuery(api.chat.getSessionDetails, {
      sessionId: args.sessionId,
    });

    if (!session) {
      throw new Error("Session not found");
    }

    let context = "";
    let documentReferences: Array<{
      documentId: string;
      chunkIndex: number;
      relevanceScore: number;
    }> = [];

    // If document mode, retrieve relevant chunks
    if (session.mode === "document" && session.documentIds) {
      const relevantChunks = await ctx.runQuery(api.chat.findRelevantChunks, {
        query: args.content,
        documentIds: session.documentIds,
      });

      context = relevantChunks
        .map(chunk => `Document: ${chunk.filename}\n${chunk.text}`)
        .join("\n\n");

      documentReferences = relevantChunks.map(chunk => ({
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        relevanceScore: chunk.relevanceScore,
      }));
    }

    // Generate AI response (placeholder - would integrate with llama.cpp)
    const aiResponse = await generateAIResponse(args.content, context, session.mode);

    // Add AI response
    await ctx.runMutation(api.chat.addMessage, {
      sessionId: args.sessionId,
      content: aiResponse,
      role: "assistant",
      documentReferences: documentReferences.length > 0 ? documentReferences : undefined,
    });

    return aiResponse;
  },
});

export const addMessage = mutation({
  args: {
    sessionId: v.id("chatSessions"),
    content: v.string(),
    role: v.union(v.literal("user"), v.literal("assistant")),
    documentReferences: v.optional(v.array(v.object({
      documentId: v.id("documents"),
      chunkIndex: v.number(),
      relevanceScore: v.number(),
    }))),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("messages", {
      sessionId: args.sessionId,
      content: args.content,
      role: args.role,
      timestamp: Date.now(),
      documentReferences: args.documentReferences,
    });
  },
});

export const getSessionDetails = query({
  args: { sessionId: v.id("chatSessions") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    const session = await ctx.db.get(args.sessionId);
    if (!session || session.userId !== userId) {
      return null;
    }

    return session;
  },
});

export const findRelevantChunks = query({
  args: {
    query: v.string(),
    documentIds: v.array(v.id("documents")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    const relevantChunks: Array<{
      documentId: string;
      filename: string;
      text: string;
      chunkIndex: number;
      relevanceScore: number;
    }> = [];

    for (const docId of args.documentIds) {
      const document = await ctx.db.get(docId);
      if (!document || document.uploadedBy !== userId) {
        continue;
      }

      // Simple keyword matching (in production, would use vector similarity)
      const queryWords = args.query.toLowerCase().split(/\s+/);
      
      for (const chunk of document.chunks) {
        const chunkWords = chunk.text.toLowerCase();
        const matches = queryWords.filter(word => chunkWords.includes(word));
        const relevanceScore = matches.length / queryWords.length;

        if (relevanceScore > 0.1) { // Threshold for relevance
          relevantChunks.push({
            documentId: docId,
            filename: document.filename,
            text: chunk.text,
            chunkIndex: chunk.index,
            relevanceScore,
          });
        }
      }
    }

    // Sort by relevance and return top 3
    return relevantChunks
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 3);
  },
});

// Placeholder AI response function
async function generateAIResponse(query: string, context: string, mode: "general" | "document"): Promise<string> {
  // In production, this would call llama.cpp or similar
  if (mode === "document" && context) {
    return `Based on the provided documents, here's what I found regarding "${query}":\n\n${context.slice(0, 500)}...\n\nThis is a simulated response. In production, this would be generated by a local AI model.`;
  } else {
    return `This is a simulated AI response to: "${query}". In production, this would be generated by a local AI model like DeepSeek-Coder or Phi-2 running via llama.cpp.`;
  }
}
