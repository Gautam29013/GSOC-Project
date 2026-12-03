# Build Your Own Coding Harness (TypeScript)

A terminal- and browser-based AI coding assistant built from scratch in **TypeScript (Node.js 18+)** using native `fetch` and Node.js built-in modules—with no external agent frameworks.

This repository contains both the **Build Your Own Coding Harness** workshop curriculum ([`docs/`](docs/), [`starter/`](starter/), [`examples/`](examples/), [`tests/`](tests/)) and the complete TypeScript implementation in [`harness/`](harness/) covering **Phases 0–5**, plus an **OpenCode-style Terminal UI (TUI)** and a **local Web UI (`--web`)**.

---

## Features

- **Direct Chat Completions Client ([`harness/src/llm.ts`](harness/src/llm.ts)):** Native `fetch` `POST /chat/completions` client with `Bearer` auth, network/HTTP error handling (`LLMError`), brief HTTP `429` retries, and token usage tracking.
- **Agent Loop ([`harness/src/agent.ts`](harness/src/agent.ts)):** Multi-step tool-calling loop capped at `MAX_STEPS = 20`, preserving assistant `tool_calls` and JSON-string `arguments` per [`docs/contract.md`](docs/contract.md).
- **Safe Built-in Tools ([`harness/src/tools.ts`](harness/src/tools.ts)):**
  - `read_file(path)` — Reads project files safely inside the working directory (truncated at 10,000 characters).
  - `write_file(path, content)` — Creates missing directories and writes/replaces files inside the working directory after user approval.
  - `run_command(command)` — Executes shell commands in the working directory with `stdin` ignored, capturing exit code, `stdout`, and `stderr`, enforcing `LLM_COMMAND_TIMEOUT` (default `30s`) with process-group cleanup, and truncating output at 10,000 characters.
  - `use_skill(name)` — Loads full `SKILL.md` instructions on demand.
  - `run_subagent(task)` — Runs an isolated subagent loop with a fresh history and all tools except `run_subagent`.
- **Interactive Permission Gate:** Prompts before `write_file` and `run_command` (`y`/`yes` allows; anything else or EOF denies and returns `"Denied: ..."` to the model), bypassable with `--yes` / `-y`.
- **Skills & Project Instructions ([`harness/src/skills.ts`](harness/src/skills.ts)):** Progressive disclosure of `skills/<folder>/SKILL.md` metadata in the system prompt, full body loading via `use_skill` or `/<skill> [args]` (with `$ARGUMENTS` substitution), plus automatic `AGENTS.md` loading into the system prompt.
- **Context Compaction:** Estimates conversation tokens (`JSON.stringify(messages).length / 4`) and summarizes older turns when exceeding `LLM_CONTEXT_LIMIT` (default `100000`), keeping the system message, newest user message, and tool call/result pairs intact.
- **Three UI Modes ([`harness/src/tui.ts`](harness/src/tui.ts), [`harness/src/web.ts`](harness/src/web.ts), [`harness/src/ui.ts`](harness/src/ui.ts)):**
  - **OpenCode-style TUI** (default in interactive terminals / `--tui`): session header box, live context bar, Tab autocompletion for slash commands, thinking spinner, tool call cards, markdown formatting, and boxed permission prompts.
  - **Local Web UI** (`--web` / `--ui`): zero-dependency `node:http` + Server-Sent Events (SSE) dark workspace with chat timeline, expandable tool cards, interactive Allow/Deny permission banner, skills sidebar, and project file viewer.
  - **Plain CLI** (`-p "prompt"`, `--plain`, or piped stdin / test runner): clean stdout/stderr output matching the automated test contract.

---

## Architecture & Module Layout

