"use client";
// Left-column deterministic filter panel for YouShop campaigns, product types, niches, and public platforms.
import { CHANNEL_LABELS, NICHE_LABELS, PRODUCT_TYPE_LABELS } from "@/lib/labels";
import { EMPTY_PROFILE } from "@/lib/profile-store";
import {
  NICHES,
  PUBLIC_DIRECTORY_CHANNELS,
  type Campaign,
  type CampaignFilterProfile,
  type ProductTypeFilter,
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
      className={`rounded-full px-2.5 py-1 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-navy ${
        on
          ? "bg-brand-lime font-semibold text-brand-lime-ink"
          : "border border-line bg-card text-foreground/85 hover:border-brand-navy/40"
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

const PRODUCT_TYPES: ProductTypeFilter[] = ["all", "fisico", "digital"];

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
    profile.productType !== "all" ||
    profile.niches.length > 0 ||
    profile.channels.length > 0;

  return (
    <section aria-label="Critérios da campanha" className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="campaign-select" className="text-sm font-semibold">
            Campanha YouShop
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
          onChange={(e) => {
            const nextId = e.target.value ? e.target.value : null;
            const nextCampaign = campaigns.find((c) => c.id === nextId) ?? null;
            onChange({
              ...profile,
              campaignId: nextId,
              productType: nextCampaign ? nextCampaign.productType : "all",
            });
          }}
          className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-navy"
        >
          <option value="">Exploração livre (todas as campanhas)</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.commissionRate}% comissão
            </option>
          ))}
        </select>

        {activeCampaign && (
          <div className="space-y-1.5 rounded-xl border border-brand-lime/60 bg-brand-lime-soft p-3 text-xs leading-relaxed">
            <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
              <span>{activeCampaign.brand}</span>
              <span className="rounded-full bg-brand-navy px-2 py-0.5 text-[11px] tabular-nums text-white">
                R$ {activeCampaign.ticketBrl} · {activeCampaign.commissionRate}%
              </span>
            </div>
            <p className="text-foreground/85">{activeCampaign.goal}</p>
            <p className="text-amber-800 dark:text-amber-300">
              <span className="font-semibold">Atenção CONAR / Estorno:</span>{" "}
              {activeCampaign.complianceAlert}
            </p>
          </div>
        )}
      </div>

      <Group label="Tipo de produto">
        {PRODUCT_TYPES.map((type) => (
          <Chip
            key={type}
            on={profile.productType === type}
            onClick={() => onChange({ ...profile, productType: type })}
          >
            {PRODUCT_TYPE_LABELS[type]}
          </Chip>
        ))}
      </Group>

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

      <Group label="Plataformas no catálogo">
        {PUBLIC_DIRECTORY_CHANNELS.map((c) => (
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
        Todos os filtros acima atuam de forma determinística sobre nichos e plataformas públicas.
        Para dados reais de alcance, engajamento e leitura multimodal, use{" "}
        <strong>Analisar dados reais (YouTube API + IA)</strong>.
      </div>
    </section>
  );
}
