<p align="center">
  <img src="./assets/icon.svg" width="60" height="60" alt="IranRouter MCP Server icon">
</p>

<h1 align="center">iranrouter-mcp-server</h1>

<p align="center">
  <strong>سرور رسمی و صفر-وابستگی MCP برای اتصال Cursor، Claude Desktop، Windsurf و Antigravity به بیش از ۵۰۰ مدل درگاه ایران روتر (<a href="https://iranrouter.com/fa?utm_source=github&utm_medium=readme&utm_campaign=iranrouter-mcp-server">iranrouter.com</a>)</strong><br>
  Zero-dependency Model Context Protocol (MCP) server for <a href="https://iranrouter.com/en?utm_source=github&utm_medium=readme&utm_campaign=iranrouter-mcp-server">IranRouter</a>: search 500+ models, get second opinions, compare models side-by-side, and run zero-cost health checks.
</p>

<p align="center">
  <a href="https://iranrouter.github.io/iranrouter-mcp-server/"><img alt="Interactive Config Generator" src="https://img.shields.io/badge/Docs-iranrouter.github.io-27457f?style=flat-square"></a>
  <a href="https://iranrouter.com/fa?utm_source=github&utm_medium=readme&utm_campaign=iranrouter-mcp-server"><img alt="Official Site" src="https://img.shields.io/badge/Official-iranrouter.com-c7682b?style=flat-square"></a>
  <img alt="Node 20+" src="https://img.shields.io/badge/Node-20%2B-101829?style=flat-square">
  <img alt="Zero Dependencies" src="https://img.shields.io/badge/Dependencies-Zero-176b43?style=flat-square">
  <img alt="License MIT" src="https://img.shields.io/badge/License-MIT-465268?style=flat-square">
  <a href="https://www.tensorblock.co/mcp/servers/github-iranrouter-iranrouter-mcp-server-38890138"><img src="https://mcp-index.tensorblock.co/v1/servers/github-iranrouter-iranrouter-mcp-server-38890138/badge.svg" alt="Indexed on TensorBlock MCP Index" /></a>
</p>

<p align="center">
  <a href="#فارسی">راهنمای فارسی</a> ·
  <a href="#english">English Guide</a> ·
  <a href="https://iranrouter.github.io/iranrouter-mcp-server/">تولیدکننده کانفیگ MCP (GitHub Pages)</a>
</p>

<p align="center">
  <img src="./assets/banner.svg" alt="iranrouter-mcp-server banner" width="100%">
</p>

---

<div dir="rtl" id="فارسی">

## راهنمای فارسی

پکیج **`iranrouter-mcp-server`** یک سرور رسمی **Model Context Protocol (MCP)** بدون هیچ وابستگی خارجی (فقط Node.js 20+) است که به ابزارهایی مثل **Cursor**، **Claude Desktop**، **Claude Code**، **Windsurf**، **Cline** و **Antigravity** اجازه می‌دهد مستقیم از داخل چت IDE به بیش از ۵۰۰ مدل درگاه رسمی **ایران روتر** ([iranrouter.com](https://iranrouter.com/fa?utm_source=github&utm_medium=readme&utm_campaign=iranrouter-mcp-server)) با یک کلید `ir-` و پرداخت ریالی وصل شوند.

> تنها وب‌سایت رسمی برند ایران روتر [iranrouter.com](https://iranrouter.com/fa?utm_source=github&utm_medium=readme&utm_campaign=iranrouter-mcp-server) است.

### ۴ ابزار آماده MCP

| ابزار | هزینه توکن | کاربرد |
| --- | --- | --- |
| `iranrouter_list_models` | **صفر** | جست‌وجو و فیلتر زنده در بیش از ۵۰۰ مدل ایران روتر (بر اساس کلمه کلیدی، ارائه‌دهنده مثل `deepseek` / `anthropic` یا فیلتر `onlyFree`). |
| `iranrouter_ask_model` | مصرفی | گرفتن نظر دوم (Second Opinion) یا بازبینی کد از هر مدل دلخواه با محافظ پلن (`free` / `paid`). |
| `iranrouter_compare_models` | مصرفی | ارسال هم‌زمان یک پرامپت به ۲ تا ۳ مدل به صورت موازی و مقایسه پاسخ، زمان پاسخ‌گویی (`latencyMs`) و مصرف توکن. |
| `iranrouter_check_health` | **صفر** | بررسی سلامت `IRANROUTER_API_KEY`، `IRANROUTER_BASE_URL` و `IRANROUTER_PLAN` همراه با تست اتصال `GET /v1/models`. |

همراه با ۲ پرامپت آماده (`persian-code-review` و `compare-architectures`) و ریسورس راهنمای `iranrouter://guides/plan-rules`.

### نصب و راه‌اندازی سریع

بدون نیاز به کلون یا نصب دستی، مستقیم با `npx` اجرا می‌شود:

```bash
npx -y @iranrouter/mcp-server --version
```

و اضافه کردن به فایل کانفیگ MCP (مثلاً `~/.cursor/mcp.json` یا `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "iranrouter": {
      "command": "npx",
      "args": ["-y", "@iranrouter/mcp-server"],
      "env": {
        "IRANROUTER_API_KEY": "ir-...",
        "IRANROUTER_PLAN": "free"
      }
    }
  }
}
```

### تولیدکننده تعاملی کانفیگ MCP

برای ساخت خودکار فایل کانفیگ مخصوص **Cursor، Claude Desktop، Windsurf، Claude Code CLI، Cline و Antigravity** به صفحه زیر سر بزنید:
**[https://iranrouter.github.io/iranrouter-mcp-server/](https://iranrouter.github.io/iranrouter-mcp-server/)**

</div>

---

<div id="english">

## English Guide

**`iranrouter-mcp-server`** is a zero-dependency **Model Context Protocol (MCP)** stdio server (Node.js 20+) for **[IranRouter](https://iranrouter.com/en?utm_source=github&utm_medium=readme&utm_campaign=iranrouter-mcp-server)** (`iranrouter.com`).

### Architecture & Side-by-Side Comparison Flow

<p align="center">
  <img src="./assets/mcp-architecture.svg" alt="MCP Server Architecture" width="100%">
</p>

<p align="center">
  <img src="./assets/second-opinion-flow.svg" alt="Side-by-Side Model Comparison Flow" width="100%">
</p>

### Offline Verification (Zero API Cost)

```bash
npm test
npm pack --dry-run
```

### Related IranRouter Open-Source Projects

- [IranRouter Portal](https://iranrouter.github.io/) — Browse all open-source repositories
- [IranRouter/iranrouter-ai-sdk-provider](https://iranrouter.github.io/iranrouter-ai-sdk-provider/) — Vercel AI SDK & Next.js App Router provider
- [IranRouter/langchain-iranrouter](https://iranrouter.github.io/langchain-iranrouter/) — Drop-in LangChain helpers & Persian RAG
- [IranRouter/langgraph-iranrouter](https://iranrouter.github.io/langgraph-iranrouter/) — Stateful LangGraph routers, StepBudget & CRAG
- [IranRouter/ai-coding-setup](https://iranrouter.github.io/ai-coding-setup/) — Cursor, Claude Code, opencode, Codex & Cline configs
- [IranRouter/awesome-ai-iran](https://iranrouter.github.io/awesome-ai-iran/) — Curated list of Persian & Iranian AI resources

### License

[MIT](./LICENSE) — © 2026 IranRouter | ایران روتر ([iranrouter.com](https://iranrouter.com))

</div>
