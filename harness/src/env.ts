import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { HarnessConfig } from "./types.js";

const DEFAULT_COMMAND_TIMEOUT_SEC = 30;
const DEFAULT_CONTEXT_LIMIT_TOKENS = 100_000;

/**
 * Reads KEY=VALUE pairs from a .env file into process.env without
 * overwriting variables that are already set in the environment.
 */
export function loadDotenv(filePath: string): void {
  if (!fs.existsSync(filePath)) return;

  let content: string;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return;
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;

    const eqIndex = line.indexOf("=");
    const key = line.slice(0, eqIndex).trim();
    if (!key) continue;

    const value = line
      .slice(eqIndex + 1)
      .trim()
      .replace(/^["']|["']$/g, "");

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function parsePositiveNumber(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

/**
 * Loads .env files (working directory first, then repo root) and returns
 * resolved harness configuration from environment variables.
 */
export function loadConfig(cwd: string): HarnessConfig {
  const srcDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(srcDir, "..", "..");

  loadDotenv(path.join(cwd, ".env"));
  loadDotenv(path.join(repoRoot, ".env"));

  return {
    baseUrl: (process.env.LLM_BASE_URL ?? "").trim(),
    apiKey: (process.env.LLM_API_KEY ?? "").trim(),
    model: (process.env.LLM_MODEL ?? "").trim(),
    commandTimeoutSec: parsePositiveNumber(
      process.env.LLM_COMMAND_TIMEOUT,
      DEFAULT_COMMAND_TIMEOUT_SEC
    ),
    contextLimitTokens: Math.floor(
      parsePositiveNumber(
        process.env.LLM_CONTEXT_LIMIT,
        DEFAULT_CONTEXT_LIMIT_TOKENS
      )
    ),
  };
}
