// ============================================================
// CONFIG: edit this file when a site changes or new models appear.
// All site selectors and model lists live here on purpose.
// ============================================================
(function (g) {
  const CONFIG = {
    sites: {
      chatgpt: {
        name: "ChatGPT",
        hosts: ["chatgpt.com", "chat.openai.com"],
        newChatUrl: "https://chatgpt.com/",
        selectors: {
          // each message block; role read from attribute
          messages: '[data-message-author-role]',
          roleAttr: 'data-message-author-role',
          input: '#prompt-textarea, div[contenteditable="true"]',
          fileInput: 'input[type="file"]',
          sendButton: 'button[data-testid="send-button"]',
          modelLabel: 'button[data-testid="model-switcher-dropdown-button"], [data-testid="model-switcher-dropdown-button"]',
          accountMenu: '[data-testid="accounts-profile-button"], button[data-testid="profile-button"]',
          accountName: '[data-testid="accounts-profile-button"], button[data-testid="profile-button"]',
          loginScreen: '[data-testid="login-button"], a[href*="/auth/login"]'
        },
        limitPatterns: [/you['’]ve reached/i, /hit the .*limit/i, /usage limit/i, /reached (our|the) limit/i, /too many requests/i]
      },
      claude: {
        name: "Claude",
        hosts: ["claude.ai"],
        newChatUrl: "https://claude.ai/new",
        selectors: {
          messages: '[data-testid="user-message"], .font-claude-response, [data-is-streaming]',
          userMessage: '[data-testid="user-message"]',
          assistantMessage: '.font-claude-response, [data-is-streaming]',
          input: 'div[contenteditable="true"].ProseMirror, div[contenteditable="true"]',
          fileInput: 'input[type="file"]',
          sendButton: 'button[aria-label="Send message"], button[aria-label*="Send"]',
          modelLabel: '[data-testid="model-selector-dropdown"]',
          accountMenu: '[data-testid="user-menu-button"], button[data-testid="user-menu-button"]',
          accountName: '[data-testid="user-menu-button"]',
          loginScreen: 'a[href*="/login"], button[data-testid="login-button"]'
        },
        limitPatterns: [/usage limit/i, /message limit/i, /limit (reached|will reset)/i, /you['’]re out of (free )?messages/i, /reached your limit/i]
      },
      gemini: {
        name: "Gemini",
        hosts: ["gemini.google.com"],
        newChatUrl: "https://gemini.google.com/app",
        accountUrl: n => "https://gemini.google.com/u/" + n + "/app",
        selectors: {
          userMessage: 'user-query, .user-query-bubble-with-background',
          assistantMessage: 'model-response, .model-response-text',
          messages: 'user-query, model-response',
          input: 'rich-textarea div[contenteditable="true"], div.ql-editor[contenteditable="true"]',
          fileInput: 'input[type="file"]',
          sendButton: 'button[aria-label*="Send"], button.send-button',
          modelLabel: 'bard-mode-switcher button, [data-test-id="bard-mode-menu-button"]',
          accountMenu: 'a[href*="accounts.google.com/SignOutOptions"], a[aria-label*="Google Account"]',
          accountName: 'a[aria-label*="Google Account"]',
          loginScreen: 'a[href*="accounts.google.com/ServiceLogin"], a[href*="accounts.google.com/signin"]'
        },
        limitPatterns: [/reached (your|the) limit/i, /limit (reached|has been reached)/i, /try again (later|tomorrow)/i, /you['’]ve reached/i]
      }
    },

    // Update this list without changing code. "strengths" drive the suggestion.
    // tier: light | standard | top. context: normal | large.
    models: [
      { ai: "claude",  model: "Haiku",  tier: "light",    strengths: ["quick", "writing"], context: "normal" },
      { ai: "claude",  model: "Sonnet", tier: "standard", strengths: ["coding", "writing", "docs", "quick"], context: "large" },
      { ai: "claude",  model: "Opus",   tier: "top",      strengths: ["coding", "reasoning", "docs"], context: "large" },
      { ai: "chatgpt", model: "mini",      tier: "light",    strengths: ["quick", "writing"], context: "normal" },
      { ai: "chatgpt", model: "standard (GPT)",  tier: "standard", strengths: ["coding", "writing", "quick", "docs"], context: "normal" },
      { ai: "chatgpt", model: "reasoning (GPT)", tier: "top",      strengths: ["reasoning", "coding"], context: "large" },
      { ai: "gemini",  model: "Flash",  tier: "light",    strengths: ["quick", "docs"], context: "large" },
      { ai: "gemini",  model: "Pro",    tier: "top",      strengths: ["docs", "reasoning", "coding"], context: "large" }
    ],

    // Heavy actions count extra against the estimate.
    heavyWeights: { message: 1, fileAttached: 2, longMessage: 1, imageGen: 3, deepResearch: 5 },
    longMessageChars: 4000,

    // Default reset rule used until the user sets one per account.
    defaultResetRule: { type: "rolling", hours: 5 },

    // The user supplies limits. No defaults on purpose because plans change.
    handoffRecentMessages: 10,
    handoffMaxChars: 6000
  };
  g.ALS_CONFIG = CONFIG;
})(typeof self !== "undefined" ? self : globalThis);
