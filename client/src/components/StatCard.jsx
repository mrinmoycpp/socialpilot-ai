export function StatCard({ label, value, icon: Icon, tone = "brand", caption = null }) {
  const iconTones = {
    brand: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-100",
    warning: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    info: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
    success: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    danger: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight">{value}</p>
        </div>
        {Icon && (
          <span
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${iconTones[tone] || iconTones.brand}`}
          >
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
      {caption && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{caption}</p>}
    </div>
  );
}
