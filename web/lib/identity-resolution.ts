// Deterministic Identity Resolution & Confidence Score engine for YouShop Creator Match.
// Separates public multi-platform discovery signals from authenticated KYC/OAuth onboarding,
// enforcing anti-homonym guards, anti-conflict rules, and strict LGPD boundaries.
import type {
  CatalogIdentityMatch,
  Creator,
  IdentityDecision,
  IdentityResolutionSummary,
  IdentitySignal,
  IdentitySignalCode,
  PublicCreator,
  PublicCreatorPlatform,
} from "./types";

export type {
  CatalogIdentityMatch,
  IdentityDecision,
  IdentityResolutionSummary,
  IdentitySignal,
  IdentitySignalCode,
};

export type DeclaredSocialLink = {
  platform: "instagram" | "tiktok";
  handle: string;
  normalizedHandle: string;
  url: string;
};

export type ValidatedBrTaxId = {
  type: "cpf" | "cnpj";
  normalized: string;
};

export type DisallowedIdentityTechnique = {
  technique: string;
  status: "prohibited_in_public_discovery" | "authenticated_antifraud_only";
  rationale: string;
};

export const DISALLOWED_IDENTITY_TECHNIQUES: readonly DisallowedIdentityTechnique[] = [
  {
    technique: "Reconhecimento facial / biometria em avatares e miniaturas",
    status: "prohibited_in_public_discovery",
    rationale:
      "Biometria facial é dado pessoal sensível (LGPD Art. 5º, II e Art. 11) e é expressamente proibida pelas diretrizes éticas do projeto.",
  },
  {
    technique: "Varredura OSINT / scraping massivo de usernames (ex.: Sherlock)",
    status: "prohibited_in_public_discovery",
    rationale:
      "Viola termos de uso de plataformas e produz altos índices de falsos positivos por homônimos; utilizamos apenas APIs oficiais e cross-links declarados.",
  },
  {
    technique: "Device Fingerprinting oculto na curadoria pública",
    status: "authenticated_antifraud_only",
    rationale:
      "Sinais de dispositivo/IP só se aplicam em fluxos autenticados de antifraude e repasse financeiro, com transparência na Política de Privacidade (LGPD).",
  },
];

// ---------------------------------------------------------------------------
// 1. Canonical Normalizers (Public Discovery & Authenticated KYC Onboarding)
// ---------------------------------------------------------------------------

export function normalizePersonName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSocialHandle(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return "";
  const withoutAt = trimmed.replace(/^@+/, "");
  return withoutAt.replace(/[^a-z0-9._-]/g, "");
}

function compactAlphanumeric(value: string): string {
  return value.replace(/[^a-z0-9]/g, "");
}

export function normalizeProfileUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
    return `${host}${path}`;
  } catch {
    return url.trim().replace(/\/+$/, "").toLowerCase();
  }
}

export function normalizeEmail(value: string): string | null {
  const cleaned = value.trim().toLowerCase().replace(/\s+/g, "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return null;
  return cleaned;
}

export function normalizeBrPhone(value: string): string | null {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0") && (digits.length === 11 || digits.length === 12)) {
    digits = digits.slice(1);
  }
  if (digits.length !== 10 && digits.length !== 11) return null;
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  return `+55${digits}`;
}

function isValidCpfDigits(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  const firstCheck = ((sum * 10) % 11) % 10;
  if (firstCheck !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
  const secondCheck = ((sum * 10) % 11) % 10;
  return secondCheck === Number(digits[10]);
}

function isValidCnpjDigits(digits: string): boolean {
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return false;
  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  const calcDigit = (weights: number[]): number => {
    const sum = weights.reduce((acc, weight, idx) => acc + Number(digits[idx]) * weight, 0);
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  return calcDigit(weights1) === Number(digits[12]) && calcDigit(weights2) === Number(digits[13]);
}

export function normalizeAndValidateBrTaxId(value: string): ValidatedBrTaxId | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11 && isValidCpfDigits(digits)) {
    return { type: "cpf", normalized: digits };
  }
  if (digits.length === 14 && isValidCnpjDigits(digits)) {
    return { type: "cnpj", normalized: digits };
  }
  return null;
}

