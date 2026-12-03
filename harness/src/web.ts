import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { estimateTokens, handleInput, loadAgentsMd } from "./agent.js";
import { LLMError } from "./llm.js";
import { resolveSafePath } from "./tools.js";
import type {
  AgentContext,
  HarnessUI,
  Message,
  PermissionDetails,
  SessionStats,
  TokenUsage,
} from "./types.js";
import { renderWebHtml } from "./webHtml.js";

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "__pycache__",
  ".venv",
]);

function listProjectFiles(cwd: string, maxFiles = 300): string[] {
  const results: string[] = [];

  function walk(dir: string, depth: number): void {
    if (depth > 4 || results.length >= maxFiles) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (IGNORED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        const rel = path.relative(cwd, full).split(path.sep).join("/");
        results.push(rel);
      }
    }
  }

  walk(cwd, 0);
  return results;
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => {
      raw += chunk.toString("utf8");
      if (raw.length > 1_000_000) {
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown
): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

export async function startWebServer(
  messages: Message[],
  ctx: AgentContext,
  port: number
): Promise<void> {
  const html = renderWebHtml();
  const clients = new Set<http.ServerResponse>();
  const eventHistory: Array<Record<string, unknown>> = [];
  let busy = false;
  let pendingPermission: {
    id: string;
    question: string;
    details?: PermissionDetails;
    resolve: (allow: boolean) => void;
  } | null = null;

  const broadcast = (event: Record<string, unknown>, persist = true) => {
    if (persist) {
      eventHistory.push(event);
      if (eventHistory.length > 500) {
        eventHistory.shift();
      }
    }
    const line = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of clients) {
      res.write(line);
    }
  };

  const ui: HarnessUI = {
    onUserMessage(content: string): void {
      broadcast({ type: "user", content });
    },
    onThinkingStart(): void {},
    onThinkingEnd(): void {},
    onAssistantMessage(content: string): void {
      broadcast({ type: "assistant", content });
    },
    onToolStart(name: string, argsJson: string, isSubagent?: boolean): void {
      broadcast({ type: "tool_start", name, argsJson, isSubagent: Boolean(isSubagent) });
    },
    onToolEnd(name: string, result: string): void {
      broadcast({ type: "tool_end", name, result });
    },
    onUsage(_usage: TokenUsage, stats: SessionStats): void {
      broadcast({
        type: "usage",
        estimatedTokens: estimateTokens(messages),
        stats: { ...stats },
      });
    },
    onSystemInfo(text: string): void {
      broadcast({ type: "info", text });
    },
    onCleared(): void {
      eventHistory.length = 0;
      broadcast({ type: "cleared" }, false);
      broadcast({
        type: "usage",
        estimatedTokens: estimateTokens(messages),
        stats: { ...ctx.stats },
      });
    },
    onCompacted(estimatedTokens: number): void {
      broadcast({
        type: "info",
        text: `Context compacted (~${estimatedTokens} tokens).`,
      });
      broadcast({
        type: "usage",
        estimatedTokens,
        stats: { ...ctx.stats },
      });
    },
    onError(text: string): void {
      broadcast({ type: "error", text });
    },
    askPermission(
      question: string,
      details?: PermissionDetails
    ): Promise<boolean> {
      if (ctx.autoYes) return Promise.resolve(true);
      return new Promise<boolean>((resolve) => {
        const id = crypto.randomUUID();
        pendingPermission = { id, question, details, resolve };
        broadcast(
          {
            type: "permission_request",
            permission: { id, question, details },
          },
          false
        );
      });
    },
  };

  ctx.ui = ui;

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");

    if (req.method === "GET" && reqUrl.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write(": connected\n\n");
      clients.add(res);
      req.on("close", () => {
        clients.delete(res);
      });
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/state") {
      sendJson(res, 200, {
        model: ctx.config.model,
        cwd: ctx.cwd,
        hasAgentsMd: Boolean(loadAgentsMd(ctx.cwd)),
        contextLimit: ctx.config.contextLimitTokens,
        estimatedTokens: estimateTokens(messages),
        autoYes: ctx.autoYes,
        stats: ctx.stats,
        busy,
        pendingPermission: pendingPermission
          ? {
              id: pendingPermission.id,
              question: pendingPermission.question,
              details: pendingPermission.details,
            }
          : null,
        skills: Object.values(ctx.skills).map((s) => ({
          name: s.name,
          description: s.description,
        })),
        events: eventHistory,
      });
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/files") {
      sendJson(res, 200, { files: listProjectFiles(ctx.cwd) });
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/file") {
      const rel = reqUrl.searchParams.get("path") || "";
      const safe = resolveSafePath(ctx.cwd, rel);
      if (!safe.ok) {
        sendJson(res, 400, { error: safe.error });
        return;
      }
      try {
        const content = fs.readFileSync(safe.resolved, "utf8");
        sendJson(res, 200, { content });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sendJson(res, 404, { error: `Error reading file: ${msg}` });
      }
      return;
    }

    if (req.method === "POST" && reqUrl.pathname === "/api/settings") {
      try {
        const body = await readJsonBody(req);
        if (typeof body.autoYes === "boolean") {
          ctx.autoYes = body.autoYes;
        }
        sendJson(res, 200, { autoYes: ctx.autoYes });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sendJson(res, 400, { error: msg });
      }
      return;
    }

    if (req.method === "POST" && reqUrl.pathname === "/api/permission") {
      try {
        const body = await readJsonBody(req);
        const id = typeof body.id === "string" ? body.id : "";
        const allow = Boolean(body.allow);
        if (pendingPermission && (!id || pendingPermission.id === id)) {
          const resolve = pendingPermission.resolve;
          pendingPermission = null;
          broadcast({ type: "permission_resolved" }, false);
          resolve(allow);
        }
        sendJson(res, 200, { ok: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sendJson(res, 400, { error: msg });
      }
      return;
    }

    if (req.method === "POST" && reqUrl.pathname === "/api/chat") {
      if (busy) {
        sendJson(res, 409, { error: "Agent is busy with an active request." });
        return;
      }
      let input = "";
      try {
        const body = await readJsonBody(req);
        input = typeof body.input === "string" ? body.input.trim() : "";
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sendJson(res, 400, { error: msg });
        return;
      }
      if (!input) {
        sendJson(res, 400, { error: "Input must not be empty." });
        return;
      }

      busy = true;
      broadcast({ type: "busy", busy: true }, false);
      sendJson(res, 202, { accepted: true });

      void (async () => {
        try {
          if (input === "/exit") {
            ui.onSystemInfo(
              "Session note: /exit received (Web UI remains open; press Ctrl+C in terminal to stop the server)."
            );
            return;
          }
          await handleInput(input, messages, ctx);
        } catch (err) {
          if (err instanceof LLMError || err instanceof Error) {
            ui.onError(err.message);
          } else {
            ui.onError(String(err));
          }
        } finally {
          if (pendingPermission) {
            const resolve = pendingPermission.resolve;
            pendingPermission = null;
            broadcast({ type: "permission_resolved" }, false);
            resolve(false);
          }
          busy = false;
          broadcast({
            type: "usage",
            estimatedTokens: estimateTokens(messages),
            stats: { ...ctx.stats },
          });
          broadcast({ type: "busy", busy: false }, false);
        }
      })();
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  });

  await new Promise<void>((resolve, reject) => {
    server.on("error", (err) => {
      reject(err);
    });
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address();
      const boundPort =
        addr && typeof addr === "object" ? addr.port : port;
      console.log(`coding-harness Web UI running at http://127.0.0.1:${boundPort}`);
      console.log(`Working directory: ${ctx.cwd}`);
      console.log(`Model: ${ctx.config.model}`);
      console.log("Press Ctrl+C to stop.");
    });

    const shutdown = () => {
      for (const client of clients) {
        client.end();
      }
      clients.clear();
      server.close(() => resolve());
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  });
}
