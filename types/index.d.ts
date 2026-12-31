export declare const SERVER_NAME: "iranrouter-mcp-server";
export declare const SERVER_VERSION: "1.0.1";
export declare const MCP_PROTOCOL_VERSION: "2025-03-26";
export declare const DEFAULT_BASE_URL: "https://iranrouter.com/v1";
export declare const DEFAULT_FAST_MODEL_FREE: "deepseek/deepseek-v4-flash:free";
export declare const DEFAULT_FAST_MODEL_PAID: "deepseek/deepseek-v4-flash";
export declare const DEFAULT_REASONING_MODEL_PAID: "anthropic/claude-sonnet-4.6";
export declare const DEFAULT_TIMEOUT_MS: 45000;
export declare const MAX_ERROR_MESSAGE_LEN: 420;
export declare const MAX_TOKENS_CAP: 4096;
export declare const MAX_COMPARE_MODELS: 3;
export declare const MAX_RESPONSE_BYTES: 2097152;

export type IranRouterPlan = "free" | "paid" | "payg" | "pay-as-you-go";

export declare class IranRouterConfigError extends Error {
  constructor(message: string);
}

export declare class IranRouterError extends Error {
  statusCode: number | null;
  code: string;
  constructor(message: string, options?: { statusCode?: number | null; code?: string });
}

export declare function normalizeBaseUrl(raw?: string | null): string;
export declare function validateApiKey(raw?: string | null): string;
export declare function validateTimeoutMs(timeoutMs: number): number;
export declare function validateModelId(raw: string, field?: string): string;
export declare function normalizePlan(raw?: string): "free" | "paid";
export declare function resolveModelForPlan(model?: string | null, plan?: IranRouterPlan): string;
export declare function redactSecret(
  text: string,
  secret?: string | null,
  options?: { redactPatterns?: boolean }
): string;
export declare function explainHttpError(
  statusCode: number,
  body: string | Uint8Array | Record<string, unknown> | null,
  apiKey?: string | null
): string;
export declare function loadConfig(env?: Record<string, string | undefined>): {
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly plan: "free" | "paid";
  readonly model: string;
  readonly timeoutMs: number;
};

export declare function resolveSafeRedirectUrl(
  currentUrl: string,
  locationHeader: string | null | undefined
): { url: string; crossOrigin: boolean };

export declare function listModels(options?: {
  query?: string;
  onlyFree?: boolean;
  provider?: string;
  limit?: number;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}): Promise<{ totalAccessible: number; totalMatched: number; models: string[] }>;

export declare function askModel(options: {
  prompt: string;
  system?: string;
  model?: string;
  plan?: IranRouterPlan;
  temperature?: number;
  maxTokens?: number;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}): Promise<{
  model: string;
  plan: "free" | "paid";
  latencyMs: number;
  usage: Record<string, unknown> | null;
  content: string;
}>;

export declare function compareModels(options: {
  prompt: string;
  models: string[];
  system?: string;
  plan?: IranRouterPlan;
  temperature?: number;
  maxTokens?: number;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}): Promise<{
  plan: "free" | "paid";
  results: Array<
    | { ok: true; model: string; plan: "free" | "paid"; latencyMs: number; usage: Record<string, unknown> | null; content: string }
    | { ok: false; model: string; error: string }
  >;
}>;

export declare function checkHealth(options?: {
  apiKey?: string;
  baseUrl?: string;
  plan?: IranRouterPlan;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}): Promise<{
  ok: true;
  baseUrl: string;
  plan: "free" | "paid";
  latencyMs: number;
  totalAccessibleModels: number;
  sampleFreeModels: number;
  tokenCost: 0;
}>;

export declare const MCP_TOOLS: readonly Record<string, unknown>[];
export declare const MCP_PROMPTS: readonly Record<string, unknown>[];
export declare const MCP_RESOURCES: readonly Record<string, unknown>[];

export declare function createMcpServer(options?: {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): {
  handleRequest(message: Record<string, unknown>): Promise<Record<string, unknown> | null>;
};

export declare function startStdioServer(options?: {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  input?: NodeJS.ReadableStream;
  output?: NodeJS.WritableStream;
}): unknown;
