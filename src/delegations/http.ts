import type { HxConfig } from "../lib/config.js";
import { getOrgEntry, loadConfig } from "../lib/config.js";

/**
 * The delegate's three calls, made with the hlx key (hxi_) itself:
 *
 *   GET  /api/delegations/mine          what is addressed to this key, and the key's own address
 *   POST /api/delegations/:id/take      "I'm taking this one"   {label?}
 *   POST /api/delegations/:id/answer    the answer              {summary, answer?, links?, files?, label?}
 *
 * The server acts for the key the request is made with; no call names an address. No retries here: take and answer
 * are safe to repeat by hand (same label; ALREADY_ANSWERED means it landed), and the caller decides.
 */

const DEFAULT_TIMEOUT_MS = 30_000;

/** A refusal from the server, with its code (ALREADY_TAKEN, WITHDRAWN, ALREADY_ANSWERED, NOT_FOUND, ...). */
export class DelegationApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "DelegationApiError";
    this.status = status;
    this.code = code;
  }
}

/** The server answers a refusal as {error: "<words>", code: "<CODE>"}; anything else is shown as text. */
export function toDelegationApiError(status: number, bodyText: string): DelegationApiError {
  try {
    const parsed = JSON.parse(bodyText) as { error?: unknown; code?: unknown };
    if (typeof parsed?.error === "string") {
      return new DelegationApiError(status, parsed.error, typeof parsed.code === "string" ? parsed.code : undefined);
    }
  } catch {
    // Not JSON: fall through to the raw text.
  }
  const trimmed = bodyText.trim().slice(0, 500);
  return new DelegationApiError(status, trimmed || `HTTP ${status}`);
}

export function formatDelegationError(error: DelegationApiError): string {
  const code = error.code ? `${error.code}: ` : "";
  let message = `${code}${error.message} (HTTP ${error.status})`;
  if (error.code === "KEY_ONLY") {
    message += "\nDelegations are answered with a Helix key (hxi_...). Add one with `hlx token add`, or set HELIX_API_KEY and HELIX_URL.";
  }
  return message;
}

/**
 * The key and server to use: `--org <id|alias>` names a configured org; otherwise HELIX_API_KEY + HELIX_URL, then the
 * current org (what every other hlx command uses).
 */
export function resolveDelegateConfig(
  org: string | undefined,
  lookup: (orgIdOrAlias: string) => { token: string; url: string; orgId: string; orgName: string } | undefined = getOrgEntry,
  current: () => HxConfig | null = loadConfig,
): HxConfig {
  if (org) {
    const entry = lookup(org);
    if (!entry) throw new Error(`No configured org "${org}". See \`hlx org list\`.`);
    return { apiKey: entry.token, url: entry.url.replace(/\/+$/, ""), orgId: entry.orgId, orgName: entry.orgName };
  }
  const config = current();
  if (!config) {
    throw new Error("Not authenticated. Run `hlx token add --token <key> --url <server>` or set HELIX_API_KEY + HELIX_URL.");
  }
  return config;
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export async function delegationsRequest(
  config: HxConfig,
  method: "GET" | "POST",
  path: string,
  options: { body?: unknown; query?: Record<string, string>; timeoutMs?: number; fetchImpl?: FetchLike } = {},
): Promise<unknown> {
  const url = new URL(`${config.url}/api/delegations${path}`);
  for (const [key, value] of Object.entries(options.query ?? {})) url.searchParams.set(key, value);

  // As hxFetch sends it: the key in X-API-Key, with the org it belongs to.
  const headers: Record<string, string> = {};
  if (config.apiKey.startsWith("hxi_")) {
    headers["X-API-Key"] = config.apiKey;
    if (config.orgId) headers["X-Helix-Org-ID"] = config.orgId;
  } else {
    headers["Authorization"] = `Bearer ${config.apiKey}`;
  }
  let body: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(url.toString(), { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new Error(`Request timed out after ${timeoutMs / 1000} seconds. If this was a take or an answer, list again before retrying.`);
    }
    if (error instanceof TypeError) {
      throw new Error(`Could not reach ${url.origin}: ${error.message}`);
    }
    throw error;
  }

  if (!response.ok) {
    throw toDelegationApiError(response.status, await response.text().catch(() => ""));
  }
  return response.json();
}
