import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_BASE_URL,
  DEFAULT_FAST_MODEL_FREE,
  DEFAULT_FAST_MODEL_PAID,
  IranRouterConfigError,
  IranRouterError,
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_TOOLS,
  SERVER_NAME,
  SERVER_VERSION,
  askModel,
  checkHealth,
  compareModels,
  createMcpServer,
  explainHttpError,
  listModels,
  loadConfig,
  normalizeBaseUrl,
  resolveModelForPlan,
  resolveSafeRedirectUrl,
} from "../src/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const BAD_BRAND_RE = /ایران[\u200c\u200d\u200e\u200f]+روتر|ایرانروتر/;
const REAL_IR_KEY_RE = /\bir-[A-Za-z0-9_-]{20,}\b/;

test("normalizeBaseUrl, loadConfig, plan rules, and secret redaction", () => {
  assert.equal(normalizeBaseUrl(undefined), DEFAULT_BASE_URL);
  assert.equal(normalizeBaseUrl("http://127.0.0.1:8080/v1"), "http://127.0.0.1:8080/v1");
  for (const bad of [
    "http://iranrouter.com/v1",
    "https://iranrouter.com/anthropic",
    "https://iranrouter.com/v1/models",
    "https://user:pass@iranrouter.com/v1",
    "https://iranrouter.com/foo/../v1",
    "https://iranrouter.com/v1?q=1",
  ]) {
    assert.throws(() => normalizeBaseUrl(bad), IranRouterConfigError);
  }

  assert.equal(resolveModelForPlan(undefined, "free"), DEFAULT_FAST_MODEL_FREE);
  assert.equal(resolveModelForPlan(undefined, "paid"), DEFAULT_FAST_MODEL_PAID);
  assert.throws(
    () => resolveModelForPlan("deepseek/deepseek-v4-flash:free", "paid"),
    IranRouterConfigError
  );

  const secret = "ir-hidden-config-key-123456";
  const cfg = loadConfig({ IRANROUTER_API_KEY: secret, IRANROUTER_PLAN: "free" });
  assert.ok(!cfg.toString().includes(secret));
  assert.ok(!JSON.stringify(cfg).includes(secret));

  const boundarySecret = "ir-secret-on-boundary-999";
  const body = JSON.stringify({ error: { code: "upstream", message: "x".repeat(405) + boundarySecret } });
  const explained = explainHttpError(500, body, boundarySecret);
  assert.ok(!explained.includes(boundarySecret.slice(0, 8)));
  assert.ok(explained.includes("[REDACTED]"));
});

test("resolveSafeRedirectUrl blocks downgrade and strips cross-origin auth", async () => {
  assert.throws(
    () => resolveSafeRedirectUrl("https://iranrouter.com/v1/models", "http://iranrouter.com/v1/models"),
    IranRouterError
  );
  assert.throws(
    () => resolveSafeRedirectUrl("https://iranrouter.com/v1/models", "file:///etc/passwd"),
    IranRouterError
  );

  let hop = 0;
  let seenAuth = true;
  const fetchImpl = async (_url, init) => {
    hop += 1;
    if (hop === 1) {
      return new Response(null, { status: 302, headers: { location: "https://cdn.example/v1/models" } });
    }
    seenAuth = Boolean(init.headers.Authorization);
    return new Response(JSON.stringify({ data: [{ id: "deepseek/deepseek-v4-flash:free" }] }), { status: 200 });
  };
  const res = await listModels({ apiKey: "ir-unit-key", fetchImpl });
  assert.deepEqual(res.models, ["deepseek/deepseek-v4-flash:free"]);
  assert.equal(seenAuth, false);
});

