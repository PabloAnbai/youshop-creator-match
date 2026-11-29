"use client";
// Home: FilterPanel (left) + ranked creators & AI explain (right) + direct search for any real YouTube creator.
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import CreatorCard from "@/components/CreatorCard";
import FilterPanel from "@/components/FilterPanel";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import ResultsBar, {
  NO_FILTER,
  SortSelect,
  applyFilter,
  type ResultFilter,
} from "@/components/ResultsBar";
import { fetchJson } from "@/lib/client-data";
import { rankCreators } from "@/lib/match";
import { buildCreatorsFromPublicProfiles } from "@/lib/public-creator-adapter";
import {
  EMPTY_PROFILE,
  loadProfile,
  profileFromSearchParams,
  profileToSearchParams,
  saveProfile,
} from "@/lib/profile-store";
import type {
  Campaign,
  CampaignFilterProfile,
  Creator,
  PublicCreator,
} from "@/lib/types";

const PAGE = 12;

const DEFAULT_PROFILE: CampaignFilterProfile = {
  ...EMPTY_PROFILE,
  campaignId: "serum-vitamina-c-glowlab",
  productType: "fisico",
};

export default function Home() {
  const router = useRouter();
  const [creators, setCreators] = useState<Creator[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [profile, setProfile] = useState<CampaignFilterProfile>(DEFAULT_PROFILE);
  const [filter, setFilter] = useState<ResultFilter>(NO_FILTER);
  const [shown, setShown] = useState(PAGE);
  const [quickQuery, setQuickQuery] = useState("");

  useEffect(() => {
    const urlProfile = profileFromSearchParams(new URLSearchParams(window.location.search));
    if (urlProfile) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- URL searchParams and browser storage only exist after mount; reading here keeps SSR HTML identical
      setProfile(urlProfile);
      saveProfile(urlProfile);
    } else {
      const saved = loadProfile();
      const hasSaved =
        saved.campaignId !== null ||
        saved.productType !== "all" ||
        saved.niches.length > 0 ||
        saved.channels.length > 0;
      if (hasSaved) setProfile(saved);
      else saveProfile(DEFAULT_PROFILE);
    }

    Promise.all([
      fetchJson<PublicCreator[]>("/data/public-creators.json").then(buildCreatorsFromPublicProfiles),
      fetchJson<Campaign[]>("/data/campaigns.json"),
    ])
      .then(([cr, cp]) => {
        setCreators(cr);
        setCampaigns(cp);
      })
      .catch((error: unknown) => {
        console.error("Failed to load home catalog data:", error);
        setLoadError(true);
      });
  }, []);

  function changeProfile(next: CampaignFilterProfile) {
    setProfile(next);
    saveProfile(next);
    setShown(PAGE);
    const nextParams = profileToSearchParams(next).toString();
    const nextUrl = nextParams ? `/?${nextParams}` : "/";
    window.history.replaceState(null, "", nextUrl);
  }

  function handleQuickSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = quickQuery.trim();
    if (trimmed.length < 2) return;
    const params = new URLSearchParams();
    params.set("q", trimmed);
    if (profile.campaignId) params.set("campaignId", profile.campaignId);
    router.push(`/analyze?${params.toString()}`);
  }

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === profile.campaignId) ?? null,
    [campaigns, profile.campaignId],
  );

  const ranked = useMemo(
    () => (creators ? rankCreators(creators, profile, activeCampaign) : []),
    [creators, profile, activeCampaign],
  );

  const list = useMemo(() => applyFilter(ranked, filter), [ranked, filter]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <nav className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-navy px-5 py-4 text-white shadow-sm">
        <span className="flex items-center gap-3.5">
          <Image
            src="/logo.svg"
            alt="Logo YouShop Creator Match"
            width={48}
            height={48}
            className="rounded-xl ring-1 ring-white/15"
            priority
          />
          <span>
            <span className="block font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              YouShop <span className="text-brand-lime">Creator Match</span>
            </span>
            <span className="block text-xs text-white/70">
              Desafio de Inovação · Programa de Estágio YouShop 2027
            </span>
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={profile.campaignId ? `/analyze?campaignId=${encodeURIComponent(profile.campaignId)}` : "/analyze"}
            className="rounded-full bg-brand-lime px-4 py-1.5 text-sm font-semibold text-brand-lime-ink hover:bg-brand-lime-hover transition-colors"
          >
            Analisar dados reais (YouTube API + IA)
          </Link>
          <Link
            href="/directory"
            className="text-sm font-medium text-white/85 underline-offset-2 hover:text-brand-lime hover:underline"
          >
            Diretório público
          </Link>
        </div>
      </nav>

      <header className="mb-8 space-y-5">
        <div className="max-w-4xl space-y-3">
          <h1 className="text-3xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            Conecte cada campanha aos{" "}
            <span className="rounded-lg bg-brand-lime px-2 py-0.5 text-brand-lime-ink">creators certos</span> com
            dados reais e prevenção de risco
          </h1>
          <p className="text-base leading-relaxed text-foreground/85 sm:text-lg">
            Combine curadoria determinística por campanha com pipeline ETL sobre a YouTube Data API v3
            e leitura multimodal do Gemini para qualificar afinidade, boas práticas CONAR e prevenção de estornos.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <GovernanceBadge kind="observed" />
            <GovernanceBadge kind="deterministic" />
            <GovernanceBadge kind="ai" />
            <GovernanceBadge kind="oauth" />
          </div>
        </div>

        <form
          onSubmit={handleQuickSearch}
          className="flex flex-col gap-2.5 rounded-2xl border border-brand-navy/15 bg-surface p-4 sm:flex-row sm:items-center"
        >
          <div className="flex-1">
            <label htmlFor="quick-youtube-search" className="block text-xs font-semibold text-foreground">
              Pesquisar qualquer creator real fora do catálogo (YouTube Data API v3)
            </label>
            <input
              id="quick-youtube-search"
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Nome da pessoa, @handle, URL do canal ou ID (ex.: Manual do Mundo, @niinasecrets)…"
              className="mt-1.5 w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-navy"
            />
          </div>
          <button
            type="submit"
            disabled={quickQuery.trim().length < 2}
            className="shrink-0 self-end rounded-full bg-brand-lime px-5 py-2.5 text-sm font-semibold text-brand-lime-ink hover:bg-brand-lime-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            Buscar e analisar →
          </button>
        </form>
      </header>

      <div className="grid gap-8 md:grid-cols-[18rem_1fr] md:gap-10">
        <aside className="md:sticky md:top-6 md:max-h-[calc(100dvh-3rem)] md:self-start md:overflow-y-auto md:pr-2">
          <FilterPanel campaigns={campaigns} profile={profile} onChange={changeProfile} />
        </aside>

        <main className="min-w-0 space-y-4">
          {creators === null ? (
            loadError ? (
              <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                Não foi possível carregar o catálogo e as campanhas. Atualize a página para tentar novamente.
              </p>
            ) : (
              <p className="text-muted">Carregando catálogo de creators…</p>
            )
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="min-w-0 flex-1 pt-1 text-sm text-muted">
                  {ranked.length > 0 ? (
                    <>
                      <span className="font-semibold text-foreground">
                        {ranked.length === 1
                          ? "1 creator compatível"
                          : `${ranked.length} creators compatíveis`}
                      </span>
                      , entre {creators.length} perfis públicos
                      {activeCampaign && ` para ${activeCampaign.name}`}
                      {list.length !== ranked.length && ` · ${list.length} após refino`}
                    </>
                  ) : (
                    "Nenhum creator atende a todos os critérios atuais"
                  )}
                </h2>
                {ranked.length > 1 && (
                  <SortSelect
                    filter={filter}
                    onChange={(f) => {
                      setFilter(f);
                      setShown(PAGE);
                    }}
                  />
                )}
              </div>

              {ranked.length > 0 && (
                <ResultsBar
                  filter={filter}
                  onChange={(f) => {
                    setFilter(f);
                    setShown(PAGE);
                  }}
                />
              )}

              {ranked.length === 0 && (
                <div className="space-y-3 rounded-xl border border-dashed border-line p-5 text-sm text-muted">
                  <p>
                    Nenhum creator combinou com os nichos, tipo de produto e plataformas selecionados.
                  </p>
                  <button
                    type="button"
                    onClick={() => changeProfile(EMPTY_PROFILE)}
                    className="rounded-full border border-line bg-card px-3 py-1 text-xs font-medium text-foreground hover:border-foreground/40"
                  >
                    Voltar para exploração livre
                  </button>
                </div>
              )}

              {ranked.length > 0 && list.length === 0 && (
                <p className="rounded-xl border border-dashed border-line p-5 text-sm text-muted">
                  Nenhum creator encontrado para essa busca ou chips de refino. Tente limpar a busca.
                </p>
              )}

              {list.slice(0, shown).map((rankedItem) => (
                <CreatorCard
                  key={rankedItem.creator.id}
                  ranked={rankedItem}
                  profile={profile}
                  campaign={activeCampaign}
                />
              ))}

              {list.length > shown && (
                <button
                  type="button"
                  onClick={() => setShown((n) => n + PAGE)}
                  className="w-full rounded-xl border border-line bg-card py-3 text-sm font-medium hover:bg-foreground/5"
                >
                  Mostrar mais {Math.min(PAGE, list.length - shown)} de {list.length - shown}
                </button>
              )}
            </>
          )}
        </main>
      </div>

      <footer className="mt-16 border-t border-line pt-5 text-xs leading-relaxed text-muted">
        <strong>YouShop Creator Match (MVP)</strong> — Protótipo desenvolvido para o Desafio de
        Inovação do Programa de Estágio YouShop 2027. O diretório contém links públicos cadastrados;
        métricas comerciais não são estimadas. A análise profunda usa a YouTube Data API v3 e Gemini
        no servidor; Instagram e TikTok exigem OAuth 2.0 por creator. Decisões comerciais exigem
        revisão humana e conformidade publicitária (CONAR / #publi).
      </footer>
    </div>
  );
}
