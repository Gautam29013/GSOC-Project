import { estimateTokens, loadAgentsMd } from "./agent.js";
import type {
  AgentContext,
  HarnessUI,
  Message,
  PermissionDetails,
  SessionStats,
  TokenUsage,
} from "./types.js";

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  italic: "\x1b[3m",
  cyan: "\x1b[36m",
  brightCyan: "\x1b[96m",
  green: "\x1b[32m",
  brightGreen: "\x1b[92m",
  yellow: "\x1b[33m",
  brightYellow: "\x1b[93m",
  red: "\x1b[31m",
  brightRed: "\x1b[91m",
  magenta: "\x1b[35m",
  blue: "\x1b[34m",
  gray: "\x1b[90m",
  white: "\x1b[97m",
};

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function termWidth(): number {
  const cols = process.stdout.columns || 88;
  return Math.max(56, Math.min(cols, 100));
}

function visibleLength(text: string): number {
  return text.replace(/\x1b\[[0-9;]*m/g, "").length;
}

function padLine(text: string, innerWidth: number): string {
  const len = visibleLength(text);
  if (len >= innerWidth) return text;
  return text + " ".repeat(innerWidth - len);
}

function boxTop(title: string, width: number, color = ANSI.cyan): string {
  const label = title ? ` ${title} ` : "";
  const remaining = Math.max(2, width - 2 - label.length);
  return `${color}╭─${ANSI.bold}${label}${ANSI.reset}${color}${"─".repeat(remaining - 1)}╮${ANSI.reset}`;
}

function boxRow(content: string, width: number, color = ANSI.cyan): string {
  const inner = width - 4;
  return `${color}│${ANSI.reset} ${padLine(content, inner)} ${color}│${ANSI.reset}`;
}

function boxBottom(width: number, color = ANSI.cyan): string {
  return `${color}╰${"─".repeat(width - 2)}╯${ANSI.reset}`;
}

function summarizeArgs(argsJson: string): string {
  try {
    const parsed = JSON.parse(argsJson) as Record<string, unknown>;
    const entries = Object.entries(parsed).map(([k, v]) => {
      if (typeof v === "string") {
        const single = v.replace(/\s+/g, " ").trim();
        const clipped = single.length > 52 ? single.slice(0, 49) + "..." : single;
        return `${k}="${clipped}"`;
      }
      return `${k}=${JSON.stringify(v)}`;
    });
    return entries.join(", ");
  } catch {
    return argsJson.length > 60 ? argsJson.slice(0, 57) + "..." : argsJson;
  }
}

function summarizeResult(result: string): {
  status: "ok" | "denied" | "error";
  preview: string;
} {
  const lower = result.toLowerCase();
  const status: "ok" | "denied" | "error" = lower.includes("denied")
    ? "denied"
    : lower.startsWith("error")
      ? "error"
      : "ok";

  const firstLine =
    result
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean) ?? "done";
  const preview =
    firstLine.length > 72 ? firstLine.slice(0, 69) + "..." : firstLine;

  return { status, preview };
}

