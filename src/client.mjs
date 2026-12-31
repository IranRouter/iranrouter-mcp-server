/**
 * Zero-dependency hardened HTTP client for IranRouter /v1/models and /v1/chat/completions.
 */

import {
  DEFAULT_TIMEOUT_MS,
  IranRouterConfigError,
  IranRouterError,
  MAX_COMPARE_MODELS,
  MAX_TOKENS_CAP,
  explainHttpError,
  normalizeBaseUrl,
  normalizePlan,
  redactSecret,
  resolveModelForPlan,
  validateApiKey,
  validateTimeoutMs,
} from "./config.mjs";

export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MiB
const MAX_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

export function resolveSafeRedirectUrl(currentUrl, locationHeader) {
  if (typeof locationHeader !== "string" || !locationHeader.trim()) {
    throw new IranRouterError("Redirect response missing Location header.");
  }
  if (CONTROL_CHAR_RE.test(locationHeader)) {
    throw new IranRouterError("Refusing redirect URL with control characters.");
  }
  let oldParsed;
  let newParsed;
  try {
    oldParsed = new URL(currentUrl);
    newParsed = new URL(locationHeader, currentUrl);
  } catch {
    throw new IranRouterError("Refusing invalid redirect URL.");
  }
  const newScheme = newParsed.protocol.toLowerCase();
  if (newScheme !== "http:" && newScheme !== "https:") {
    throw new IranRouterError("Refusing redirect to unsupported URL scheme.");
  }
  if (oldParsed.protocol.toLowerCase() === "https:" && newScheme !== "https:") {
    throw new IranRouterError("Refusing insecure HTTPS-to-HTTP redirect.");
  }
  const crossOrigin = oldParsed.origin.toLowerCase() !== newParsed.origin.toLowerCase();
  return { url: newParsed.toString(), crossOrigin };
}

async function readBoundedText(response, maxBytes) {
  if (!response.body || typeof response.body.getReader !== "function") {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw new IranRouterError("API response exceeded maximum allowed size.");
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new IranRouterError("API response exceeded maximum allowed size.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8");
}

async function safeRequestJson(url, { method = "GET", apiKey, body = null, timeoutMs, fetchImpl }) {
  if (typeof fetchImpl !== "function") {
    throw new IranRouterError("No fetch implementation available.");
  }

  let currentUrl = url;
  let headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };
  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    try {
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(timeoutMs)
          : undefined;
      response = await fetchImpl(currentUrl, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        redirect: "manual",
        signal,
      });
    } catch (err) {
      throw new IranRouterError(redactSecret(err?.message || String(err), apiKey, { redactPatterns: true }));
    }

    if (REDIRECT_STATUSES.has(response.status)) {
      if (hop === MAX_REDIRECTS) {
        throw new IranRouterError("Too many redirects while contacting IranRouter.");
      }
      const location = response.headers?.get?.("location");
      const { url: nextUrl, crossOrigin } = resolveSafeRedirectUrl(currentUrl, location);
      currentUrl = nextUrl;
      if (crossOrigin) {
        headers = body !== null
          ? { Accept: "application/json", "Content-Type": "application/json" }
          : { Accept: "application/json" };
      }
      continue;
    }
    break;
  }

  if (!response.ok) {
    let errText = "";
    try {
      errText = await readBoundedText(response, 8192);
    } catch {
      errText = "";
    }
    throw new IranRouterError(explainHttpError(response.status, errText, apiKey), {
      statusCode: response.status,
    });
  }

  const rawText = await readBoundedText(response, MAX_RESPONSE_BYTES);
  try {
    return JSON.parse(rawText);
  } catch {
    throw new IranRouterError("Invalid JSON response from IranRouter.");
  }
}

export async function listModels({
  query = "",
  onlyFree = false,
  provider = "",
  limit = 25,
  apiKey,
  baseUrl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  env = process.env,
} = {}) {
  const resolvedKey = validateApiKey(apiKey !== undefined ? apiKey : env?.IRANROUTER_API_KEY);
  const resolvedUrl = normalizeBaseUrl(baseUrl !== undefined ? baseUrl : env?.IRANROUTER_BASE_URL);
  const resolvedTimeout = validateTimeoutMs(timeoutMs);
  const safeLimit = Math.max(1, Math.min(100, Number.isInteger(limit) ? limit : 25));

  const payload = await safeRequestJson(`${resolvedUrl}/models`, {
    method: "GET",
    apiKey: resolvedKey,
    timeoutMs: resolvedTimeout,
    fetchImpl,
  });

  if (!payload || typeof payload !== "object" || !Array.isArray(payload.data)) {
    throw new IranRouterError("Unexpected /models response format.");
  }

  const q = String(query || "").trim().toLowerCase();
  const prov = String(provider || "").trim().toLowerCase();

  const seen = new Set();
  const allIds = [];
  for (const item of payload.data) {
    if (item && typeof item === "object" && typeof item.id === "string" && item.id.trim()) {
      const id = item.id.trim();
      if (!seen.has(id)) {
        seen.add(id);
        allIds.push(id);
      }
    }
  }
  allIds.sort();

  const filtered = allIds.filter((id) => {
    const lower = id.toLowerCase();
    if (onlyFree && !lower.endsWith(":free")) return false;
    if (prov && !lower.startsWith(`${prov}/`)) return false;
    if (q && !lower.includes(q)) return false;
    return true;
  });

  return {
    totalAccessible: allIds.length,
    totalMatched: filtered.length,
    models: filtered.slice(0, safeLimit),
  };
}