```text
coding-harness/
├── harness.json                 # Test runner launch command (tsx -> harness/src/index.ts)
├── harness/
│   ├── package.json             # tsx, typescript, @types/node
│   ├── tsconfig.json            # Strict TypeScript (ES2022 / NodeNext)
│   └── src/
│       ├── index.ts             # Entrypoint, mode selection (tui/web/plain), REPL loop
│       ├── cli.ts               # CLI flag parser (-p, --yes, --web, --tui, --plain, --port)
│       ├── env.ts               # Non-overwriting .env loader and config resolution
│       ├── io.ts                # Single shared readline LineReader for chat & permissions
│       ├── llm.ts               # Native fetch Chat Completions client + 429 retry + LLMError
│       ├── tools.ts             # Tool schemas, safe path resolution, permission checks, execution
│       ├── skills.ts            # skills/*/SKILL.md discovery, frontmatter parsing, rendering
│       ├── agent.ts             # System prompt, agentLoop, subagents, compaction, slash commands
│       ├── ui.ts                # Plain CLI HarnessUI implementation
│       ├── tui.ts               # OpenCode-style ANSI Terminal UI
│       ├── web.ts               # Local HTTP + SSE server for Web UI
│       ├── webHtml.ts           # Self-contained Web UI frontend (HTML/CSS/JS)
│       └── types.ts             # Shared TypeScript interfaces
├── docs/                        # Phase 0-5 guides, contract.md, primer.md, setup.md
├── examples/                    # Sample skills and playground project
└── tests/                       # Python test runner + MockLLM server (57 tests)
```

---

## System & Flow Diagrams

### 1. High-Level Architecture

```mermaid
flowchart LR
    User["User (Terminal or Browser)"] --> Entry["index.ts & cli.ts"]
    Entry -->|"Interactive TTY / --tui"| TUI["tui.ts (OpenCode-style TUI)"]
    Entry -->|"--web / --ui"| Web["web.ts & webHtml.ts (HTTP + SSE)"]
    Entry -->|"-p / Piped / --plain"| Plain["ui.ts (Plain CLI)"]

    TUI --> Input["agent.ts: handleInput"]
    Web --> Input
    Plain --> Input

    Input -->|"Slash command (/help, /clear, /tokens, /compact, /exit)"| LocalCmd["Local Handler"]
    Input -->|"User prompt or /skill args"| Compact["compactMessages (LLM_CONTEXT_LIMIT)"]
    Compact --> Loop["agentLoop (MAX_STEPS = 20)"]

    Loop <-->|"POST /chat/completions"| LLM["llm.ts: callLLM"]
    LLM <-->|"HTTP JSON"| API["OpenAI-Compatible LLM API / MockLLM"]

    Loop -->|"tool_calls"| Tools["tools.ts: executeTool"]
    Tools --> SafeRead["read_file & use_skill"]
    Tools --> Perm["askPermission Gate"]
    Perm -->|"Allowed / --yes"| Risky["write_file & run_command"]
    Tools --> Sub["run_subagent (Fresh History)"]
    Sub --> Loop
```

### 2. Agent Loop & Tool Execution Sequence

```mermaid
sequenceDiagram
    actor User
    participant Harness as "handleInput / agentLoop"
    participant Compactor as "compactMessages"
    participant LLM as "callLLM (/chat/completions)"
    participant Tool as "executeTool"
    participant Gate as "askPermission"

    User->>Harness: Send prompt (or /skill args)
    Harness->>Compactor: Check estimateTokens > LLM_CONTEXT_LIMIT
    opt Over limit
        Compactor->>LLM: Summarize older messages (no tools)
        LLM-->>Compactor: Summary text
        Compactor-->>Harness: Replace old turns with summary
    end

    loop Up to MAX_STEPS (20)
        Harness->>LLM: POST messages + tools
        LLM-->>Harness: Assistant message
        alt Has tool_calls
            Harness->>Harness: Append assistant message (role, content, tool_calls)
            loop For each tool_call
                Harness->>Tool: executeTool(name, arguments)
                alt write_file or run_command
                    Tool->>Gate: Request approval (unless --yes)
                    Gate-->>Tool: Allow (y/yes) or Deny (n/EOF)
                end
                Tool-->>Harness: Result string (or Error / Denied)
                Harness->>Harness: Append tool message (tool_call_id, content)
            end
        else Plain text response
            Harness-->>User: Print/render final answer
        end
    end
```

