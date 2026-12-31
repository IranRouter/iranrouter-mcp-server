/**
 * Validated configuration, plan guards, error diagnostics, and secret redaction
 * for iranrouter-mcp-server.
 */

export const SERVER_NAME = "iranrouter-mcp-server";
export const SERVER_VERSION = "1.0.1";
export const MCP_PROTOCOL_VERSION = "2025-03-26";

export const DEFAULT_BASE_URL = "https://iranrouter.com/v1";
export const DEFAULT_FAST_MODEL_FREE = "deepseek/deepseek-v4-flash:free";
export const DEFAULT_FAST_MODEL_PAID = "deepseek/deepseek-v4-flash";
export const DEFAULT_REASONING_MODEL_PAID = "anthropic/claude-sonnet-4.6";
export const DEFAULT_TIMEOUT_MS = 45_000;
export const MAX_ERROR_MESSAGE_LEN = 420;
export const MAX_TOKENS_CAP = 4096;
export const MAX_COMPARE_MODELS = 3;

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_GLOBAL_RE = /[\x00-\x1f\x7f]+/g;
const GENERIC_IR_KEY_RE = /\bir-[A-Za-z0-9_-]{12,}\b/g;

export class IranRouterConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "IranRouterConfigError";
  }
}

export class IranRouterError extends Error {
  constructor(message, { statusCode = null, code = "" } = {}) {
    super(message);
    this.name = "IranRouterError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function isLoopbackHost(hostname) {
  if (!hostname) return false;
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "::1" || lower === "[::1]") return true;
  if (/^127(?:\.\d{1,3}){3}$/.test(lower)) {
    return lower.split(".").every((part) => Number(part) <= 255);
  }
  return false;
}

export function normalizeBaseUrl(raw) {
  if (raw !== undefined && raw !== null && typeof raw !== "string") {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL must be a string.");
  }
  const source = raw === undefined || raw === null ? DEFAULT_BASE_URL : raw;
  if (CONTROL_CHAR_RE.test(source)) {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL contains invalid control characters.");
  }
  const trimmed = source.trim() || DEFAULT_BASE_URL;
  if (trimmed.includes("\\")) {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL must not contain backslashes.");
  }
  if (/\s/.test(trimmed)) {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL must not contain whitespace.");
  }

  const rawAfterScheme = trimmed.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, "");
  const slashIdx = rawAfterScheme.indexOf("/");
  if (slashIdx !== -1) {
    const rawPathOnly = rawAfterScheme.slice(slashIdx).split(/[?#]/)[0];
    if (rawPathOnly.split("/").some((seg) => seg === "." || seg === "..")) {
      throw new IranRouterConfigError("IRANROUTER_BASE_URL must not contain path traversal segments.");
    }
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL is not a valid URL.");
  }

  if (!parsed.host) {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL must include a host.");
  }
  if (parsed.username || parsed.password) {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL must not include embedded credentials.");
  }
  if (parsed.search || parsed.hash) {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL must not include query parameters or fragments.");
  }

  const scheme = parsed.protocol.toLowerCase();
  if (scheme === "http:" && !isLoopbackHost(parsed.hostname)) {
    throw new IranRouterConfigError(
      "IRANROUTER_BASE_URL must use HTTPS (HTTP is only allowed for loopback hosts)."
    );
  }
  if (scheme !== "http:" && scheme !== "https:") {
    throw new IranRouterConfigError("IRANROUTER_BASE_URL must use HTTPS.");
  }

  const path = parsed.pathname.replace(/\/+$/, "");
  if (
    path.endsWith("/chat/completions") ||
    path.endsWith("/responses") ||
    path.endsWith("/models") ||
    path.endsWith("/embeddings")
  ) {
    throw new IranRouterConfigError("Base URL must stop at /v1 without endpoint suffixes.");
  }
  if (path.endsWith("/anthropic")) {
    throw new IranRouterConfigError("MCP server calls OpenAI-compatible /v1, not /anthropic.");
  }
  if (!path.endsWith("/v1")) {
    throw new IranRouterConfigError("Base URL must end with /v1 (e.g. https://iranrouter.com/v1).");
  }

  return `${scheme}//${parsed.host}${path}`;
}

export function validateApiKey(raw) {
  if (typeof raw !== "string") {
    throw new IranRouterConfigError("IRANROUTER_API_KEY is required.");
  }
  if (CONTROL_CHAR_RE.test(raw)) {
    throw new IranRouterConfigError("IRANROUTER_API_KEY contains invalid control characters.");
  }
  const key = raw.trim();
  if (!key) {
    throw new IranRouterConfigError("IRANROUTER_API_KEY is required.");
  }
  if (/\s/.test(key)) {
    throw new IranRouterConfigError("IRANROUTER_API_KEY must not contain whitespace.");
  }
  if (!key.startsWith("ir-")) {
    throw new IranRouterConfigError("IRANROUTER_API_KEY must start with 'ir-'.");
  }
  return key;
}

export function validateTimeoutMs(timeoutMs) {
  if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new IranRouterConfigError("timeoutMs must be a positive finite number.");
  }
  return timeoutMs;
}

