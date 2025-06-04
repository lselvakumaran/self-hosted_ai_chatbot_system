import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";

export function ChatInterface() {
  const [selectedSession, setSelectedSession] = useState<Id<"chatSessions"> | null>(null);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const sessions = useQuery(api.chat.getUserChatSessions) || [];
  const messages = useQuery(
    api.chat.getSessionMessages,
    selectedSession ? { sessionId: selectedSession } : "skip"
  ) || [];
  const documents = useQuery(api.documents.getUserDocuments) || [];

  const createSession = useMutation(api.chat.createChatSession);
  const sendMessage = useMutation(api.chat.sendMessage);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleCreateSession = async (mode: "general" | "document", documentIds?: Id<"documents">[]) => {
    const title = mode === "general" 
      ? `General Chat ${new Date().toLocaleTimeString()}`
      : `Document Chat ${new Date().toLocaleTimeString()}`;
    
    const sessionId = await createSession({
      title,
      mode,
      documentIds,
    });
    setSelectedSession(sessionId);
  };

  const handleSendMessage = async () => {
    if (!message.trim() || !selectedSession || isLoading) return;

    setIsLoading(true);
    try {
      await sendMessage({
        sessionId: selectedSession,
        content: message.trim(),
      });
      setMessage("");
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <h3 className="font-semibold text-gray-900 mb-4">Chat Sessions</h3>
          <div className="space-y-2">
            <button
              onClick={() => handleCreateSession("general")}
              className="w-full px-3 py-2 text-left text-sm bg-blue-50 text-blue-700 rounded-md hover:bg-blue-100 transition-colors"
            >
              + New General Chat
            </button>
            <DocumentChatCreator
              documents={documents}
              onCreateSession={(documentIds) => handleCreateSession("document", documentIds)}
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-2">
            {sessions.map((session) => (
              <button
                key={session._id}
                onClick={() => setSelectedSession(session._id)}
                className={`w-full px-3 py-2 text-left text-sm rounded-md transition-colors ${
                  selectedSession === session._id
                    ? "bg-primary text-white"
                    : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                <div className="font-medium truncate">{session.title}</div>
                <div className="text-xs opacity-75">
                  {session.mode === "document" ? "📄 Document Chat" : "💬 General Chat"}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedSession ? (
          <>
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg._id}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-3xl px-4 py-2 rounded-lg ${
                      msg.role === "user"
                        ? "bg-primary text-white"
                        : "bg-gray-100 text-gray-900"
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                    {msg.documentReferences && msg.documentReferences.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-gray-300 text-xs">
                        <div className="font-medium">Referenced documents:</div>
                        {msg.documentReferences.map((ref, idx) => (
                          <div key={idx} className="opacity-75">
                            Document chunk {ref.chunkIndex} (relevance: {(ref.relevanceScore * 100).toFixed(1)}%)
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-gray-100 text-gray-900 px-4 py-2 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600"></div>
                      <span>AI is thinking...</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="border-t border-gray-200 p-4">
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                  placeholder="Type your message..."
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                  disabled={isLoading}
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!message.trim() || isLoading}
                  className="px-6 py-2 bg-primary text-white rounded-md hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Send
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <div className="text-center">
              <div className="text-6xl mb-4">💬</div>
              <h3 className="text-xl font-medium mb-2">Welcome to AI Chatbot</h3>
              <p>Select a chat session or create a new one to get started</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DocumentChatCreator({
  documents,
  onCreateSession,
}: {
  documents: any[];
  onCreateSession: (documentIds: Id<"documents">[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedDocs, setSelectedDocs] = useState<Id<"documents">[]>([]);

  const handleCreate = () => {
    if (selectedDocs.length > 0) {
      onCreateSession(selectedDocs);
      setSelectedDocs([]);
      setIsOpen(false);
    }
  };

  if (documents.length === 0) {
    return (
      <div className="text-xs text-gray-500 px-3 py-2">
        Upload documents to enable document chat
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 text-left text-sm bg-green-50 text-green-700 rounded-md hover:bg-green-100 transition-colors"
      >
        + New Document Chat
      </button>
      {isOpen && (
        <div className="mt-2 p-3 bg-gray-50 rounded-md">
          <div className="text-xs font-medium text-gray-700 mb-2">
            Select documents:
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {documents.map((doc) => (
              <label key={doc._id} className="flex items-center text-xs">
                <input
                  type="checkbox"
                  checked={selectedDocs.includes(doc._id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedDocs([...selectedDocs, doc._id]);
                    } else {
                      setSelectedDocs(selectedDocs.filter(id => id !== doc._id));
                    }
                  }}
                  className="mr-2"
                />
                <span className="truncate">{doc.filename}</span>
              </label>
            ))}
          </div>
          <div className="flex space-x-2 mt-3">
            <button
              onClick={handleCreate}
              disabled={selectedDocs.length === 0}
              className="px-3 py-1 bg-green-600 text-white text-xs rounded disabled:opacity-50"
            >
              Create
            </button>
            <button
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 bg-gray-300 text-gray-700 text-xs rounded"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
