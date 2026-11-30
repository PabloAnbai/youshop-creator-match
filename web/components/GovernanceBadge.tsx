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
      "border-yellow-400/60 bg-yellow-400/15 text-yellow-800 dark:border-yellow-300/50 dark:bg-yellow-300/10 dark:text-yellow-200",
  },
  ai: {
    label: "Inferência Assistida por IA",
    className:
      "border-purple-500/50 bg-purple-500/10 text-purple-800 dark:border-purple-400/50 dark:bg-purple-400/15 dark:text-purple-200",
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
