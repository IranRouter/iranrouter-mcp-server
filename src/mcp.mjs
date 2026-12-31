/**
 * Zero-dependency Model Context Protocol (MCP) JSON-RPC 2.0 server over stdio.
 */

import readline from "node:readline";

import {
  DEFAULT_TIMEOUT_MS,
  MCP_PROTOCOL_VERSION,
  SERVER_NAME,
  SERVER_VERSION,
  redactSecret,
} from "./config.mjs";
import { askModel, checkHealth, compareModels, listModels } from "./client.mjs";

export const MCP_TOOLS = Object.freeze([
  {
    name: "iranrouter_list_models",
    description:
      "List and filter accessible AI models on IranRouter (GET /v1/models, zero token cost). Supports substring search, provider prefix filter (deepseek, anthropic, openai, google), and :free filter.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional substring filter (e.g. 'deepseek', 'claude', 'gemini')." },
        provider: { type: "string", description: "Optional provider prefix (e.g. 'deepseek', 'anthropic', 'openai')." },
        onlyFree: { type: "boolean", description: "If true, return only ':free' tier models.", default: false },
        limit: { type: "integer", description: "Maximum number of model IDs to return (1..100).", default: 25 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "iranrouter_ask_model",
    description:
      "Get a second opinion, code review, or Persian/English answer from any IranRouter model (DeepSeek, Claude, GPT, Gemini, 570+ models) with plan-aware ':free' validation.",
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: { type: "string", description: "The question, code snippet, or task to send to the model." },
        system: { type: "string", description: "Optional system prompt." },
        model: {
          type: "string",
          description: "Optional IranRouter model ID (e.g. 'deepseek/deepseek-v4-flash:free' on free plan or 'anthropic/claude-sonnet-4.6' on paid plan).",
        },
        plan: { type: "string", enum: ["free", "paid"], description: "Override IRANROUTER_PLAN ('free' or 'paid')." },
        temperature: { type: "number", description: "Sampling temperature (0..2).", default: 0.2 },
        maxTokens: { type: "integer", description: "Max output tokens (1..4096).", default: 800 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "iranrouter_compare_models",
    description:
      "Query 2 to 3 IranRouter models in parallel on the same prompt and return a side-by-side comparison with latency and token usage.",
    inputSchema: {
      type: "object",
      required: ["prompt", "models"],
      properties: {
        prompt: { type: "string", description: "Prompt to evaluate across models." },
        models: {
          type: "array",
          items: { type: "string" },
          minItems: 2,
          maxItems: 3,
          description: "2 to 3 IranRouter model IDs to compare side-by-side.",
        },
        system: { type: "string", description: "Optional shared system prompt." },
        plan: { type: "string", enum: ["free", "paid"], description: "Override IRANROUTER_PLAN ('free' or 'paid')." },
        temperature: { type: "number", description: "Sampling temperature (0..2).", default: 0.2 },
        maxTokens: { type: "integer", description: "Max output tokens per model (1..4096).", default: 600 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "iranrouter_check_health",
    description:
      "Zero-token-cost diagnostic check: validates IRANROUTER_API_KEY, IRANROUTER_BASE_URL, and IRANROUTER_PLAN, pings GET /v1/models, and reports latency and accessible model count.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
]);

export const MCP_PROMPTS = Object.freeze([
  {
    name: "persian-code-review",
    description: "Review a code snippet for security, edge cases, and performance in Persian using IranRouter.",
    arguments: [
      { name: "code", description: "Code snippet to review", required: true },
      { name: "language", description: "Programming language (optional)", required: false },
    ],
  },
  {
    name: "compare-architectures",
    description: "Compare two technical approaches side-by-side across two IranRouter models.",
    arguments: [
      { name: "topic", description: "Architecture question or trade-off", required: true },
    ],
  },
]);

export const MCP_RESOURCES = Object.freeze([
  {
    uri: "iranrouter://guides/plan-rules",
    name: "IranRouter Plan & Endpoint Rules",
    description: "Cheat-sheet for free vs paid (:free suffix) model IDs and /v1 vs /anthropic endpoints.",
    mimeType: "text/markdown",
  },
]);

const PLAN_RULES_GUIDE = `# IranRouter Plan & Endpoint Rules

- Official website: https://iranrouter.com
- OpenAI-compatible base URL (used by MCP, OpenAI SDK, LangChain, Vercel AI SDK): https://iranrouter.com/v1
- Anthropic Messages base URL (Claude Code only): https://iranrouter.com/anthropic
- Free plan keys: append ':free' (e.g. deepseek/deepseek-v4-flash:free). Calling a paid model returns HTTP 403 model_not_in_free_tier.
- Pay-as-you-go (charged wallet) keys: drop ':free' (e.g. deepseek/deepseek-v4-flash, anthropic/claude-sonnet-4.6). Sending ':free' returns HTTP 403 model_plan_only.
`;

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

export function createMcpServer({
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const safeErr = (err) =>
    redactSecret(err?.message || String(err), env?.IRANROUTER_API_KEY, { redactPatterns: true });

  async function handleToolCall(name, args = {}) {
    const safeArgs = args && typeof args === "object" ? args : {};
    try {
      let data;
      if (name === "iranrouter_list_models") {
        data = await listModels({
          query: safeArgs.query,
          provider: safeArgs.provider,
          onlyFree: Boolean(safeArgs.onlyFree),
          limit: safeArgs.limit,
          timeoutMs,
          fetchImpl,
          env,
        });
      } else if (name === "iranrouter_ask_model") {
        data = await askModel({
          prompt: safeArgs.prompt,
          system: safeArgs.system,
          model: safeArgs.model,
          plan: safeArgs.plan,
          temperature: safeArgs.temperature,
          maxTokens: safeArgs.maxTokens,
          timeoutMs,
          fetchImpl,
          env,
        });
      } else if (name === "iranrouter_compare_models") {
        data = await compareModels({
          prompt: safeArgs.prompt,
          models: safeArgs.models,
          system: safeArgs.system,
          plan: safeArgs.plan,
          temperature: safeArgs.temperature,
          maxTokens: safeArgs.maxTokens,
          timeoutMs,
          fetchImpl,
          env,
        });
      } else if (name === "iranrouter_check_health") {
        data = await checkHealth({ timeoutMs, fetchImpl, env });
      } else {
        return {
          isError: true,
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
        };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: safeErr(err) }],
      };
    }
  }

  async function handleRequest(message) {
    if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") {
      return jsonRpcError(null, -32600, "Invalid Request: expected JSON-RPC 2.0 object.");
    }

    const { id, method, params } = message;
    const isNotification = id === undefined;

    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return null;
    }

    if (method === "initialize") {
      const requestedVersion = typeof params?.protocolVersion === "string" ? params.protocolVersion : MCP_PROTOCOL_VERSION;
      return jsonRpcResult(id, {
        protocolVersion: requestedVersion,
        capabilities: {
          tools: {},
          prompts: {},
          resources: {},
        },
        serverInfo: {
          name: SERVER_NAME,
          version: SERVER_VERSION,
        },
      });
    }

    if (method === "ping") {
      return jsonRpcResult(id, {});
    }

    if (method === "tools/list") {
      return jsonRpcResult(id, { tools: MCP_TOOLS });
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      if (typeof toolName !== "string" || !toolName.trim()) {
        return jsonRpcError(id, -32602, "Invalid params: tools/call requires a tool 'name'.");
      }
      const result = await handleToolCall(toolName, params?.arguments);
      return jsonRpcResult(id, result);
    }

    if (method === "prompts/list") {
      return jsonRpcResult(id, { prompts: MCP_PROMPTS });
    }

    if (method === "prompts/get") {
      const name = params?.name;
      const args = params?.arguments || {};
      if (name === "persian-code-review") {
        const lang = args.language ? ` (${args.language})` : "";
        return jsonRpcResult(id, {
          description: "Persian security and quality code review prompt",
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `این قطعه کد${lang} را از نظر امنیت، باگ‌های مرزی و کارایی به فارسی بررسی کن و اصلاح دقیق پیشنهاد بده:\n\n${args.code || ""}`,
              },
            },
          ],
        });
      }
      if (name === "compare-architectures") {
        return jsonRpcResult(id, {
          description: "Compare technical architectures via iranrouter_compare_models",
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `از ابزار iranrouter_compare_models استفاده کن و این موضوع معماری را بین دو مدل مقایسه کن:\n${args.topic || ""}`,
              },
            },
          ],
        });
      }
      return jsonRpcError(id, -32602, `Unknown prompt: ${name}`);
    }

    if (method === "resources/list") {
      return jsonRpcResult(id, { resources: MCP_RESOURCES });
    }

    if (method === "resources/read") {
      const uri = params?.uri;
      if (uri === "iranrouter://guides/plan-rules") {
        return jsonRpcResult(id, {
          contents: [
            {
              uri,
              mimeType: "text/markdown",
              text: PLAN_RULES_GUIDE,
            },
          ],
        });
      }
      return jsonRpcError(id, -32602, `Unknown resource URI: ${uri}`);
    }

    if (isNotification) return null;
    return jsonRpcError(id, -32601, `Method not found: ${method}`);
  }

  return { handleRequest };
}

export function startStdioServer(options = {}) {
  const server = createMcpServer(options);
  const input = options.input || process.stdin;
  const output = options.output || process.stdout;
  const rl = readline.createInterface({ input, crlfDelay: Infinity });

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      output.write(`${JSON.stringify(jsonRpcError(null, -32700, "Parse error: invalid JSON"))}\n`);
      return;
    }
    try {
      const response = await server.handleRequest(parsed);
      if (response !== null && response !== undefined) {
        output.write(`${JSON.stringify(response)}\n`);
      }
    } catch (err) {
      const safeMsg = redactSecret(err?.message || String(err), options?.env?.IRANROUTER_API_KEY, {
        redactPatterns: true,
      });
      output.write(`${JSON.stringify(jsonRpcError(parsed?.id ?? null, -32603, safeMsg))}\n`);
    }
  });

  return rl;
}
