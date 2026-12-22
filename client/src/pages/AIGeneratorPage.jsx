import { zodResolver } from "@hookform/resolvers/zod";
import { Edit3, Lightbulb, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { contentApi } from "../api/contentApi.js";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { Input } from "../components/Input.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

const generateSchema = z.object({
  brandName: z.string().trim().min(1, "Brand name is required.").max(120),
  topic: z.string().trim().min(3, "Enter at least 3 characters.").max(255),
  targetAudience: z.string().trim().min(2, "Target audience is required.").max(255),
  platform: z.enum(["INSTAGRAM", "LINKEDIN", "X", "FACEBOOK"]),
  tone: z.string().trim().min(2, "Tone is required.").max(80),
  objective: z.string().trim().min(2, "Objective is required.").max(150),
  keywordsText: z.string().optional(),
});

export function AIGeneratorPage() {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();
  const [result, setResult] = useState(null);
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(generateSchema),
    defaultValues: {
      brandName: "",
      topic: "",
      targetAudience: "",
      platform: "LINKEDIN",
      tone: "Confident and helpful",
      objective: "Product awareness",
      keywordsText: "",
    },
  });

  const onSubmit = async (values) => {
    setServerError("");
    const keywords = (values.keywordsText || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    try {
      const data = await contentApi.generate({
        workspaceId: activeWorkspace?.id,
        brandName: values.brandName,
        topic: values.topic,
        targetAudience: values.targetAudience,
        platform: values.platform,
        tone: values.tone,
        objective: values.objective,
        keywords,
      });
      setResult(data);
      addToast("Draft generated and sent to Approval Queue!", "success");
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Content Generator</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Generate structured captions, hashtags, CTAs, and ideas. Every draft awaits human
          approval before scheduling.
        </p>
      </div>

      {serverError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          {serverError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="brandName"
              label="Brand name"
              placeholder="Acme AI Labs"
              error={errors.brandName?.message}
              {...register("brandName")}
            />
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
          </div>

          <Input
            id="topic"
            label="Topic"
            placeholder="How AI workflows save founders 10 hours per week"
            error={errors.topic?.message}
            {...register("topic")}
          />
          <Input
            id="targetAudience"
            label="Target audience"
            placeholder="SaaS founders and indie hackers"
            error={errors.targetAudience?.message}
            {...register("targetAudience")}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="tone"
              label="Tone"
              placeholder="Confident and helpful"
              error={errors.tone?.message}
              {...register("tone")}
            />
            <Input
              id="objective"
              label="Objective"
              placeholder="Product awareness"
              error={errors.objective?.message}
              {...register("objective")}
            />
          </div>

          <Input
            id="keywordsText"
            label="Keywords (comma-separated)"
            placeholder="AI automation, productivity, SaaS"
            {...register("keywordsText")}
          />

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            <Sparkles className="h-4 w-4" />
            Generate Content
          </Button>
        </form>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {!result ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
              <Sparkles className="mb-3 h-8 w-8 text-brand-500" />
              <p className="text-sm font-medium">Your generated draft will appear here.</p>
              <p className="mt-1 text-xs">
                Fill in your brief and click Generate Content to start.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="brand">{result.post.platform}</Badge>
                  <Badge tone="warning">{result.post.status}</Badge>
                </div>
                <Badge tone={result.isMock ? "neutral" : "success"}>
                  {result.isMock ? `MOCK (${result.provider})` : `LIVE (${result.provider})`}
                </Badge>
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Primary Caption
                </h2>
                <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/70">
                  {result.post.caption}
                </p>
              </div>

              {result.post.hashtags?.length > 0 && (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Hashtags
                  </h2>
                  <p className="mt-1 text-sm text-brand-600 dark:text-brand-100">
                    {result.post.hashtags.join(" ")}
                  </p>
                </div>
              )}

              {result.post.callToAction && (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Call to Action
                  </h2>
                  <p className="mt-1 text-sm">{result.post.callToAction}</p>
                </div>
              )}

              {result.post.alternativeCaptions?.length > 0 && (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Alternative Captions
                  </h2>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                    {result.post.alternativeCaptions.map((alt) => (
                      <li key={alt}>{alt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.contentSuggestions?.length > 0 && (
                <div>
                  <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Lightbulb className="h-3.5 w-3.5" /> Content Suggestions
                  </h2>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                    {result.contentSuggestions.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Link
                  to={`/content/${result.post.id}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
                >
                  <Edit3 className="h-4 w-4" /> Edit Draft
                </Link>
                <Link
                  to="/approvals"
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Go to Approval Queue
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
