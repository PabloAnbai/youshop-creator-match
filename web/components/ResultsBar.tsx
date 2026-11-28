"use client";
// Search, quick narrowing chips, and deterministic sort controls for ranked creators.
import { CHANNEL_LABELS, NICHE_LABELS } from "@/lib/labels";
import type { RankedCreator } from "@/lib/types";

export type Sort = "match";

export type ResultFilter = {
  sort: Sort;
  q: string;
};

export const NO_FILTER: ResultFilter = {
  sort: "match",
  q: "",
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const SORTS: Record<Sort, string> = {
  match: "Melhor aderência",
};

export function applyFilter(list: RankedCreator[], f: ResultFilter): RankedCreator[] {
  const terms = norm(f.q).split(/\s+/).filter(Boolean);
  const out = list.filter(({ creator: c }) => {
    const searchable = norm(
      [
        c.name,
        c.handle,
        c.city,
        c.summary,
        c.category,
        c.checkedAt,
        ...c.niches.map((n) => `${n} ${NICHE_LABELS[n]}`),
        ...c.channels.map((ch) => `${ch} ${CHANNEL_LABELS[ch]}`),
        ...c.bestFormats,
      ].join(" "),
    );
    return (
      terms.every((t) => searchable.includes(t)) &&
      true
    );
  });

  return out;
}

export function SortSelect({
  filter,
  onChange,
}: {
  filter: ResultFilter;
  onChange: (f: ResultFilter) => void;
}) {
  return (
    <label className="flex shrink-0 items-center gap-2 text-sm text-muted">
      Ordenar por
      <select
        id="sort"
        value={filter.sort}
        onChange={(e) => onChange({ ...filter, sort: e.target.value as Sort })}
        className="rounded-full border border-line bg-card px-3 py-1 text-foreground"
      >
        {(Object.keys(SORTS) as Sort[]).map((s) => (
          <option key={s} value={s}>
            {SORTS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function ResultsBar({
  filter,
  onChange,
}: {
  filter: ResultFilter;
  onChange: (f: ResultFilter) => void;
}) {
  return (
    <div className="space-y-3">
      <input
        id="search"
        type="search"
        value={filter.q}
        onChange={(e) => onChange({ ...filter, q: e.target.value })}
        placeholder="Buscar por nome, @handle, nicho, formato ou cidade"
        aria-label="Buscar creators"
        className="w-full rounded-full border border-line bg-card px-4 py-2 text-sm placeholder:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
      />
      <div
        className="flex flex-wrap items-center gap-2 text-[13px]"
        role="group"
        aria-label="Refinar resultados"
      >
        <span className="mr-1 text-muted">Refinar:</span>
        <span className="text-muted">Busca por nome, handle, nicho ou canal</span>
      </div>
    </div>
  );
}