test("listModels, askModel, compareModels, and checkHealth work offline with mock fetch", async () => {
  const mockFetch = async (url, init) => {
    if (url.endsWith("/models")) {
      return new Response(
        JSON.stringify({
          data: [
            { id: "deepseek/deepseek-v4-flash:free" },
            { id: "deepseek/deepseek-v4-flash" },
            { id: "anthropic/claude-sonnet-4.6" },
            { id: "google/gemini-2.5-pro" },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.endsWith("/chat/completions")) {
      const reqBody = JSON.parse(init.body);
      if (reqBody.model === "bad/model") {
        return new Response(JSON.stringify({ error: { code: "model_not_found", message: "missing" } }), {
          status: 404,
        });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: `Answer from ${reqBody.model} (leaked ir-accidental_inline_token_987654)` } }],
          usage: { prompt_tokens: 12, completion_tokens: 24, total_tokens: 36 },
        }),
        { status: 200 }
      );
    }
    return new Response("Not Found", { status: 404 });
  };

  const listed = await listModels({
    apiKey: "ir-unit-key",
    provider: "deepseek",
    onlyFree: true,
    fetchImpl: mockFetch,
  });
  assert.equal(listed.totalAccessible, 4);
  assert.deepEqual(listed.models, ["deepseek/deepseek-v4-flash:free"]);

  const asked = await askModel({
    prompt: "سلام",
    plan: "free",
    apiKey: "ir-unit-key",
    fetchImpl: mockFetch,
  });
  assert.equal(asked.model, DEFAULT_FAST_MODEL_FREE);
  assert.ok(!asked.content.includes("ir-accidental_inline_token_987654"));
  assert.ok(asked.content.includes("[REDACTED]"));

  const compared = await compareModels({
    prompt: "Compare X vs Y",
    models: ["deepseek/deepseek-v4-flash", "bad/model"],
    plan: "paid",
    apiKey: "ir-unit-key",
    fetchImpl: mockFetch,
  });
  assert.equal(compared.results.length, 2);
  assert.equal(compared.results[0].ok, true);
  assert.equal(compared.results[1].ok, false);

  const health = await checkHealth({ apiKey: "ir-unit-key", plan: "free", fetchImpl: mockFetch });
  assert.equal(health.ok, true);
  assert.equal(health.totalAccessibleModels, 4);
  assert.equal(health.sampleFreeModels, 1);
  assert.equal(health.tokenCost, 0);
});

test("MCP JSON-RPC 2.0 protocol lifecycle: initialize, tools, prompts, resources, and errors", async () => {
  const mockFetch = async (url) => {
    if (url.endsWith("/models")) {
      return new Response(JSON.stringify({ data: [{ id: "deepseek/deepseek-v4-flash:free" }] }), { status: 200 });
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { content: "OK" } }], usage: { total_tokens: 10 } }),
      { status: 200 }
    );
  };

  const server = createMcpServer({
    env: { IRANROUTER_API_KEY: "ir-unit-key", IRANROUTER_PLAN: "free" },
    fetchImpl: mockFetch,
  });

  const initRes = await server.handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-03-26" },
  });
  assert.equal(initRes.result.serverInfo.name, SERVER_NAME);
  assert.equal(initRes.result.serverInfo.version, SERVER_VERSION);

  const notif = await server.handleRequest({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(notif, null);

  const ping = await server.handleRequest({ jsonrpc: "2.0", id: 2, method: "ping" });
  assert.deepEqual(ping.result, {});

  const toolsList = await server.handleRequest({ jsonrpc: "2.0", id: 3, method: "tools/list" });
  assert.equal(toolsList.result.tools.length, MCP_TOOLS.length);

  const healthCall = await server.handleRequest({
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: { name: "iranrouter_check_health", arguments: {} },
  });
  assert.ok(!healthCall.result.isError);
  const healthData = JSON.parse(healthCall.result.content[0].text);
  assert.equal(healthData.ok, true);

  const promptsList = await server.handleRequest({ jsonrpc: "2.0", id: 5, method: "prompts/list" });
  assert.equal(promptsList.result.prompts.length, MCP_PROMPTS.length);

  const promptGet = await server.handleRequest({
    jsonrpc: "2.0",
    id: 6,
    method: "prompts/get",
    params: { name: "persian-code-review", arguments: { code: "const x = 1;", language: "ts" } },
  });
  assert.ok(promptGet.result.messages[0].content.text.includes("const x = 1;"));

  const resList = await server.handleRequest({ jsonrpc: "2.0", id: 7, method: "resources/list" });
  assert.equal(resList.result.resources.length, MCP_RESOURCES.length);

  const resRead = await server.handleRequest({
    jsonrpc: "2.0",
    id: 8,
    method: "resources/read",
    params: { uri: "iranrouter://guides/plan-rules" },
  });
  assert.ok(resRead.result.contents[0].text.includes("model_plan_only"));

  const unknownMethod = await server.handleRequest({ jsonrpc: "2.0", id: 9, method: "foo/bar" });
  assert.equal(unknownMethod.error.code, -32601);

  const cliOut = execFileSync(process.execPath, [path.join(REPO_ROOT, "bin", "iranrouter-mcp.mjs"), "--version"], {
    encoding: "utf8",
  });
  assert.ok(cliOut.includes(`${SERVER_NAME} v${SERVER_VERSION}`));
});

