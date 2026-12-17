
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const API_URL = "http://https://mentor-space-backend.onrender.com";

type Session = {
  id: string;
  title: string;
  student_id: string;
  scheduled_at: string;
  duration: number;
  status: string;
  session_link?: string;
};

export default function MentorDashboard() {
  const router = useRouter();

  const [name, setName] = useState("Mentor");
  const [email, setEmail] = useState("");
  const [sessions, setSessions] = useState<Session[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [studentId, setStudentId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [duration, setDuration] = useState("30");
  const [sessionLink, setSessionLink] = useState("");

  const fetchSessions = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      router.push("/login");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/sessions`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Unable to load sessions.");
        return;
      }

      setSessions(Array.isArray(data) ? data : data.sessions || []);
    } catch (error) {
      console.error("Fetch sessions error:", error);
      setMessage("Unable to connect to backend.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      router.push("/login");
      return;
    }

    const savedUser = localStorage.getItem("user");

    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);

        if (user.role !== "mentor") {
          router.push("/student/dashboard");
          return;
        }

        setName(user.name || "Mentor");
        setEmail(user.email || "");
      } catch {
        setName("Mentor");
      }
    }

    fetchSessions();
  }, [router]);

  const scheduleSession = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");

    const token = localStorage.getItem("token");

    if (!token) {
      setMessage("Please login again.");
      router.push("/login");
      return;
    }

    if (!title.trim() || !studentId.trim() || !scheduledAt || !sessionLink.trim()) {
      setMessage("Please fill in all fields.");
      return;
    }

    const selectedDate = new Date(scheduledAt);

    if (isNaN(selectedDate.getTime())) {
      setMessage("Please select a valid date and time.");
      return;
    }

    if (selectedDate <= new Date()) {
      setMessage("Please select a future date and time.");
      return;
    }

    setSaving(true);
    setMessage("Scheduling your session...");

    try {
      const response = await fetch(`${API_URL}/api/sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          student_id: studentId.trim(),
          scheduled_at: selectedDate.toISOString(),
          duration: Number(duration),
          session_link: sessionLink.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Unable to schedule session.");
        return;
      }

      setMessage("Session scheduled successfully!");
      setTitle("");
      setStudentId("");
      setScheduledAt("");
      setDuration("30");
      setSessionLink("");

      await fetchSessions();
    } catch (error) {
      console.error("Schedule session error:", error);
      setMessage("Unable to connect to backend. Check that the backend is running on port 5000.");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    const token = localStorage.getItem("token");

    if (!token) {
      router.push("/login");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/sessions/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Status update failed.");
        return;
      }

      setMessage("Session status updated successfully!");
      await fetchSessions();
    } catch (error) {
      console.error("Update status error:", error);
      setMessage("Unable to update session.");
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.push("/login");
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white md:flex">
      <aside className="w-full border-r border-slate-800 bg-slate-900 p-6 md:min-h-screen md:w-64">
        <h1 className="mb-10 text-2xl font-bold text-blue-400">MentorSpace</h1>

        <p className="mb-4 text-xs uppercase tracking-wider text-slate-500">
          Mentor Menu
        </p>

        <nav className="space-y-2">
          <a href="#dashboard" className="block rounded-lg bg-blue-600 px-4 py-3">
            Dashboard
          </a>
          <a href="#sessions" className="block rounded-lg px-4 py-3 hover:bg-slate-800">
            My Sessions
          </a>
          <a href="#schedule" className="block rounded-lg px-4 py-3 hover:bg-slate-800">
            Schedule Session
          </a>
          <Link href="/editor" className="block rounded-lg px-4 py-3 hover:bg-slate-800">
            Code Editor
          </Link>
          <a href="#profile" className="block rounded-lg px-4 py-3 hover:bg-slate-800">
            My Profile
          </a>
        </nav>

        <button onClick={logout} className="mt-10 w-full rounded-lg border border-slate-700 px-4 py-3 text-left hover:bg-slate-800">
          Logout
        </button>
      </aside>

      <section className="min-w-0 flex-1 p-6 md:p-10">
        <div id="dashboard" className="mb-8">
          <h2 className="text-3xl font-bold">Welcome, {name}!</h2>
          <p className="mt-2 text-slate-400">
            Manage your mentorship sessions and guide your students.
          </p>
        </div>

        {message && (
          <p className="mb-6 rounded-lg bg-slate-900 p-4 text-blue-400">
            {message}
          </p>
        )}

        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
            <h3 className="text-xl font-semibold">My Sessions</h3>
            <p className="mt-3 text-4xl font-bold text-blue-400">{sessions.length}</p>
            <p className="mt-2 text-slate-400">Total sessions</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
            <h3 className="text-xl font-semibold">Code Editor</h3>
            <p className="mt-2 text-slate-400">Collaborate with your student.</p>
            <Link href="/editor" className="mt-5 inline-block rounded-lg bg-blue-600 px-5 py-3 hover:bg-blue-700">
              Open Code Editor
            </Link>
          </div>
        </div>

        <div id="schedule" className="mb-8 scroll-mt-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h3 className="mb-5 text-2xl font-semibold">Schedule New Session</h3>

          <form onSubmit={scheduleSession} className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block">Session Title</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enter session title" required className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3" />
            </div>

            <div>
              <label className="mb-2 block">Student ID</label>
              <input type="text" value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="Enter student UUID" required className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3" />
            </div>

            <div>
              <label className="mb-2 block">Session Date and Time</label>
              <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} required className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3" />
            </div>

            <div>
              <label className="mb-2 block">Duration</label>
              <select value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3">
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-2 block">Meeting Link</label>
              <input type="url" value={sessionLink} onChange={(e) => setSessionLink(e.target.value)} placeholder="Enter meeting link" required className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3" />
            </div>

            <div className="md:col-span-2">
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-700 disabled:opacity-50">
                {saving ? "Scheduling..." : "Schedule Session"}
              </button>
            </div>
          </form>
        </div>

        <div id="sessions" className="mb-8 scroll-mt-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h3 className="mb-5 text-2xl font-semibold">My Mentorship Sessions</h3>

          {loading ? (
            <p className="text-slate-400">Loading sessions...</p>
          ) : sessions.length === 0 ? (
            <p className="text-slate-400">No sessions scheduled yet.</p>
          ) : (
            <div className="space-y-4">
              {sessions.map((session) => (
                <div key={session.id} className="rounded-lg border border-slate-700 p-5">
                  <h4 className="text-lg font-semibold">{session.title}</h4>

                  <p className="mt-2 text-sm text-slate-400">Student ID: {session.student_id}</p>
                  <p className="mt-1 text-sm text-slate-400">Date: {new Date(session.scheduled_at).toLocaleString()}</p>
                  <p className="mt-1 text-sm text-slate-400">Duration: {session.duration} minutes</p>
                  <p className="mt-1 text-sm text-slate-400">Status: {session.status}</p>

                  <div className="mt-4 flex flex-wrap gap-3">
                    <Link href={`/editor?sessionId=${session.id}`} className="rounded-lg bg-blue-600 px-4 py-2 hover:bg-blue-700">
                      Open Shared Code Editor
                    </Link>

                    <Link href={`/video-call?sessionId=${session.id}`} className="rounded-lg bg-green-600 px-4 py-2 hover:bg-green-700">
                      Join Video Call
                    </Link>

                    <Link href={`/chat?sessionId=${session.id}`} className="rounded-lg bg-purple-600 px-4 py-2 hover:bg-purple-700">
                      Open Session Chat
                    </Link>
                  </div>

                  {session.status === "scheduled" && (
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button onClick={() => updateStatus(session.id, "ongoing")} className="rounded-lg bg-blue-600 px-4 py-2">
                        Start Session
                      </button>

                      <button onClick={() => updateStatus(session.id, "cancelled")} className="rounded-lg bg-red-600 px-4 py-2">
                        Cancel Session
                      </button>
                    </div>
                  )}

                  {session.status === "ongoing" && (
                    <button onClick={() => updateStatus(session.id, "completed")} className="mt-4 rounded-lg bg-green-600 px-4 py-2">
                      Complete Session
                    </button>
                  )}

                  {session.session_link && (
                    <a href={session.session_link} target="_blank" rel="noreferrer" className="ml-3 text-blue-400 hover:underline">
                      Open Meeting Link
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div id="profile" className="rounded-xl border border-slate-800 bg-slate-900 p-6">
          <h3 className="mb-4 text-xl font-semibold">My Profile</h3>
          <p className="text-slate-400">Name: {name}</p>
          <p className="mt-2 text-slate-400">Email: {email || "Not available"}</p>
          <p className="mt-2 text-slate-400">Role: Mentor</p>
        </div>
      </section>
    </main>
  );
}
