import type { FormEvent } from "react";
import { GovernanceBadge } from "@/components/GovernanceBadge";
import type { Campaign } from "@/lib/types";
import type { SearchCandidate } from "./format";

type AnalyzeFormProps = {
  targetInput: string;
  onTargetInputChange: (value: string) => void;
  selectedCandidate: SearchCandidate | null;
  campaigns: Campaign[];
  campaignId: string;
  onCampaignIdChange: (value: string) => void;
  consentConfirmed: boolean;
  onConsentConfirmedChange: (checked: boolean) => void;
  analyzing: boolean;
  analyzeError: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function AnalyzeForm({
  targetInput,
  onTargetInputChange,
  selectedCandidate,
  campaigns,
  campaignId,
  onCampaignIdChange,
  consentConfirmed,
  onConsentConfirmedChange,
  analyzing,
  analyzeError,
  onSubmit,
}: AnalyzeFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">2. Rodar análise completa (ETL + Campanha YouShop + IA)</h2>
        <GovernanceBadge kind="ai" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="youtube-target" className="text-sm font-semibold">
            Canal alvo (nome, @handle, URL ou ID)
          </label>
          <input
            id="youtube-target"
            required
            minLength={2}
            maxLength={160}
            value={targetInput}
            onChange={(event) => onTargetInputChange(event.target.value)}
            placeholder="@GoogleDevelopers ou selecione um candidato acima"
            autoComplete="off"
            className="w-full rounded-xl border border-line bg-background px-4 py-2.5 text-sm"
          />
          {selectedCandidate && (
            <p className="text-xs text-brand-lime-text">
              Canal confirmado: <strong>{selectedCandidate.title}</strong> ({selectedCandidate.externalId})
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="analyze-campaign" className="text-sm font-semibold">
            Campanha YouShop (opcional — adiciona checklist CONAR e prevenção de estorno)
          </label>
          <select
            id="analyze-campaign"
            value={campaignId}
            onChange={(e) => onCampaignIdChange(e.target.value)}
            className="w-full rounded-xl border border-line bg-background px-4 py-2.5 text-sm"
          >
            <option value="">Sem campanha fixa (diagnóstico geral do canal)</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.brand} ({c.commissionRate}% comissão)
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className="flex items-start gap-3 text-sm leading-relaxed text-muted">
        <input
          type="checkbox"
          checked={consentConfirmed}
          onChange={(event) => onConsentConfirmedChange(event.target.checked)}
          className="mt-1 accent-brand-navy"
        />
        <span>
          Confirmo que tenho autorização e base legal para analisar este conteúdo público e enviar
          até 80 comentários anonimizados (sem identificadores de autor) e até 3 miniaturas ao
          Gemini configurado no servidor. O app não persiste os comentários.
        </span>
      </label>

      <button
        type="submit"
        disabled={analyzing || !consentConfirmed || targetInput.trim().length < 2}
        className="rounded-full bg-brand-lime px-5 py-2.5 text-sm font-semibold text-brand-lime-ink hover:bg-brand-lime-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        {analyzing ? "Executando ETL e analisando…" : "Gerar relatório completo"}
      </button>

      {analyzeError && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {analyzeError}
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted">
        Requer <code>YOUTUBE_API_KEY</code> no servidor para dados oficiais. Se{" "}
        <code>GEMINI_API_KEY</code> não estiver configurada ou sofrer rate-limit, o relatório
        mantém as métricas reais da API do YouTube e ativa automaticamente o fallback determinístico.
      </p>
    </form>
  );
}