### 3. Permission & Path Safety Flow

```mermaid
flowchart TD
    Call["Tool Call Received"] --> Kind{"Which tool?"}
    Kind -->|"read_file / use_skill / run_subagent"| Direct["No permission prompt needed"]
    Kind -->|"write_file"| PathCheck["resolveSafePath inside cwd"]
    Kind -->|"run_command"| FlagCheck{"--yes flag set?"}

    PathCheck -->|"Escapes cwd or symlink outside"| PathErr["Return Error: outside working directory"]
    PathCheck -->|"Safe path"| FlagCheck

    FlagCheck -->|"Yes"| RunTool["Execute tool"]
    FlagCheck -->|"No"| Prompt["Prompt user via active UI (CLI / TUI / Web)"]

    Prompt --> Answer{"Answer is y or yes?"}
    Answer -->|"Yes"| RunTool
    Answer -->|"No or EOF"| Denied["Return 'Denied: ...' to model"]
    RunTool --> Truncate["Truncate output to 10,000 chars"]
    Truncate --> ReturnResult["Send result string back in tool message"]
    Denied --> ReturnResult
    PathErr --> ReturnResult
```

### 4. Skills, `AGENTS.md`, and Subagent Delegation

```mermaid
flowchart LR
    Startup["Harness Startup"] --> ScanSkills["Scan skills/*/SKILL.md"]
    Startup --> ScanAgents["Check AGENTS.md in cwd"]
    ScanSkills --> SysPrompt["buildSystemPrompt (names + descriptions only)"]
    ScanAgents --> SysPrompt

    UserCmd["User types /skill args"] --> Render["Strip frontmatter + Skill folder + replace $ARGUMENTS"]
    Render --> MainLoop["Main Agent Loop"]

    ModelSkill["Model calls use_skill(name)"] --> Render
    Render --> ToolRes["Return instructions as tool result"]
    ToolRes --> MainLoop

    ModelSub["Model calls run_subagent(task)"] --> Fresh["Create fresh messages (system + task only)"]
    Fresh --> SubLoop["agentLoop with BASE_TOOLS (no run_subagent)"]
    SubLoop --> SubRes["Return final summary to main agent"]
    SubRes --> MainLoop
```

### 5. Web UI (`--web`) Request & Live Event Flow

```mermaid
sequenceDiagram
    participant Browser as "Browser SPA (webHtml.ts)"
    participant Server as "Node HTTP Server (web.ts)"
    participant Agent as "handleInput / agentLoop"

    Browser->>Server: GET / & GET /api/state & GET /api/files
    Browser->>Server: GET /api/events (SSE stream)
    Browser->>Server: POST /api/chat { input }
    Server-->>Browser: 202 Accepted + SSE { type: "busy", busy: true }
    Server->>Agent: Run turn asynchronously

    Agent-->>Server: SSE { type: "tool_start", name, argsJson }
    opt write_file or run_command without --yes
        Agent->>Server: askPermission(question)
        Server-->>Browser: SSE { type: "permission_request", permission }
        Browser->>Server: POST /api/permission { id, allow }
        Server-->>Browser: SSE { type: "permission_resolved" }
        Server-->>Agent: Resolve Promise(allow)
    end
    Agent-->>Server: SSE { type: "tool_end", name, result }
    Agent-->>Server: SSE { type: "assistant", content }
    Server-->>Browser: SSE { type: "usage" } & { type: "busy", busy: false }
```

---

## Setup & Installation

### Prerequisites

- **Node.js 18+** (tested with Node v25.6.1)
- **Python 3.8+** (for running the automated test suite in [`tests/`](tests/))

### 1. Install TypeScript dependencies

