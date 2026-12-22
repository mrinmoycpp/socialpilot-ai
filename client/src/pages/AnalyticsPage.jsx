import { AlertTriangle, BarChart3, CheckCircle2, FileText, Info } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { analyticsApi } from "../api/analyticsApi.js";
import { Badge } from "../components/Badge.jsx";
import { StatCard } from "../components/StatCard.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function AnalyticsPage() {
  const { activeWorkspace } = useAuth();
  const [overview, setOverview] = useState(null);
  const [platforms, setPlatforms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
        const [ov, pl] = await Promise.all([
          analyticsApi.getOverview(activeWorkspace.id),
          analyticsApi.getPlatforms(activeWorkspace.id),
        ]);
        if (active) {
          setOverview(ov);
          setPlatforms(pl.platforms || []);
        }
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Operational metrics and platform breakdown. Live API engagement and mock metrics are
          strictly separated.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <p>
          <strong>Data Integrity Guarantee:</strong> SocialPilot AI never fabricates engagement
          metrics. Live API columns populate only when official Instagram/Facebook/LinkedIn/X
          insights APIs return verified data.
        </p>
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
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Generated"
              value={overview?.counts?.totalGenerated ?? 0}
              icon={FileText}
              tone="brand"
            />
            <StatCard
              label="Published Posts"
              value={overview?.counts?.publishedPosts ?? 0}
              icon={CheckCircle2}
              tone="success"
            />
            <StatCard
              label="Approval Rate"
              value={overview?.approvalRate !== null && overview?.approvalRate !== undefined ? `${overview.approvalRate}%` : "N/A"}
              icon={BarChart3}
              tone="info"
              caption={`${overview?.decisions?.approved ?? 0} approved · ${overview?.decisions?.rejected ?? 0} rejected`}
            />
            <StatCard
              label="Publishing Failures"
              value={overview?.publishingFailures ?? 0}
              icon={AlertTriangle}
              tone="danger"
            />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-base font-semibold">Posts by Platform</h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={platforms}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                  <XAxis dataKey="platform" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="totalPosts" name="Total" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="publishedPosts"
                    name="Published"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="failedPosts" name="Failed" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-base font-semibold">
              Engagement Source Breakdown (Live API vs. Mock)
            </h2>
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-4">Platform</th>
                  <th className="py-2 pr-4">Live API Impressions</th>
                  <th className="py-2 pr-4">Live API Likes</th>
                  <th className="py-2 pr-4">Mock Impressions</th>
                  <th className="py-2">Source Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {platforms.map((row) => (
                  <tr key={row.platform}>
                    <td className="py-3 pr-4 font-medium">{row.platform}</td>
                    <td className="py-3 pr-4">{row.liveEngagement?.impressions ?? 0}</td>
                    <td className="py-3 pr-4">{row.liveEngagement?.likes ?? 0}</td>
                    <td className="py-3 pr-4 text-slate-500">
                      {row.mockEngagement?.impressions ?? 0}
                    </td>
                    <td className="py-3">
                      {row.liveEngagement?.records > 0 ? (
                        <Badge tone="success">LIVE API</Badge>
                      ) : row.mockEngagement?.records > 0 ? (
                        <Badge tone="neutral">MOCK ONLY</Badge>
                      ) : (
                        <Badge tone="neutral">NO DATA YET</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
