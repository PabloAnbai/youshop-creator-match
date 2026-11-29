// GET /api/oauth/[platform]/start
// Server-only OAuth 2.0 authorization initiator for Instagram Graph API and TikTok Display API.
// Fails closed with 503 when official credentials are not configured (status: requires_creator_oauth).
import { jsonResponse } from "@/lib/api-utils";
import {
  getOAuthProvider,
  OAuthConfigurationError,
  oauthStateStore,
} from "@/lib/etl/providers/oauth-providers";

export async function GET(
  request: Request,
  context: { params: Promise<{ platform: string }> },
) {
  const { platform } = await context.params;
  const provider = getOAuthProvider(platform);
  if (!provider) {
    return jsonResponse(
      {
        ok: false,
        error: "unsupported_platform",
        message: "Plataforma OAuth não suportada. Use instagram ou tiktok.",
      },
      400,
    );
  }

  if (!provider.isConfigured()) {
    return jsonResponse(
      {
        ok: false,
        error: "oauth_not_configured",
        status: "requires_creator_oauth",
        platform: provider.config.platform,
        apiName: provider.config.apiName,
        requiredEnvVars: provider.config.requiredEnvVars,
        message: `${provider.config.apiName} exige credenciais OAuth 2.0 oficiais configuradas no servidor e consentimento individual do creator.`,
      },
      503,
    );
  }

  try {
    const url = new URL(request.url);
    const creatorRef = url.searchParams.get("creator")?.trim() || null;
    const stateRecord = oauthStateStore.issue(provider.config.platform, creatorRef);
    const authorizationUrl = provider.buildAuthorizationUrl({ state: stateRecord.state });

    return jsonResponse(
      {
        ok: true,
        platform: provider.config.platform,
        apiName: provider.config.apiName,
        authorizationUrl,
        expiresAtIso: new Date(stateRecord.expiresAtMs).toISOString(),
      },
      200,
    );
  } catch (error) {
    if (error instanceof OAuthConfigurationError) {
      return jsonResponse(
        {
          ok: false,
          error: "oauth_not_configured",
          status: "requires_creator_oauth",
          message: error.message,
        },
        503,
      );
    }
    return jsonResponse(
      {
        ok: false,
        error: "internal_error",
        message: "Não foi possível preparar o fluxo OAuth 2.0 agora.",
      },
      500,
    );
  }
}
