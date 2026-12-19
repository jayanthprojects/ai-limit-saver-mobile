// Task type detection and AI/model suggestion.
(function (g) {
  const G = {};

  G.detectTask = function (messages, files) {
    messages = messages || []; files = files || [];
    const all = messages.map(m => m.text || "").join("\n");
    const codeBlocks = (all.match(/```/g) || []).length / 2;
    const totalChars = all.length;
    const lower = all.toLowerCase();
    const scores = { coding: 0, docs: 0, quick: 0, reasoning: 0, writing: 0 };

    scores.coding += codeBlocks * 2;
    if (/\b(function|class|bug|error|stack trace|compile|api|database|react|python|javascript|css|html|sql|debug|refactor|npm|extension)\b/.test(lower)) scores.coding += 4;
    scores.docs += files.length * 2;
    if (totalChars > 40000) scores.docs += 4;
    if (/\b(pdf|document|report|paper|summari[sz]e|spreadsheet|contract)\b/.test(lower)) scores.docs += 2;
    if (/\b(plan|strategy|architecture|prove|analy[sz]e|trade-?off|compare|why|design)\b/.test(lower)) scores.reasoning += 3;
    if (/\b(step by step|complex|optimi[sz]e|algorithm)\b/.test(lower)) scores.reasoning += 2;
    if (/\b(rewrite|rephrase|email|essay|blog|caption|proofread|translate)\b/.test(lower)) scores.writing += 3;
    if (messages.length <= 6 && totalChars < 3000) scores.quick += 4;

    let best = "quick", bs = -1;
    Object.entries(scores).forEach(([k, v]) => { if (v > bs) { bs = v; best = k; } });
    if (bs <= 0) best = "quick";
    return { type: best, scores, largeContext: totalChars > 40000 || files.length >= 3 };
  };

  // usageByAi: { ai: { accounts: [{label, limit, used, ready}], leftPct } }
  G.suggest = function (task, usageByAi, loggedInAis, cfg) {
    cfg = cfg || g.ALS_CONFIG;
    const want = task.type === "docs" || task.largeContext ? "docs" : task.type;
    const needTier = task.type === "reasoning" ? "top" : (task.type === "quick" || task.type === "writing" ? "light" : "standard");

    const cands = cfg.models.filter(m => !loggedInAis || loggedInAis.includes(m.ai)).map(m => {
      let score = 0;
      if (m.strengths.includes(want)) score += 5;
      if (m.strengths.includes(task.type)) score += 2;
      if (m.tier === needTier) score += 3;
      else if (needTier === "standard" && m.tier === "top") score += 1;
      if (task.largeContext && m.context === "large") score += 3;
      if (task.largeContext && m.context !== "large") score -= 4;
      const u = usageByAi && usageByAi[m.ai];
      let left = null;
      if (u && u.leftPct != null) {
        left = u.leftPct;
        if (left < 10) score -= 8; else if (left < 25) score -= 4; else if (left > 60) score += 1;
      }
      return { ai: m.ai, model: m.model, tier: m.tier, score, leftPct: left, aiName: cfg.sites[m.ai].name };
    }).sort((a, b) => b.score - a.score);

    if (!cands.length) return { best: null, alternatives: [], reason: "No logged-in AI found yet." };

    const best = cands[0];
    const alts = []; const seen = new Set([best.ai]);
    for (const c of cands.slice(1)) { if (!seen.has(c.ai)) { alts.push(c); seen.add(c.ai); } }
    const label = { coding: "Coding task", docs: "Document-heavy task", quick: "Quick task", reasoning: "Hard reasoning task", writing: "Writing task" }[task.type];
    let reason = label + (task.largeContext ? " with a lot of content" : "") + ".";
    if (task.type === "quick" || task.type === "writing") reason += " A lighter model saves your limit.";
    return { best, alternatives: alts.slice(0, 2), reason, taskLabel: label };
  };

  g.ALS_SUGGEST = G;
})(typeof self !== "undefined" ? self : globalThis);
