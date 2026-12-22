import { CheckCircle2, CheckSquare, Edit3, RefreshCw, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { contentApi } from "../api/contentApi.js";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

export function ApprovalQueuePage() {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();

  const [items, setItems] = useState([]);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadQueue = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await contentApi.list({
        workspaceId: activeWorkspace.id,
        status: "PENDING_APPROVAL",
      });
      setItems(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleAction = async (postId, action) => {
    setBusyId(`${postId}:${action}`);
    const feedback = (feedbackMap[postId] || "").trim() || null;
    try {
      if (action === "approve") {
        await contentApi.approve(postId, feedback);
        addToast("Post approved and ready for scheduling!", "success");
      } else if (action === "reject") {
        await contentApi.reject(postId, feedback);
        addToast("Post rejected and logged in history.", "info");
      } else if (action === "regenerate") {
        await contentApi.regenerate(postId, feedback);
        addToast("AI regenerated a new draft version!", "success");
      }
      setFeedbackMap((prev) => ({ ...prev, [postId]: "" }));
      loadQueue();
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Approval Queue</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Human-in-the-loop review: no post can be scheduled or published without approval.
          </p>
        </div>
        <Badge tone="warning">{items.length} awaiting review</Badge>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="All caught up!"
          description="No drafts are waiting for approval. Generate new content to review it here."
          action={
            <Link to="/generator">
              <Button>Open AI Generator</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((post) => (
            <article
              key={post.id}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="brand">{post.platform}</Badge>
                  <Badge tone="warning">v{post.currentVersion} · {post.status}</Badge>
                </div>
                <Link
                  to={`/content/${post.id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
                >
                  <Edit3 className="h-4 w-4" /> Edit Caption & Hashtags
                </Link>
              </div>

              <h2 className="mt-3 text-lg font-semibold">{post.topic}</h2>
              <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800/70">
                {post.caption}
              </p>

              {post.hashtags?.length > 0 && (
                <p className="mt-2 text-sm text-brand-600 dark:text-brand-100">
                  {post.hashtags.join(" ")}
                </p>
              )}

              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <textarea
                  rows={2}
                  value={feedbackMap[post.id] || ""}
                  onChange={(e) =>
                    setFeedbackMap((prev) => ({ ...prev, [post.id]: e.target.value }))
                  }
                  placeholder="Optional reviewer feedback (used if rejecting or requesting AI regeneration)..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                />

                <div className="flex flex-wrap gap-2">
                  <Button
                    isLoading={busyId === `${post.id}:approve`}
                    disabled={Boolean(busyId)}
                    onClick={() => handleAction(post.id, "approve")}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve
                  </Button>
                  <Button
                    variant="secondary"
                    isLoading={busyId === `${post.id}:regenerate`}
                    disabled={Boolean(busyId)}
                    onClick={() => handleAction(post.id, "regenerate")}
                  >
                    <RefreshCw className="h-4 w-4" /> Regenerate with AI
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    isLoading={busyId === `${post.id}:reject`}
                    disabled={Boolean(busyId)}
                    onClick={() => handleAction(post.id, "reject")}
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
