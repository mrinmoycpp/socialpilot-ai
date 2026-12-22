import { Edit3, FileText, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { contentApi } from "../api/contentApi.js";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

const STATUS_TONE = {
  DRAFT: "neutral",
  PENDING_APPROVAL: "warning",
  CHANGES_REQUESTED: "warning",
  APPROVED: "brand",
  REJECTED: "danger",
  SCHEDULED: "brand",
  PUBLISHING: "brand",
  PUBLISHED: "success",
  FAILED: "danger",
  CANCELLED: "neutral",
};

export function ContentLibraryPage() {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();

  const [posts, setPosts] = useState([]);
  const [total, setTotal] = useState(0);
  const [platform, setPlatform] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPosts = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await contentApi.list({
        workspaceId: activeWorkspace.id,
        ...(platform ? { platform } : {}),
        ...(status ? { status } : {}),
      });
      setPosts(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, platform, status]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handleDelete = async (postId) => {
    if (!window.confirm("Delete this post draft? This cannot be undone.")) return;
    try {
      await contentApi.remove(postId);
      addToast("Post deleted.", "success");
      loadPosts();
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Content Library</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {total} total {total === 1 ? "post" : "posts"} in {activeWorkspace?.name || "workspace"}.
          </p>
        </div>
        <Link
          to="/content/new"
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          New Draft
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="">All platforms</option>
          <option value="INSTAGRAM">Instagram</option>
          <option value="LINKEDIN">LinkedIn</option>
          <option value="X">X</option>
          <option value="FACEBOOK">Facebook</option>
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="PUBLISHED">Published</option>
          <option value="FAILED">Failed</option>
        </select>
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
      ) : posts.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No posts found"
          description="Create your first draft manually or use the AI Content Generator once connected."
          action={
            <Link to="/content/new">
              <Button>
                <Plus className="h-4 w-4" /> Create Draft
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {posts.map((post) => (
            <article
              key={post.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="brand">{post.platform}</Badge>
                  <Badge tone={STATUS_TONE[post.status] || "neutral"}>{post.status}</Badge>
                </div>
                <h2 className="mt-3 font-semibold">{post.topic}</h2>
                <p className="mt-1.5 line-clamp-3 text-sm text-slate-600 dark:text-slate-300">
                  {post.caption}
                </p>
                {post.hashtags?.length > 0 && (
                  <p className="mt-2 text-xs text-brand-600 dark:text-brand-100">
                    {post.hashtags.join(" ")}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                <span>v{post.currentVersion}</span>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/content/${post.id}`}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(post.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
