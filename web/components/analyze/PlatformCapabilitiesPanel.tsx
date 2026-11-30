import { GovernanceBadge } from "@/components/GovernanceBadge";
import type { PlatformConnectionState } from "@/lib/etl/schemas";

export function PlatformCapabilitiesPanel({
  capabilities,
}: {
  capabilities: PlatformConnectionState[];
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Arquitetura ETL e cobertura de APIs oficiais</h3>
        <GovernanceBadge kind="oauth" label="Zero scraping · Contratos OAuth 2.0" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {capabilities.map((cap) => (
          <div key={cap.platform} className="space-y-2 rounded-xl border border-line p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm text-foreground">{cap.apiName}</strong>
              <GovernanceBadge
                kind={cap.status === "active_public_api" ? "observed" : "oauth"}
                label={cap.status === "active_public_api" ? "Ativa" : "Requer OAuth 2.0"}
              />
            </div>
            <p className="text-muted">
              <span className="font-medium text-foreground">Autenticação:</span> {cap.authMethod}
            </p>
            <ul className="list-disc space-y-1 pl-4 text-muted">
              {cap.availableCapabilities.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="border-t border-line pt-2 text-muted">{cap.limitations[0]}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
