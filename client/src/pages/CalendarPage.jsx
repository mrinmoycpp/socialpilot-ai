import { CalendarClock, Clock, Edit3, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { contentApi } from "../api/contentApi.js";
import { scheduleApi } from "../api/scheduleApi.js";
import { socialApi } from "../api/socialApi.js";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

const STATUS_TONE = {
  PENDING: "warning",
  QUEUED: "brand",
  PROCESSING: "brand",
  COMPLETED: "success",
  FAILED: "danger",
  CANCELLED: "neutral",
};

function formatInTimezone(isoString, timezone) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone || "UTC",
    }).format(new Date(isoString));
  } catch {
    return new Date(isoString).toLocaleString();
  }
}

function defaultFutureLocalDateTime() {
  const dt = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const offsetMs = dt.getTimezoneOffset() * 60 * 1000;
  return new Date(dt.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function CalendarPage() {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  const [items, setItems] = useState([]);
  const [approvedPosts, setApprovedPosts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [selectedPostId, setSelectedPostId] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [dateTimeLocal, setDateTimeLocal] = useState(defaultFutureLocalDateTime);
  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleTime, setRescheduleTime] = useState(defaultFutureLocalDateTime);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [schedData, postData, accData] = await Promise.all([
        scheduleApi.list({ workspaceId: activeWorkspace.id }),
        contentApi.list({ workspaceId: activeWorkspace.id, status: "APPROVED", limit: 100 }),
        socialApi.list(activeWorkspace.id),
      ]);
      setItems(schedData.items || []);
      setApprovedPosts(postData.items || []);
      setAccounts((accData.items || []).filter((acc) => acc.status === "ACTIVE"));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedPost = approvedPosts.find((p) => p.id === selectedPostId) || null;
  const matchingAccounts = selectedPost
    ? accounts.filter((a) => a.platform === selectedPost.platform)
    : accounts;

  const handleSchedule = async (e) => {
    e.preventDefault();
    if (!selectedPostId || !selectedAccountId || !dateTimeLocal) {
      setError("Select an approved post, a matching social account, and a future date/time.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await scheduleApi.create({
        postId: selectedPostId,
        socialAccountId: selectedAccountId,
        scheduledFor: new Date(dateTimeLocal).toISOString(),
        timezone: localTz,
      });
      setSelectedPostId("");
      setSelectedAccountId("");
      setDateTimeLocal(defaultFutureLocalDateTime());
      addToast("Post scheduled and queued in BullMQ!", "success");
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReschedule = async (id) => {
    setSubmitting(true);
    setError("");
    try {
      await scheduleApi.reschedule(id, {
        scheduledFor: new Date(rescheduleTime).toISOString(),
        timezone: localTz,
      });
      setRescheduleId(null);
      addToast("Post rescheduled!", "success");
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm("Cancel this scheduled post? It will return to Approved status.")) return;
    try {
      await scheduleApi.cancel(id);
      addToast("Scheduled post cancelled.", "info");
      loadAll();
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Content Calendar</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Schedule approved posts into Redis + BullMQ. Your local timezone:{" "}
            <strong>{localTz}</strong>.
          </p>
        </div>
        <Badge tone="brand">{items.length} scheduled</Badge>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Interactive Schedule Form */}
      <form
        onSubmit={handleSchedule}
        className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="space-y-1.5">
          <label htmlFor="sched-post" className="block text-sm font-medium">
            Approved Post
          </label>
          <select
            id="sched-post"
            value={selectedPostId}
            onChange={(e) => {
              setSelectedPostId(e.target.value);
              setSelectedAccountId("");
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Select approved post...</option>
            {approvedPosts.map((post) => (
              <option key={post.id} value={post.id}>
                [{post.platform}] {post.topic}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sched-acc" className="block text-sm font-medium">
            Social Account
          </label>
          <select
            id="sched-acc"
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Select account...</option>
            {matchingAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                [{acc.platform}] @{acc.accountHandle} {acc.isMock ? "(MOCK)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sched-time" className="block text-sm font-medium">
            Publish Time ({localTz})
          </label>
          <input
            id="sched-time"
            type="datetime-local"
            value={dateTimeLocal}
            onChange={(e) => setDateTimeLocal(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div className="flex items-end">
          <Button type="submit" className="w-full" isLoading={submitting}>
            <Plus className="h-4 w-4" /> Schedule Post
          </Button>
        </div>

        {(approvedPosts.length === 0 || accounts.length === 0) && (
          <p className="text-xs text-slate-500 lg:col-span-4 dark:text-slate-400">
            Need{" "}
            <Link to="/approvals" className="text-brand-600 hover:underline">
              an approved post
            </Link>{" "}
            and{" "}
            <Link to="/accounts" className="text-brand-600 hover:underline">
              an active social account
            </Link>{" "}
            for the same platform before scheduling.
          </p>
        )}
      </form>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No scheduled posts"
          description="Use the form above to queue an approved post for automatic publishing."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{item.post?.platform}</Badge>
                    <Badge tone={STATUS_TONE[item.status] || "neutral"}>{item.status}</Badge>
                    {item.socialAccount?.isMock && <Badge tone="neutral">MOCK ACCOUNT</Badge>}
                  </div>
                  <p className="font-semibold">{item.post?.topic || "Scheduled post"}</p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    {formatInTimezone(item.scheduledFor, item.timezone)} ({item.timezone}) · @
                    {item.socialAccount?.accountHandle}
                  </p>
                </div>

                {(item.status === "QUEUED" || item.status === "PENDING") && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleId(rescheduleId === item.id ? null : item.id);
                        setRescheduleTime(defaultFutureLocalDateTime());
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancel(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Cancel
                    </button>
                  </div>
                )}
              </div>

              {rescheduleId === item.id && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <input
                    type="datetime-local"
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                  <Button
                    size="sm"
                    isLoading={submitting}
                    onClick={() => handleReschedule(item.id)}
                  >
                    Save New Time
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRescheduleId(null)}>
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
