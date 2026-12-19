(function (g) {
  const U = {};

  U.siteFromHost = function (host, cfg) {
    cfg = cfg || g.ALS_CONFIG;
    for (const [id, s] of Object.entries(cfg.sites)) {
      if (s.hosts.some(h => host === h || host.endsWith("." + h))) return id;
    }
    return null;
  };

  U.maskEmail = function (e) {
    if (!e) return "";
    const m = String(e).match(/^([^@\s]+)@([^@\s]+)$/);
    if (!m) return String(e).length > 3 ? String(e).slice(0, 1) + "***" : String(e);
    return m[1].slice(0, 1) + "***@" + m[2];
  };

  U.hash = function (str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  };

  U.accountKey = function (ai, account) {
    return ai + "::" + (account || "unknown").toLowerCase();
  };

  U.fmtDuration = function (ms) {
    if (ms <= 0) return "now";
    const m = Math.round(ms / 60000);
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    if (d) return d + "d " + h + "h";
    if (h) return h + "h " + mm + "m";
    return mm + "m";
  };

  U.fmtClock = function (ts) {
    return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  U.startOfDay = function (ts) {
    const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime();
  };

  // Parse "try again at 4:15 PM", "resets in 3 hours", "in 45 minutes", "tomorrow" from page text.
  // Returns an absolute timestamp (ms) or null.
  U.parseResetTime = function (text, now) {
    now = now || Date.now();
    if (!text) return null;
    let m = text.match(/(?:in|after)\s+(?:about\s+)?(\d+)\s*(hour|hr|h|minute|min|m|day)s?\b/i);
    if (m) {
      const n = parseInt(m[1], 10), u = m[2].toLowerCase();
      const mult = u.startsWith("d") ? 86400000 : (u.startsWith("h") ? 3600000 : 60000);
      return now + n * mult;
    }
    m = text.match(/(\d+)\s*(?:hours?|hrs?|h)\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?|m)/i);
    if (m) return now + (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) * 60000;
    m = text.match(/(?:at|after|until|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (m) {
      let hh = parseInt(m[1], 10); const mi = m[2] ? parseInt(m[2], 10) : 0; const ap = (m[3] || "").toLowerCase();
      if (ap === "pm" && hh < 12) hh += 12;
      if (ap === "am" && hh === 12) hh = 0;
      if (hh > 23 || mi > 59) return null;
      const d = new Date(now); d.setHours(hh, mi, 0, 0);
      if (d.getTime() <= now) d.setDate(d.getDate() + 1);
      return d.getTime();
    }
    if (/tomorrow/i.test(text)) {
      const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d.getTime();
    }
    return null;
  };

  // Compute next reset timestamp from a rule + usage events (timestamps array).
  U.computeReset = function (rule, eventTimes, now, learnedResetAt) {
    now = now || Date.now();
    if (learnedResetAt && learnedResetAt > now) return learnedResetAt;
    rule = rule || g.ALS_CONFIG.defaultResetRule;
    if (rule.type === "rolling") {
      const win = (rule.hours || 5) * 3600000;
      const inWin = (eventTimes || []).filter(t => t > now - win);
      if (!inWin.length) return null;
      return Math.min.apply(null, inWin) + win;
    }
    if (rule.type === "daily") {
      const d = new Date(now); d.setHours(rule.hour || 0, rule.minute || 0, 0, 0);
      if (d.getTime() <= now) d.setDate(d.getDate() + 1);
      return d.getTime();
    }
    if (rule.type === "weekly") {
      const d = new Date(now); d.setHours(rule.hour || 0, rule.minute || 0, 0, 0);
      const diff = ((rule.day || 0) - d.getDay() + 7) % 7;
      d.setDate(d.getDate() + diff);
      if (d.getTime() <= now) d.setDate(d.getDate() + 7);
      return d.getTime();
    }
    return null;
  };

  U.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };

  g.ALS_UTIL = U;
})(typeof self !== "undefined" ? self : globalThis);
