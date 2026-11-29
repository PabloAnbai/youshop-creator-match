// OAuth 2.0 + Refresh Token server-only contracts for official social APIs.
// YouTube Data API v3 runs today via server-only API key for public channel data;
// Instagram Graph API and TikTok Display API explicitly require per-creator OAuth 2.0 consent.
import crypto from "node:crypto";
import type { Platform, PlatformConnectionState } from "../schemas";

export type OAuthPlatform = Exclude<Platform, "youtube">;

export type OAuthTokenRecord = {
  platform: OAuthPlatform;
  creatorExternalId: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAtIso: string;
  grantedScopes: string[];
};

export type OAuthStateRecord = {
  state: string;
  platform: OAuthPlatform;
  creatorRef: string | null;
  expiresAtMs: number;
};

/**
 * Server-side token persistence interface for production multi-creator deployments.
 * Tokens must be stored encrypted at rest and never serialized to browser payloads.
 */
export interface TokenStore {
  getToken(platform: OAuthPlatform, creatorExternalId: string): Promise<OAuthTokenRecord | null>;
  saveToken(record: OAuthTokenRecord): Promise<void>;
  revokeToken(platform: OAuthPlatform, creatorExternalId: string): Promise<void>;
}

export class InMemoryTokenStore implements TokenStore {
  private readonly records = new Map<string, OAuthTokenRecord>();

  private key(platform: OAuthPlatform, creatorExternalId: string): string {
    return `${platform}:${creatorExternalId}`;
  }

  async getToken(platform: OAuthPlatform, creatorExternalId: string): Promise<OAuthTokenRecord | null> {
    return this.records.get(this.key(platform, creatorExternalId)) ?? null;
  }

  async saveToken(record: OAuthTokenRecord): Promise<void> {
    this.records.set(this.key(record.platform, record.creatorExternalId), record);
  }

  async revokeToken(platform: OAuthPlatform, creatorExternalId: string): Promise<void> {
    this.records.delete(this.key(platform, creatorExternalId));
  }
}

export class InMemoryOAuthStateStore {
  private readonly entries = new Map<string, OAuthStateRecord>();

  constructor(private readonly ttlMs = 10 * 60 * 1_000) {}

  issue(platform: OAuthPlatform, creatorRef: string | null = null, now = Date.now()): OAuthStateRecord {
    this.prune(now);
    const state = crypto.randomBytes(24).toString("base64url");
    const record: OAuthStateRecord = {
      state,
      platform,
      creatorRef,
      expiresAtMs: now + this.ttlMs,
    };
    this.entries.set(state, record);
    return record;
  }

  consume(platform: OAuthPlatform, state: string, now = Date.now()): OAuthStateRecord | null {
    this.prune(now);
    const existing = this.entries.get(state);
    if (!existing) return null;
    this.entries.delete(state);
    if (existing.platform !== platform || existing.expiresAtMs <= now) {
      return null;
    }
    return existing;
  }

  private prune(now: number): void {
    for (const [key, entry] of this.entries) {
      if (entry.expiresAtMs <= now) this.entries.delete(key);
    }
  }
}

export class OAuthConfigurationError extends Error {
  constructor(
    readonly apiName: string,
    readonly missingEnvVars: readonly string[],
  ) {
    super(
      `${apiName} requires ${missingEnvVars.join(", ")} configured on the server (status: requires_creator_oauth).`,
    );
    this.name = "OAuthConfigurationError";
  }
}

export class OAuthProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "OAuthProviderError";
  }
}

export type OAuthConnectorConfig = {
  platform: OAuthPlatform;
  apiName: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  requiredEnvVars: readonly [string, string, string];
  recommendedScopes: readonly string[];
  supportsRefreshToken: boolean;
};

export interface OAuthProviderContract {
  readonly config: OAuthConnectorConfig;
  isConfigured(): boolean;
  getMissingEnvVars(): string[];
  getConnectionState(): PlatformConnectionState;
  buildAuthorizationUrl(params: { state: string; redirectUri?: string }): string;
  exchangeAuthorizationCode(params: {
    code: string;
    redirectUri?: string;
    tokenStore?: TokenStore;
  }): Promise<OAuthTokenRecord>;
  refreshAccessToken(
    record: OAuthTokenRecord,
    tokenStore?: TokenStore,
  ): Promise<OAuthTokenRecord>;
}

