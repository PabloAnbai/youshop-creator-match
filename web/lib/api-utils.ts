// Shared server-only HTTP utilities for API route handlers.

export type ReadJsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; status: 400 | 413; error: "bad_request"; message: string };

export function jsonResponse(body: unknown, status: number, headers?: HeadersInit): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json(body, {
    status,
    headers: responseHeaders,
  });
}

export function clientKey(request: Request): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function readJsonBody(
  request: Request,
  maxBytes = 4_096,
): Promise<ReadJsonBodyResult> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: "bad_request",
      message: "A solicitação excede o limite permitido.",
    };
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return {
      ok: false,
      status: 400,
      error: "bad_request",
      message: "Não foi possível ler o corpo da solicitação.",
    };
  }

  if (new TextEncoder().encode(rawBody).byteLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: "bad_request",
      message: "A solicitação excede o limite permitido.",
    };
  }

  try {
    const body: unknown = JSON.parse(rawBody);
    return { ok: true, body };
  } catch {
    return {
      ok: false,
      status: 400,
      error: "bad_request",
      message: "Envie um JSON válido.",
    };
  }
}
