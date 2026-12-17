
import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <nav className="flex items-center justify-between px-8 py-6">
        <h1 className="text-2xl font-bold text-blue-400">
          MentorSpace
        </h1>

        <div className="flex gap-4">
          <Link
            href="/login"
            className="rounded-lg px-5 py-2 hover:bg-slate-800"
          >
            Login
          </Link>

          <Link
            href="/register"
            className="rounded-lg bg-blue-600 px-5 py-2 hover:bg-blue-700"
          >
            Get Started
          </Link>
        </div>
      </nav>

      <section className="flex min-h-[75vh] flex-col items-center justify-center px-6 text-center">
        <p className="mb-5 rounded-full bg-blue-500/10 px-5 py-2 text-sm text-blue-400">
          Learn. Collaborate. Grow.
        </p>

        <h2 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
          Learn Better with
          <span className="text-blue-400"> One-on-One </span>
          Mentorship
        </h2>

        <p className="mt-6 max-w-xl text-lg text-slate-400">
          Connect with mentors, write code together,
          and improve your skills through real-time
          collaboration.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link
            href="/register"
            className="rounded-lg bg-blue-600 px-7 py-3 font-semibold hover:bg-blue-700"
          >
            Start Learning
          </Link>

          <Link
            href="/register"
            className="rounded-lg border border-slate-700 px-7 py-3 font-semibold hover:bg-slate-800"
          >
            Become a Mentor
          </Link>
        </div>
      </section>
    </main>
  );
}