export const YOUTUBE_PUBLIC_CONNECTION: PlatformConnectionState = {
  platform: "youtube",
  apiName: "YouTube Data API v3",
  status: "active_public_api",
  authMethod: "API Key server-only (dados públicos)",
  scopes: ["public.channels.read", "public.videos.read", "public.commentThreads.read"],
  availableCapabilities: [
    "Busca de canais por nome, @handle, URL ou Channel ID",
    "Contagens públicas observadas (inscritos se públicos, views, likes e comentários)",
    "Amostra paginada de até 20 vídeos recentes e até 80 comentários anonimizados",
    "Miniaturas públicas para análise visual multimodal",
  ],
  limitations: [
    "Não expõe métricas privadas do YouTube Analytics (CTR, retenção, vendas ou histórico diário de views).",
  ],
};

export const INSTAGRAM_GRAPH_CONFIG: OAuthConnectorConfig = {
  platform: "instagram",
  apiName: "Instagram Graph API",
  authorizationEndpoint: "https://www.facebook.com/v21.0/dialog/oauth",
  tokenEndpoint: "https://graph.facebook.com/v21.0/oauth/access_token",
  requiredEnvVars: ["META_APP_ID", "META_APP_SECRET", "META_REDIRECT_URI"],
  recommendedScopes: ["instagram_basic", "instagram_manage_insights", "pages_show_list"],
  supportsRefreshToken: true,
};

export const TIKTOK_DISPLAY_CONFIG: OAuthConnectorConfig = {
  platform: "tiktok",
  apiName: "TikTok Display API",
  authorizationEndpoint: "https://www.tiktok.com/v2/auth/authorize/",
  tokenEndpoint: "https://open.tiktokapis.com/v2/oauth/token/",
  requiredEnvVars: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "TIKTOK_REDIRECT_URI"],
  recommendedScopes: ["user.info.basic", "user.info.stats", "video.list"],
  supportsRefreshToken: true,
};

function resolveOAuthCredentials(config: OAuthConnectorConfig): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} {
  const [idVar, secretVar, redirectVar] = config.requiredEnvVars;
  const missing: string[] = [];
  const clientId = process.env[idVar]?.trim() ?? "";
  const clientSecret = process.env[secretVar]?.trim() ?? "";
  const redirectUri = process.env[redirectVar]?.trim() ?? "";
  if (!clientId) missing.push(idVar);
  if (!clientSecret) missing.push(secretVar);
  if (!redirectUri) missing.push(redirectVar);
  if (missing.length > 0) {
    throw new OAuthConfigurationError(config.apiName, missing);
  }
  return { clientId, clientSecret, redirectUri };
}

