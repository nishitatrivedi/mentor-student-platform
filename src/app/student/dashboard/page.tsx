
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const API_URL = "http://https://mentor-space-backend.onrender.com";

type Session = {
  id: string;
  title: string;
  scheduled_at: string;
  duration: number;
  status: string;
  session_link?: string;
};

export default function StudentDashboard() {
  const router = useRouter();

  const [sessions, setSessions] = useState<Session[]>([]);
  const [name, setName] = useState("Student");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("Loading sessions...");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const savedUser = localStorage.getItem("user");

    if (!token) {
      router.push("/login");
      return;
    }

    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        setName(user.name || "Student");
        setEmail(user.email || "");

        if (user.role !== "student") {
          router.push("/mentor/dashboard");
          return;
        }
      } catch {
        setName("Student");
      }
    }

    const fetchSessions = async () => {
      try {
        const response = await fetch(`${API_URL}/api/sessions`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();

        if (!response.ok) {
          setMessage(data.message || "Unable to load sessions.");
          return;
        }

        const list = Array.isArray(data) ? data : data.sessions || [];
        setSessions(list);
        setMessage(list.length === 0 ? "No sessions scheduled yet." : "");
      } catch {
        setMessage("Unable to connect to the server.");
      } finally {
        setLoading(false);
      }
    };

    fetchSessions();
  }, [router]);

  const joinSession = async (session: Session) => {
    const token = localStorage.getItem("token");

    if (!token) {
      router.push("/login");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/sessions/${session.id}/join`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Unable to join session.");
        return;
      }

      if (session.session_link) {
        window.open(session.session_link, "_blank");
      } else {
        alert("You joined successfully, but no meeting link is available.");
      }
    } catch {
      alert("Server connection error.");
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.push("/login");
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white md:flex">
      <aside className="w-full border-b border-slate-800 bg-slate-900 p-6 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <h1 className="mb-10 text-2xl font-bold text-blue-400">
          MentorSpace
        </h1>

        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Student Menu
        </p>

        <nav className="space-y-2">
          <a href="#dashboard" className="block rounded-lg bg-blue-600 px-4 py-3 font-medium">
            Dashboard
          </a>

          <a href="#sessions" className="block rounded-lg px-4 py-3 text-slate-300 hover:bg-slate-800">
            My Sessions
          </a>

          <Link href="/editor" className="block rounded-lg px-4 py-3 text-slate-300 hover:bg-slate-800">
            Code Editor
          </Link>

          <a href="#profile" className="block rounded-lg px-4 py-3 text-slate-300 hover:bg-slate-800">
            My Profile
          </a>
        </nav>

        <button
          onClick={logout}
          className="mt-10 w-full rounded-lg border border-slate-700 px-4 py-3 text-left text-slate-300 hover:bg-slate-800"
        >
          Logout
        </button>
      </aside>

      <section className="min-w-0 flex-1 p-6 md:p-10">
        <div id="dashboard" className="mb-8">
          <h2 className="text-3xl font-bold">Welcome, {name}!</h2>
          <p className="mt-2 text-slate-400">
            Manage your mentorship sessions and continue learning.
          </p>
        </div>

        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
            <h3 className="text-xl font-semibold">My Sessions</h3>
            <p className="mt-3 text-4xl font-bold text-blue-400">
              {sessions.length}
            </p>
            <p className="mt-2 text-slate-400">Total scheduled sessions</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
            <h3 className="text-xl font-semibold">Code Editor</h3>
            <p className="mt-2 text-slate-400">
              Collaborate with your mentor in real time.
            </p>
            <Link
              href="/editor"
              className="mt-5 inline-block rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-700"
            >
              Open Code Editor
            </Link>
          </div>
        </div>

        <div id="sessions" className="mb-8 scroll-mt-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h3 className="mb-5 text-2xl font-semibold">
            My Mentorship Sessions
          </h3>

          {loading ? (
            <p className="text-slate-400">Loading sessions...</p>
          ) : sessions.length === 0 ? (
            <p className="text-slate-400">{message}</p>
          ) : (
            <div className="space-y-4">
              {sessions.map((session) => (
                <div key={session.id} className="rounded-lg border border-slate-700 p-5">
                  <h4 className="text-lg font-semibold">{session.title}</h4>

                  <p className="mt-2 text-sm text-slate-400">
                    Date: {new Date(session.scheduled_at).toLocaleString()}
                  </p>

                  <p className="mt-1 text-sm text-slate-400">
                    Duration: {session.duration} minutes
                  </p>

                  <p className="mt-1 text-sm text-slate-400">
                    Status: {session.status}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-3">
                    {session.status === "scheduled" && (
                      <button
                        onClick={() => joinSession(session)}
                        className="rounded-lg bg-blue-600 px-5 py-2 hover:bg-blue-700"
                      >
                        Join Session
                      </button>
                    )}

                    <Link
                      href={`/editor?sessionId=${session.id}`}
                      className="rounded-lg bg-indigo-600 px-5 py-2 hover:bg-indigo-700"
                    >
                      Open Shared Code Editor
                    </Link>

                    <Link
                      href={`/video-call?sessionId=${session.id}`}
                      className="rounded-lg bg-green-600 px-5 py-2 hover:bg-green-700"
                    >
                      Join Video Call
                    </Link>

                    <Link
                      href={`/chat?sessionId=${session.id}`}
                      className="rounded-lg bg-purple-600 px-5 py-2 hover:bg-purple-700"
                    >
                      Open Session Chat
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div id="profile" className="scroll-mt-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h3 className="mb-4 text-xl font-semibold">My Profile</h3>
          <p className="text-slate-400">Name: {name}</p>
          <p className="mt-2 text-slate-400">Email: {email || "Not available"}</p>
          <p className="mt-2 text-slate-400">Role: Student</p>
        </div>
      </section>
    </main>
  );
}
