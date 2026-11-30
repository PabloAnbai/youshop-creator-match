"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import { AnalysisReport } from "@/components/analyze/AnalysisReport";
import { AnalyzeForm } from "@/components/analyze/AnalyzeForm";
import type { SearchCandidate } from "@/components/analyze/format";
import { PlatformCapabilitiesPanel } from "@/components/analyze/PlatformCapabilitiesPanel";
import { SearchSection } from "@/components/analyze/SearchSection";
import { fetchJson } from "@/lib/client-data";
import type { CreatorAnalysisReport } from "@/lib/creator-analysis";
import type { PlatformConnectionState } from "@/lib/etl/schemas";
import type { Campaign } from "@/lib/types";

type SearchApiResponse = {
  ok?: boolean;
  query?: string;
  results?: SearchCandidate[];
  platformCapabilities?: PlatformConnectionState[];
  message?: string;
};

type AnalyzeApiResponse = {
  ok?: boolean;
  report?: CreatorAnalysisReport;
  message?: string;
};

function AnalyzeContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialHandle = searchParams.get("handle") ?? "";
  const initialChannelId = searchParams.get("channelId") ?? "";
  const initialCampaignId = searchParams.get("campaignId") ?? "";

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignId, setCampaignId] = useState(initialCampaignId);

  const [searchInput, setSearchInput] = useState(initialQuery || initialHandle || initialChannelId);
  const [searchResults, setSearchResults] = useState<SearchCandidate[]>([]);
  const [platformCapabilities, setPlatformCapabilities] = useState<PlatformConnectionState[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [targetInput, setTargetInput] = useState(initialHandle || initialChannelId);
  const [selectedCandidate, setSelectedCandidate] = useState<SearchCandidate | null>(null);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [report, setReport] = useState<CreatorAnalysisReport | null>(null);
  const [analyzeError, setAnalyzeError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    fetchJson<Campaign[]>("/data/campaigns.json")
      .then(setCampaigns)
      .catch(() => setCampaigns([]));
  }, []);

  const runSearch = useCallback(async (queryText: string) => {
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setSearchError("Digite pelo menos 2 caracteres para buscar.");
      return;
    }
    setSearchError("");
    setSearching(true);
    try {
      const response = await fetch(`/api/creators/search?q=${encodeURIComponent(trimmed)}`);
      const payload = (await response.json()) as SearchApiResponse;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.message || "Não foi possível buscar canais no YouTube.");
      }
      const found = payload.results ?? [];
      setSearchResults(found);
      if (found.length > 0) {
        setSelectedCandidate((prev) => prev ?? found[0]);
        setTargetInput((prev) => (prev.trim() ? prev : (found[0].handle ?? found[0].externalId)));
      }
      if (payload.platformCapabilities) {
        setPlatformCapabilities(payload.platformCapabilities);
      }
      if (found.length === 0) {
        setSearchError("Nenhum canal público encontrado para esse termo.");
      }
    } catch (err) {
      setSearchResults([]);
      setSearchError(err instanceof Error ? err.message : "Erro ao buscar canais no YouTube.");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = initialQuery.trim();
    if (trimmed.length < 2) return;
    let cancelled = false;

    fetch(`/api/creators/search?q=${encodeURIComponent(trimmed)}`)
      .then(async (response) => {
        const payload = (await response.json()) as SearchApiResponse;
        if (!response.ok || !payload.ok) {
          throw new Error(payload.message || "Não foi possível buscar canais no YouTube.");
        }
        if (cancelled) return;
        const found = payload.results ?? [];
        setSearchResults(found);
        if (found.length > 0) {
          setSelectedCandidate((prev) => prev ?? found[0]);
          setTargetInput((prev) => (prev.trim() ? prev : (found[0].handle ?? found[0].externalId)));
        }
        if (payload.platformCapabilities) {
          setPlatformCapabilities(payload.platformCapabilities);
        }
        setSearchError(found.length === 0 ? "Nenhum canal público encontrado para esse termo." : "");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSearchResults([]);
        setSearchError(err instanceof Error ? err.message : "Erro ao buscar canais no YouTube.");
      });

    return () => {
      cancelled = true;
    };
  }, [initialQuery]);

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runSearch(searchInput);
  }

  function selectCandidate(profile: SearchCandidate) {
    setSelectedCandidate(profile);
    setTargetInput(profile.handle ?? profile.externalId);
    setAnalyzeError("");
  }

  function handleTargetInputChange(value: string) {
    setTargetInput(value);
    if (
      selectedCandidate &&
      value !== selectedCandidate.handle &&
      value !== selectedCandidate.externalId
    ) {
      setSelectedCandidate(null);
    }
  }

  async function handleAnalyzeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAnalyzeError("");
    setReport(null);
    setAnalyzing(true);

    try {
      const bodyPayload: Record<string, unknown> = {
        consentConfirmed,
        campaignId: campaignId || null,
      };
      if (
        selectedCandidate &&
        (targetInput === selectedCandidate.handle || targetInput === selectedCandidate.externalId)
      ) {
        bodyPayload.channelId = selectedCandidate.externalId;
        bodyPayload.queryOrHandle = selectedCandidate.handle ?? selectedCandidate.title;
      } else {
        bodyPayload.queryOrHandle = targetInput.trim();
      }

      const response = await fetch("/api/analyze/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const payload = (await response.json()) as AnalyzeApiResponse;
      if (!response.ok || !payload.ok || !payload.report) {
        throw new Error(payload.message || "Não foi possível concluir a análise.");
      }
      setReport(payload.report);
    } catch (requestError) {
      setAnalyzeError(
        requestError instanceof Error ? requestError.message : "Erro inesperado ao solicitar a análise.",
      );
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <nav className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="text-sm text-muted hover:text-foreground hover:underline">
          ← Voltar à curadoria
        </Link>
        <div className="flex flex-wrap gap-2">
          <GovernanceBadge kind="observed" label="YouTube Data API v3" />
          <GovernanceBadge kind="ai" label="Gemini Multimodal + Fallback" />
        </div>
      </nav>

      <header className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Busca real e diagnóstico de creators no YouTube
        </h1>
        <p className="text-base leading-relaxed text-muted sm:text-lg">
          Pesquise qualquer pessoa por <strong>nome</strong>, <strong>@handle</strong>,{" "}
          <strong>URL do canal</strong> ou <strong>Channel ID (UC...)</strong>, valide o canal correto
          e cruze dados públicos observados com os critérios de campanha e compliance da YouShop.
        </p>
      </header>

      <SearchSection
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        searching={searching}
        searchError={searchError}
        searchResults={searchResults}
        selectedCandidate={selectedCandidate}
        onSubmit={handleSearchSubmit}
        onSelectCandidate={selectCandidate}
      />

      <AnalyzeForm
        targetInput={targetInput}
        onTargetInputChange={handleTargetInputChange}
        selectedCandidate={selectedCandidate}
        campaigns={campaigns}
        campaignId={campaignId}
        onCampaignIdChange={setCampaignId}
        consentConfirmed={consentConfirmed}
        onConsentConfirmedChange={setConsentConfirmed}
        analyzing={analyzing}
        analyzeError={analyzeError}
        onSubmit={handleAnalyzeSubmit}
      />

      {report ? (
        <AnalysisReport report={report} />
      ) : (
        platformCapabilities.length > 0 && (
          <PlatformCapabilitiesPanel capabilities={platformCapabilities} />
        )
      )}
    </main>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-6xl px-4 py-8 text-sm text-muted sm:px-6 sm:py-12">
          Carregando busca e análise oficial do YouTube…
        </main>
      }
    >
      <AnalyzeContent />
    </Suspense>
  );
}
