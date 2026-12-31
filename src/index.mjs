/**
 * Zero-dependency Model Context Protocol (MCP) server for IranRouter (iranrouter.com).
 */

export {
  DEFAULT_BASE_URL,
  DEFAULT_FAST_MODEL_FREE,
  DEFAULT_FAST_MODEL_PAID,
  DEFAULT_REASONING_MODEL_PAID,
  DEFAULT_TIMEOUT_MS,
  IranRouterConfigError,
  IranRouterError,
  MAX_COMPARE_MODELS,
  MAX_ERROR_MESSAGE_LEN,
  MAX_TOKENS_CAP,
  MCP_PROTOCOL_VERSION,
  SERVER_NAME,
  SERVER_VERSION,
  explainHttpError,
  loadConfig,
  normalizeBaseUrl,
  normalizePlan,
  redactSecret,
  resolveModelForPlan,
  validateApiKey,
  validateModelId,
  validateTimeoutMs,
} from "./config.mjs";

export {
  MAX_RESPONSE_BYTES,
  askModel,
  checkHealth,
  compareModels,
  listModels,
  resolveSafeRedirectUrl,
} from "./client.mjs";

export {
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_TOOLS,
  createMcpServer,
  startStdioServer,
} from "./mcp.mjs";