test("repository SVGs, GitHub Pages site, brand spelling, and secrets hygiene", () => {
  const svgs = fs.readdirSync(path.join(REPO_ROOT, "assets")).filter((f) => f.endsWith(".svg"));
  assert.ok(svgs.length >= 4);
  for (const name of svgs) {
    const content = fs.readFileSync(path.join(REPO_ROOT, "assets", name), "utf8");
    assert.ok(content.includes("<svg") && content.includes("</svg>"), `Invalid SVG: ${name}`);
    assert.ok(!content.toLowerCase().includes("<script"), `Script tag in ${name}`);
    const cleaned = content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "");
    assert.ok(!cleaned.toLowerCase().includes("http://"), `External HTTP in ${name}`);
    assert.ok(!cleaned.toLowerCase().includes("https://"), `External HTTPS in ${name}`);
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "site", "assets", name)), `Missing site/assets/${name}`);
  }

  const html = fs.readFileSync(path.join(REPO_ROOT, "site", "index.html"), "utf8");
  assert.ok(html.includes("Content-Security-Policy"));
  assert.ok(html.includes("./fonts/Vazirmatn-Variable.woff2"));
  assert.ok(html.includes("overflow-x: clip"));
  for (const match of html.matchAll(/src="\.\/assets\/([^"]+)"/g)) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "site", "assets", match[1])), `Broken asset ref: ${match[1]}`);
  }

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        if (/\.(woff2|png|ico)$/i.test(entry.name)) continue;
        if (entry.name === "mcp.test.mjs" || entry.name === ".gitleaks.toml") continue;
        const text = fs.readFileSync(full, "utf8");
        assert.equal(BAD_BRAND_RE.test(text), false, `Use plain space 'ایران روتر' in ${full}`);
        assert.equal(REAL_IR_KEY_RE.test(text), false, `Potential real API key in ${full}`);
      }
    }
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "@iranrouter/mcp-server");
  assert.equal(pkg.publishConfig?.access, "public");
  assert.equal(pkg.mcpName, "io.github.IranRouter/mcp-server");

  const srv = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "server.json"), "utf8"));
  assert.equal(srv.name, pkg.mcpName);
  assert.equal(srv.version, pkg.version);
  assert.equal(srv.packages[0].version, pkg.version);
  assert.equal(SERVER_VERSION, pkg.version);
  assert.ok(srv.description.length <= 100, `server.json description exceeds 100 chars (${srv.description.length})`);
  assert.equal(srv.packages[0].registryType, "npm");
  assert.equal(srv.packages[0].identifier, pkg.name);
  assert.equal(srv.packages[0].transport.type, "stdio");
  const apiKeyEnv = srv.packages[0].environmentVariables.find((e) => e.name === "IRANROUTER_API_KEY");
  assert.equal(apiKeyEnv?.isSecret, true);
  assert.ok(fs.existsSync(path.join(REPO_ROOT, ".github", "workflows", "publish.yml")));

  walk(REPO_ROOT);
});
