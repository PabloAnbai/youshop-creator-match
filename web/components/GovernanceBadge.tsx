// Visual governance badges distinguishing the 4 data & intelligence layers of YouShop Creator Match.

export type GovernanceKind = "observed" | "deterministic" | "ai" | "oauth";

const STYLES: Record<GovernanceKind, { label: string; className: string }> = {
  observed: {
    label: "Observado via API Oficial",
    className:
      "border-brand-lime/60 bg-brand-lime-soft text-brand-lime-text",
  },
  deterministic: {
    label: "Regra Determinística YouShop",
    className:
      "border-brand-navy/20 bg-surface text-foreground dark:border-line",
  },
  ai: {
    label: "Inferência Assistida por IA",
    className:
      "border-brand-navy-elevated/30 bg-brand-navy/10 text-foreground dark:bg-brand-navy-elevated/60",
  },
  oauth: {
    label: "Indisponível · Requer OAuth 2.0",
    className:
      "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
};

export function GovernanceBadge({
  kind,
  label,
}: {
  kind: GovernanceKind;
  label?: string;
}) {
  const style = STYLES[kind];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${style.className}`}
    >
      {label ?? style.label}
    </span>
  );
}
