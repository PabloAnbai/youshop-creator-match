"use client";
// Left-column deterministic filter panel for YouShop campaigns, niches, and channels.
import { CHANNEL_LABELS, NICHE_LABELS } from "@/lib/labels";
import { EMPTY_PROFILE } from "@/lib/profile-store";
import {
  CHANNELS,
  NICHES,
  type Campaign,
  type CampaignFilterProfile,
} from "@/lib/types";

function Chip({
  on,
  onClick,
  children,
  title,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={title}
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 ${
        on
          ? "bg-emerald-600 text-white"
          : "border border-line bg-card text-foreground/85 hover:border-foreground/30"
      }`}
    >
      {children}
    </button>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

export default function FilterPanel({
  campaigns,
  profile,
  onChange,
}: {
  campaigns: Campaign[];
  profile: CampaignFilterProfile;
  onChange: (p: CampaignFilterProfile) => void;
}) {
  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  const activeCampaign = campaigns.find((c) => c.id === profile.campaignId) ?? null;
  const hasFilters =
    profile.campaignId !== null ||
    profile.niches.length > 0 ||
    profile.channels.length > 0 ||
    profile.maturities.length > 0 ||
    profile.minComplianceScore > 0 ||
    profile.maxRefundRisk !== "any";

  return (
    <section aria-label="Critérios da campanha" className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="campaign-select" className="text-sm font-semibold">
            Campanha de referência
          </label>
          {hasFilters && (
            <button
              type="button"
              onClick={() => onChange(EMPTY_PROFILE)}
              className="text-xs text-muted underline-offset-2 hover:text-foreground hover:underline"
            >
              Limpar tudo
            </button>
          )}
        </div>
        <select
          id="campaign-select"
          value={profile.campaignId ?? ""}
          onChange={(e) =>
            onChange({
              ...profile,
              campaignId: e.target.value ? e.target.value : null,
            })
          }
          className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <option value="">Exploração livre (todas as campanhas)</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.commissionRate}% comissão
            </option>
          ))}
        </select>

        {activeCampaign && (
          <div className="space-y-1.5 rounded-xl border border-emerald-600/25 bg-emerald-500/5 p-3 text-xs leading-relaxed">
            <div className="flex items-center justify-between gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
              <span>{activeCampaign.brand}</span>
              <span className="tabular-nums">
                R$ {activeCampaign.ticketBrl} · {activeCampaign.commissionRate}%
              </span>
            </div>
            <p className="text-foreground/80">{activeCampaign.goal}</p>
            <p className="text-amber-800 dark:text-amber-300">
              <span className="font-semibold">Atenção:</span> {activeCampaign.complianceAlert}
            </p>
          </div>
        )}
      </div>

      <Group label="Nichos e categorias">
        {NICHES.map((n) => (
          <Chip
            key={n}
            on={profile.niches.includes(n)}
            onClick={() => onChange({ ...profile, niches: toggle(profile.niches, n) })}
          >
            {NICHE_LABELS[n]}
          </Chip>
        ))}
      </Group>

      <Group label="Canais prioritários">
        {CHANNELS.map((c) => (
          <Chip
            key={c}
            on={profile.channels.includes(c)}
            onClick={() => onChange({ ...profile, channels: toggle(profile.channels, c) })}
          >
            {CHANNEL_LABELS[c]}
          </Chip>
        ))}
      </Group>

      <div className="rounded-xl border border-line p-3 text-xs leading-relaxed text-muted">
        O match usa apenas categoria, nichos derivados da categoria e plataformas públicas.
        Métricas comerciais não são estimadas ou exibidas.
      </div>
    </section>
  );
}
