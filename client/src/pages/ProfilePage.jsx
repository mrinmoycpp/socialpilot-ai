import { Badge } from "../components/Badge.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function ProfilePage() {
  const { user, workspaces } = useAuth();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your account details and workspace memberships.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Full name
            </dt>
            <dd className="mt-1 text-sm font-medium">{user?.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</dt>
            <dd className="mt-1 text-sm font-medium">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</dt>
            <dd className="mt-1">
              <Badge tone={user?.isActive ? "success" : "danger"}>
                {user?.isActive ? "Active" : "Inactive"}
              </Badge>
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">Workspaces</h2>
        <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
          {workspaces.map((ws) => (
            <div key={ws.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm font-medium">{ws.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{ws.slug}</p>
              </div>
              <Badge tone="brand">{ws.role}</Badge>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
