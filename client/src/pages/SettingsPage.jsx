import { Moon, Sun } from "lucide-react";
import { Badge } from "../components/Badge.jsx";
import { Button } from "../components/Button.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";

export function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { activeWorkspace } = useAuth();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Workspace preferences and appearance.
        </p>
      </div>

      <section className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold">Appearance</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Current theme: <strong className="capitalize">{theme}</strong>
          </p>
        </div>
        <Button variant="secondary" onClick={toggleTheme}>
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          Switch to {theme === "dark" ? "light" : "dark"}
        </Button>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Active Workspace</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {activeWorkspace?.name} ({activeWorkspace?.slug})
            </p>
          </div>
          <Badge tone="brand">{activeWorkspace?.role}</Badge>
        </div>
      </section>
    </div>
  );
}
