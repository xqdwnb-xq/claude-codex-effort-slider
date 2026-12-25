# Changelog

## 0.1.1 - 2026-12-25

- Remove all environment-, provider-, account-, and model-specific names from the public tree and Git history.
- Discover the model list from Claude's own semantic menu at runtime instead of shipping a configured list.
- Rebuild the release from a clean single-commit history.

## 0.1.0 - 2026-12-25

- Port the DSH Codex model + reasoning-effort selector into a Claude Desktop preload adapter.
- Add five-stop effort control backed by Claude's official Effort menu: Low / Medium / High / Extra High / Ultra.
- Keep the popover visible while a level is committed; suppress outside-click races during native menu activation.
- Support existing-session and new-session model button DOMs.
- Add bundled `@electron/asar` installer, original archive backup, uninstaller, status, automatic Claude restart, and a portable Node bootstrap for first-run machines without Node.
- Document the generic gateway boundary: the adapter controls Claude's official Effort state and does not hard-code any provider, account, or model list.
