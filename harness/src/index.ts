import { buildSystemPrompt, handleInput, runSubagent } from "./agent.js";
import { CliParseError, parseCliArgs } from "./cli.js";
import { loadConfig } from "./env.js";
import { createLineReader } from "./io.js";
import { LLMError } from "./llm.js";
import { loadSkills } from "./skills.js";
import {
  createTuiUI,
  renderTuiBanner,
  renderTuiPromptPrefix,
} from "./tui.js";
import type { AgentContext, Message } from "./types.js";
import { createPlainUI } from "./ui.js";
import { startWebServer } from "./web.js";

function resolveUiMode(
  requestedMode: "plain" | "tui" | "web" | null,
  hasPrompt: boolean
): "plain" | "tui" | "web" {
  if (requestedMode === "web") return "web";
  if (requestedMode === "plain") return "plain";

  const interactiveTty =
    Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY);
  if (requestedMode === "tui") {
    return interactiveTty ? "tui" : "plain";
  }

  if (
    hasPrompt ||
    process.env.HARNESS_TEST === "1" ||
    process.env.NO_COLOR === "1" ||
    !interactiveTty
  ) {
    return "plain";
  }

  return "tui";
}

async function main(): Promise<number> {
  let cli;
  try {
    cli = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    const msg =
      err instanceof CliParseError || err instanceof Error
        ? err.message
        : String(err);
    console.error(`Error: ${msg}`);
    return 1;
  }

  const cwd = process.cwd();
  const config = loadConfig(cwd);

  if (!config.baseUrl || !config.model) {
    console.error(
      "Error: please set LLM_BASE_URL and LLM_MODEL (see .env.example)."
    );
    return 1;
  }

  const skills = loadSkills(cwd);
  const mode = resolveUiMode(cli.mode, cli.prompt !== null);

  const slashCommands = [
    "/help",
    "/clear",
    "/tokens",
    "/compact",
    "/exit",
    ...Object.keys(skills).map((name) => `/${name}`),
  ];

  const reader = createLineReader(
    mode === "tui"
      ? {
          terminal: true,
          completer: (line: string): [string[], string] => {
            if (!line.startsWith("/")) return [[], line];
            const hits = slashCommands.filter((cmd) => cmd.startsWith(line));
            return [hits.length ? hits : slashCommands, line];
          },
        }
      : { terminal: false }
  );

  const ctx: AgentContext = {
    config,
    cwd,
    autoYes: cli.autoYes,
    reader,
    skills,
    stats: {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      requests: 0,
    },
  };
  ctx.runSubagent = (task: string) => runSubagent(task, ctx);

  if (mode === "tui") {
    ctx.ui = createTuiUI(ctx);
  } else if (mode === "plain") {
    ctx.ui = createPlainUI(ctx);
  }

  const messages: Message[] = [
    { role: "system", content: buildSystemPrompt(ctx) },
  ];

  try {
    if (mode === "web") {
      reader.close();
      await startWebServer(messages, ctx, cli.port);
      return 0;
    }

    if (cli.prompt !== null) {
      const outcome = await handleInput(cli.prompt, messages, ctx);
      return outcome === "unknown_command" ? 1 : 0;
    }

    if (mode === "tui") {
      renderTuiBanner(ctx);
    }

    while (true) {
      const promptPrefix =
        mode === "tui" ? renderTuiPromptPrefix(messages, ctx) : "> ";
      const line = await reader.readLine(promptPrefix);
      if (line === null) {
        break;
      }
      if (!line.trim()) {
        continue;
      }
      const outcome = await handleInput(line, messages, ctx);
      if (outcome === "exit") {
        break;
      }
    }

    return 0;
  } catch (err) {
    if (err instanceof LLMError) {
      console.error(`Error: ${err.message}`);
    } else if (err instanceof Error) {
      console.error(`Error: ${err.message}`);
    } else {
      console.error(`Error: ${String(err)}`);
    }
    return 1;
  } finally {
    reader.close();
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Error: ${msg}`);
    process.exitCode = 1;
  });
