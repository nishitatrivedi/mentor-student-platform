
"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Editor from "@monaco-editor/react";
import { socket } from "../lib/socket";

const DEFAULT_SESSION_ID = "d9dca148-2b7e-42c5-8fe1-f6fa25b31164";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://https://mentor-space-backend.onrender.com";

function EditorContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("sessionId") || DEFAULT_SESSION_ID;

  const [code, setCode] = useState("// Start coding here...");
  const [language, setLanguage] = useState("javascript");
  const [message, setMessage] = useState("Connecting...");
  const [saving, setSaving] = useState(false);

  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const decorationsRef = useRef<string[]>([]);
  const remoteUpdate = useRef(false);

  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      setMessage("Please login first.");
      return;
    }

    socket.auth = { token };

    const handleConnect = () => {
      socket.emit("join-session", sessionId, (result: any) => {
        setMessage(
          result?.success
            ? "Connected to collaboration server."
            : result?.message || "Unable to join session."
        );
      });
    };

    const handleConnectError = () => {
      setMessage("Connection failed. Check backend.");
    };

    const handleCodeUpdate = (data: any) => {
      if (!data || typeof data.code !== "string") return;
      remoteUpdate.current = true;
      setCode(data.code);
    };

    const handleLanguageUpdate = (data: any) => {
      if (
        data?.language !== "javascript" &&
        data?.language !== "python"
      ) return;

      setLanguage(data.language);
    };

    const handleCursorUpdate = (data: any) => {
      if (!data?.position || !editorRef.current || !monacoRef.current) return;

      const { lineNumber, column } = data.position;
      if (!lineNumber || !column) return;

      const monaco = monacoRef.current;

      decorationsRef.current = editorRef.current.deltaDecorations(
        decorationsRef.current,
        [{
          range: new monaco.Range(lineNumber, column, lineNumber, column),
          options: { beforeContentClassName: "remote-cursor" }
        }]
      );
    };

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    socket.on("code-update", handleCodeUpdate);
    socket.on("language-update", handleLanguageUpdate);
    socket.on("cursor-update", handleCursorUpdate);

    if (!socket.connected) {
      socket.connect();
    } else {
      handleConnect();
    }

    const loadCode = async () => {
      try {
        const response = await fetch(`${API_URL}/api/code/${sessionId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        const data = await response.json();

        if (response.ok && data.document) {
          remoteUpdate.current = true;
          setCode(data.document.code);
          setLanguage(data.document.language);
        } else if (!response.ok) {
          setMessage(data.message || "Could not load saved code.");
        }
      } catch {
        setMessage("Could not load saved code.");
      }
    };

    loadCode();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("code-update", handleCodeUpdate);
      socket.off("language-update", handleLanguageUpdate);
      socket.off("cursor-update", handleCursorUpdate);
      socket.disconnect();
    };
  }, [sessionId]);

  const handleEditorMount = (editor: any, monaco: any) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    editor.onDidChangeCursorPosition((event: any) => {
      if (socket.connected) {
        socket.emit("cursor-change", {
          sessionId,
          position: {
            lineNumber: event.position.lineNumber,
            column: event.position.column
          }
        });
      }
    });
  };

  const handleCodeChange = (value: string | undefined) => {
    const updatedCode = value ?? "";
    setCode(updatedCode);

    if (remoteUpdate.current) {
      remoteUpdate.current = false;
      return;
    }

    if (socket.connected) {
      socket.emit("code-change", { sessionId, code: updatedCode });
    }
  };

  const handleLanguageChange = (newLanguage: string) => {
    if (newLanguage !== "javascript" && newLanguage !== "python") return;

    setLanguage(newLanguage);

    if (socket.connected) {
      socket.emit("language-change", {
        sessionId,
        language: newLanguage
      });
    }
  };

  const saveCode = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setMessage("Please login first.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`${API_URL}/api/code/${sessionId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ language, code })
      });

      const data = await response.json();

      setMessage(
        response.ok
          ? "Code saved successfully!"
          : data.message || "Failed to save code."
      );
    } catch {
      setMessage("Server connection error.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-white">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-blue-400">
              MentorSpace Code Editor
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Collaborate and write code with your mentor or student.
            </p>
          </div>

          <div className="flex gap-3">
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2"
            >
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
            </select>

            <button
              onClick={saveCode}
              disabled={saving}
              className="rounded-lg bg-blue-600 px-5 py-2 font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Code"}
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-700">
          <Editor
            height="500px"
            language={language}
            theme="vs-dark"
            value={code}
            onChange={handleCodeChange}
            onMount={handleEditorMount}
            options={{
              minimap: { enabled: false },
              fontSize: 15,
              automaticLayout: true,
              scrollBeyondLastLine: false
            }}
          />
        </div>

        <p className="mt-4 text-sm text-slate-400">
          Status: {message}
        </p>
      </div>

      <style jsx global>{`
        .remote-cursor::before {
          content: "";
          display: inline-block;
          border-left: 2px solid #f97316;
          height: 1.2em;
          margin-left: -1px;
        }
      `}</style>
    </main>
  );
}

export default function EditorPage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen bg-slate-950 p-6 text-white">
        Loading Code Editor...
      </main>
    }>
      <EditorContent />
    </Suspense>
  );
}
