import { Wrench } from "lucide-react";
import { Badge } from "../components/Badge.jsx";
import { EmptyState } from "../components/EmptyState.jsx";

export function ComingSoonPage({ title, phase, description }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <Badge tone="neutral">{phase}</Badge>
      </div>
      <EmptyState icon={Wrench} title={`${title} arrives in ${phase}`} description={description} />
    </div>
  );
}