function formatMarkdownAnsi(text: string): string {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  let inCodeBlock = false;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      if (inCodeBlock) {
        const lang = line.trim().slice(3).trim();
        out.push(
          `${ANSI.gray}  ┌─ ${lang ? lang + " " : ""}────────────────────${ANSI.reset}`
        );
      } else {
        out.push(`${ANSI.gray}  └─────────────────────────${ANSI.reset}`);
      }
      continue;
    }

    if (inCodeBlock) {
      out.push(`${ANSI.gray}  │ ${ANSI.brightCyan}${line}${ANSI.reset}`);
      continue;
    }

    let formatted = line
      .replace(/^###\s+(.*)$/, `${ANSI.bold}${ANSI.brightCyan}$1${ANSI.reset}`)
      .replace(/^##\s+(.*)$/, `${ANSI.bold}${ANSI.cyan}$1${ANSI.reset}`)
      .replace(/^#\s+(.*)$/, `${ANSI.bold}${ANSI.white}$1${ANSI.reset}`)
      .replace(/\*\*([^*]+)\*\*/g, `${ANSI.bold}$1${ANSI.reset}`)
      .replace(/`([^`]+)`/g, `${ANSI.brightYellow}$1${ANSI.reset}`);

    out.push(`  ${formatted}`);
  }

  return out.join("\n");
}

export function renderTuiBanner(ctx: AgentContext): void {
  const w = termWidth();
  const skillsCount = Object.keys(ctx.skills).length;
  const hasAgents = Boolean(loadAgentsMd(ctx.cwd));
  const permBadge = ctx.autoYes
    ? `${ANSI.brightYellow}auto-approve (--yes)${ANSI.reset}`
    : `${ANSI.brightGreen}interactive approval${ANSI.reset}`;

  const maxCwdLen = w - 12;
  const shortCwd =
    ctx.cwd.length > maxCwdLen
      ? "..." + ctx.cwd.slice(-(maxCwdLen - 3))
      : ctx.cwd;

  console.log("");
  console.log(boxTop("coding-harness", w, ANSI.cyan));
  console.log(
    boxRow(
      `${ANSI.bold}${ANSI.white}OpenCode-style Terminal UI${ANSI.reset}  ${ANSI.gray}•${ANSI.reset}  ${ANSI.cyan}${ctx.config.model}${ANSI.reset}`,
      w,
      ANSI.cyan
    )
  );
  console.log(
    boxRow(`${ANSI.gray}cwd:${ANSI.reset} ${shortCwd}`, w, ANSI.cyan)
  );
  console.log(
    boxRow(
      `${ANSI.gray}skills:${ANSI.reset} ${skillsCount}   ${ANSI.gray}AGENTS.md:${ANSI.reset} ${hasAgents ? `${ANSI.green}loaded${ANSI.reset}` : `${ANSI.gray}none${ANSI.reset}`}   ${ANSI.gray}safety:${ANSI.reset} ${permBadge}`,
      w,
      ANSI.cyan
    )
  );
  console.log(
    boxRow(
      `${ANSI.gray}commands: /help  /clear  /tokens  /compact  /exit  (Tab to autocomplete)${ANSI.reset}`,
      w,
      ANSI.cyan
    )
  );
  console.log(boxBottom(w, ANSI.cyan));
  console.log("");
}

export function renderTuiPromptPrefix(
  messages: Message[],
  ctx: AgentContext
): string {
  const est = estimateTokens(messages);
  const limit = ctx.config.contextLimitTokens;
  const pct = Math.min(100, Math.round((est / Math.max(1, limit)) * 100));
  const barWidth = 12;
  const filled = Math.round((pct / 100) * barWidth);
  const barColor =
    pct >= 85 ? ANSI.red : pct >= 60 ? ANSI.yellow : ANSI.green;
  const bar =
    barColor +
    "█".repeat(filled) +
    ANSI.gray +
    "░".repeat(barWidth - filled) +
    ANSI.reset;

  const statusLine = `${ANSI.gray}ctx [${bar}${ANSI.gray}] ~${est}/${limit} (${pct}%)  •  session: ${ctx.stats.promptTokens} in / ${ctx.stats.completionTokens} out${ANSI.reset}`;
  console.log(statusLine);
  return `${ANSI.bold}${ANSI.brightCyan}❯${ANSI.reset} `;
}

export function createTuiUI(ctx: AgentContext): HarnessUI {
  let spinnerTimer: ReturnType<typeof setInterval> | null = null;
  let spinnerIndex = 0;

  const stopSpinner = () => {
    if (spinnerTimer) {
      clearInterval(spinnerTimer);
      spinnerTimer = null;
      process.stderr.write("\r\x1b[2K");
    }
  };

  return {
    onUserMessage(): void {
      // User input is already echoed by readline in terminal mode.
    },
    onThinkingStart(): void {
      if (spinnerTimer) return;
      spinnerIndex = 0;
      const draw = () => {
        const frame = SPINNER_FRAMES[spinnerIndex % SPINNER_FRAMES.length];
        spinnerIndex += 1;
        process.stderr.write(
          `\r\x1b[2K${ANSI.cyan}${frame}${ANSI.reset} ${ANSI.gray}Thinking...${ANSI.reset}`
        );
      };
      draw();
      spinnerTimer = setInterval(draw, 80);
    },
    onThinkingEnd(): void {
      stopSpinner();
    },
    onAssistantMessage(content: string): void {
      stopSpinner();
      console.log("");
      console.log(
        `${ANSI.bold}${ANSI.brightGreen}● ASSISTANT${ANSI.reset}`
      );
      console.log(formatMarkdownAnsi(content || "(empty response)"));
      console.log("");
    },
    onToolStart(name: string, argsJson: string, isSubagent?: boolean): void {
      stopSpinner();
      const indent = isSubagent ? "    " : "  ";
      const badge = isSubagent
        ? `${ANSI.magenta}↳ subagent${ANSI.reset} `
        : "";
      const argsSummary = summarizeArgs(argsJson);
      console.error(
        `${indent}${badge}${ANSI.cyan}⚙ ${ANSI.bold}${name}${ANSI.reset}${ANSI.gray}(${argsSummary})${ANSI.reset}`
      );
    },
    onToolEnd(name: string, result: string, isSubagent?: boolean): void {
      const indent = isSubagent ? "      " : "    ";
      const { status, preview } = summarizeResult(result);
      const badge =
        status === "ok"
          ? `${ANSI.green}✓${ANSI.reset}`
          : status === "denied"
            ? `${ANSI.yellow}⊘${ANSI.reset}`
            : `${ANSI.red}✗${ANSI.reset}`;
      console.error(
        `${indent}${badge} ${ANSI.gray}${name}: ${preview}${ANSI.reset}`
      );
    },
    onUsage(_usage: TokenUsage, _stats: SessionStats): void {
      // Displayed in the live status bar before each prompt.
    },
    onSystemInfo(text: string): void {
      stopSpinner();
      console.log(`${ANSI.cyan}ℹ${ANSI.reset} ${text}`);
    },
    onCleared(): void {
      stopSpinner();
    },
    onCompacted(estimatedTokens: number): void {
      stopSpinner();
      console.error(
        `${ANSI.yellow}↻ Context compacted (~${estimatedTokens} tokens)${ANSI.reset}`
      );
    },
    onError(text: string): void {
      stopSpinner();
      console.error(`${ANSI.brightRed}✖ ${text}${ANSI.reset}`);
    },
    async askPermission(
      question: string,
      details?: PermissionDetails
    ): Promise<boolean> {
      stopSpinner();
      if (ctx.autoYes) return true;
      const w = termWidth();
      console.log("");
      console.log(boxTop("Permission Required", w, ANSI.yellow));
      if (details) {
        console.log(
          boxRow(
            `${ANSI.bold}${details.tool}${ANSI.reset}: ${details.target}`,
            w,
            ANSI.yellow
          )
        );
      } else {
        console.log(boxRow(question, w, ANSI.yellow));
      }
      console.log(boxBottom(w, ANSI.yellow));
      const answer = await ctx.reader.readLine(
        `${ANSI.brightYellow}Allow? [y/N]: ${ANSI.reset}`
      );
      if (answer === null) return false;
      const normalized = answer.trim().toLowerCase();
      return normalized === "y" || normalized === "yes";
    },
  };
}