export function validateModelId(raw, field = "model") {
  if (typeof raw !== "string") {
    throw new IranRouterConfigError(`${field} must be a string.`);
  }
  if (CONTROL_CHAR_RE.test(raw)) {
    throw new IranRouterConfigError(`${field} contains invalid control characters.`);
  }
  const cleaned = raw.trim();
  if (!cleaned) {
    throw new IranRouterConfigError(`${field} must not be empty.`);
  }
  if (cleaned.length > 200) {
    throw new IranRouterConfigError(`${field} is unreasonably long.`);
  }
  return cleaned;
}

export function normalizePlan(raw = "free") {
  if (typeof raw !== "string") {
    throw new IranRouterConfigError("plan must be 'free' or 'paid'.");
  }
  const lower = raw.trim().toLowerCase();
  if (lower === "free") return "free";
  if (lower === "paid" || lower === "payg" || lower === "pay-as-you-go") return "paid";
  throw new IranRouterConfigError("plan must be 'free' or 'paid'.");
}

export function resolveModelForPlan(model, plan = "free") {
  const normalizedPlan = normalizePlan(plan);
  const resolved =
    model === undefined || model === null || !String(model).trim()
      ? normalizedPlan === "free"
        ? DEFAULT_FAST_MODEL_FREE
        : DEFAULT_FAST_MODEL_PAID
      : validateModelId(String(model), "model");

  if (normalizedPlan === "paid" && resolved.endsWith(":free")) {
    throw new IranRouterConfigError(
      `Model '${resolved}' uses ':free' on a paid (pay-as-you-go) plan (causes HTTP 403 model_plan_only). Drop ':free'.`
    );
  }
  return resolved;
}

export function redactSecret(text, secret = null, { redactPatterns = false } = {}) {
  let safe = String(text);
  if (secret) {
    safe = safe.split(secret).join("[REDACTED]");
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret) {
      safe = safe.split(encoded).join("[REDACTED]");
    }
  }
  if (redactPatterns) {
    safe = safe.replace(GENERIC_IR_KEY_RE, "[REDACTED]");
  }
  return safe;
}

function sanitizeErrorText(text, limit = MAX_ERROR_MESSAGE_LEN) {
  const cleaned = text.replace(CONTROL_CHAR_GLOBAL_RE, " ").trim();
  if (cleaned.length <= limit) return cleaned;
  return `${cleaned.slice(0, limit)}...`;
}

export function explainHttpError(statusCode, body, apiKey = null) {
  let parsed = body;
  if (body instanceof Uint8Array) {
    parsed = new TextDecoder().decode(body);
  }
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = null;
    }
  }

  const errObj = parsed && typeof parsed === "object" ? parsed.error : null;
  let code = "";
  let rawMsg = "";
  if (errObj && typeof errObj === "object") {
    if (typeof errObj.code === "string") {
      code = sanitizeErrorText(redactSecret(errObj.code, apiKey, { redactPatterns: true }), 64);
    }
    if (typeof errObj.message === "string") {
      rawMsg = sanitizeErrorText(
        redactSecret(errObj.message, apiKey, { redactPatterns: true }),
        MAX_ERROR_MESSAGE_LEN
      );
    }
  }

  let summary;
  if (statusCode === 401) {
    summary = "IranRouter API error (HTTP 401): invalid or revoked API key.";
  } else if (statusCode === 403 && code === "model_plan_only") {
    summary =
      "IranRouter API error (HTTP 403, model_plan_only): drop ':free' from model IDs when using a pay-as-you-go key.";
  } else if (statusCode === 403 && code === "model_not_in_free_tier") {
    summary =
      "IranRouter API error (HTTP 403, model_not_in_free_tier): this model is not included in the free plan.";
  } else if (statusCode === 429) {
    summary = "IranRouter API error (HTTP 429): rate limit or daily budget cap reached.";
  } else if (rawMsg) {
    summary = code
      ? `IranRouter API error (HTTP ${statusCode}, ${code}): ${rawMsg}`
      : `IranRouter API error (HTTP ${statusCode}): ${rawMsg}`;
  } else {
    summary = `IranRouter API error (HTTP ${statusCode}).`;
  }

  return redactSecret(summary, apiKey, { redactPatterns: true })
    .replace(CONTROL_CHAR_GLOBAL_RE, " ")
    .trim();
}

export function loadConfig(env = process.env) {
  const source = env || {};
  const apiKey = validateApiKey(source.IRANROUTER_API_KEY);
  const baseUrl = normalizeBaseUrl(source.IRANROUTER_BASE_URL);
  const plan = normalizePlan(source.IRANROUTER_PLAN || "free");
  const model = resolveModelForPlan(source.IRANROUTER_MODEL, plan);
  const rawTimeout = (source.IRANROUTER_TIMEOUT_MS || "").trim();
  const timeoutMs = rawTimeout ? validateTimeoutMs(Number(rawTimeout)) : DEFAULT_TIMEOUT_MS;

  return Object.freeze({
    apiKey,
    baseUrl,
    plan,
    model,
    timeoutMs,
    toJSON() {
      return { apiKey: "[REDACTED]", baseUrl, plan, model, timeoutMs };
    },
    toString() {
      return `IranRouterMcpConfig(apiKey='[REDACTED]', baseUrl='${baseUrl}', plan='${plan}', model='${model}', timeoutMs=${timeoutMs})`;
    },
  });
}