```bash
npm install --prefix harness
```

### 2. Configure an LLM provider (for live usage)

Copy [`.env.example`](.env.example) to `.env` in the repository root (or in your target project directory) and fill in one provider block:

```bash
cp .env.example .env
```

| Variable | Description | Default |
|---|---|---|
| `LLM_BASE_URL` | OpenAI-compatible API base URL (e.g. `https://api.groq.com/openai/v1`) | Required |
| `LLM_API_KEY` | API key sent as `Authorization: Bearer <key>` | Empty string |
| `LLM_MODEL` | Model identifier sent in request bodies | Required |
| `LLM_COMMAND_TIMEOUT` | Max seconds for `run_command` before killing the process group | `30` |
| `LLM_CONTEXT_LIMIT` | Estimated token threshold before conversation compaction triggers | `100000` |

*(Note: Existing environment variables always take precedence over `.env` so the test runner can point `LLM_BASE_URL` at [`tests/mock_server.py`](tests/mock_server.py).)*

---

## Running the Harness

Run from any target project folder (the current working directory is treated as the user's project):

```bash
# 1. Interactive Terminal UI (auto-enabled in a TTY)
node <path-to-coding-harness>/harness/node_modules/tsx/dist/cli.mjs <path-to-coding-harness>/harness/src/index.ts

# 2. Local Web UI (default http://127.0.0.1:4173, or pass --port <n>)
node <path-to-coding-harness>/harness/node_modules/tsx/dist/cli.mjs <path-to-coding-harness>/harness/src/index.ts --web

# 3. One-shot mode (-p)
node <path-to-coding-harness>/harness/node_modules/tsx/dist/cli.mjs <path-to-coding-harness>/harness/src/index.ts -p "Explain this project"

# 4. Auto-approve write_file & run_command (--yes)
node <path-to-coding-harness>/harness/node_modules/tsx/dist/cli.mjs <path-to-coding-harness>/harness/src/index.ts --yes
```

Or from the repository root via npm scripts:

```bash
npm start --prefix harness
npm start --prefix harness -- --web
npm start --prefix harness -- -p "Your prompt"
```

### Slash Commands

| Command | Behavior |
|---|---|
| `/help` | Lists built-in commands and discovered skills |
| `/clear` | Resets conversation history back to the system message |
| `/tokens` | Displays estimated tokens in the current history vs `LLM_CONTEXT_LIMIT` |
| `/compact` | Summarizes older turns immediately to shrink the conversation history |
| `/exit` | Exits chat/TUI mode cleanly with code `0` |
| `/<skill> [args]` | Loads `skills/<skill>/SKILL.md` with `$ARGUMENTS` replaced or appended |

---

## Verification & Testing

The automated test suite runs offline against [`tests/mock_server.py`](tests/mock_server.py) using the launch command in [`harness.json`](harness.json):

```bash
# TypeScript strict typecheck
npm run typecheck --prefix harness

# Required phases (Phases 0-4: 52 tests)
python3 tests/run.py all

# All phases including Phase 5 stretch goals (Phases 0-5: 57 tests)
python3 tests/run.py 0 1 2 3 4 5

# Run a specific phase with verbose output
python3 tests/run.py 3 -v
```

Current verified status:
- `npm run typecheck --prefix harness`: **0 errors**
- `python3 tests/run.py 0 1 2 3 4 5`: **57 passed, 0 failed** (Phases 0–5)

---

## Workshop Docs & Reference

- [`docs/contract.md`](docs/contract.md) — Exact CLI, API, tool, permission, and slash-command specification
- [`docs/phase-0.md`](docs/phase-0.md) through [`docs/phase-5.md`](docs/phase-5.md) — Phase-by-phase build guides
- [`docs/setup.md`](docs/setup.md), [`docs/primer.md`](docs/primer.md), [`docs/glossary.md`](docs/glossary.md), [`docs/troubleshooting.md`](docs/troubleshooting.md) — Background and setup reference