const IGNORED_INSTAGRAM_SEGMENTS = new Set([
  "p",
  "reel",
  "reels",
  "stories",
  "explore",
  "tv",
  "accounts",
  "direct",
  "share",
  "about",
  "legal",
  "developer",
]);

const IGNORED_TIKTOK_SEGMENTS = new Set(["discover", "explore", "tag", "music", "video", "live"]);

export function extractDeclaredSocialLinks(text: string): DeclaredSocialLink[] {
  if (!text || text.trim().length === 0) return [];
  const results: DeclaredSocialLink[] = [];
  const seen = new Set<string>();

  const igPattern =
    /(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([A-Za-z0-9._]{2,30})(?:\/|\?|\b)/gi;
  for (const match of text.matchAll(igPattern)) {
    const rawSegment = match[1]?.replace(/\.+$/, "");
    if (!rawSegment) continue;
    const normalized = normalizeSocialHandle(rawSegment);
    if (!normalized || IGNORED_INSTAGRAM_SEGMENTS.has(normalized)) continue;
    const key = `instagram:${normalized}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({
      platform: "instagram",
      handle: `@${rawSegment}`,
      normalizedHandle: normalized,
      url: `https://www.instagram.com/${rawSegment}/`,
    });
  }

  const ttPattern =
    /(?:https?:\/\/)?(?:www\.|m\.)?tiktok\.com\/@([A-Za-z0-9._]{2,30})(?:\/|\?|\b)/gi;
  for (const match of text.matchAll(ttPattern)) {
    const rawSegment = match[1]?.replace(/\.+$/, "");
    if (!rawSegment) continue;
    const normalized = normalizeSocialHandle(rawSegment);
    if (!normalized || IGNORED_TIKTOK_SEGMENTS.has(normalized)) continue;
    const key = `tiktok:${normalized}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({
      platform: "tiktok",
      handle: `@${rawSegment}`,
      normalizedHandle: normalized,
      url: `https://www.tiktok.com/@${rawSegment}/`,
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// 2. Fuzzy String Similarity (Pure Jaro-Winkler Algorithm)
// ---------------------------------------------------------------------------

export function jaroWinklerSimilarity(left: string, right: string): number {
  const s1 = left.trim();
  const s2 = right.trim();
  if (s1.length === 0 && s2.length === 0) return 1;
  if (s1.length === 0 || s2.length === 0) return 0;
  if (s1 === s2) return 1;

  const matchDistance = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
  const s1Matches = new Array<boolean>(s1.length).fill(false);
  const s2Matches = new Array<boolean>(s2.length).fill(false);

  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, s2.length);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }

  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < s1.length; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const jaro =
    (matches / s1.length + matches / s2.length + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  const maxPrefix = Math.min(4, s1.length, s2.length);
  while (prefix < maxPrefix && s1[prefix] === s2[prefix]) {
    prefix++;
  }

  const scalingFactor = 0.1;
  return Math.min(1, jaro + prefix * scalingFactor * (1 - jaro));
}

function handlesHaveStrongSimilarity(leftHandle: string, rightHandle: string): {
  similar: boolean;
  score: number;
  viaPrefix: boolean;
} {
  const a = compactAlphanumeric(normalizeSocialHandle(leftHandle));
  const b = compactAlphanumeric(normalizeSocialHandle(rightHandle));
  if (!a || !b) return { similar: false, score: 0, viaPrefix: false };
  if (a === b) return { similar: true, score: 1, viaPrefix: false };

  const jw = jaroWinklerSimilarity(a, b);
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  const viaPrefix = shorter.length >= 5 && longer.startsWith(shorter);

  return {
    similar: jw >= 0.88 || viaPrefix,
    score: jw,
    viaPrefix,
  };
}

// ---------------------------------------------------------------------------
// 3. Authenticated Onboarding Identity Resolution (KYC / OAuth / Payouts)
// ---------------------------------------------------------------------------

