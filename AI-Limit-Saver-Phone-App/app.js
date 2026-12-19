(function () {
  const CFG = window.ALS_CONFIG, U = window.ALS_UTIL, S = window.ALS_SUMMARY, G = window.ALS_SUGGEST, X = window.ALS_USAGE;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const KEY = "als_phone_v1";
  let db = { accounts: {}, chats: [], handoffAis: null };
  let timers = [];

  // ---------- storage ----------
  function load() { try { const r = JSON.parse(localStorage.getItem(KEY) || "null"); if (r && r.accounts) db = r; } catch (e) {} }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { alert("Could not save on this phone (storage full or blocked)."); } }

  // ---------- tabs ----------
  function showTab(name) {
    ["limits", "chats", "handoff", "import"].forEach(t => { $("tab-" + t).hidden = t !== name; });
    document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
    window.scrollTo(0, 0);
  }
  document.querySelector("nav").addEventListener("click", e => { const b = e.target.closest("button"); if (b) showTab(b.dataset.tab); });

  // ---------- limits ----------
  function render() { renderTotals(); renderAccounts(); renderChats(); renderChecks(); scheduleLocalAlerts(); checkPassed(); }

  function renderTotals() {
    const list = Object.values(db.accounts), t = X.totals(list, Date.now());
    const names = Object.keys(t.share).sort((a, b) => t.share[b] - t.share[a]);
    $("totals").innerHTML = "<b>Today: " + t.today + " message" + (t.today === 1 ? "" : "s") + " across " + t.aiCountToday + " AI" + (t.aiCountToday === 1 ? "" : "s") + "</b>" +
      '<div class="meta">This week: ' + t.week + "</div>" +
      '<div class="meta">Most used this week: ' + (names.length && t.week ? names.map(k => esc((CFG.sites[k] || { name: k }).name) + " " + t.share[k] + "%").join(" · ") : "no usage yet") + "</div>";
  }

  function renderAccounts() {
    const list = Object.values(db.accounts);
    if (!list.length) { $("accounts").innerHTML = '<div class="card muted">No AI accounts yet. Add one below, or import from the extension on the Import tab.</div>'; return; }
    const now = Date.now();
    $("accounts").innerHTML = list.map(a => {
      const s = X.accountStatus(a, now);
      const pct = s.limit ? Math.min(100, Math.round(s.used / s.limit * 100)) : 0;
      let line;
      if (s.limitedNow) line = '<span class="warn">Limit reached</span>' + (s.resetAt ? " · resets " + U.fmtClock(s.resetAt) + " (in " + U.fmtDuration(s.resetAt - now) + ")" : "");
      else if (s.readyNow) line = '<span class="ok">Reset, ready now</span>';
      else line = s.used + (s.limit ? " / " + s.limit : " used") + (s.learned ? " (learned)" : "") + (s.resetAt ? " · resets " + U.fmtClock(s.resetAt) + " (in " + U.fmtDuration(s.resetAt - now) + ")" : "");
      const rule = a.resetRule || CFG.defaultResetRule;
      return '<div class="row" data-key="' + esc(a.key) + '"><div class="top"><b>' + esc((CFG.sites[a.ai] || { name: a.ai }).name) + " · " + esc(a.label || a.display || "Main") + "</b><span>" + line + "</span></div>" +
        (s.limit ? '<div class="bar"><i class="' + (pct >= 80 ? "hi" : "") + '" style="width:' + pct + '%"></i></div>' : '<div class="meta">Limit not set (estimate). Enter it below.</div>') +
        (s.limit && pct >= 80 && !s.limitedNow ? '<div class="warn">' + pct + "% used. Move simple questions to another AI.</div>" : "") +
        '<div class="tools"><button class="primary" data-act="plus">+1 message</button><button data-act="plus3">+3</button><button data-act="hit">Limit reached</button><button data-act="clear">Reset now</button></div>' +
        '<details><summary class="meta">Settings</summary><div class="form"><input data-f="label" placeholder="Label" value="' + esc(a.label || "") + '"><input data-f="limit" type="number" min="0" placeholder="Limit (messages)" value="' + (a.limit || "") + '">' +
        '<select data-f="ruleType"><option value="rolling"' + (rule.type === "rolling" ? " selected" : "") + '>Rolling hours</option><option value="daily"' + (rule.type === "daily" ? " selected" : "") + '>Daily at hour</option><option value="weekly"' + (rule.type === "weekly" ? " selected" : "") + '>Weekly (Sunday) at hour</option></select>' +
        '<input data-f="ruleVal" type="number" min="0" max="48" value="' + (rule.type === "rolling" ? (rule.hours || 5) : (rule.hour || 0)) + '"><button class="primary" data-act="saveSet">Save</button><button class="danger" data-act="remove">Remove</button></div></details></div>';
    }).join("");
  }

  $("accounts").addEventListener("click", e => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const row = b.closest(".row"), a = db.accounts[row.dataset.key], act = b.dataset.act, now = Date.now();
    if (!a) return;
    if (act === "plus" || act === "plus3") { X.addEvent(a, now, act === "plus" ? 1 : 3); }
    else if (act === "hit") {
      X.learnLimit(a, now); a.limitHitAt = now;
      const txt = prompt("When does it reset? Type e.g. '3 hours', '45 minutes' or '4:15 PM'. Leave empty to use your reset rule.", "");
      a.siteResetAt = (txt && U.parseResetTime("in " + txt.replace(/^in\s+/i, ""), now)) || (txt && U.parseResetTime("at " + txt.replace(/^at\s+/i, ""), now)) ||
        U.computeReset(a.resetRule, (a.events || []).map(ev => ev.t), now, 0) || (now + 5 * 3600000);
    } else if (act === "clear") { a.lastResetAt = now; a.siteResetAt = 0; }
    else if (act === "remove") { if (confirm("Remove this account?")) delete db.accounts[row.dataset.key]; }
    else if (act === "saveSet") {
      const g = f => row.querySelector('[data-f="' + f + '"]');
      const type = g("ruleType").value, v = parseInt(g("ruleVal").value, 10) || 0;
      a.label = g("label").value.trim(); a.limit = parseInt(g("limit").value, 10) || 0;
      a.resetRule = type === "rolling" ? { type, hours: v || 5 } : { type, hour: Math.min(23, v), minute: 0, day: 0 };
    }
    save(); render();
  });

  function populateAdd() { $("addAi").innerHTML = Object.keys(CFG.sites).map(k => '<option value="' + k + '">' + esc(CFG.sites[k].name) + "</option>").join(""); }
  $("addBtn").addEventListener("click", () => {
    const ai = $("addAi").value, label = $("addLabel").value.trim() || "Main";
    const key = U.accountKey(ai, label);
    if (!db.accounts[key]) db.accounts[key] = { key, ai, display: label, label, limit: 0, learnedLimit: 0, resetRule: null, events: [], notify: true, limitHitAt: 0, siteResetAt: 0, lastResetAt: 0, lastUsed: 0 };
    $("addLabel").value = ""; save(); render();
  });

  // ---------- reset alerts (only while the app is open) ----------
  function scheduleLocalAlerts() {
    timers.forEach(clearTimeout); timers = [];
    Object.values(db.accounts).forEach(a => {
      if (!a.notify || !a.siteResetAt) return;
      const ms = a.siteResetAt - Date.now();
      if (ms > 0 && ms < 2147000000) timers.push(setTimeout(() => fireReset(a.key), ms + 500));
    });
  }
  function fireReset(key) {
    const a = db.accounts[key]; if (!a) return;
    a.lastResetAt = Date.now(); a.siteResetAt = 0; save();
    const title = (CFG.sites[a.ai] || { name: a.ai }).name + " limit has reset";
    const body = (a.label || "Main") + " is ready to use again.";
    try {
      if (window.Notification && Notification.permission === "granted") {
        navigator.serviceWorker && navigator.serviceWorker.ready ? navigator.serviceWorker.ready.then(r => r.showNotification(title, { body, icon: "icons/icon-192.png" })).catch(() => new Notification(title, { body })) : new Notification(title, { body });
      }
    } catch (e) {}
    banner(title + ". " + body); render();
  }
  function checkPassed() {
    const now = Date.now(); let changed = false; const msgs = [];
    Object.values(db.accounts).forEach(a => {
      if (a.siteResetAt && a.siteResetAt <= now) { a.lastResetAt = now; a.siteResetAt = 0; changed = true; if (a.notify) msgs.push((CFG.sites[a.ai] || { name: a.ai }).name + " (" + (a.label || "Main") + ")"); }
    });
    if (changed) { save(); renderAccounts(); }
    if (msgs.length) banner("Limit reset: " + msgs.join(", "));
  }
  function banner(t) { const b = $("banner"); b.textContent = t; b.hidden = false; setTimeout(() => { b.hidden = true; }, 15000); }
  $("notifBtn").addEventListener("click", async () => {
    if (!window.Notification) return alert("Notifications are not supported here.");
    const p = await Notification.requestPermission(); alert(p === "granted" ? "Notifications allowed (they work while the app is open)." : "Not allowed.");
  });

  // ---------- chats ----------
  function renderChats() {
    const term = $("chatSearch").value.trim().toLowerCase();
    const list = db.chats.filter(c => !term || (c.title || "").toLowerCase().includes(term));
    $("chatList").innerHTML = list.length ? list.map(c => '<div class="chat" data-id="' + esc(c.id) + '"><b>' + esc(c.title || "Untitled") + '</b><div class="meta">' + esc((CFG.sites[c.ai] || { name: c.ai }).name) + " · " + new Date(c.updated).toLocaleString() + "</div></div>").join("") :
      '<div class="card muted">No saved chats yet. Import them from the extension, or save one from the Handoff tab.</div>';
  }
  $("chatSearch").addEventListener("input", renderChats);
  $("chatList").addEventListener("click", e => {
    const c = e.target.closest(".chat"); if (!c) return;
    const chat = db.chats.find(x => x.id === c.dataset.id); if (!chat) return;
    showTab("handoff"); showResult(chat.summary, chat.task);
  });

  // ---------- handoff ----------
  function renderChecks() {
    const have = db.handoffAis || Object.keys(CFG.sites);
    $("aiChecks").innerHTML = Object.keys(CFG.sites).map(k => '<label><input type="checkbox" data-ai="' + k + '"' + (have.includes(k) ? " checked" : "") + ">" + esc(CFG.sites[k].name) + "</label>").join("");
  }
  $("aiChecks").addEventListener("change", () => { db.handoffAis = Array.from(document.querySelectorAll("#aiChecks input:checked")).map(i => i.dataset.ai); save(); });

  // Split a pasted chat into messages.
  function parseChat(text) {
    const re = /^\s*(you said|you|user|me|human|prompt|chatgpt said|chatgpt|claude said|claude|gemini|assistant|ai|model|bot)\s*[:\-]\s*/i;
    const userRe = /^(you said|you|user|me|human|prompt)$/i;
    const lines = String(text || "").split(/\r?\n/); const out = []; let cur = null;
    lines.forEach(line => {
      const m = line.match(re);
      if (m) { cur = { role: userRe.test(m[1]) ? "user" : "assistant", text: line.slice(m[0].length) }; out.push(cur); }
      else if (cur) cur.text += "\n" + line;
    });
    const msgs = out.map(m => ({ role: m.role, text: m.text.trim() })).filter(m => m.text);
    if (msgs.length) return msgs;
    const t = String(text || "").trim();
    return t ? [{ role: "user", text: t }] : [];
  }

  $("makeBtn").addEventListener("click", () => {
    const text = $("chatText").value.trim(); if (!text) return alert("Paste a chat first.");
    const msgs = parseChat(text);
    const summary = S.summarize(msgs, []);
    const task = G.detectTask(msgs, []);
    // A single unsplit block: keep the start and end so the pack stays short.
    if (msgs.length === 1 && text.length > 1500) { summary.recent = [{ role: "user", text: text.slice(0, 500) + "\n…\n" + text.slice(-900) }]; }
    db.chats.unshift({ id: U.uid(), ai: "pasted", title: summary.title, updated: Date.now(), summary, task });
    db.chats = db.chats.slice(0, 40); save(); renderChats();
    showResult(summary, task);
  });

  function showResult(summary, task) {
    const now = Date.now();
    const list = Object.values(db.accounts);
    const usageByAi = X.usageByAi(list, now);
    const have = (db.handoffAis && db.handoffAis.length) ? db.handoffAis : Object.keys(CFG.sites);
    const t = task || G.detectTask([], []);
    const sg = G.suggest(t, usageByAi, have);
    const pack = S.buildHandoff({}, summary, { maxChars: CFG.handoffMaxChars });
    let h = '<div class="card"><h2>' + esc(summary.title) + "</h2><ul>" + (summary.keyPoints || []).map(p => "<li>" + esc(p) + "</li>").join("") + "</ul>";
    if (summary.documents && summary.documents.length) h += '<div class="meta">Documents: ' + summary.documents.map(d => esc(d.name)).join(", ") + "</div>";
    h += "</div>";
    if (sg.best) {
      h += '<div class="card"><h2>Suggested</h2><b>' + esc(sg.best.aiName + " · " + sg.best.model) + "</b>" + (sg.best.leftPct != null ? " (" + sg.best.leftPct + "% left)" : "") + '<div class="meta">' + esc(sg.reason) + "</div>";
      if (sg.alternatives.length) h += '<div class="meta">Alternative: ' + sg.alternatives.map(a => esc(a.aiName + " " + a.model)).join(", ") + "</div>";
      h += "</div>";
    }
    h += '<div class="card"><h2>Handoff pack</h2><div class="pack" id="packText">' + esc(pack.text) + "</div>" +
      '<div class="tools"><button class="primary" id="copyPack">Copy pack</button><button id="sharePack">Share</button></div>' +
      '<div class="meta" style="margin-top:10px">Then open an AI and paste:</div><div class="tools">' +
      Object.keys(CFG.sites).filter(k => have.includes(k)).map(k => '<a class="pill" style="padding:10px 14px;text-decoration:none;color:inherit" href="' + CFG.sites[k].newChatUrl + '" target="_blank" rel="noopener">' + esc(CFG.sites[k].name) + (sg.best && sg.best.ai === k ? " ★" : "") + "</a>").join("") +
      "</div>" + (pack.truncated ? '<div class="meta">Shortened to fit another AI\'s limit.</div>' : "") + "</div>";
    $("result").innerHTML = h;
    $("copyPack").onclick = async () => { try { await navigator.clipboard.writeText(pack.text); $("copyPack").textContent = "Copied"; } catch (e) { const r = document.createRange(); r.selectNodeContents($("packText")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $("copyPack").textContent = "Select and copy"; } };
    $("sharePack").onclick = () => { if (navigator.share) navigator.share({ title: "Handoff pack", text: pack.text }).catch(() => {}); else $("copyPack").click(); };
    $("result").scrollIntoView({ behavior: "smooth" });
  }

  // ---------- import ----------
  function doImport(json) {
    let data; try { data = JSON.parse(json); } catch (e) { return fail("That is not valid export text."); }
    if (!data || data.app !== "ai-limit-saver") return fail("This is not an AI Limit Saver export.");
    let a = 0, c = 0;
    (data.accounts || []).forEach(x => { if (!x.key || !x.ai) return; db.accounts[x.key] = Object.assign({ events: [], notify: true }, x); a++; });
    (data.chats || []).forEach(x => { if (!x.id || !x.summary) return; db.chats = db.chats.filter(y => y.id !== x.id); db.chats.push(x); c++; });
    db.chats.sort((p, q) => q.updated - p.updated); db.chats = db.chats.slice(0, 60);
    save(); render();
    $("importMsg").textContent = "Imported " + a + " account(s) and " + c + " chat(s)."; showTab("limits");
  }
  function fail(m) { $("importMsg").textContent = m; }
  $("importFile").addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => doImport(r.result); r.readAsText(f); });
  $("importBtn").addEventListener("click", () => { const t = $("importText").value.trim(); if (t) doImport(t); else fail("Choose a file or paste the text first."); });
  $("wipeBtn").addEventListener("click", () => { if (confirm("Delete all data on this phone?")) { db = { accounts: {}, chats: [], handoffAis: null }; save(); render(); } });

  // ---------- boot ----------
  load(); populateAdd(); render();
  setInterval(() => { renderAccounts(); renderTotals(); checkPassed(); }, 30000);
  const p = new URLSearchParams(location.search);
  const shared = [p.get("title"), p.get("text"), p.get("url")].filter(Boolean).join("\n");
  if (shared) { $("chatText").value = shared; showTab("handoff"); history.replaceState(null, "", location.pathname); }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
