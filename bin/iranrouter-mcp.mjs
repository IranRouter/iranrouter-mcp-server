#!/usr/bin/env node
/**
 * Executable stdio entry point for iranrouter-mcp-server.
 */

import { SERVER_NAME, SERVER_VERSION, startStdioServer } from "../src/index.mjs";

const args = process.argv.slice(2);

if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write(`${SERVER_NAME} v${SERVER_VERSION}\n`);
  process.exit(0);
}

if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(
    `${SERVER_NAME} v${SERVER_VERSION}\n` +
      "Zero-dependency MCP server for IranRouter (https://iranrouter.com)\n\n" +
      "Environment variables:\n" +
      "  IRANROUTER_API_KEY      Your IranRouter ir-... API key (required for tool calls)\n" +
      "  IRANROUTER_BASE_URL     Default: https://iranrouter.com/v1\n" +
      "  IRANROUTER_PLAN         'free' (default) or 'paid'\n" +
      "  IRANROUTER_MODEL        Optional default model override\n" +
      "  IRANROUTER_TIMEOUT_MS   Optional HTTP timeout in ms (default: 45000)\n\n" +
      "Usage:\n" +
      "  Configure in Cursor, Claude Desktop, Windsurf, or Antigravity as a stdio MCP server.\n"
  );
  process.exit(0);
}

startStdioServer();