export type AuthenticatedAccountInput = {
  email?: string | null;
  phone?: string | null;
  taxId?: string | null;
  oauthIds?: Partial<Record<"google" | "apple" | "youtube" | "instagram" | "tiktok", string>>;
  displayName?: string | null;
  handle?: string | null;
};

export function resolveAuthenticatedIdentity(
  left: AuthenticatedAccountInput,
  right: AuthenticatedAccountInput,
): IdentityResolutionSummary {
  const signals: IdentitySignal[] = [];

  const leftTax = left.taxId ? normalizeAndValidateBrTaxId(left.taxId) : null;
  const rightTax = right.taxId ? normalizeAndValidateBrTaxId(right.taxId) : null;
  if (leftTax && rightTax && leftTax.normalized === rightTax.normalized) {
    signals.push({
      code: "tax_id_exact",
      weight: 100,
      label: `${leftTax.type.toUpperCase()} validado idêntico`,
      evidence: `Documento ${leftTax.type.toUpperCase()} validado matematicamente coincide entre os cadastros.`,
    });
  }

  if (left.oauthIds && right.oauthIds) {
    for (const provider of ["google", "apple", "youtube", "instagram", "tiktok"] as const) {
      const a = left.oauthIds[provider]?.trim();
      const b = right.oauthIds[provider]?.trim();
      if (a && b && a === b) {
        signals.push({
          code: "oauth_account_exact",
          weight: 100,
          label: `ID OAuth 2.0 idêntico (${provider})`,
          evidence: `Identificador oficial retornado pelo provedor OAuth (${provider}) é idêntico.`,
        });
        break;
      }
    }
  }

  const leftEmail = left.email ? normalizeEmail(left.email) : null;
  const rightEmail = right.email ? normalizeEmail(right.email) : null;
  if (leftEmail && rightEmail && leftEmail === rightEmail) {
    signals.push({
      code: "email_exact",
      weight: 95,
      label: "E-mail normalizado idêntico",
      evidence: "Mesmo endereço de e-mail após normalização canônica.",
    });
  }

  const leftPhone = left.phone ? normalizeBrPhone(left.phone) : null;
  const rightPhone = right.phone ? normalizeBrPhone(right.phone) : null;
  if (leftPhone && rightPhone && leftPhone === rightPhone) {
    signals.push({
      code: "phone_exact",
      weight: 95,
      label: "Telefone normalizado idêntico",
      evidence: "Mesmo número telefônico padronizado (+55).",
    });
  }

  if (signals.length > 0) {
    const score = Math.min(100, signals.reduce((sum, s) => sum + s.weight, 0));
    return {
      confidenceScore: score,
      decision: "verified_exact",
      ownershipVerified: true,
      signals,
      guardrailNote:
        "Unificação autenticada por identificador forte oficial (KYC/OAuth). Respeitar transparência e finalidade sob a LGPD.",
    };
  }

  // Fallback probabilistic signals if no strong identifier matched
  const nameA = left.displayName ? normalizePersonName(left.displayName) : "";
  const nameB = right.displayName ? normalizePersonName(right.displayName) : "";
  const nameSim = nameA && nameB ? jaroWinklerSimilarity(nameA, nameB) : 0;
  if (nameSim >= 0.93) {
    signals.push({
      code: "name_high_similarity",
      weight: 30,
      label: "Nome muito similar (Jaro-Winkler)",
      evidence: `Similaridade de ${Math.round(nameSim * 100)}% entre os nomes informados.`,
    });
  } else if (nameSim >= 0.86) {
    signals.push({
      code: "name_medium_similarity",
      weight: 15,
      label: "Nome moderadamente similar (Jaro-Winkler)",
      evidence: `Similaridade de ${Math.round(nameSim * 100)}% entre os nomes informados.`,
    });
  }

  let hasHandleSignal = false;
  if (left.handle && right.handle) {
    const sim = handlesHaveStrongSimilarity(left.handle, right.handle);
    if (sim.score === 1) {
      hasHandleSignal = true;
      signals.push({
        code: "handle_exact_cross_platform",
        weight: 60,
        label: "@handle idêntico",
        evidence: "Mesmo identificador público de usuário após normalização.",
      });
    } else if (sim.similar) {
      hasHandleSignal = true;
      signals.push({
        code: "handle_similar",
        weight: 35,
        label: "@handle com alta similaridade",
        evidence: `Similaridade de ${Math.round(sim.score * 100)}% entre os handles.`,
      });
    }
  }

  const rawScore = Math.min(100, signals.reduce((sum, s) => sum + s.weight, 0));
  if (!hasHandleSignal) {
    if (signals.length > 0) {
      signals.push({
        code: "homonym_guard",
        weight: 0,
        label: "Trava anti-homônimo ativa",
        evidence: "Apenas nome parecido sem identificador forte ou @handle compatível; contas mantidas separadas.",
      });
    }
    return {
      confidenceScore: Math.min(40, rawScore),
      decision: "keep_separate",
      ownershipVerified: false,
      signals,
      guardrailNote:
        "Sem identificador forte (CPF/CNPJ, OAuth, e-mail ou telefone). Manter separado ou solicitar confirmação ao usuário.",
    };
  }

  const decision: IdentityDecision = rawScore >= 55 ? "suggest_review" : "keep_separate";
  return {
    confidenceScore: rawScore,
    decision,
    ownershipVerified: false,
    signals,
    guardrailNote:
      decision === "suggest_review"
        ? "Vínculo provável detectado por sinais médios; exigir confirmação por e-mail/SMS ou login OAuth antes de unificar."
        : "Evidência insuficiente para vincular contas com segurança.",
  };
}

