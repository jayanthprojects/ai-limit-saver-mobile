// Usage math. Pure functions so they can be tested outside the browser.
(function (g) {
  const X = {};
  const DAY = 86400000;

  // Weighted count of events in a time window.
  X.countSince = function (events, since) {
    let n = 0;
    (events || []).forEach(e => { if (e.t >= since) n += (e.w || 1); });
    return n;
  };

  // Usage that counts toward the limit right now, based on the reset rule.
  X.currentUsed = function (acct, now) {
    now = now || Date.now();
    const rule = acct.resetRule || g.ALS_CONFIG.defaultResetRule;
    const ev = acct.events || [];
    // If a learned/site reset time has passed, only count events after it.
    const resetBase = acct.lastResetAt || 0;
    let since;
    if (rule.type === "rolling") since = now - (rule.hours || 5) * 3600000;
    else if (rule.type === "daily") {
      const d = new Date(now); d.setHours(rule.hour || 0, rule.minute || 0, 0, 0);
      if (d.getTime() > now) d.setDate(d.getDate() - 1);
      since = d.getTime();
    } else if (rule.type === "weekly") {
      const d = new Date(now); d.setHours(rule.hour || 0, rule.minute || 0, 0, 0);
      const back = (d.getDay() - (rule.day || 0) + 7) % 7;
      d.setDate(d.getDate() - back);
      if (d.getTime() > now) d.setDate(d.getDate() - 7);
      since = d.getTime();
    } else since = now - DAY;
    return X.countSince(ev, Math.max(since, resetBase));
  };

  // Status for one account row.
  X.accountStatus = function (acct, now) {
    now = now || Date.now();
    const used = X.currentUsed(acct, now);
    const limit = acct.limit && acct.limit > 0 ? acct.limit : (acct.learnedLimit || null);
    let resetAt = null;
    const times = (acct.events || []).map(e => e.t);
    resetAt = g.ALS_UTIL.computeReset(acct.resetRule, times, now, acct.siteResetAt);
    const limitedNow = !!acct.limitHitAt && (!acct.siteResetAt || acct.siteResetAt > now) &&
      (!acct.lastResetAt || acct.limitHitAt > acct.lastResetAt);
    const readyNow = !!acct.limitHitAt && !limitedNow;
    let leftPct = null;
    if (limitedNow) leftPct = 0;
    else if (limit) leftPct = Math.max(0, Math.round((1 - used / limit) * 100));
    return { used, limit, resetAt, limitedNow, readyNow, leftPct, learned: !acct.limit && !!acct.learnedLimit };
  };

  // Totals across accounts.
  X.totals = function (accounts, now) {
    now = now || Date.now();
    const today0 = g.ALS_UTIL.startOfDay(now);
    const week0 = now - 7 * DAY;
    const perAi = {};
    let today = 0, week = 0;
    accounts.forEach(a => {
      const t = X.countSince(a.events, today0), w = X.countSince(a.events, week0);
      today += t; week += w;
      perAi[a.ai] = perAi[a.ai] || { today: 0, week: 0 };
      perAi[a.ai].today += t; perAi[a.ai].week += w;
    });
    const share = {};
    Object.keys(perAi).forEach(k => { share[k] = week ? Math.round((perAi[k].week / week) * 100) : 0; });
    return { today, week, perAi, share, aiCountToday: Object.values(perAi).filter(v => v.today > 0).length };
  };

  // Per-AI "room left" for suggestions: use the best account of each AI that is logged in.
  X.usageByAi = function (accounts, now) {
    now = now || Date.now();
    const out = {};
    accounts.forEach(a => {
      const st = X.accountStatus(a, now);
      const cur = out[a.ai];
      const left = st.leftPct;
      if (!cur || (left != null && (cur.leftPct == null || left > cur.leftPct))) out[a.ai] = { leftPct: left, accountLabel: a.label || a.display };
    });
    return out;
  };

  // Learn the real limit when the site says "limit reached".
  X.learnLimit = function (acct, now) {
    now = now || Date.now();
    const used = X.currentUsed(acct, now);
    if (used > 0) acct.learnedLimit = Math.round(used);
    return acct;
  };

  // Add an event and trim to 30 days / 5000 entries.
  X.addEvent = function (acct, t, w) {
    acct.events = acct.events || [];
    acct.events.push({ t: t, w: w });
    const cut = t - 30 * DAY;
    if (acct.events.length > 200) acct.events = acct.events.filter(e => e.t >= cut);
    if (acct.events.length > 5000) acct.events = acct.events.slice(-5000);
    acct.lastUsed = t;
    return acct;
  };

  // Weight for one user message.
  X.weightFor = function (ev, cfg) {
    cfg = cfg || g.ALS_CONFIG;
    const W = cfg.heavyWeights; let w = W.message;
    if (ev.files) w += W.fileAttached * ev.files;
    if (ev.chars && ev.chars > cfg.longMessageChars) w += W.longMessage;
    if (ev.imageGen) w += W.imageGen;
    if (ev.deepResearch) w += W.deepResearch;
    return w;
  };

  g.ALS_USAGE = X;
})(typeof self !== "undefined" ? self : globalThis);
