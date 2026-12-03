import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { callLLM } from "./llm.js";
import { renderSkill } from "./skills.js";
import { ALL_TOOLS, BASE_TOOLS, executeTool } from "./tools.js";
import type {
  AgentContext,
  Message,
  TokenUsage,
  ToolCall,
  ToolDefinition,
} from "./types.js";

const MAX_STEPS = 20;

export function loadAgentsMd(cwd: string): string | null {
  const agentsPath = path.join(cwd, "AGENTS.md");
  try {
    if (!fs.existsSync(agentsPath) || !fs.statSync(agentsPath).isFile()) {
      return null;
    }
    const text = fs.readFileSync(agentsPath, "utf8").trim();
    return text || null;
  } catch {
    return null;
  }
}

export function buildSystemPrompt(
  ctx: AgentContext,
  options: { isSubagent?: boolean } = {}
): string {
  const lines: string[] = [
    "You are a helpful coding assistant running in the user's terminal.",
    `The current working directory is ${ctx.cwd}. The operating system is ${os.type()} (${process.platform}).`,
    "Guidelines:",
    "- Use read_file to inspect files before answering questions about them.",
    "- To create or update a file, write its complete content with write_file.",
    "- After writing code, run it or its tests with run_command when helpful to verify it works.",
    "- Keep your answers clear and concise.",
  ];

  if (!options.isSubagent) {
    lines.push(
      "- For broad codebase searches or self-contained subtasks that would read many files, consider delegating to run_subagent."
    );
  }

  const skillList = Object.values(ctx.skills);
  if (skillList.length > 0) {
    lines.push("");
    lines.push(
      "Available skills (load a skill's full instructions with use_skill when relevant):"
    );
    for (const skill of skillList) {
      lines.push(`- ${skill.name}: ${skill.description}`);
    }
  }

  const agentsInstructions = loadAgentsMd(ctx.cwd);
  if (agentsInstructions) {
    lines.push("");
    lines.push("Project instructions (from AGENTS.md):");
    lines.push(agentsInstructions);
  }

  if (options.isSubagent) {
    lines.push("");
    lines.push(
      "You are running as a subagent. Complete the assigned task and reply with a concise summary of the result."
    );
  }

  return lines.join("\n");
}

export function formatHelpText(ctx: AgentContext): string {
  const lines = [
    "Commands:",
    "  /help     - Show available commands and skills",
    "  /clear    - Clear conversation history",
    "  /tokens   - Show estimated token usage of the current history",
    "  /compact  - Summarize older messages to shrink history",
    "  /exit     - Exit the program",
  ];

  const skillList = Object.values(ctx.skills);
  if (skillList.length > 0) {
    lines.push("Skills:");
    for (const skill of skillList) {
      lines.push(`  /${skill.name} - ${skill.description}`);
    }
  }

  return lines.join("\n");
}

export function estimateTokens(messages: Message[]): number {
  return Math.ceil(JSON.stringify(messages).length / 4);
}

function recordUsage(ctx: AgentContext, usage: TokenUsage): void {
  const inTok = usage.prompt_tokens ?? 0;
  const outTok = usage.completion_tokens ?? 0;
  const totTok = usage.total_tokens ?? inTok + outTok;

  ctx.stats.promptTokens += inTok;
  ctx.stats.completionTokens += outTok;
  ctx.stats.totalTokens += totTok;
  ctx.stats.requests += 1;

  if (ctx.ui) {
    ctx.ui.onUsage(usage, ctx.stats);
  } else {
    console.error(`[tokens: ${inTok} in, ${outTok} out]`);
  }
}

/**
 * Compacts messages between the system message and the newest user message
 * (keeping tool-call/result pairs intact) when history exceeds LLM_CONTEXT_LIMIT.
 */
export async function compactMessages(
  messages: Message[],
  ctx: AgentContext,
  force = false
): Promise<boolean> {
  const estimated = estimateTokens(messages);
  if (!force && estimated <= ctx.config.contextLimitTokens) {
    return false;
  }

  // Find the index of the newest user message so we never drop it or split tool pairs.
  let keepFromIndex = messages.length - 1;
  while (keepFromIndex > 1 && messages[keepFromIndex]?.role !== "user") {
    keepFromIndex -= 1;
  }

  if (keepFromIndex <= 1) {
    return false;
  }

  const systemMsg = messages[0];
  const olderMessages = messages.slice(1, keepFromIndex);
  const retainedTail = messages.slice(keepFromIndex);

  const summaryPrompt: Message[] = [
    {
      role: "system",
      content:
        "Summarize this conversation concisely. Keep all important facts, decisions, user preferences, and file names.",
    },
    {
      role: "user",
      content: JSON.stringify(olderMessages),
    },
  ];

  const summaryResponse = await callLLM(
    ctx.config,
    summaryPrompt,
    undefined,
    (usage) => recordUsage(ctx, usage)
  );
  const summaryText =
    summaryResponse.choices?.[0]?.message?.content?.trim() ||
    "Earlier conversation compacted.";

  messages.splice(
    0,
    messages.length,
    systemMsg,
    {
      role: "user",
      content: `Summary of the earlier conversation:\n${summaryText}`,
    },
    {
      role: "assistant",
      content: "Understood.",
    },
    ...retainedTail
  );

  ctx.ui?.onCompacted?.(estimateTokens(messages));
  return true;
}

