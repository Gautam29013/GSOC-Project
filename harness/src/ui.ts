import type { AgentContext, HarnessUI, TokenUsage } from "./types.js";

/**
 * Default plain CLI UI used for -p one-shot mode, piped stdin, and tests.
 */
export function createPlainUI(ctx: AgentContext): HarnessUI {
  return {
    onUserMessage(): void {
      // Plain mode already received the user line on stdin or -p.
    },
    onThinkingStart(): void {},
    onThinkingEnd(): void {},
    onAssistantMessage(content: string): void {
      console.log(content);
    },
    onToolStart(name: string, argsJson: string): void {
      console.error(`  -> ${name}(${argsJson})`);
    },
    onToolEnd(): void {},
    onUsage(usage: TokenUsage): void {
      const promptTokens = usage.prompt_tokens ?? 0;
      const completionTokens = usage.completion_tokens ?? 0;
      console.error(`[tokens: ${promptTokens} in, ${completionTokens} out]`);
    },
    onSystemInfo(text: string): void {
      console.log(text);
    },
    onError(text: string): void {
      console.error(text);
    },
    async askPermission(question: string): Promise<boolean> {
      if (ctx.autoYes) return true;
      const answer = await ctx.reader.readLine(`${question} [y/N] `);
      if (answer === null) return false;
      const normalized = answer.trim().toLowerCase();
      return normalized === "y" || normalized === "yes";
    },
  };
}
