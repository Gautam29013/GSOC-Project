import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { renderSkill } from "./skills.js";
import type { AgentContext, PermissionDetails, ToolDefinition } from "./types.js";

const MAX_OUTPUT_CHARS = 10_000;
const MAX_BUFFER_CHARS = 250_000;

export const BASE_TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "read_file",
      description:
        "Read a text file inside the current project folder and return its contents.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Path to the file, relative to the project folder.",
          },
        },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description:
        "Create a new file or replace an existing file with the given content. Creates missing parent directories.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Path to the file, relative to the project folder.",
          },
          content: {
            type: "string",
            description: "The complete text content to write to the file.",
          },
        },
        required: ["path", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_command",
      description:
        "Run a shell command inside the current project folder and return its exit code, stdout, and stderr.",
      parameters: {
        type: "object",
        properties: {
          command: {
            type: "string",
            description: "The shell command to run.",
          },
        },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "use_skill",
      description:
        "Load the full instructions for an available skill by name.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "The name of the skill to load.",
          },
        },
        required: ["name"],
      },
    },
  },
];

export const SUBAGENT_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: "run_subagent",
    description:
      "Delegate a focused or search-heavy sub-task to an isolated subagent with a fresh conversation history, returning only its final answer.",
    parameters: {
      type: "object",
      properties: {
        task: {
          type: "string",
          description: "Complete description of the task for the subagent to carry out.",
        },
      },
      required: ["task"],
    },
  },
};

export const ALL_TOOLS: ToolDefinition[] = [...BASE_TOOLS, SUBAGENT_TOOL];

export function truncateOutput(text: string, limit = MAX_OUTPUT_CHARS): string {
  if (text.length <= limit) return text;
  const omitted = text.length - limit;
  return `${text.slice(0, limit)}\n[output truncated: ${omitted} more characters]`;
}

/**
 * Resolves a target path safely inside cwd, preventing directory traversal
 * and symlink escapes outside the project directory.
 */
export function resolveSafePath(
  cwd: string,
  targetPath: string
): { ok: true; resolved: string } | { ok: false; error: string } {
  if (!targetPath || !targetPath.trim()) {
    return { ok: false, error: "Error: path must not be empty." };
  }

  let realCwd: string;
  try {
    realCwd = fs.realpathSync(cwd);
  } catch {
    realCwd = path.resolve(cwd);
  }

  const baseResolved = path.resolve(cwd);
  const candidate = path.resolve(baseResolved, targetPath);
  const lexicalRel = path.relative(baseResolved, candidate);

  if (lexicalRel.startsWith("..") || path.isAbsolute(lexicalRel)) {
    return {
      ok: false,
      error: `Error: access outside the working directory is not allowed: ${targetPath}`,
    };
  }

  // Verify the nearest existing ancestor (or the target itself) resolves inside realCwd.
  let probe = candidate;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }

  if (fs.existsSync(probe)) {
    try {
      const realProbe = fs.realpathSync(probe);
      const realRel = path.relative(realCwd, realProbe);
      if (realRel.startsWith("..") || path.isAbsolute(realRel)) {
        return {
          ok: false,
          error: `Error: path resolves outside the working directory: ${targetPath}`,
        };
      }
    } catch {
      return {
        ok: false,
        error: `Error: unable to verify path safely: ${targetPath}`,
      };
    }
  }

  return { ok: true, resolved: candidate };
}

export async function askPermission(
  ctx: AgentContext,
  question: string,
  details?: PermissionDetails
): Promise<boolean> {
  if (ctx.autoYes) return true;
  if (ctx.ui) {
    return await ctx.ui.askPermission(question, details);
  }
  const answer = await ctx.reader.readLine(`${question} [y/N] `);
  if (answer === null) return false;
  const normalized = answer.trim().toLowerCase();
  return normalized === "y" || normalized === "yes";
}