export async function runSubagent(
  task: string,
  parentCtx: AgentContext
): Promise<string> {
  const subCtx: AgentContext = {
    ...parentCtx,
    isSubagent: true,
    runSubagent: undefined,
  };
  const subMessages: Message[] = [
    { role: "system", content: buildSystemPrompt(subCtx, { isSubagent: true }) },
    { role: "user", content: task },
  ];
  return await agentLoop(subMessages, BASE_TOOLS, subCtx);
}

export async function agentLoop(
  messages: Message[],
  tools: ToolDefinition[],
  ctx: AgentContext
): Promise<string> {
  for (let step = 0; step < MAX_STEPS; step += 1) {
    ctx.ui?.onThinkingStart();
    let response;
    try {
      response = await callLLM(ctx.config, messages, tools, (usage) =>
        recordUsage(ctx, usage)
      );
    } finally {
      ctx.ui?.onThinkingEnd();
    }

    const rawMsg = response.choices?.[0]?.message;
    const rawToolCalls = rawMsg?.tool_calls;

    if (!rawToolCalls || rawToolCalls.length === 0) {
      const content = rawMsg?.content ?? "";
      messages.push({ role: "assistant", content });
      return content;
    }

    const normalizedCalls: ToolCall[] = rawToolCalls.map((tc) => ({
      id: tc.id,
      type: tc.type || "function",
      function: {
        name: tc.function.name,
        arguments:
          typeof tc.function.arguments === "string"
            ? tc.function.arguments
            : JSON.stringify(tc.function.arguments ?? {}),
      },
    }));

    // Preserve only role, content, and tool_calls on the assistant message.
    messages.push({
      role: "assistant",
      content: rawMsg?.content ?? null,
      tool_calls: normalizedCalls,
    });

    for (const call of normalizedCalls) {
      if (ctx.ui) {
        ctx.ui.onToolStart(
          call.function.name,
          call.function.arguments,
          ctx.isSubagent
        );
      } else {
        console.error(`  -> ${call.function.name}(${call.function.arguments})`);
      }

      const result = await executeTool(
        call.function.name,
        call.function.arguments,
        ctx
      );

      ctx.ui?.onToolEnd(call.function.name, result, ctx.isSubagent);

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: String(result),
      });
    }
  }

  return "Stopped: reached the step limit.";
}

export type InputOutcome = "continue" | "exit" | "unknown_command";

export async function handleInput(
  rawLine: string,
  messages: Message[],
  ctx: AgentContext
): Promise<InputOutcome> {
  const line = rawLine.trim();
  if (!line) return "continue";

  let userPrompt = line;

  if (line.startsWith("/")) {
    const spaceIdx = line.search(/\s/);
    const command = spaceIdx === -1 ? line : line.slice(0, spaceIdx);
    const rest = spaceIdx === -1 ? "" : line.slice(spaceIdx + 1).trim();

    if (command === "/exit") {
      return "exit";
    }
    if (command === "/clear") {
      messages.length = 1;
      if (ctx.ui) {
        ctx.ui.onCleared?.();
        ctx.ui.onSystemInfo("Conversation cleared.");
      } else {
        console.log("Conversation cleared.");
      }
      return "continue";
    }
    if (command === "/help") {
      const help = formatHelpText(ctx);
      if (ctx.ui) {
        ctx.ui.onSystemInfo(help);
      } else {
        console.log(help);
      }
      return "continue";
    }
    if (command === "/tokens") {
      const msg = `Estimated history size: ~${estimateTokens(messages)} tokens (limit: ${ctx.config.contextLimitTokens})`;
      if (ctx.ui) {
        ctx.ui.onSystemInfo(msg);
      } else {
        console.log(msg);
      }
      return "continue";
    }
    if (command === "/compact") {
      const compacted = await compactMessages(messages, ctx, true);
      const msg = compacted
        ? "Conversation compacted."
        : "Nothing to compact yet.";
      if (ctx.ui) {
        ctx.ui.onSystemInfo(msg);
      } else {
        console.log(msg);
      }
      return "continue";
    }

    const skillName = command.slice(1);
    const skill = ctx.skills[skillName];
    if (!skill) {
      const errMsg = `Unknown command: ${command}`;
      if (ctx.ui) {
        ctx.ui.onError(errMsg);
      } else {
        console.error(errMsg);
      }
      return "unknown_command";
    }

    userPrompt = renderSkill(skill, rest);
  }

  ctx.ui?.onUserMessage(line);
  messages.push({ role: "user", content: userPrompt });
  await compactMessages(messages, ctx);
  const reply = await agentLoop(messages, ALL_TOOLS, ctx);
  if (ctx.ui) {
    ctx.ui.onAssistantMessage(reply);
  } else {
    console.log(reply);
  }
  return "continue";
}
