import readline from "node:readline";
import type { LineReader } from "./types.js";

export interface LineReaderOptions {
  terminal?: boolean;
  completer?: (line: string) => [string[], string];
}

/**
 * Creates a single shared stdin line reader for the whole process lifetime
 * so piped inputs are never lost between chat turns and permission prompts.
 */
export function createLineReader(options: LineReaderOptions = {}): LineReader {
  const terminal = options.terminal ?? false;
  const rl = readline.createInterface({
    input: process.stdin,
    output: terminal ? process.stdout : undefined,
    terminal,
    completer: terminal ? options.completer : undefined,
  });

  if (terminal) {
    // Handle Ctrl+C gracefully during prompt without dumping a stack trace.
    rl.on("SIGINT", () => {
      rl.close();
    });
  }

  const iterator = rl[Symbol.asyncIterator]();
  let closed = false;

  return {
    async readLine(promptText?: string): Promise<string | null> {
      if (closed) return null;
      if (terminal) {
        if (promptText !== undefined) {
          rl.setPrompt(promptText);
          rl.prompt();
        }
      } else if (promptText) {
        process.stdout.write(promptText);
      }
      try {
        const { value, done } = await iterator.next();
        if (done) {
          closed = true;
          return null;
        }
        return value;
      } catch {
        closed = true;
        return null;
      }
    },
    close(): void {
      if (!closed) {
        closed = true;
        rl.close();
      }
    },
  };
}
