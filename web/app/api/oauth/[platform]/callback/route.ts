// GET /api/oauth/[platform]/callback
// Server-only OAuth 2.0 callback handler validating single-use state and storing tokens server-side.
// Never returns accessToken or refreshToken to the browser.
import { jsonResponse } from "@/lib/api-utils";
import {
  getOAuthProvider,
  OAuthConfigurationError,
  OAuthProviderError,
  oauthStateStore,
  oauthTokenStore,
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

  const url = new URL(request.url);
  const code = url.searchParams.get("code")?.trim() ?? "";
  const state = url.searchParams.get("state")?.trim() ?? "";
  if (!code || !state) {
    return jsonResponse(
      {
        ok: false,
        error: "bad_request",
        message: "Parâmetros obrigatórios 'code' e 'state' ausentes no callback OAuth 2.0.",
      },
      400,
    );
  }

  const stateRecord = oauthStateStore.consume(provider.config.platform, state);
  if (!stateRecord) {
    return jsonResponse(
      {
        ok: false,
        error: "invalid_state",
        message: "Estado OAuth inválido, expirado ou já utilizado.",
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
        message: `${provider.config.apiName} exige credenciais OAuth 2.0 oficiais configuradas no servidor.`,
      },
      503,
    );
  }

  try {
    const tokenRecord = await provider.exchangeAuthorizationCode({
      code,
      tokenStore: oauthTokenStore,
    });
    return jsonResponse(
      {
        ok: true,
        platform: tokenRecord.platform,
        creatorExternalId: tokenRecord.creatorExternalId,
        grantedScopes: tokenRecord.grantedScopes,
        expiresAtIso: tokenRecord.expiresAtIso,
        storedServerSide: true,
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
    if (error instanceof OAuthProviderError) {
      return jsonResponse(
        {
          ok: false,
          error: "provider_error",
          message: "O provedor OAuth recusou a troca do código de autorização.",
        },
        error.status >= 400 && error.status < 600 ? error.status : 502,
      );
    }
    return jsonResponse(
      {
        ok: false,
        error: "internal_error",
        message: "Erro inesperado ao concluir a autenticação OAuth 2.0.",
      },
      500,
    );
  }
}