export async function askModel({
  prompt,
  system = "",
  model,
  plan,
  temperature = 0.2,
  maxTokens = 800,
  apiKey,
  baseUrl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  env = process.env,
} = {}) {
  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new IranRouterConfigError("prompt must be a non-empty string.");
  }
  const resolvedKey = validateApiKey(apiKey !== undefined ? apiKey : env?.IRANROUTER_API_KEY);
  const resolvedUrl = normalizeBaseUrl(baseUrl !== undefined ? baseUrl : env?.IRANROUTER_BASE_URL);
  const resolvedPlan = normalizePlan(plan !== undefined ? plan : env?.IRANROUTER_PLAN || "free");
  const resolvedModel = resolveModelForPlan(
    model !== undefined ? model : env?.IRANROUTER_MODEL,
    resolvedPlan
  );
  const resolvedTimeout = validateTimeoutMs(timeoutMs);

  if (typeof temperature !== "number" || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw new IranRouterConfigError("temperature must be a number between 0 and 2.");
  }
  if (!Number.isInteger(maxTokens) || maxTokens <= 0 || maxTokens > MAX_TOKENS_CAP) {
    throw new IranRouterConfigError(`maxTokens must be an integer between 1 and ${MAX_TOKENS_CAP}.`);
  }

  const messages = [];
  if (typeof system === "string" && system.trim()) {
    messages.push({ role: "system", content: system.trim() });
  }
  messages.push({ role: "user", content: prompt.trim() });

  const start = Date.now();
  const payload = await safeRequestJson(`${resolvedUrl}/chat/completions`, {
    method: "POST",
    apiKey: resolvedKey,
    body: {
      model: resolvedModel,
      messages,
      temperature,
      max_tokens: maxTokens,
    },
    timeoutMs: resolvedTimeout,
    fetchImpl,
  });
  const latencyMs = Date.now() - start;

  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new IranRouterError("Unexpected /chat/completions response format.");
  }

  return {
    model: resolvedModel,
    plan: resolvedPlan,
    latencyMs,
    usage: payload.usage || null,
    content: redactSecret(content, resolvedKey, { redactPatterns: true }),
  };
}

export async function compareModels({
  prompt,
  models,
  system = "",
  plan,
  temperature = 0.2,
  maxTokens = 600,
  apiKey,
  baseUrl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  env = process.env,
} = {}) {
  if (!Array.isArray(models) || models.length < 2 || models.length > MAX_COMPARE_MODELS) {
    throw new IranRouterConfigError(`models must be an array of 2 to ${MAX_COMPARE_MODELS} model IDs.`);
  }
  const resolvedPlan = normalizePlan(plan !== undefined ? plan : env?.IRANROUTER_PLAN || "free");
  const validatedModels = models.map((m) => resolveModelForPlan(m, resolvedPlan));

  const settled = await Promise.allSettled(
    validatedModels.map((modelId) =>
      askModel({
        prompt,
        system,
        model: modelId,
        plan: resolvedPlan,
        temperature,
        maxTokens,
        apiKey,
        baseUrl,
        timeoutMs,
        fetchImpl,
        env,
      })
    )
  );

  return {
    plan: resolvedPlan,
    results: settled.map((item, idx) =>
      item.status === "fulfilled"
        ? { ok: true, ...item.value }
        : {
            ok: false,
            model: validatedModels[idx],
            error: redactSecret(item.reason?.message || String(item.reason), apiKey || env?.IRANROUTER_API_KEY, {
              redactPatterns: true,
            }),
          }
    ),
  };
}

export async function checkHealth({
  apiKey,
  baseUrl,
  plan,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  env = process.env,
} = {}) {
  const resolvedKey = validateApiKey(apiKey !== undefined ? apiKey : env?.IRANROUTER_API_KEY);
  const resolvedUrl = normalizeBaseUrl(baseUrl !== undefined ? baseUrl : env?.IRANROUTER_BASE_URL);
  const resolvedPlan = normalizePlan(plan !== undefined ? plan : env?.IRANROUTER_PLAN || "free");

  const start = Date.now();
  const { totalAccessible, models: sample } = await listModels({
    limit: 100,
    apiKey: resolvedKey,
    baseUrl: resolvedUrl,
    timeoutMs,
    fetchImpl,
    env,
  });
  const latencyMs = Date.now() - start;
  const freeModelsCount = sample.filter((id) => id.endsWith(":free")).length;

  return {
    ok: true,
    baseUrl: resolvedUrl,
    plan: resolvedPlan,
    latencyMs,
    totalAccessibleModels: totalAccessible,
    sampleFreeModels: freeModelsCount,
    tokenCost: 0,
  };
}