// ---------------------------------------------------------------------------
// 4. Public Multi-Platform Catalog Identity Resolution
// ---------------------------------------------------------------------------

export function evaluateCuratedGroupIdentity(records: PublicCreator[]): IdentityResolutionSummary {
  if (records.length <= 1) {
    const only = records[0];
    return {
      confidenceScore: 100,
      decision: "auto_link",
      ownershipVerified: false,
      signals: [
        {
          code: "curated_anchor_exact",
          weight: 100,
          label: "Perfil único catalogado",
          evidence: `Fonte pública verificada em ${only?.checkedAt ?? "catálogo"} (${only?.profiles[0]?.platform ?? "rede pública"}).`,
        },
      ],
      guardrailNote:
        "Perfil público catalogado manualmente; titularidade jurídica e repasses exigem OAuth 2.0 e KYC no onboarding da YouShop.",
    };
  }

  const signals: IdentitySignal[] = [];
  const urlsByPlatform = new Map<PublicCreatorPlatform, Set<string>>();
  for (const record of records) {
    for (const profile of record.profiles) {
      const set = urlsByPlatform.get(profile.platform) ?? new Set<string>();
      set.add(normalizeProfileUrl(profile.url));
      urlsByPlatform.set(profile.platform, set);
    }
  }

  const hasPlatformConflict = [...urlsByPlatform.values()].some((urls) => urls.size > 1);
  if (hasPlatformConflict) {
    return {
      confidenceScore: 0,
      decision: "keep_separate",
      ownershipVerified: false,
      signals: [
        {
          code: "platform_conflict",
          weight: 0,
          label: "Conflito na mesma plataforma",
          evidence: "Dois registros apontam para URLs distintas na mesma rede social; fusão bloqueada.",
        },
      ],
      guardrailNote: "Fusão bloqueada por conflito de contas distintas na mesma plataforma.",
    };
  }

  const anchorUrls = records
    .map((r) => (r.instagramProfile?.url ? normalizeProfileUrl(r.instagramProfile.url) : ""))
    .filter(Boolean);
  const anchors = new Set(anchorUrls);
  const hasVerifiedAnchor = anchorUrls.length === records.length && anchors.size === 1;
  if (hasVerifiedAnchor) {
    signals.push({
      code: "curated_anchor_exact",
      weight: 85,
      label: "Âncora pública verificada no catálogo",
      evidence: `Todos os ${records.length} perfis compartilham a mesma referência oficial de Instagram sem conflito.`,
    });
  }

  const handles = records.flatMap((r) => r.profiles.map((p) => p.handle));
  const uniqueNormalizedHandles = new Set(handles.map(normalizeSocialHandle).filter(Boolean));
  if (uniqueNormalizedHandles.size === 1 && handles.length > 1) {
    signals.push({
      code: "handle_exact_cross_platform",
      weight: 60,
      label: "@handle idêntico entre plataformas",
      evidence: `Mesmo identificador (${handles[0]}) presente em ${urlsByPlatform.size} plataformas.`,
    });
  } else if (handles.length >= 2) {
    let bestSim = 0;
    let bestPair: [string, string] = [handles[0], handles[1]];
    for (let i = 0; i < handles.length; i++) {
      for (let j = i + 1; j < handles.length; j++) {
        const sim = handlesHaveStrongSimilarity(handles[i], handles[j]);
        if (sim.similar && sim.score > bestSim) {
          bestSim = sim.score;
          bestPair = [handles[i], handles[j]];
        }
      }
    }
    if (bestSim > 0) {
      signals.push({
        code: "handle_similar",
        weight: 35,
        label: "Variação compatível de @handle (Jaro-Winkler)",
        evidence: `${bestPair[0]} ↔ ${bestPair[1]} (similaridade ${Math.round(bestSim * 100)}%).`,
      });
    }
  }

  const names = records.map((r) => normalizePersonName(r.name));
  const minNameSim = names.reduce((min, name) => Math.min(min, jaroWinklerSimilarity(names[0], name)), 1);
  if (minNameSim >= 0.93) {
    signals.push({
      code: "name_high_similarity",
      weight: 30,
      label: "Nome de exibição consistente",
      evidence: `Nome "${records[0].name}" consistente entre os perfis (${Math.round(minNameSim * 100)}%).`,
    });
  }

  const categories = new Set(records.map((r) => r.category.toLowerCase()));
  if (categories.size === 1) {
    signals.push({
      code: "category_aligned",
      weight: 10,
      label: "Categoria pública coerente",
      evidence: `Categoria "${records[0].category}" compatível entre as redes.`,
    });
  }

  const rawConfidence = Math.min(100, signals.reduce((sum, s) => sum + s.weight, 0));
  // Without an explicit anchor shared across all records, cap at 75 (suggest_review)
  // so homonyms sharing name + @handle across networks never auto-merge silently.
  const confidenceScore = hasVerifiedAnchor ? rawConfidence : Math.min(75, rawConfidence);
  const decision: IdentityDecision =
    hasVerifiedAnchor && confidenceScore >= 80
      ? "auto_link"
      : confidenceScore >= 55
        ? "suggest_review"
        : "keep_separate";

  return {
    confidenceScore,
    decision,
    ownershipVerified: false,
    signals,
    guardrailNote:
      "Perfis públicos correlacionados por sinais auditáveis. A titularidade definitiva exige OAuth 2.0 e validação cadastral na YouShop.",
  };
}

