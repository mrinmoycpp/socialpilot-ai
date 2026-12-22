import { ArrowRight, BarChart3, CalendarClock, CheckCircle2, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

const FEATURES = [
  {
    icon: Sparkles,
    title: "Multi-Step AI Agents",
    description:
      "LangGraph orchestrates research, strategy, drafting, and self-review before any post reaches your queue.",
  },
  {
    icon: CheckCircle2,
    title: "Human-in-the-Loop Approval",
    description:
      "Nothing ever publishes blindly. Review, edit, approve, reject, or regenerate drafts with full history.",
  },
  {
    icon: CalendarClock,
    title: "Reliable Scheduling",
    description:
      "Redis + BullMQ handles timezone-aware delayed publishing with idempotency locks to prevent duplicates.",
  },
  {
    icon: BarChart3,
    title: "Honest Analytics",
    description:
      "Track generated, approved, published, and failed posts with clear separation of live API vs. mock metrics.",
  },
];

export function LandingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <div className="mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100">
          Autonomous AI + Human Control
        </span>
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-6xl">
          Run your social media like a{" "}
          <span className="text-brand-600 dark:text-brand-500">CI/CD pipeline</span>
        </h1>
        <p className="mt-6 text-lg text-slate-600 dark:text-slate-300">
          SocialPilot AI drafts platform-ready content using LangGraph agents, pauses for your
          approval, and schedules posts reliably across Instagram, LinkedIn, X, and Facebook.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            to="/register"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Start free workspace <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/login"
            className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Sign in
          </Link>
        </div>
      </div>

      <div className="mt-20 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-100">
              <Icon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
