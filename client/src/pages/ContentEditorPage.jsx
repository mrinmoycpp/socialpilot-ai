import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, History, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { contentApi } from "../api/contentApi.js";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { Input } from "../components/Input.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

const editorSchema = z.object({
  platform: z.enum(["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X"]),
  topic: z.string().trim().min(1, "Topic is required.").max(255),
  caption: z.string().trim().min(1, "Caption is required.").max(5000),
  hashtagsText: z.string().optional(),
  callToAction: z.string().trim().max(255).optional(),
  objective: z.string().trim().max(150).optional(),
  tone: z.string().trim().max(80).optional(),
  keywordsText: z.string().optional(),
});

function splitList(raw, { ensureHash = false } = {}) {
  if (!raw) return [];
  return raw
    .split(/[,\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (ensureHash && !item.startsWith("#") ? `#${item}` : item));
}

export function ContentEditorPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();

  const [versions, setVersions] = useState([]);
  const [postStatus, setPostStatus] = useState("DRAFT");
  const [loading, setLoading] = useState(!isNew);
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(editorSchema),
    defaultValues: {
      platform: "LINKEDIN",
      topic: "",
      caption: "",
      hashtagsText: "",
      callToAction: "",
      objective: "",
      tone: "",
      keywordsText: "",
    },
  });

  useEffect(() => {
    if (isNew) return;
    let active = true;
    (async () => {
      try {
        const post = await contentApi.getById(id);
        if (!active) return;
        setPostStatus(post.status);
        setVersions(post.versions || []);
        reset({
          platform: post.platform,
          topic: post.topic,
          caption: post.caption,
          hashtagsText: (post.hashtags || []).join(", "),
          callToAction: post.callToAction || "",
          objective: post.objective || "",
          tone: post.tone || "",
          keywordsText: (post.keywords || []).join(", "),
        });
      } catch (err) {
        if (active) setServerError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, isNew, reset]);

  const onSubmit = async (values) => {
    setServerError("");
    const payload = {
      ...(isNew ? { workspaceId: activeWorkspace?.id } : {}),
      platform: values.platform,
      topic: values.topic,
      caption: values.caption,
      hashtags: splitList(values.hashtagsText, { ensureHash: true }),
      keywords: splitList(values.keywordsText),
      callToAction: values.callToAction || null,
      objective: values.objective || null,
      tone: values.tone || null,
    };

    try {
      if (isNew) {
        const created = await contentApi.create(payload);
        addToast("Draft created!", "success");
        navigate(`/content/${created.id}`, { replace: true });
      } else {
        const updated = await contentApi.update(id, payload);
        setVersions(updated.versions || []);
        addToast(`Saved version ${updated.currentVersion}!`, "success");
      }
    } catch (err) {
      setServerError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-7 w-7 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/content"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Back to content library"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isNew ? "New Content Draft" : "Edit Content"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Every save creates an immutable version in history.
            </p>
          </div>
        </div>
        <Badge tone="brand">{postStatus}</Badge>
      </div>

      {serverError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          {serverError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="platform" className="block text-sm font-medium">
                Platform
              </label>
              <select
                id="platform"
                {...register("platform")}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="LINKEDIN">LinkedIn</option>
                <option value="INSTAGRAM">Instagram</option>
                <option value="X">X</option>
                <option value="FACEBOOK">Facebook</option>
              </select>
            </div>
            <Input
              id="tone"
              label="Tone"
              placeholder="Confident, friendly, concise"
              error={errors.tone?.message}
              {...register("tone")}
            />
          </div>

          <Input
            id="topic"
            label="Topic"
            placeholder="Launching our automated social media agent"
            error={errors.topic?.message}
            {...register("topic")}
          />

          <div className="space-y-1.5">
            <label htmlFor="caption" className="block text-sm font-medium">
              Caption
            </label>
            <textarea
              id="caption"
              rows={6}
              placeholder="Write your social post caption..."
              {...register("caption")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900"
            />
            {errors.caption && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{errors.caption.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="hashtagsText"
              label="Hashtags (comma-separated)"
              placeholder="AI, SaaS, BuildInPublic"
              {...register("hashtagsText")}
            />
            <Input
              id="callToAction"
              label="Call to action"
              placeholder="Comment 'LINK' to try it out"
              error={errors.callToAction?.message}
              {...register("callToAction")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="objective"
              label="Objective"
              placeholder="Product awareness"
              {...register("objective")}
            />
            <Input
              id="keywordsText"
              label="Keywords (comma-separated)"
              placeholder="automation, workflow, productivity"
              {...register("keywordsText")}
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" isLoading={isSubmitting}>
              <Save className="h-4 w-4" />
              {isNew ? "Save Draft" : "Save New Version"}
            </Button>
          </div>
        </form>

        <aside className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 font-semibold">
            <History className="h-4 w-4 text-brand-600" />
            <h2>Version History</h2>
          </div>
          {versions.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              Versions appear here after saving.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {versions.map((ver) => (
                <li
                  key={ver.id}
                  className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>Version {ver.versionNumber}</span>
                    <Badge tone="neutral">{ver.source}</Badge>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-slate-600 dark:text-slate-300">
                    {ver.caption}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
