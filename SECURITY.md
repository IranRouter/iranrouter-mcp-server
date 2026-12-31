# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in `iranrouter-mcp-server`, please **do not** open a public GitHub issue with exploit details or real credentials.

Report it responsibly through one of:
- GitHub Private Vulnerability Reporting (Security tab of this repository), or
- The official contact page on [iranrouter.com](https://iranrouter.com/fa/contact).

Please include steps to reproduce and the affected version or commit.

## Security Design Summary

- **Zero Runtime Dependencies:** Built strictly on Node.js 20+ standard APIs (`node:readline`, built-in `fetch`, `AbortSignal.timeout`) to eliminate third-party supply-chain risk.
- **Strict URL & Key Guards:** Enforces HTTPS for non-loopback `IRANROUTER_BASE_URL`, blocks `/anthropic`, embedded credentials, query/fragment, path traversal, and CRLF control characters.
- **Secret Redaction on Every MCP Output:** Redacts raw and URL-encoded `ir-*` keys from all tool responses, HTTP error diagnostics, and JSON-RPC error messages before they ever reach IDE chat context.
- **Safe Redirects & Bounded Payloads:** Manual redirect validation blocks HTTPS-to-HTTP downgrades and strips `Authorization` headers across origins; response bodies are capped at 2 MiB and `compare_models` is capped at 3 models and bounded `maxTokens`.
- **Clean stdio Transport:** Never writes logs to `stdout` (which is reserved strictly for JSON-RPC 2.0 MCP frames).
