
"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { socket } from "../lib/socket";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://https://mentor-space-backend.onrender.com";

const DEFAULT_SESSION_ID =
  "d9dca148-2b7e-42c5-8fe1-f6fa25b31164";

type ChatMessage = {
  id: string;
  session_id: string;
  sender_id: string;
  message: string;
  created_at: string;
};

function ChatContent() {
  const searchParams = useSearchParams();
  const sessionId =
    searchParams.get("sessionId") || DEFAULT_SESSION_ID;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [status, setStatus] = useState("Connecting...");
  const [userId, setUserId] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const storedUser = localStorage.getItem("user");

    if (!token) {
      setStatus("Please login first.");
      return;
    }

    try {
      const user = storedUser ? JSON.parse(storedUser) : null;
      setUserId(user?.id || "");
    } catch {
      setUserId("");
    }

    let active = true;

    const handleNewMessage = (chatMessage: ChatMessage) => {
      if (chatMessage.session_id !== sessionId) return;

      setMessages((previous) => {
        if (previous.some((item) => item.id === chatMessage.id)) {
          return previous;
        }

        return [...previous, chatMessage];
      });
    };

    const handleConnectError = () => {
      if (active) setStatus("Connection failed. Check backend.");
    };

    const loadMessages = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/messages/${sessionId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!active) return;

        if (response.ok) {
          setMessages(data.messages || []);
        } else {
          setStatus(data.message || "Unable to load messages.");
        }
      } catch {
        if (active) setStatus("Could not load chat history.");
      }
    };

    const joinSession = () => {
      socket.emit("join-session", sessionId, (result: any) => {
        if (!active) return;

        if (result?.success) {
          setStatus("Connected to session chat.");
          loadMessages();
        } else {
          setStatus(result?.message || "Unable to join session.");
        }
      });
    };

    socket.auth = { token };

    socket.on("connect", joinSession);
    socket.on("connect_error", handleConnectError);
    socket.on("new-message", handleNewMessage);

    if (!socket.connected) {
      socket.connect();
    } else {
      joinSession();
    }

    return () => {
      active = false;
      socket.off("connect", joinSession);
      socket.off("connect_error", handleConnectError);
      socket.off("new-message", handleNewMessage);
      socket.disconnect();
    };
  }, [sessionId]);

  const sendMessage = () => {
    const message = newMessage.trim();

    if (!message || sending || !socket.connected) return;

    setSending(true);

    socket.emit(
      "send-message",
      { sessionId, message },
      (result: any) => {
        setSending(false);

        if (result?.success) {
          setNewMessage("");
          setStatus("Message sent successfully.");
        } else {
          setStatus(result?.message || "Message could not be sent.");
        }
      }
    );
  };

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-8">
      <div className="mx-auto flex max-w-4xl flex-col">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-blue-400">
            MentorSpace Chat
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Communicate with your mentor or student.
          </p>
          <p className="mt-2 text-sm text-green-400">{status}</p>
        </div>

        <div className="flex h-[65vh] flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <p className="mt-10 text-center text-slate-500">
                No messages yet. Start the conversation!
              </p>
            ) : (
              messages.map((item) => {
                const isMine = item.sender_id === userId;

                return (
                  <div
                    key={item.id}
                    className={`flex ${
                      isMine ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] rounded-xl px-4 py-3 ${
                        isMine
                          ? "bg-blue-600"
                          : "bg-slate-700"
                      }`}
                    >
                      <p className="mb-1 text-xs font-semibold text-blue-100">
                        {isMine ? "You" : "Mentor / Student"}
                      </p>
                      <p className="break-words text-sm">
                        {item.message}
                      </p>
                      <p className="mt-2 text-right text-[10px] text-slate-200">
                        {new Date(item.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex gap-2 border-t border-slate-700 p-4">
            <input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendMessage();
              }}
              placeholder="Type your message..."
              maxLength={5000}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 outline-none focus:border-blue-500"
            />

            <button
              onClick={sendMessage}
              disabled={!newMessage.trim() || sending}
              className="rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<p className="p-6 text-white">Loading chat...</p>}>
      <ChatContent />
    </Suspense>
  );
}
