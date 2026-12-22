import { Link2, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { socialApi } from "../api/socialApi.js";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { Input } from "../components/Input.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

export function ConnectedAccountsPage() {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [platform, setPlatform] = useState("LINKEDIN");
  const [accountHandle, setAccountHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");

  const loadAccounts = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await socialApi.list(activeWorkspace.id);
      setAccounts(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const handleConnectMock = async (e) => {
    e.preventDefault();
    if (!accountHandle.trim() || !displayName.trim()) {
      setError("Handle and display name are required.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await socialApi.connect({
        workspaceId: activeWorkspace.id,
        platform,
        accountHandle: accountHandle.trim(),
        displayName: displayName.trim(),
        externalAccountId: `mock-${platform.toLowerCase()}-${Date.now()}`,
        accessToken: `mock-dev-token-${Date.now()}`,
        scopes: ["local_mock_publish"],
        isMock: true,
      });
      setAccountHandle("");
      setDisplayName("");
      addToast("Mock social account connected (encrypted at rest).", "success");
      loadAccounts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisconnect = async (id) => {
    if (!window.confirm("Disconnect this social account?")) return;
    try {
      await socialApi.disconnect(id);
      addToast("Account disconnected.", "info");
      loadAccounts();
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Connected Accounts</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          OAuth tokens are encrypted with AES-256-GCM before storage and never returned to the
          browser.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm text-brand-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
        <p>
          <strong>Local Dev Mode:</strong> Live Instagram, Facebook, LinkedIn, and X OAuth posting
          require approved developer apps and platform permissions (see{" "}
          <code>docs/oauth-setup.md</code>). Mock accounts below are clearly tagged{" "}
          <strong>MOCK</strong>.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleConnectMock}
        className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="space-y-1.5">
          <label htmlFor="acc-platform" className="block text-sm font-medium">
            Platform
          </label>
          <select
            id="acc-platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="LINKEDIN">LinkedIn</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="X">X</option>
            <option value="FACEBOOK">Facebook</option>
          </select>
        </div>

        <Input
          id="acc-handle"
          label="Account handle"
          placeholder="acme.ai"
          value={accountHandle}
          onChange={(e) => setAccountHandle(e.target.value)}
        />
        <Input
          id="acc-display"
          label="Display name"
          placeholder="Acme AI (Mock)"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />

        <div className="flex items-end">
          <Button type="submit" className="w-full" isLoading={submitting}>
            <Plus className="h-4 w-4" /> Connect Mock
          </Button>
        </div>
      </form>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
        </div>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="No accounts connected"
          description="Connect a mock account above to test scheduling and publishing locally."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="brand">{acc.platform}</Badge>
                  <Badge tone={acc.status === "ACTIVE" ? "success" : "danger"}>{acc.status}</Badge>
                  <Badge tone={acc.isMock ? "neutral" : "success"}>
                    {acc.isMock ? "MOCK" : "LIVE OAUTH"}
                  </Badge>
                </div>
                <p className="mt-2 font-semibold">{acc.displayName}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">@{acc.accountHandle}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDisconnect(acc.id)}
                className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                aria-label="Disconnect account"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
