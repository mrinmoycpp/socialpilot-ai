import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { analyticsApi } from "../api/analyticsApi.js";
import { Badge } from "../components/Badge.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { StatCard } from "../components/StatCard.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function DashboardPage() {
  const { user, activeWorkspace } = useAuth();
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWorkspace?.id) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await analyticsApi.getOverview(activeWorkspace.id);
        if (active) setOverview(data);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeWorkspace?.id]);

  const counts = overview?.counts || {
    totalGenerated: 0,
    pendingApprovals: 0,
    scheduledPosts: 0,
    publishedPosts: 0,
    failedPosts: 0,
  };
  const recentActivities = overview?.recentActivities || [];
  const upcomingScheduled = overview?.upcomingScheduled || [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.fullName?.split(" ")[0] || "Creator"}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live overview for <strong>{activeWorkspace?.name || "your workspace"}</strong>.
          </p>
        </div>
        <Link
          to="/generator"
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          <Sparkles className="h-4 w-4" />
          Generate Content
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Posts Generated"
          value={loading ? "—" : counts.totalGenerated}
          icon={FileText}
          tone="brand"
        />
        <StatCard
          label="Pending Approvals"
          value={loading ? "—" : counts.pendingApprovals}
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Scheduled Posts"
          value={loading ? "—" : counts.scheduledPosts}
          icon={CalendarClock}
          tone="info"
        />
        <StatCard
          label="Published Posts"
          value={loading ? "—" : counts.publishedPosts}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Failed Posts"
          value={loading ? "—" : counts.failedPosts}
          icon={AlertTriangle}
          tone="danger"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent Activities</h2>
            <Link to="/approvals" className="text-xs font-medium text-brand-600 hover:underline">
              Open queue
            </Link>
          </div>
          {recentActivities.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No activity yet"
              description="Generate, edit, or approve posts to populate your activity trail."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentActivities.map((act) => (
                <li key={act.id} className="flex items-center justify-between py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{act.post?.topic || "Post"}</p>
                    <p className="truncate text-xs text-slate-500">{act.feedback || act.action}</p>
                  </div>
                  <Badge tone="brand">{act.action}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Upcoming Scheduled Posts</h2>
            <Link to="/calendar" className="text-xs font-medium text-brand-600 hover:underline">
              Open calendar
            </Link>
          </div>
          {upcomingScheduled.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Nothing scheduled"
              description="Approve a draft and pick a publishing time to queue it with Redis and BullMQ."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingScheduled.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{item.post?.topic || "Scheduled post"}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(item.scheduledFor).toLocaleString()} ({item.timezone})
                    </p>
                  </div>
                  <Badge tone="neutral">{item.post?.platform}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
