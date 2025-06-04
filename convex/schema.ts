import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

const applicationTables = {
  documents: defineTable({
    filename: v.string(),
    content: v.string(),
    uploadedBy: v.id("users"),
    fileType: v.string(),
    fileSize: v.number(),
    chunks: v.array(v.object({
      text: v.string(),
      index: v.number(),
    })),
  }).index("by_user", ["uploadedBy"]),
  
  chatSessions: defineTable({
    userId: v.id("users"),
    title: v.string(),
    mode: v.union(v.literal("general"), v.literal("document")),
    documentIds: v.optional(v.array(v.id("documents"))),
  }).index("by_user", ["userId"]),
  
  messages: defineTable({
    sessionId: v.id("chatSessions"),
    content: v.string(),
    role: v.union(v.literal("user"), v.literal("assistant")),
    timestamp: v.number(),
    documentReferences: v.optional(v.array(v.object({
      documentId: v.id("documents"),
      chunkIndex: v.number(),
      relevanceScore: v.number(),
    }))),
  }).index("by_session", ["sessionId"]),
};

export default defineSchema({
  ...authTables,
  ...applicationTables,
});