function readFileTool(ctx: AgentContext, args: Record<string, unknown>): string {
  const filePath = args.path;
  if (typeof filePath !== "string") {
    return "Error: 'path' argument must be a string.";
  }

  const safe = resolveSafePath(ctx.cwd, filePath);
  if (!safe.ok) return safe.error;

  try {
    const content = fs.readFileSync(safe.resolved, "utf8");
    return truncateOutput(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `Error: could not read file '${filePath}': ${msg}`;
  }
}

async function writeFileTool(
  ctx: AgentContext,
  args: Record<string, unknown>
): Promise<string> {
  const filePath = args.path;
  const content = args.content;

  if (typeof filePath !== "string") {
    return "Error: 'path' argument must be a string.";
  }
  if (typeof content !== "string") {
    return "Error: 'content' argument must be a string.";
  }

  const safe = resolveSafePath(ctx.cwd, filePath);
  if (!safe.ok) return safe.error;

  const allowed = await askPermission(
    ctx,
    `Allow write_file to ${filePath} (${content.length} characters)?`,
    { tool: "write_file", target: filePath }
  );
  if (!allowed) {
    return `Denied: the user did not allow writing to ${filePath}.`;
  }

  try {
    fs.mkdirSync(path.dirname(safe.resolved), { recursive: true });
    fs.writeFileSync(safe.resolved, content, "utf8");
    return `Wrote ${content.length} characters to ${filePath}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `Error: could not write file '${filePath}': ${msg}`;
  }
}

async function runCommandTool(
  ctx: AgentContext,
  args: Record<string, unknown>
): Promise<string> {
  const command = args.command;
  if (typeof command !== "string" || !command.trim()) {
    return "Error: 'command' argument must be a non-empty string.";
  }

  const allowed = await askPermission(
    ctx,
    `Allow run_command: ${command} ?`,
    { tool: "run_command", target: command }
  );
  if (!allowed) {
    return "Denied: the user did not allow this command.";
  }

  const timeoutSec = ctx.config.commandTimeoutSec;
  const timeoutMs = timeoutSec * 1000;

  return new Promise<string>((resolve) => {
    const isWindows = process.platform === "win32";
    let child;
    try {
      child = spawn(command, {
        shell: true,
        cwd: ctx.cwd,
        detached: !isWindows,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      resolve(`Error: failed to start command: ${msg}`);
      return;
    }

    let stdout = "";
    let stderr = "";
    let stdoutOverflow = false;
    let stderrOverflow = false;
    let timedOut = false;
    let settled = false;

    const killChild = () => {
      try {
        if (!isWindows && child.pid) {
          process.kill(-child.pid, "SIGKILL");
        } else {
          child.kill("SIGKILL");
        }
      } catch {
        try {
          child.kill("SIGKILL");
        } catch {
          // Process already exited.
        }
      }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killChild();
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_BUFFER_CHARS) {
        stdout += chunk.toString("utf8");
        if (stdout.length >= MAX_BUFFER_CHARS) {
          stdout = stdout.slice(0, MAX_BUFFER_CHARS);
          stdoutOverflow = true;
        }
      }
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_BUFFER_CHARS) {
        stderr += chunk.toString("utf8");
        if (stderr.length >= MAX_BUFFER_CHARS) {
          stderr = stderr.slice(0, MAX_BUFFER_CHARS);
          stderrOverflow = true;
        }
      }
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(`Error: command execution failed: ${err.message}`);
    });

    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (timedOut) {
        resolve(`Error: command timed out after ${timeoutSec} seconds`);
        return;
      }

      const exitStatus = code !== null ? String(code) : signal ?? "unknown";
      const parts: string[] = [`exit code: ${exitStatus}`];
      if (stdout) {
        parts.push(stdoutOverflow ? `${stdout}\n[stdout buffer limit reached]` : stdout);
      }
      if (stderr) {
        parts.push(stderrOverflow ? `${stderr}\n[stderr buffer limit reached]` : stderr);
      }

      resolve(truncateOutput(parts.join("\n")));
    });
  });
}

function useSkillTool(ctx: AgentContext, args: Record<string, unknown>): string {
  const name = args.name;
  if (typeof name !== "string" || !name.trim()) {
    return "Error: 'name' argument must be a non-empty string.";
  }

  const skill = ctx.skills[name.trim()];
  if (!skill) {
    const available = Object.keys(ctx.skills);
    const list = available.length > 0 ? available.join(", ") : "none";
    return `Error: unknown skill '${name}'. Available skills: ${list}`;
  }

  return renderSkill(skill, "");
}

async function runSubagentTool(
  ctx: AgentContext,
  args: Record<string, unknown>
): Promise<string> {
  const task = args.task;
  if (typeof task !== "string" || !task.trim()) {
    return "Error: 'task' argument must be a non-empty string.";
  }
  if (!ctx.runSubagent) {
    return "Error: run_subagent is not available inside a subagent.";
  }
  return await ctx.runSubagent(task);
}

export async function executeTool(
  name: string,
  argumentsJson: string,
  ctx: AgentContext
): Promise<string> {
  let args: unknown;
  try {
    args = argumentsJson.trim() ? JSON.parse(argumentsJson) : {};
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `Error: invalid JSON arguments for ${name}: ${msg}`;
  }

  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return `Error: arguments for ${name} must be a JSON object.`;
  }

  const argObj = args as Record<string, unknown>;

  try {
    switch (name) {
      case "read_file":
        return readFileTool(ctx, argObj);
      case "write_file":
        return await writeFileTool(ctx, argObj);
      case "run_command":
        return await runCommandTool(ctx, argObj);
      case "use_skill":
        return useSkillTool(ctx, argObj);
      case "run_subagent":
        return await runSubagentTool(ctx, argObj);
      default:
        return `Error: unknown tool '${name}'.`;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `Error: tool '${name}' failed: ${msg}`;
  }
}
