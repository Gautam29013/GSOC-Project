export interface ToolCallFunction {
  name: string;
  arguments: string;
}

export interface ToolCall {
  id: string;
  type: string;
  function: ToolCallFunction;
}

export type Message =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, { type: string; description: string }>;
      required: string[];
    };
  };
}

export interface TokenUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

export interface ChatCompletionResponse {
  choices?: Array<{
    index?: number;
    message?: {
      role?: string;
      content?: string | null;
      tool_calls?: Array<{
        id: string;
        type?: string;
        function: {
          name: string;
          arguments: string | Record<string, unknown>;
        };
      }>;
    };
    finish_reason?: string;
  }>;
  usage?: TokenUsage;
}

export interface HarnessConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  commandTimeoutSec: number;
  contextLimitTokens: number;
}

export interface Skill {
  name: string;
  description: string;
  instructions: string;
  folder: string;
}

export interface LineReader {
  readLine(promptText?: string): Promise<string | null>;
  close(): void;
}

export type UiMode = "plain" | "tui" | "web";

export interface SessionStats {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  requests: number;
}

export interface PermissionDetails {
  tool: "write_file" | "run_command";
  target: string;
}

export interface HarnessUI {
  onUserMessage(content: string): void;
  onThinkingStart(): void;
  onThinkingEnd(): void;
  onAssistantMessage(content: string): void;
  onToolStart(name: string, argsJson: string, isSubagent?: boolean): void;
  onToolEnd(name: string, result: string, isSubagent?: boolean): void;
  onUsage(usage: TokenUsage, stats: SessionStats): void;
  onSystemInfo(text: string): void;
  onCleared?(): void;
  onCompacted?(estimatedTokens: number): void;
  onError(text: string): void;
  askPermission(question: string, details?: PermissionDetails): Promise<boolean>;
}

export interface AgentContext {
  config: HarnessConfig;
  cwd: string;
  autoYes: boolean;
  reader: LineReader;
  skills: Record<string, Skill>;
  stats: SessionStats;
  ui?: HarnessUI;
  isSubagent?: boolean;
  runSubagent?: (task: string) => Promise<string>;
}
