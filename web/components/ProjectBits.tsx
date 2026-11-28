// Shared UI building blocks for creator cards and creator detail views.
import type { Creator, RankedCreator } from "@/lib/types";

export function ComplianceBadge({ creator }: { creator: Creator }) {
  return (
    <span
      title={`Perfil público checado em ${creator.checkedAt}`}
      className="rounded-full border border-current/25 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
    >
      Perfil público
    </span>
  );
}

export function ProfileBand({ ranked }: { ranked: RankedCreator }) {
  const { creator, score, reasons } = ranked;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-emerald-500/10 px-5 py-2 text-xs text-emerald-700 sm:px-6 dark:text-emerald-400">
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
      <span className="font-semibold">{creator.category}</span>
      <span className="rounded-full bg-emerald-600 px-2 py-px font-semibold tabular-nums text-white">
        Match {score}%
      </span>
      {reasons.length > 0 && <span className="opacity-90">· {reasons.join(" · ")}</span>}
    </div>
  );
}

export function BigNumbers({ creator: c, full = false }: { creator: Creator; full?: boolean }) {
  const items: { value: string; label: string; highlightClass?: string }[] = [
    {
      value: String(c.niches.length),
      label: "nichos calculados",
    },
    {
      value: String(c.channels.length),
      label: "plataformas públicas",
    },
    {
      value: c.checkedAt,
      label: "perfil checado",
    },
  ];

  return (
    <dl className={`grid gap-3 ${full ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-3"}`}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="sr-only">{item.label}</dt>
          <dd
            className={`font-display text-2xl font-semibold tabular-nums leading-none ${
              item.highlightClass ?? "text-foreground"
            }`}
          >
            {item.value}
          </dd>
          <span className="mt-1 block text-xs leading-snug text-muted">{item.label}</span>
        </div>
      ))}
    </dl>
  );
}

export function RecentActivity({
  compact = false,
}: {
  compact?: boolean;
}) {
  if (compact) return null;
  return (
    <p className="text-sm text-muted">
      Métricas comerciais não informadas no catálogo público. Solicite dados de vendas, engajamento,
      conversão e aprovações diretamente ao creator.
    </p>
  );
}

export function ComplianceChecks({ creator }: { creator: Creator }) {
  const checks = [
    {
      ok: true,
      text: `Link público verificado no catálogo em ${creator.checkedAt}.`,
    },
    {
      ok: false,
      text: "Auditoria de conformidade publicitária, histórico comercial e identidade ainda não concluída.",
    },
  ];

  return (
    <ul className="space-y-2">
      {checks.map((c) => (
        <li key={c.text} className="flex gap-2 text-sm">
          <span aria-hidden className={c.ok ? "text-emerald-600" : "text-amber-600"}>
            {c.ok ? "✓" : "!"}
          </span>
          <span className={c.ok ? "" : "text-foreground/85"}>{c.text}</span>
        </li>
      ))}
    </ul>
  );
}
