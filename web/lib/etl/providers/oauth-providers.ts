// OAuth 2.0 + Refresh Token server-only contracts for official social APIs.
// YouTube Data API v3 runs today via server-only API key for public channel data;
// Instagram Graph API and TikTok Display API explicitly require per-creator OAuth 2.0 consent.
import type { Platform, PlatformConnectionState } from "../schemas";

export type OAuthTokenRecord = {
  platform: Exclude<Platform, "youtube">;
  creatorExternalId: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAtIso: string;
  grantedScopes: string[];
};

/**
 * Server-side token persistence interface for production multi-creator deployments.
 * Tokens must be stored encrypted at rest and never serialized to browser payloads.
 */
export interface TokenStore {
  getToken(platform: Exclude<Platform, "youtube">, creatorExternalId: string): Promise<OAuthTokenRecord | null>;
  saveToken(record: OAuthTokenRecord): Promise<void>;
  revokeToken(platform: Exclude<Platform, "youtube">, creatorExternalId: string): Promise<void>;
}

export type OAuthConnectorConfig = {
  platform: Exclude<Platform, "youtube">;
  apiName: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  requiredEnvVars: readonly string[];
  recommendedScopes: readonly string[];
  supportsRefreshToken: boolean;
};

export interface OAuthProviderContract {
  readonly config: OAuthConnectorConfig;
  getConnectionState(): PlatformConnectionState;
  buildAuthorizationUrl(params: { state: string; redirectUri: string }): string;
  refreshAccessToken(record: OAuthTokenRecord): Promise<OAuthTokenRecord>;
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

function createStubOAuthProvider(
  config: OAuthConnectorConfig,
  capabilities: string[],
  limitations: string[],
): OAuthProviderContract {
  return {
    config,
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
      if (!clientId) {
        throw new Error(
          `${config.apiName} requires ${config.requiredEnvVars.join(", ")} configured on the server.`,
        );
      }
      const url = new URL(config.authorizationEndpoint);
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", config.recommendedScopes.join(","));
      url.searchParams.set("state", state);
      return url.toString();
    },
    async refreshAccessToken(): Promise<OAuthTokenRecord> {
      throw new Error(
        `${config.apiName} token refresh is disabled until app approval and OAuth credentials (${config.requiredEnvVars.join(", ")}) are configured.`,
      );
    },
  };
}

export const instagramGraphProvider = createStubOAuthProvider(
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

export const tiktokDisplayProvider = createStubOAuthProvider(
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

export const PLATFORM_CAPABILITIES: readonly PlatformConnectionState[] = [
  YOUTUBE_PUBLIC_CONNECTION,
  instagramGraphProvider.getConnectionState(),
  tiktokDisplayProvider.getConnectionState(),
];
