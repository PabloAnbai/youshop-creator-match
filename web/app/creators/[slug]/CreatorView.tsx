"use client";
// Detailed creator page: public catalog metadata, campaign contextualization, deterministic briefing,
// Gemini explain, and direct handoff to real YouTube Data API v3 + multimodal analysis.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import {
  BigNumbers,
  ComplianceBadge,
  ComplianceChecks,
  ProfileBand,
  RecentActivity,
} from "@/components/CreatorBadges";
import CampaignBriefingBox from "@/components/CampaignBriefingBox";
import { fetchJson } from "@/lib/client-data";
import { DISALLOWED_IDENTITY_TECHNIQUES } from "@/lib/identity-resolution";
import { CHANNEL_LABELS, NICHE_LABELS } from "@/lib/labels";
import { rankCreators } from "@/lib/match";
import { buildCreatorsFromPublicProfiles } from "@/lib/public-creator-adapter";
import { EMPTY_PROFILE, loadProfile, saveProfile } from "@/lib/profile-store";
import type { Campaign, CampaignFilterProfile, Creator, PublicCreator } from "@/lib/types";

function Section({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-xl border border-line bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {badge}
      </div>
      {children}
    </section>
  );
}

export default function CreatorView() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug ?? "").toLowerCase();
  const [creator, setCreator] = useState<Creator | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [profile, setProfile] = useState<CampaignFilterProfile>(EMPTY_PROFILE);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage only exists after mount; reading it here keeps the server HTML identical
    setProfile(loadProfile());
    Promise.all([
      fetchJson<PublicCreator[]>("/data/public-creators.json").then(buildCreatorsFromPublicProfiles),
      fetchJson<Campaign[]>("/data/campaigns.json"),
    ])
      .then(([allCreators, allCampaigns]: [Creator[], Campaign[]]) => {
        setLoadError(false);
        setCreator(allCreators.find((c) => c.slug.toLowerCase() === slug) ?? null);
        setCampaigns(allCampaigns);
      })
      .catch((error: unknown) => {
        console.error("Failed to load creator detail data:", error);
        setLoadError(true);
      });
  }, [slug]);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === profile.campaignId) ?? null,
    [campaigns, profile.campaignId],
  );

  const ranked = useMemo(() => {
    if (!creator) return null;
    const unconstrained: CampaignFilterProfile = {
      ...EMPTY_PROFILE,
      campaignId: profile.campaignId,
    };
    const [result] = rankCreators([creator], profile, activeCampaign);
    if (result) return result;
    const [fallbackResult] = rankCreators([creator], unconstrained, null);
    return fallbackResult ?? null;
  }, [creator, profile, activeCampaign]);

  if (loadError) {
    return (
      <main className="mx-auto max-w-3xl space-y-3 px-4 py-8">
        <p role="alert">Não foi possível carregar os dados do creator. Atualize a página para tentar novamente.</p>
        <Link href="/" className="underline">
          ← Voltar para a curadoria
        </Link>
      </main>
    );
  }

  if (creator === undefined) {
    return <main className="mx-auto max-w-3xl px-4 py-8 text-muted">Carregando ficha do creator…</main>;
  }

  if (creator === null || !ranked) {
    return (
      <main className="mx-auto max-w-3xl space-y-3 px-4 py-8">
        <p>Creator &quot;{slug}&quot; não encontrado no diretório público.</p>
        <Link href="/" className="underline">
          ← Voltar para a curadoria
        </Link>
      </main>
    );
  }

  const youtubeProfile = creator.profiles.find((p) => p.platform === "youtube");
  const analyzeParams = new URLSearchParams();
  if (youtubeProfile) analyzeParams.set("handle", youtubeProfile.handle);
  else analyzeParams.set("q", creator.name);
  if (profile.campaignId) analyzeParams.set("campaignId", profile.campaignId);
  const analyzeHref = `/analyze?${analyzeParams.toString()}`;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-sm text-muted hover:text-foreground hover:underline">
          ← Voltar para os matches
        </Link>
        <GovernanceBadge kind="deterministic" label="Catálogo público · Sem métricas estimadas" />
      </div>

      <header className="overflow-hidden rounded-xl border border-line bg-card">
        <ProfileBand ranked={ranked} />
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="break-words text-3xl font-semibold leading-tight tracking-tight">{creator.name}</h1>
              <p className="text-sm text-muted">{creator.category} · checado em {creator.checkedAt}</p>
            </div>
            <ComplianceBadge creator={creator} />
          </div>

          <p className="text-base leading-relaxed sm:text-lg">{creator.summary}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {creator.profiles.map((socialProfile) => (
              <a
                key={`${socialProfile.platform}-${socialProfile.handle}`}
                href={socialProfile.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-brand-lime-text underline-offset-2 hover:underline"
                aria-label={`Abrir ${CHANNEL_LABELS[socialProfile.platform]} ${socialProfile.handle} em nova aba`}
              >
                {socialProfile.handle} ({CHANNEL_LABELS[socialProfile.platform]}) ↗
              </a>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-navy/15 bg-brand-navy p-4 text-white">
            <div className="space-y-0.5 text-sm">
              <p className="font-semibold text-white">
                Enriquecimento real sob demanda (YouTube Data API v3 + Gemini Multimodal)
              </p>
              <p className="text-xs text-white/75">
                {youtubeProfile
                  ? `Carregue views medianas, engajamento público, comentários anonimizados e miniaturas de ${youtubeProfile.handle}.`
                  : `Pesquise o canal oficial de ${creator.name} na YouTube Data API v3 para rodar o diagnóstico completo.`}
              </p>
            </div>
            <Link
              href={analyzeHref}
              className="rounded-full bg-brand-lime px-4 py-2 text-xs font-semibold text-brand-lime-ink hover:bg-brand-lime-hover"
            >
              Analisar dados reais →
            </Link>
          </div>

          <BigNumbers creator={creator} full />
        </div>
      </header>

      <Section
        title="Contextualizar com campanha e analisar com IA"
        badge={<GovernanceBadge kind="ai" />}
      >
        <div className="space-y-2">
          <label htmlFor="detail-campaign" className="block text-xs font-medium text-muted">
            Campanha YouShop de referência para o briefing e a explicação do Gemini
          </label>
          <select
            id="detail-campaign"
            value={profile.campaignId ?? ""}
            onChange={(e) => {
              const next = {
                ...profile,
                campaignId: e.target.value ? e.target.value : null,
              };
              setProfile(next);
              saveProfile(next);
            }}
            className="w-full rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="">Exploração livre (sem campanha fixa)</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.brand} ({c.commissionRate}% comissão)
              </option>
            ))}
          </select>
        </div>

        <CampaignBriefingBox creator={creator} profile={profile} campaign={activeCampaign} startOpen />
      </Section>

      <Section
        title="Nichos, plataformas e formatos"
        badge={<GovernanceBadge kind="deterministic" />}
      >
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted">Nichos:</span>
            {creator.niches.map((n) => (
              <span key={n} className="rounded-full bg-brand-lime-soft px-2.5 py-0.5 text-xs font-semibold text-brand-lime-text">
                {NICHE_LABELS[n]}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted">Plataformas:</span>
            {creator.channels.map((ch) => (
              <span key={ch} className="rounded-full border border-line px-2.5 py-0.5 text-xs">
                {CHANNEL_LABELS[ch]}
              </span>
            ))}
          </div>
          <div>
            <p className="mb-1.5 font-medium text-foreground">Formatos recomendados:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              {creator.bestFormats.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section
        title="Transparência publicitária e risco operacional"
        badge={<GovernanceBadge kind="deterministic" label="CONAR · Prevenção de Estorno" />}
      >
        <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
          Requer validação humana antes da ativação de link comissionado
        </p>
        <ComplianceChecks creator={creator} />
      </Section>

      {creator.identityResolution && (
        <Section
          title="Resolução de Identidade Multi-Rede e LGPD"
          badge={
            <GovernanceBadge
              kind="deterministic"
              label={`Confiança ${creator.identityResolution.confidenceScore}% · Anti-Homônimo`}
            />
          }
        >
          <div className="space-y-4 text-sm">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground">
                  Pontuação de Confiança da Correlação Pública
                </span>
                <span className="rounded-full bg-brand-lime px-2.5 py-0.5 font-semibold tabular-nums text-brand-lime-ink">
                  {creator.identityResolution.confidenceScore}/100 ·{" "}
                  {creator.identityResolution.decision === "auto_link"
                    ? "Vínculo de alta confiança"
                    : creator.identityResolution.decision === "suggest_review"
                      ? "Sugestão para revisão humana"
                      : "Perfis separados"}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-brand-lime"
                  style={{ width: `${creator.identityResolution.confidenceScore}%` }}
                />
              </div>
            </div>

            <ul className="space-y-2">
              {creator.identityResolution.signals.map((signal) => (
                <li
                  key={`${signal.code}-${signal.evidence}`}
                  className="rounded-xl border border-line bg-surface/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-foreground">
                    <span>{signal.label}</span>
                    <span className="tabular-nums text-brand-lime-text">+{signal.weight} pts</span>
                  </div>
                  <p className="mt-1 text-muted">{signal.evidence}</p>
                </li>
              ))}
            </ul>

            <div className="rounded-xl border border-brand-navy/15 bg-brand-navy p-4 text-xs leading-relaxed text-white/85">
              <p className="font-semibold text-white">
                Titularidade real e liberação de comissões na YouShop (KYC + OAuth 2.0)
              </p>
              <p className="mt-1">
                {creator.identityResolution.guardrailNote} Na etapa de cadastro e saque do creator,
                a YouShop valida identificadores fortes (CPF/CNPJ, e-mail, telefone e ID OAuth 2.0)
                para impedir contas duplicadas e desvios de comissão.
              </p>
            </div>

            <div className="space-y-1.5 rounded-xl border border-line p-3.5 text-xs text-muted">
              <p className="font-semibold text-foreground">
                Técnicas deliberadamente bloqueadas na curadoria pública (LGPD)
              </p>
              <ul className="list-disc space-y-1 pl-4">
                {DISALLOWED_IDENTITY_TECHNIQUES.map((item) => (
                  <li key={item.technique}>
                    <strong className="text-foreground">{item.technique}:</strong> {item.rationale}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Section>
      )}

      <Section
        title="Dados comerciais e cobertura de APIs"
        badge={<GovernanceBadge kind="oauth" />}
      >
        <RecentActivity />
      </Section>
    </main>
  );
}
