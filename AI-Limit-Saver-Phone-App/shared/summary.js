// Rule-based summary. No AI call, so it costs the user no limit.
(function (g) {
  const S = {};

  const DECISION_RE = /\b(let['’]s (use|go with|do|build|make)|we(?:'ll| will) use|i(?:'ll| will) use|final(?:ly)?|decided|go with|okay,? do this|ok,? do this|use this|that works|sounds good|approved|perfect,? (use|do))\b/i;
  const TASK_RE = /\b(build|create|make|write|fix|add|implement|design|generate|convert|translate|summari[sz]e|explain|analy[sz]e|debug|refactor|update|change)\b/i;
  const TODO_RE = /\b(next|todo|still need|remaining|not yet|pending|later|then we|after that|also need)\b/i;

  function sentences(t) {
    return String(t || "").replace(/```[\s\S]*?```/g, " ").split(/(?<=[.!?\n])\s+/).map(s => s.trim()).filter(Boolean);
  }

  function clip(s, n) { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }

  S.extractCodeBlocks = function (text) {
    const out = []; const re = /```([\w+#.-]*)\n?([\s\S]*?)```/g; let m;
    while ((m = re.exec(text || ""))) {
      const body = m[2];
      let file = null;
      const first = body.split("\n")[0] || "";
      const fm = first.match(/(?:\/\/|#|<!--|\/\*)\s*(?:file(?:name)?:?\s*)?([\w./-]+\.\w{1,6})/i) ||
                 (text.slice(Math.max(0, m.index - 120), m.index).match(/([\w./-]+\.\w{1,6})\s*[:`*]*\s*$/));
      if (fm) file = fm[1];
      out.push({ lang: m[1] || "text", file, lines: body.split("\n").length });
    }
    return out;
  };

  S.summarize = function (messages, files, opts) {
    opts = opts || {};
    const recentN = opts.recentN || 10;
    messages = messages || []; files = files || [];
    const user = messages.filter(m => m.role === "user");
    const asst = messages.filter(m => m.role === "assistant");

    // Goal: first user message, trimmed.
    const goal = user.length ? clip(user[0].text, 220) : "";

    // Main requests: first + longest few distinct user messages.
    const sorted = user.slice().sort((a, b) => b.text.length - a.text.length).slice(0, 3);
    const mainReqs = [];
    [user[0]].concat(sorted).forEach(m => {
      if (!m) return;
      const c = clip(m.text, 160);
      if (!mainReqs.includes(c)) mainReqs.push(c);
    });

    // Decisions from either side.
    const decisions = [];
    messages.forEach(m => sentences(m.text).forEach(s => {
      if (DECISION_RE.test(s) && s.length < 220) { const c = clip(s, 160); if (!decisions.includes(c)) decisions.push(c); }
    }));

    // Code blocks and file names.
    const code = []; const fileNames = new Set();
    messages.forEach(m => S.extractCodeBlocks(m.text).forEach(b => { code.push(b); if (b.file) fileNames.add(b.file); }));
    const langs = {}; code.forEach(b => { langs[b.lang] = (langs[b.lang] || 0) + 1; });

    // Documents: uploaded + generated names seen.
    const docs = files.map(f => ({ name: f.name, type: f.type || "", size: f.size || 0, source: f.source || "upload" }));
    fileNames.forEach(n => { if (!docs.find(d => d.name === n)) docs.push({ name: n, type: "code", size: 0, source: "generated" }); });

    // Unfinished task: last user message, or a TODO sentence from the last assistant message.
    let nextTask = "";
    const lastAsst = asst[asst.length - 1];
    if (lastAsst) {
      const t = sentences(lastAsst.text).filter(s => TODO_RE.test(s)).pop();
      if (t) nextTask = clip(t, 180);
    }
    if (!nextTask && user.length) nextTask = clip(user[user.length - 1].text, 180);

    const recent = messages.slice(-recentN).map(m => ({ role: m.role, text: clip(m.text, 600) }));

    const points = [];
    if (goal) points.push("Goal: " + goal);
    decisions.slice(0, 5).forEach(d => points.push("Decision: " + d));
    if (code.length) points.push("Code: " + code.length + " block(s)" + (Object.keys(langs).length ? " (" + Object.entries(langs).map(([k, v]) => k + " x" + v).join(", ") + ")" : ""));
    if (docs.length) points.push("Documents: " + docs.length);
    if (nextTask) points.push("Next: " + nextTask);

    return {
      title: clip(goal || "Untitled chat", 70),
      goal, mainRequests: mainReqs.slice(0, 4), decisions: decisions.slice(0, 8),
      code: code.slice(0, 20), documents: docs, nextTask, recent, keyPoints: points,
      stats: { messages: messages.length, userMessages: user.length, codeBlocks: code.length, documents: docs.length }
    };
  };

  // Build the text that gets typed into the next AI.
  S.buildHandoff = function (chat, summary, opts) {
    opts = opts || {};
    const max = opts.maxChars || 6000;
    const L = [];
    L.push("I am continuing a project from another AI chat because my limit ended. Here is a short handoff. Please read it, then continue from 'Next task'.");
    L.push("");
    if (summary.goal) L.push("PROJECT GOAL:\n" + summary.goal + "\n");
    if (summary.mainRequests.length > 1) L.push("MAIN REQUESTS:\n" + summary.mainRequests.map(x => "- " + x).join("\n") + "\n");
    if (summary.decisions.length) L.push("DECISIONS ALREADY MADE:\n" + summary.decisions.map(x => "- " + x).join("\n") + "\n");
    if (summary.documents.length) L.push("FILES:\n" + summary.documents.map(d => "- " + d.name + (d.source === "generated" ? " (made in chat)" : " (uploaded again below)")).join("\n") + "\n");
    L.push("LAST MESSAGES:\n" + summary.recent.map(m => (m.role === "user" ? "Me: " : "AI: ") + m.text).join("\n\n") + "\n");
    L.push("NEXT TASK:\n" + (summary.nextTask || "(continue where we stopped)"));
    let text = L.join("\n");
    let truncated = false;
    if (text.length > max) { text = text.slice(0, max - 40) + "\n…(shortened)\n\nNEXT TASK:\n" + (summary.nextTask || ""); truncated = true; }
    return { text, truncated, asFile: text.length > max * 0.9 };
  };

  g.ALS_SUMMARY = S;
})(typeof self !== "undefined" ? self : globalThis);
