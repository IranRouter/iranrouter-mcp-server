# Contributing to `iranrouter-mcp-server`

Thank you for helping improve the open-source MCP server for **IranRouter (ایران روتر)**.

## Rules & Conventions

1. **Zero Runtime Dependencies:** Keep `dependencies: {}` in `package.json`. Use Node.js 20+ built-in APIs only.
2. **Test-Driven Changes:** Add offline unit tests in `tests/mcp.test.mjs` for every tool, guard, or protocol change. Never call paid endpoints in tests.
3. **stdio Purity:** Never use `console.log()` in runtime code (`stdout` is strictly for JSON-RPC 2.0 frames). Use `process.stderr.write()` for diagnostics only.
4. **Persian Spelling:** Always write **«ایران روتر»** with a regular space (never a ZWNJ).
5. **Visual Assets:** Keep all SVGs valid XML with no `<script>` tags and no external `http://` or `https://` URLs, and mirror them into `site/assets/`.

## Local Checks

```bash
npm test
npm pack --dry-run
```
