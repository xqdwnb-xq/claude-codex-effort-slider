# Attribution

The effort radius, palette, motion language and gesture behavior in
`src/plugin.js` are adapted from:

- **ABING1111/dsh-codex-model-effort-selector** v1.1.5
- Source: https://github.com/ABING1111/dsh-codex-model-effort-selector
- License: MIT
- Copyright (c) 2026 dsh-codex-model-effort-selector contributors

DSH uses a documented client slot API. Claude Desktop does not expose that API
for its composer, so `tools/manage.mjs` adds a small local preload adapter to
the installed Claude `app.asar`. The adapter renders the slider and uses
Claude's own model/Effort menu to apply selections. It does not modify Claude
credentials, conversations, provider configuration, or Anthropic's servers.