function createOAuthProvider(
  config: OAuthConnectorConfig,
  capabilities: string[],
  limitations: string[],
): OAuthProviderContract {
  function getMissingEnvVars(): string[] {
    return config.requiredEnvVars.filter((envVar) => !process.env[envVar]?.trim());
  }

  return {
    config,
    isConfigured(): boolean {
      return getMissingEnvVars().length === 0;
    },
    getMissingEnvVars,
    getConnectionState(): PlatformConnectionState {
      return {
        platform: config.platform,
        apiName: config.apiName,
        status: "requires_creator_oauth",
        authMethod: "OAuth 2.0 (Authorization Code + Refresh Token por creator)",
        scopes: [...config.recommendedScopes],
        availableCapabilities: capabilities,
        limitations,
      };
    },
    buildAuthorizationUrl({ state, redirectUri }) {
      const clientId = process.env[config.requiredEnvVars[0]]?.trim();
      const effectiveRedirect = redirectUri?.trim() || process.env[config.requiredEnvVars[2]]?.trim();
      if (!clientId || !effectiveRedirect) {
        throw new OAuthConfigurationError(config.apiName, getMissingEnvVars());
      }
      const url = new URL(config.authorizationEndpoint);
      if (config.platform === "tiktok") {
        url.searchParams.set("client_key", clientId);
      } else {
        url.searchParams.set("client_id", clientId);
      }
      url.searchParams.set("redirect_uri", effectiveRedirect);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", config.recommendedScopes.join(","));
      url.searchParams.set("state", state);
      return url.toString();
    },
    async exchangeAuthorizationCode({ code, redirectUri, tokenStore }): Promise<OAuthTokenRecord> {
      const creds = resolveOAuthCredentials(config);
      const body = new URLSearchParams();
      if (config.platform === "tiktok") {
        body.set("client_key", creds.clientId);
      } else {
        body.set("client_id", creds.clientId);
      }
      body.set("client_secret", creds.clientSecret);
      body.set("code", code);
      body.set("grant_type", "authorization_code");
      body.set("redirect_uri", redirectUri?.trim() || creds.redirectUri);

      const response = await fetch(config.tokenEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: body.toString(),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });

      const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!response.ok || !payload || typeof payload.access_token !== "string") {
        throw new OAuthProviderError(
          `${config.apiName} rejected the authorization code exchange.`,
          response.ok ? 502 : response.status,
        );
      }

      const expiresInSeconds =
        typeof payload.expires_in === "number" && Number.isFinite(payload.expires_in)
          ? payload.expires_in
          : 3_600;
      const creatorExternalId =
        typeof payload.open_id === "string"
          ? payload.open_id
          : typeof payload.user_id === "string"
            ? payload.user_id
            : "pending_profile_lookup";
      const grantedScopes =
        typeof payload.scope === "string"
          ? payload.scope.split(/[,\s]+/).filter(Boolean)
          : [...config.recommendedScopes];

      const record: OAuthTokenRecord = {
        platform: config.platform,
        creatorExternalId,
        accessToken: payload.access_token,
        refreshToken: typeof payload.refresh_token === "string" ? payload.refresh_token : null,
        expiresAtIso: new Date(Date.now() + expiresInSeconds * 1_000).toISOString(),
        grantedScopes,
      };
      if (tokenStore) {
        await tokenStore.saveToken(record);
      }
      return record;
    },
    async refreshAccessToken(
      record: OAuthTokenRecord,
      tokenStore?: TokenStore,
    ): Promise<OAuthTokenRecord> {
      const creds = resolveOAuthCredentials(config);
      if (!record.refreshToken) {
        throw new OAuthProviderError(`${config.apiName} record has no refresh token.`, 400);
      }
      const body = new URLSearchParams();
      if (config.platform === "tiktok") {
        body.set("client_key", creds.clientId);
      } else {
        body.set("client_id", creds.clientId);
      }
      body.set("client_secret", creds.clientSecret);
      body.set("grant_type", "refresh_token");
      body.set("refresh_token", record.refreshToken);

      const response = await fetch(config.tokenEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: body.toString(),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });

      const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!response.ok || !payload || typeof payload.access_token !== "string") {
        throw new OAuthProviderError(
          `${config.apiName} failed to refresh the access token.`,
          response.ok ? 502 : response.status,
        );
      }

      const expiresInSeconds =
        typeof payload.expires_in === "number" && Number.isFinite(payload.expires_in)
          ? payload.expires_in
          : 3_600;
      const updated: OAuthTokenRecord = {
        ...record,
        accessToken: payload.access_token,
        refreshToken:
          typeof payload.refresh_token === "string" ? payload.refresh_token : record.refreshToken,
        expiresAtIso: new Date(Date.now() + expiresInSeconds * 1_000).toISOString(),
      };
      if (tokenStore) {
        await tokenStore.saveToken(updated);
      }
      return updated;
    },
  };
}

export const instagramGraphProvider = createOAuthProvider(
  INSTAGRAM_GRAPH_CONFIG,
  [
    "Perfil profissional conectado e mídias recentes mediante autorização do creator",
    "Insights oficiais de alcance e interações após aprovação de escopos na Meta",
  ],
  [
    "Exige conta profissional (Business/Creator), OAuth 2.0 individual e revisão de app da Meta.",
    "Sem scraping: métricas permanecem indisponíveis até o creator autorizar.",
  ],
);

export const tiktokDisplayProvider = createOAuthProvider(
  TIKTOK_DISPLAY_CONFIG,
  [
    "Perfil básico e lista de vídeos públicos do creator autenticado via OAuth 2.0",
    "Renovação automática via Refresh Token para tokens de curta duração",
  ],
  [
    "Exige autorização individual do creator e aprovação de app no TikTok for Developers.",
    "A TikTok Display API não fornece corpus de comentários públicos para análise semântica.",
  ],
);

export const oauthStateStore = new InMemoryOAuthStateStore();
export const oauthTokenStore = new InMemoryTokenStore();

export function getOAuthProvider(platform: string): OAuthProviderContract | null {
  if (platform === "instagram") return instagramGraphProvider;
  if (platform === "tiktok") return tiktokDisplayProvider;
  return null;
}

export const PLATFORM_CAPABILITIES: readonly PlatformConnectionState[] = [
  YOUTUBE_PUBLIC_CONNECTION,
  instagramGraphProvider.getConnectionState(),
  tiktokDisplayProvider.getConnectionState(),
];
