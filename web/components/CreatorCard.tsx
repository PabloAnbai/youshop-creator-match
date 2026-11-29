"use client";
// Creator card in the ranked results feed: deterministic score, public links, YouTube deep-analysis shortcut, and AI explain trigger.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CHANNEL_LABELS, NICHE_LABELS } from "@/lib/labels";
import type { Campaign, CampaignFilterProfile, RankedCreator } from "@/lib/types";
import {
  BigNumbers,
  ComplianceBadge,
  ProfileBand,
} from "./CreatorBadges";
import CampaignBriefingBox from "./CampaignBriefingBox";

function buildAnalyzeHref(creatorName: string, youtubeHandle: string | undefined, campaignId?: string | null): string {
  const params = new URLSearchParams();
  if (youtubeHandle) {
    params.set("handle", youtubeHandle);
  } else {
    params.set("q", creatorName);
  }
  if (campaignId) {
    params.set("campaignId", campaignId);
  }
  return `/analyze?${params.toString()}`;
}

export default function CreatorCard({
  ranked,
  profile,
  campaign,
}: {
  ranked: RankedCreator;
  profile: CampaignFilterProfile;
  campaign?: Campaign | null;
}) {
  const { creator, matchedNiches, matchedChannels } = ranked;
  const router = useRouter();
  const detailHref = `/creators/${creator.slug}`;
  const youtubeProfile = creator.profiles.find((p) => p.platform === "youtube");
  const analyzeHref = buildAnalyzeHref(creator.name, youtubeProfile?.handle, campaign?.id ?? profile.campaignId);

  function openAnalysis(event: React.MouseEvent<HTMLElement>) {
    if (event.target instanceof Element && event.target.closest("a, button, input, select, textarea")) {
      return;
    }
    router.push(detailHref);
  }

  return (
    <article
      onClick={openAnalysis}
      className="cursor-pointer overflow-hidden rounded-xl border border-line bg-card"
    >
      <ProfileBand ranked={ranked} />

      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <Link
              href={detailHref}
              className="break-words text-xl font-semibold leading-tight hover:underline"
            >
              {creator.name}
            </Link>
            <div className="text-xs text-muted">
              {creator.profiles.map((socialProfile, index) => (
                <span key={`${socialProfile.platform}-${socialProfile.handle}`}>
                  {index > 0 && " · "}
                  <a
                    href={socialProfile.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline-offset-2 hover:text-foreground hover:underline"
                    aria-label={`Abrir ${CHANNEL_LABELS[socialProfile.platform]} ${socialProfile.handle} de ${creator.name} em nova aba`}
                  >
                    {socialProfile.handle}
                    <span className="ml-1 text-[10px]">({CHANNEL_LABELS[socialProfile.platform]})</span>
                  </a>
                </span>
              ))}
              {creator.profiles.length > 0 && " · "}
              {creator.category}
            </div>
          </div>
          <ComplianceBadge creator={creator} />
        </header>

        <p className="max-w-prose text-[15px] leading-relaxed">{creator.summary}</p>

        <BigNumbers creator={creator} />

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted">Nichos:</span>
          {creator.niches.map((n) => {
            const active = matchedNiches.includes(n);
            return (
              <span
                key={n}
                className={`rounded-full px-2.5 py-0.5 text-xs ${
                  active
                    ? "bg-brand-lime font-semibold text-brand-lime-ink"
                    : "border border-line text-foreground/80"
                }`}
              >
                {NICHE_LABELS[n]}
              </span>
            );
          })}
          <span className="mx-1 text-xs text-muted">· Plataformas:</span>
          {creator.channels.map((ch) => {
            const active = matchedChannels.includes(ch);
            return (
              <span
                key={ch}
                className={`rounded-full px-2.5 py-0.5 text-xs ${
                  active
                    ? "bg-foreground text-background"
                    : "border border-line text-muted"
                }`}
              >
                {CHANNEL_LABELS[ch]}
              </span>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <p>
            <span className="font-medium text-foreground/80">Formatos fortes:</span>{" "}
            {creator.bestFormats.join(" · ")}
          </p>
          {creator.profiles.length > 1 && creator.identityResolution && (
            <span
              title={creator.identityResolution.guardrailNote}
              className="rounded-full border border-brand-navy/20 bg-surface px-2.5 py-0.5 text-[11px] font-medium text-foreground"
            >
              Identidade multi-rede · {creator.identityResolution.confidenceScore}% confiança
            </span>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <CampaignBriefingBox creator={creator} profile={profile} campaign={campaign} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={detailHref}
              className="text-xs text-muted underline-offset-2 hover:text-foreground hover:underline"
            >
              Ver ficha completa e checklist de validação →
            </Link>
            <Link
              href={analyzeHref}
              className="rounded-full border border-brand-lime/70 bg-brand-lime-soft px-3 py-1 text-xs font-semibold text-brand-lime-text hover:bg-brand-lime hover:text-brand-lime-ink transition-colors"
            >
              {youtubeProfile
                ? "Analisar dados reais (YouTube API + IA) →"
                : "Buscar canal no YouTube (API + IA) →"}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