// ---------------------------------------------------------------------------
// 5. Live YouTube Channel <-> YouShop Catalog Identity Matching
// ---------------------------------------------------------------------------

export type LiveYouTubeChannelCandidate = {
  externalId?: string;
  handle: string | null;
  title: string;
  description: string;
  profileUrl?: string;
};

export function scoreYouTubeChannelAgainstCreator(
  yt: LiveYouTubeChannelCandidate,
  creator: Creator,
): IdentityResolutionSummary {
  const signals: IdentitySignal[] = [];
  const ytNormHandle = yt.handle ? normalizeSocialHandle(yt.handle) : "";
  const ytNormTitle = normalizePersonName(yt.title);
  const creatorNormName = normalizePersonName(creator.name);

  // 1. Same-platform conflict or exact match check on YouTube
  const catalogYouTube = creator.profiles.find((p) => p.platform === "youtube");
  if (catalogYouTube && ytNormHandle) {
    const catalogYtNorm = normalizeSocialHandle(catalogYouTube.handle);
    if (catalogYtNorm && catalogYtNorm === ytNormHandle) {
      signals.push({
        code: "same_platform_exact",
        weight: 85,
        label: "Canal oficial do YouTube idêntico ao diretório",
        evidence: `Handle ${catalogYouTube.handle} coincide exatamente com o registro do YouTube no catálogo.`,
      });
    } else if (catalogYtNorm && catalogYtNorm !== ytNormHandle) {
      return {
        confidenceScore: 0,
        decision: "keep_separate",
        ownershipVerified: false,
        signals: [
          {
            code: "platform_conflict",
            weight: 0,
            label: "Conflito de canal no YouTube",
            evidence: `O diretório registra ${catalogYouTube.handle} no YouTube, diferente de ${yt.handle}.`,
          },
        ],
        guardrailNote:
          "Mantido separado: o creator no diretório já possui outro canal do YouTube registrado.",
      };
    }
  }

  // 2. Declared cross-links inside the YouTube channel description (official API data)
  const declaredLinks = extractDeclaredSocialLinks(yt.description);
  let hasCrossLink = false;
  for (const link of declaredLinks) {
    const matchedProfile = creator.profiles.find(
      (p) => p.platform === link.platform && normalizeSocialHandle(p.handle) === link.normalizedHandle,
    );
    if (matchedProfile) {
      hasCrossLink = true;
      signals.push({
        code: "declared_cross_link",
        weight: 85,
        label: "Cross-link oficial declarado na descrição do YouTube",
        evidence: `A descrição do canal referencia ${matchedProfile.handle} (${matchedProfile.platform}), idêntico ao diretório YouShop.`,
      });
      break;
    }
  }

  // 3. Cross-platform handle comparison (YouTube handle vs Instagram / TikTok handles in catalog)
  let hasExactCrossPlatformHandle = false;
  let hasSimilarHandle = false;
  if (ytNormHandle) {
    const nonYouTubeProfiles = creator.profiles.filter((p) => p.platform !== "youtube");
    const exactMatch = nonYouTubeProfiles.find(
      (p) => normalizeSocialHandle(p.handle) === ytNormHandle,
    );
    if (exactMatch) {
      hasExactCrossPlatformHandle = true;
      signals.push({
        code: "handle_exact_cross_platform",
        weight: 60,
        label: `@handle idêntico em ${exactMatch.platform === "instagram" ? "Instagram" : "TikTok"}`,
        evidence: `${yt.handle} no YouTube coincide exatamente com ${exactMatch.handle} no catálogo.`,
      });
    } else {
      let bestSim = 0;
      let bestProfileHandle = "";
      let bestPlatform = "";
      let bestViaPrefix = false;
      for (const profile of nonYouTubeProfiles) {
        const sim = handlesHaveStrongSimilarity(ytNormHandle, profile.handle);
        if (sim.similar && sim.score > bestSim) {
          bestSim = sim.score;
          bestProfileHandle = profile.handle;
          bestPlatform = profile.platform === "instagram" ? "Instagram" : "TikTok";
          bestViaPrefix = sim.viaPrefix;
        }
      }
      if (bestSim > 0) {
        hasSimilarHandle = true;
        signals.push({
          code: "handle_similar",
          weight: 35,
          label: "@handle com alta similaridade entre redes (Jaro-Winkler)",
          evidence: bestViaPrefix
            ? `${yt.handle} (YouTube) compartilha raiz canônica com ${bestProfileHandle} (${bestPlatform}, ${Math.round(bestSim * 100)}%).`
            : `${yt.handle} (YouTube) ↔ ${bestProfileHandle} (${bestPlatform}, similaridade ${Math.round(bestSim * 100)}%).`,
        });
      }
    }
  }

  // 4. Display name similarity (Jaro-Winkler)
  const nameSim = ytNormTitle && creatorNormName ? jaroWinklerSimilarity(ytNormTitle, creatorNormName) : 0;
  let hasNameMatch = false;
  if (nameSim >= 0.93) {
    hasNameMatch = true;
    signals.push({
      code: "name_high_similarity",
      weight: 30,
      label: "Nome do canal muito similar ao diretório (Jaro-Winkler)",
      evidence: `"${yt.title}" ↔ "${creator.name}" (similaridade ${Math.round(nameSim * 100)}%).`,
    });
  } else if (nameSim >= 0.86) {
    hasNameMatch = true;
    signals.push({
      code: "name_medium_similarity",
      weight: 15,
      label: "Nome do canal moderadamente similar (Jaro-Winkler)",
      evidence: `"${yt.title}" ↔ "${creator.name}" (similaridade ${Math.round(nameSim * 100)}%).`,
    });
  }

  const hasSamePlatformExact = signals.some((s) => s.code === "same_platform_exact");
  const hasStrongSignal = hasSamePlatformExact || hasCrossLink;
  const hasHandleSignal = hasExactCrossPlatformHandle || hasSimilarHandle;
  const rawScore = Math.min(100, signals.reduce((sum, s) => sum + s.weight, 0));

  // 5. Anti-homonym / fan-club guardrail: name alone NEVER links accounts
  if (!hasStrongSignal && !hasHandleSignal) {
    if (hasNameMatch) {
      signals.push({
        code: "homonym_guard",
        weight: 0,
        label: "Trava anti-homônimo / fã-clube",
        evidence:
          "Apenas o nome é parecido, sem @handle compatível nem cross-link declarado na descrição. Mantido separado para evitar homônimos ou canais de cortes.",
      });
    }
    return {
      confidenceScore: Math.min(40, rawScore),
      decision: "keep_separate",
      ownershipVerified: false,
      signals,
      guardrailNote:
        "Mantido separado: nome parecido isoladamente não comprova identidade multi-rede.",
    };
  }

  // Only promote to auto_link when backed by a verified cross-link or exact same-platform entry.
  // Coincidence of @handle + display name across different platforms without a cross-link is capped
  // at 75 pts (suggest_review) to prevent false positives when distinct creators use the same handle.
  const effectiveScore = hasStrongSignal ? rawScore : Math.min(75, rawScore);

  let decision: IdentityDecision = "keep_separate";
  if (hasStrongSignal && effectiveScore >= 80) {
    decision = "auto_link";
  } else if (effectiveScore >= 55) {
    decision = "suggest_review";
  }

  return {
    confidenceScore: effectiveScore,
    decision,
    ownershipVerified: false,
    signals,
    guardrailNote:
      decision === "auto_link"
        ? "Vínculo de alta confiança por sinais públicos auditáveis; confirmar titularidade via OAuth 2.0 no onboarding da YouShop."
        : decision === "suggest_review"
          ? "Possível correspondência multi-rede (confiança intermediária); recomenda-se revisão humana antes de associar o perfil."
          : "Sinais insuficientes para sugerir vínculo com o catálogo.",
  };
}

export function resolveCatalogMatchForYouTubeChannel(
  yt: LiveYouTubeChannelCandidate,
  catalog: Creator[],
): CatalogIdentityMatch | null {
  let bestMatch: CatalogIdentityMatch | null = null;

  for (const creator of catalog) {
    const result = scoreYouTubeChannelAgainstCreator(yt, creator);
    if (result.decision !== "auto_link" && result.decision !== "suggest_review") continue;

    if (!bestMatch || result.confidenceScore > bestMatch.confidenceScore) {
      bestMatch = {
        catalogSlug: creator.slug,
        catalogName: creator.name,
        category: creator.category,
        matchedPlatforms: [...new Set(creator.profiles.map((p) => p.platform))],
        confidenceScore: result.confidenceScore,
        decision: result.decision,
        ownershipVerified: false,
        signals: result.signals,
        guardrailNote: result.guardrailNote,
      };
    }
  }

  return bestMatch;
}
