import type { UiMode } from "./types.js";

export interface CliOptions {
  prompt: string | null;
  autoYes: boolean;
  mode: UiMode | null;
  port: number;
}

export class CliParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CliParseError";
  }
}

const DEFAULT_WEB_PORT = 4173;

function parsePort(raw: string): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new CliParseError(`Invalid port number: ${raw}`);
  }
  return parsed;
}

/**
 * Parses CLI flags (-p <prompt>, --yes, --web, --tui, --plain, --port <n>) in any order.
 */
export function parseCliArgs(argv: string[]): CliOptions {
  let prompt: string | null = null;
  let autoYes = false;
  let mode: UiMode | null = null;
  let port = DEFAULT_WEB_PORT;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--yes" || arg === "-y") {
      autoYes = true;
    } else if (arg === "--web" || arg === "--ui") {
      mode = "web";
    } else if (arg === "--tui") {
      mode = "tui";
    } else if (arg === "--plain") {
      mode = "plain";
    } else if (arg === "--port") {
      if (i + 1 >= argv.length) {
        throw new CliParseError("Missing value for --port.");
      }
      port = parsePort(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--port=")) {
      port = parsePort(arg.slice("--port=".length));
    } else if (arg === "-p" || arg === "--prompt") {
      if (i + 1 >= argv.length) {
        throw new CliParseError(`Missing value for ${arg}.`);
      }
      prompt = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--prompt=")) {
      prompt = arg.slice("--prompt=".length);
    } else if (arg.startsWith("-")) {
      throw new CliParseError(`Unknown flag: ${arg}`);
    } else if (prompt === null) {
      prompt = arg;
    }
  }

  return { prompt, autoYes, mode, port };
}
