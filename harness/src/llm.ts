import type {
  ChatCompletionResponse,
  HarnessConfig,
  Message,
  TokenUsage,
  ToolDefinition,
} from "./types.js";

const RETRY_DELAYS_MS = [1000, 1500]; // Total 2.5s <= 5s contract limit
const REQUEST_TIMEOUT_MS = 120_000;

export class LLMError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LLMError";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatNetworkError(err: unknown): string {
  if (!(err instanceof Error)) {
    return String(err);
  }
  const cause = (err as Error & { cause?: unknown }).cause;
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: string }).code;
    return code ? `${err.message} (${code}: ${cause.message})` : `${err.message} (${cause.message})`;
  }
  if (cause && typeof cause === "object" && "code" in cause) {
    return `${err.message} (${String((cause as { code: unknown }).code)})`;
  }
  return err.message;
}

/**
 * Sends a Chat Completions POST request with native fetch, retrying briefly
 * on HTTP 429 and throwing LLMError on HTTP/network/JSON failures.
 */
export async function callLLM(
  config: HarnessConfig,
  messages: Message[],
  tools?: ToolDefinition[],
  onUsage?: (usage: TokenUsage) => void
): Promise<ChatCompletionResponse> {
  const url = config.baseUrl.replace(/\/+$/, "") + "/chat/completions";
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
  };
  if (tools && tools.length > 0) {
    body.tools = tools;
  }

  const maxAttempts = RETRY_DELAYS_MS.length + 1;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
          "User-Agent": "coding-harness-ts/1.0",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new LLMError(`Could not reach the LLM server: ${formatNetworkError(err)}`);
    }

    if (response.status === 429 && attempt < RETRY_DELAYS_MS.length) {
      await sleep(RETRY_DELAYS_MS[attempt]);
      continue;
    }

    if (!response.ok) {
      let errBody = "";
      try {
        errBody = await response.text();
      } catch {
        errBody = "";
      }
      const detail = errBody.trim() ? `: ${errBody.trim()}` : "";
      throw new LLMError(`API error ${response.status}${detail}`);
    }

    let data: ChatCompletionResponse;
    try {
      data = (await response.json()) as ChatCompletionResponse;
    } catch (err) {
      throw new LLMError(`Invalid JSON response from server: ${formatNetworkError(err)}`);
    }

    if (!data || !Array.isArray(data.choices) || data.choices.length === 0 || !data.choices[0]?.message) {
      throw new LLMError("Malformed API response: missing choices[0].message.");
    }

    if (data.usage) {
      if (onUsage) {
        onUsage(data.usage);
      } else {
        const promptTokens = data.usage.prompt_tokens ?? 0;
        const completionTokens = data.usage.completion_tokens ?? 0;
        console.error(`[tokens: ${promptTokens} in, ${completionTokens} out]`);
      }
    }

    return data;
  }

  throw new LLMError("API error 429: rate limit exceeded after retries.");
}
