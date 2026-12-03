export function renderWebHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>coding-harness — Web UI</title>
  <style>
    :root {
      --bg: #0b0e14;
      --surface: #111622;
      --surface-2: #171e2e;
      --border: #232d42;
      --text: #e5ecf6;
      --muted: #8b9bb4;
      --accent: #38bdf8;
      --green: #34d399;
      --amber: #fbbf24;
      --red: #f87171;
      --purple: #c084fc;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      font-size: 14px;
      line-height: 1.5;
    }
    .layout {
      display: grid;
      grid-template-columns: 300px 1fr;
      height: 100vh;
      overflow: hidden;
    }
    .sidebar {
      background: var(--surface);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .sidebar-header {
      padding: 16px;
      border-bottom: 1px solid var(--border);
    }
    .brand {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .brand-title {
      font-weight: 700;
      font-size: 15px;
      letter-spacing: 0.2px;
      color: #fff;
    }
    .status-pill {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(52, 211, 153, 0.12);
      color: var(--green);
      border: 1px solid rgba(52, 211, 153, 0.3);
    }
    .status-pill.busy {
      background: rgba(56, 189, 248, 0.14);
      color: var(--accent);
      border-color: rgba(56, 189, 248, 0.35);
    }
    .status-pill.waiting {
      background: rgba(251, 191, 36, 0.14);
      color: var(--amber);
      border-color: rgba(251, 191, 36, 0.35);
    }
    .meta-line {
      font-size: 12px;
      color: var(--muted);
      word-break: break-all;
      margin-top: 3px;
    }
    .meta-line code {
      font-family: var(--mono);
      color: var(--accent);
      font-size: 11.5px;
    }
    .sidebar-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .panel {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
    }
    .panel-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      font-weight: 700;
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .meter-track {
      height: 7px;
      border-radius: 999px;
      background: #0b0e14;
      overflow: hidden;
      border: 1px solid var(--border);
      margin: 6px 0;
    }
    .meter-fill {
      height: 100%;
      width: 0%;
      background: var(--green);
      transition: width 0.25s ease, background 0.25s ease;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-top: 8px;
    }
    .stat-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 6px;
      text-align: center;
    }
    .stat-val {
      font-family: var(--mono);
      font-weight: 700;
      font-size: 13px;
      color: #fff;
    }
    .stat-lbl {
      font-size: 10px;
      color: var(--muted);
    }
    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 10px;
      font-size: 12px;
      color: var(--text);
    }
    .btn {
      background: var(--surface-2);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
    }
    .btn:hover:not(:disabled) {
      border-color: var(--accent);
      background: #1c263b;
    }
    .btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .btn-primary {
      background: var(--accent);
      color: #06121f;
      border-color: var(--accent);
    }
    .btn-primary:hover:not(:disabled) {
      background: #7dd3fc;
      border-color: #7dd3fc;
    }
    .btn-allow {
      background: var(--green);
      color: #041c13;
      border-color: var(--green);
    }
    .btn-allow:hover:not(:disabled) {
      background: #6ee7b7;
    }
    .btn-deny {
      background: rgba(248, 113, 113, 0.15);
      color: var(--red);
      border-color: rgba(248, 113, 113, 0.4);
    }
    .btn-deny:hover:not(:disabled) {
      background: rgba(248, 113, 113, 0.25);
    }
    .actions-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    .list-item {
      padding: 6px 8px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
      border: 1px solid transparent;
      transition: background 0.12s, border-color 0.12s;
    }
    .list-item:hover {
      background: var(--surface);
      border-color: var(--border);
    }
    .skill-name {
      font-family: var(--mono);
      color: var(--accent);
      font-weight: 600;
    }
    .skill-desc {
      color: var(--muted);
      font-size: 11px;
      margin-top: 2px;
    }
    .file-item {
      font-family: var(--mono);
      font-size: 11.5px;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .main {
      display: flex;
      flex-direction: column;
      height: 100vh;
      overflow: hidden;
    }
    .messages {
      flex: 1;
      overflow-y: auto;
      padding: 20px 28px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .empty-state {
      margin: auto;
      max-width: 520px;
      text-align: center;
      color: var(--muted);
    }
    .empty-state h2 {
      color: #fff;
      margin: 0 0 8px;
      font-size: 20px;
    }
    .msg-card {
      max-width: 900px;
      width: 100%;
      margin: 0 auto;
      border-radius: 10px;
      padding: 12px 16px;
      border: 1px solid var(--border);
      background: var(--surface);
    }
    .msg-card.user {
      background: #132238;
      border-color: #214068;
    }
    .msg-card.assistant {
      background: var(--surface);
    }
    .msg-card.info {
      background: rgba(56, 189, 248, 0.08);
      border-color: rgba(56, 189, 248, 0.25);
    }
    .msg-card.error {
      background: rgba(248, 113, 113, 0.1);
      border-color: rgba(248, 113, 113, 0.35);
      color: #fecaca;
    }
    .msg-role {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 6px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .msg-card.user .msg-role { color: var(--accent); }
    .msg-card.assistant .msg-role { color: var(--green); }
    .msg-card.info .msg-role { color: var(--accent); }
    .msg-card.error .msg-role { color: var(--red); }
    .msg-body {
      white-space: pre-wrap;
      word-break: break-word;
    }
    .msg-body pre {
      background: #090c11;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
      overflow-x: auto;
      font-family: var(--mono);
      font-size: 12.5px;
      margin: 8px 0;
      white-space: pre;
    }
    .msg-body code.inline {
      font-family: var(--mono);
      background: rgba(255, 255, 255, 0.07);
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 12.5px;
      color: #fde68a;
    }
    .tool-card {
      max-width: 900px;
      width: 100%;
      margin: 0 auto;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-left: 3px solid var(--accent);
      border-radius: 8px;
      padding: 10px 14px;
      font-size: 12.5px;
    }
    .tool-card.subagent {
      margin-left: auto;
      width: calc(100% - 24px);
      max-width: 876px;
      border-left-color: var(--purple);
    }
    .tool-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      cursor: pointer;
    }
    .tool-title {
      font-family: var(--mono);
      font-weight: 600;
      color: #fff;
      display: flex;
      align-items: center;
      gap: 8px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .badge {
      font-size: 10.5px;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 999px;
      text-transform: uppercase;
    }
    .badge.running { background: rgba(56,189,248,0.16); color: var(--accent); }
    .badge.ok { background: rgba(52,211,153,0.16); color: var(--green); }
    .badge.denied { background: rgba(251,191,36,0.16); color: var(--amber); }
    .badge.error { background: rgba(248,113,113,0.16); color: var(--red); }
    .badge.sub { background: rgba(192,132,252,0.16); color: var(--purple); }
    .tool-details {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--border);
      display: none;
    }
    .tool-card.open .tool-details {
      display: block;
    }
    .tool-details pre {
      margin: 4px 0 0;
      background: #090c11;
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px;
      max-height: 260px;
      overflow: auto;
      font-family: var(--mono);
      font-size: 11.5px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .perm-banner {
      max-width: 900px;
      width: 100%;
      margin: 0 auto 10px;
      background: rgba(251, 191, 36, 0.12);
      border: 1px solid rgba(251, 191, 36, 0.45);
      border-radius: 10px;
      padding: 12px 16px;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .perm-banner.visible {
      display: flex;
    }
    .perm-text {
      font-size: 13px;
    }
    .perm-text code {
      font-family: var(--mono);
      color: var(--amber);
    }
    .perm-actions {
      display: flex;
      gap: 8px;
      flex-shrink: 0;
    }
    .composer-wrap {
      border-top: 1px solid var(--border);
      background: var(--surface);
      padding: 12px 28px 16px;
    }
    .composer-inner {
      max-width: 900px;
      margin: 0 auto;
      position: relative;
    }
    .slash-menu {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 0;
      right: 0;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 6px;
      display: none;
      max-height: 220px;
      overflow-y: auto;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      z-index: 10;
    }
    .slash-menu.visible { display: block; }
    .composer-box {
      display: flex;
      gap: 10px;
      align-items: flex-end;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .composer-box:focus-within {
      border-color: var(--accent);
    }
    textarea {
      flex: 1;
      background: transparent;
      border: none;
      outline: none;
      color: var(--text);
      font-family: var(--sans);
      font-size: 14px;
      resize: none;
      min-height: 24px;
      max-height: 160px;
      line-height: 1.45;
    }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.65);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 24px;
      z-index: 50;
    }
    .modal-backdrop.visible { display: flex; }
    .modal {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      width: min(820px, 100%);
      max-height: 82vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .modal-head {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: var(--mono);
      font-size: 13px;
    }
    .modal-body {
      padding: 14px 16px;
      overflow: auto;
      font-family: var(--mono);
      font-size: 12.5px;
      white-space: pre-wrap;
      margin: 0;
    }
    @media (max-width: 820px) {
      .layout { grid-template-columns: 1fr; }
      .sidebar { display: none; }
    }
  </style>
</head>
<body>
  <div class="layout">
    <aside class="sidebar">
      <div class="sidebar-header">
        <div class="brand">
          <span class="brand-title">coding-harness</span>
          <span id="statusPill" class="status-pill">Ready</span>
        </div>
        <div class="meta-line">Model: <code id="modelName">-</code></div>
        <div class="meta-line">CWD: <code id="cwdPath">-</code></div>
        <div class="meta-line">AGENTS.md: <code id="agentsBadge">none</code></div>
      </div>

      <div class="sidebar-scroll">
        <div class="panel">
          <div class="panel-title">
            <span>Context &amp; Tokens</span>
            <span id="ctxPct">0%</span>
          </div>
          <div class="meter-track"><div id="ctxBar" class="meter-fill"></div></div>
          <div id="ctxText" class="meta-line">~0 / 100000 tokens</div>
          <div class="stats-grid">
            <div class="stat-box"><div id="statIn" class="stat-val">0</div><div class="stat-lbl">IN</div></div>
            <div class="stat-box"><div id="statOut" class="stat-val">0</div><div class="stat-lbl">OUT</div></div>
            <div class="stat-box"><div id="statReq" class="stat-val">0</div><div class="stat-lbl">REQ</div></div>
          </div>
          <div class="toggle-row">
            <span>Auto-approve (--yes)</span>
            <button id="autoYesBtn" class="btn" type="button">OFF</button>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title"><span>Session Actions</span></div>
          <div class="actions-grid">
            <button class="btn" type="button" onclick="sendInput('/help')">/help</button>
            <button class="btn" type="button" onclick="sendInput('/tokens')">/tokens</button>
            <button class="btn" type="button" onclick="sendInput('/compact')">/compact</button>
            <button class="btn" type="button" onclick="sendInput('/clear')">/clear</button>
          </div>
        </div>

        <div class="panel">
          <div class="panel-title"><span>Skills</span><span id="skillCount">0</span></div>
          <div id="skillsList"><div class="meta-line">No skills found</div></div>
        </div>

        <div class="panel">
          <div class="panel-title">
            <span>Project Files</span>
            <button class="btn" style="padding:2px 6px;font-size:10px" type="button" onclick="refreshFiles()">Refresh</button>
          </div>
          <div id="filesList"><div class="meta-line">Loading...</div></div>
        </div>
      </div>
    </aside>

    <main class="main">
      <div id="messages" class="messages">
        <div class="empty-state" id="emptyState">
          <h2>TypeScript Coding Assistant</h2>
          <p>Ask me to inspect files, write code, run tests, or load a skill with <code>/skill-name</code>.</p>
        </div>
      </div>

      <div class="composer-wrap">
        <div id="permBanner" class="perm-banner">
          <div class="perm-text">
            <strong>Permission Required:</strong> <span id="permQuestion"></span>
          </div>
          <div class="perm-actions">
            <button id="permAllowBtn" class="btn btn-allow" type="button">Allow (y)</button>
            <button id="permDenyBtn" class="btn btn-deny" type="button">Deny (n)</button>
          </div>
        </div>

        <div class="composer-inner">
          <div id="slashMenu" class="slash-menu"></div>
          <form id="chatForm" class="composer-box">
            <textarea id="promptInput" rows="1" placeholder="Ask anything, or type / for commands and skills..."></textarea>
            <button id="sendBtn" class="btn btn-primary" type="submit">Send</button>
          </form>
        </div>
      </div>
    </main>
  </div>

  <div id="fileModal" class="modal-backdrop" onclick="if (event.target === this) closeModal()">
    <div class="modal">
      <div class="modal-head">
        <span id="modalTitle"></span>
        <button class="btn" type="button" onclick="closeModal()">Close</button>
      </div>
      <pre id="modalBody" class="modal-body"></pre>
    </div>
  </div>

  <script>
    const state = {
      busy: false,
      autoYes: false,
      skills: [],
      pendingPermission: null,
      contextLimit: 100000,
    };

    const els = {
      messages: document.getElementById("messages"),
      emptyState: document.getElementById("emptyState"),
      statusPill: document.getElementById("statusPill"),
      modelName: document.getElementById("modelName"),
      cwdPath: document.getElementById("cwdPath"),
      agentsBadge: document.getElementById("agentsBadge"),
      ctxPct: document.getElementById("ctxPct"),
      ctxBar: document.getElementById("ctxBar"),
      ctxText: document.getElementById("ctxText"),
      statIn: document.getElementById("statIn"),
      statOut: document.getElementById("statOut"),
      statReq: document.getElementById("statReq"),
      autoYesBtn: document.getElementById("autoYesBtn"),
      skillsList: document.getElementById("skillsList"),
      skillCount: document.getElementById("skillCount"),
      filesList: document.getElementById("filesList"),
      permBanner: document.getElementById("permBanner"),
      permQuestion: document.getElementById("permQuestion"),
      permAllowBtn: document.getElementById("permAllowBtn"),
      permDenyBtn: document.getElementById("permDenyBtn"),
      slashMenu: document.getElementById("slashMenu"),
      chatForm: document.getElementById("chatForm"),
      promptInput: document.getElementById("promptInput"),
      sendBtn: document.getElementById("sendBtn"),
      fileModal: document.getElementById("fileModal"),
      modalTitle: document.getElementById("modalTitle"),
      modalBody: document.getElementById("modalBody"),
    };

    let activeToolCard = null;

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function renderMarkdown(text) {
      const escaped = escapeHtml(text);
      const segments = escaped.split(/(\`\`\`[\\s\\S]*?\`\`\`)/g);
      return segments
        .map((seg) => {
          if (seg.startsWith("\`\`\`") && seg.endsWith("\`\`\`")) {
            const inner = seg.slice(3, -3).replace(/^[^\\n]*\\n/, "");
            return "<pre>" + inner + "</pre>";
          }
          return seg
            .replace(/\`([^\`\\n]+)\`/g, '<code class="inline">$1</code>')
            .replace(/\\*\\*([^\\*]+)\\*\\*/g, "<strong>$1</strong>");
        })
        .join("");
    }

    function scrollBottom() {
      els.messages.scrollTop = els.messages.scrollHeight;
    }

    function hideEmpty() {
      if (els.emptyState) els.emptyState.style.display = "none";
    }

    function appendMessage(role, content) {
      hideEmpty();
      const card = document.createElement("div");
      card.className = "msg-card " + role;
      const label = role === "user" ? "You" : role === "assistant" ? "Assistant" : role === "error" ? "Error" : "System";
      card.innerHTML = '<div class="msg-role">' + label + '</div><div class="msg-body"></div>';
      const bodyEl = card.querySelector(".msg-body");
      if (role === "assistant") {
        bodyEl.innerHTML = renderMarkdown(content || "(empty response)");
      } else {
        bodyEl.textContent = content;
      }
      els.messages.appendChild(card);
      scrollBottom();
    }

    function appendToolStart(name, argsJson, isSubagent) {
      hideEmpty();
      const card = document.createElement("div");
      card.className = "tool-card" + (isSubagent ? " subagent" : "");
      let argPreview = argsJson;
      try {
        const obj = JSON.parse(argsJson);
        argPreview = Object.entries(obj)
          .map(([k, v]) => k + "=" + (typeof v === "string" ? JSON.stringify(v.slice(0, 48)) : JSON.stringify(v)))
          .join(", ");
      } catch {}
      card.innerHTML =
        '<div class="tool-header">' +
          '<div class="tool-title">' +
            (isSubagent ? '<span class="badge sub">subagent</span>' : '') +
            '<span>' + escapeHtml(name) + '</span>' +
            '<span style="color:var(--muted);font-weight:400">(' + escapeHtml(argPreview) + ')</span>' +
          '</div>' +
          '<span class="badge running">running</span>' +
        '</div>' +
        '<div class="tool-details">' +
          '<div class="meta-line">Arguments:</div><pre class="arg-pre"></pre>' +
          '<div class="meta-line" style="margin-top:6px">Result:</div><pre class="res-pre">Waiting...</pre>' +
        '</div>';
      card.querySelector(".arg-pre").textContent = argsJson;
      card.querySelector(".tool-header").addEventListener("click", () => {
        card.classList.toggle("open");
      });
      els.messages.appendChild(card);
      activeToolCard = card;
      scrollBottom();
    }

    function finishToolCard(name, result) {
      if (!activeToolCard) return;
      const lower = String(result).toLowerCase();
      const status = lower.includes("denied") ? "denied" : lower.startsWith("error") ? "error" : "ok";
      const badge = activeToolCard.querySelector(".badge.running");
      if (badge) {
        badge.className = "badge " + status;
        badge.textContent = status;
      }
      const resPre = activeToolCard.querySelector(".res-pre");
      if (resPre) resPre.textContent = result;
      activeToolCard = null;
      scrollBottom();
    }

    function updateStatus() {
      if (state.pendingPermission) {
        els.statusPill.className = "status-pill waiting";
        els.statusPill.textContent = "Approval Needed";
      } else if (state.busy) {
        els.statusPill.className = "status-pill busy";
        els.statusPill.textContent = "Thinking...";
      } else {
        els.statusPill.className = "status-pill";
        els.statusPill.textContent = "Ready";
      }
      els.sendBtn.disabled = state.busy;
      els.promptInput.disabled = state.busy;
    }

    function updateUsage(estimatedTokens, stats) {
      const limit = state.contextLimit || 100000;
      const pct = Math.min(100, Math.round((estimatedTokens / limit) * 100));
      els.ctxPct.textContent = pct + "%";
      els.ctxBar.style.width = pct + "%";
      els.ctxBar.style.background = pct >= 85 ? "var(--red)" : pct >= 60 ? "var(--amber)" : "var(--green)";
      els.ctxText.textContent = "~" + estimatedTokens + " / " + limit + " tokens";
      if (stats) {
        els.statIn.textContent = stats.promptTokens;
        els.statOut.textContent = stats.completionTokens;
        els.statReq.textContent = stats.requests;
      }
    }

    function renderSkills(skills) {
      state.skills = skills || [];
      els.skillCount.textContent = String(state.skills.length);
      if (state.skills.length === 0) {
        els.skillsList.innerHTML = '<div class="meta-line">No skills found</div>';
        return;
      }
      els.skillsList.innerHTML = "";
      for (const s of state.skills) {
        const div = document.createElement("div");
        div.className = "list-item";
        div.innerHTML =
          '<div class="skill-name">/' + escapeHtml(s.name) + '</div>' +
          '<div class="skill-desc">' + escapeHtml(s.description || "") + '</div>';
        div.addEventListener("click", () => {
          els.promptInput.value = "/" + s.name + " ";
          els.promptInput.focus();
          updateSlashMenu();
        });
        els.skillsList.appendChild(div);
      }
    }

    async function refreshFiles() {
      try {
        const res = await fetch("/api/files");
        const data = await res.json();
        const files = data.files || [];
        if (files.length === 0) {
          els.filesList.innerHTML = '<div class="meta-line">Empty folder</div>';
          return;
        }
        els.filesList.innerHTML = "";
        for (const f of files) {
          const div = document.createElement("div");
          div.className = "list-item file-item";
          div.textContent = f;
          div.title = f;
          div.addEventListener("click", () => openFile(f));
          els.filesList.appendChild(div);
        }
      } catch {
        els.filesList.innerHTML = '<div class="meta-line">Unable to load files</div>';
      }
    }

    async function openFile(relPath) {
      try {
        const res = await fetch("/api/file?path=" + encodeURIComponent(relPath));
        const data = await res.json();
        els.modalTitle.textContent = relPath;
        els.modalBody.textContent = data.content || data.error || "";
        els.fileModal.classList.add("visible");
      } catch {}
    }

    function closeModal() {
      els.fileModal.classList.remove("visible");
    }

    function showPermission(perm) {
      state.pendingPermission = perm;
      if (perm) {
        els.permQuestion.textContent = perm.question;
        els.permBanner.classList.add("visible");
      } else {
        els.permBanner.classList.remove("visible");
      }
      updateStatus();
    }

    async function respondPermission(allow) {
      if (!state.pendingPermission) return;
      const id = state.pendingPermission.id;
      showPermission(null);
      await fetch("/api/permission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, allow }),
      });
    }

    els.permAllowBtn.addEventListener("click", () => respondPermission(true));
    els.permDenyBtn.addEventListener("click", () => respondPermission(false));

    els.autoYesBtn.addEventListener("click", async () => {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoYes: !state.autoYes }),
      });
      const data = await res.json();
      state.autoYes = Boolean(data.autoYes);
      els.autoYesBtn.textContent = state.autoYes ? "ON" : "OFF";
      els.autoYesBtn.style.borderColor = state.autoYes ? "var(--amber)" : "var(--border)";
      els.autoYesBtn.style.color = state.autoYes ? "var(--amber)" : "var(--text)";
    });

    async function sendInput(raw) {
      const text = raw.trim();
      if (!text || state.busy) return;
      els.slashMenu.classList.remove("visible");
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: text }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        appendMessage("error", err.error || "Request failed");
      }
    }

    els.chatForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = els.promptInput.value;
      if (!val.trim() || state.busy) return;
      els.promptInput.value = "";
      els.promptInput.style.height = "auto";
      await sendInput(val);
    });

    function updateSlashMenu() {
      const val = els.promptInput.value;
      if (!val.startsWith("/") || val.includes(" ")) {
        els.slashMenu.classList.remove("visible");
        return;
      }
      const builtins = [
        { cmd: "/help", desc: "Show available commands and skills" },
        { cmd: "/clear", desc: "Clear conversation history" },
        { cmd: "/tokens", desc: "Show estimated token usage" },
        { cmd: "/compact", desc: "Summarize older messages" },
        { cmd: "/exit", desc: "End session" },
      ];
      const skillCmds = state.skills.map((s) => ({
        cmd: "/" + s.name,
        desc: s.description || "Skill",
      }));
      const matches = [...builtins, ...skillCmds].filter((item) =>
        item.cmd.startsWith(val.toLowerCase())
      );
      if (matches.length === 0) {
        els.slashMenu.classList.remove("visible");
        return;
      }
      els.slashMenu.innerHTML = "";
      for (const m of matches) {
        const row = document.createElement("div");
        row.className = "list-item";
        row.innerHTML = '<span class="skill-name">' + escapeHtml(m.cmd) + '</span> <span class="skill-desc">' + escapeHtml(m.desc) + '</span>';
        row.addEventListener("click", () => {
          els.promptInput.value = m.cmd + " ";
          els.slashMenu.classList.remove("visible");
          els.promptInput.focus();
        });
        els.slashMenu.appendChild(row);
      }
      els.slashMenu.classList.add("visible");
    }

    els.promptInput.addEventListener("input", () => {
      els.promptInput.style.height = "auto";
      els.promptInput.style.height = Math.min(els.promptInput.scrollHeight, 160) + "px";
      updateSlashMenu();
    });

    els.promptInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        els.chatForm.requestSubmit();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (!state.pendingPermission) return;
      if (document.activeElement === els.promptInput) return;
      if (e.key === "y" || e.key === "Y") respondPermission(true);
      if (e.key === "n" || e.key === "N" || e.key === "Escape") respondPermission(false);
    });

    function replayEvent(ev) {
      switch (ev.type) {
        case "user":
          appendMessage("user", ev.content);
          break;
        case "assistant":
          appendMessage("assistant", ev.content);
          break;
        case "tool_start":
          appendToolStart(ev.name, ev.argsJson, ev.isSubagent);
          break;
        case "tool_end":
          finishToolCard(ev.name, ev.result);
          refreshFiles();
          break;
        case "info":
          appendMessage("info", ev.text);
          break;
        case "error":
          appendMessage("error", ev.text);
          break;
        case "cleared":
          els.messages.innerHTML = "";
          break;
        case "usage":
          updateUsage(ev.estimatedTokens, ev.stats);
          break;
        case "busy":
          state.busy = ev.busy;
          updateStatus();
          break;
        case "permission_request":
          showPermission(ev.permission);
          break;
        case "permission_resolved":
          showPermission(null);
          break;
      }
    }

    async function init() {
      const res = await fetch("/api/state");
      const data = await res.json();
      els.modelName.textContent = data.model;
      els.cwdPath.textContent = data.cwd;
      els.agentsBadge.textContent = data.hasAgentsMd ? "loaded" : "none";
      state.contextLimit = data.contextLimit || 100000;
      state.autoYes = Boolean(data.autoYes);
      els.autoYesBtn.textContent = state.autoYes ? "ON" : "OFF";
      renderSkills(data.skills);
      updateUsage(data.estimatedTokens || 0, data.stats);
      state.busy = Boolean(data.busy);
      if (data.pendingPermission) showPermission(data.pendingPermission);
      updateStatus();
      for (const ev of data.events || []) {
        replayEvent(ev);
      }
      refreshFiles();

      const es = new EventSource("/api/events");
      es.onmessage = (msg) => {
        try {
          const ev = JSON.parse(msg.data);
          replayEvent(ev);
        } catch {}
      };
    }

    init();
  </script>
</body>
</html>`;
}
