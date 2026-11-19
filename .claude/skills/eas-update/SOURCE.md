# Source

Vendored third-party skill (MIT; license text in LICENSE.expo / the skill frontmatter).

- Upstream: https://github.com/expo/skills (path: `plugins/expo/skills/eas-update`), official Expo team skills
- Pinned commit: 88d9bd79f3fa8452a778fbac65bae162c0b32ce4 (2026-11-20)
- Reviewed before install: markdown plus (eas-app-stores only) one offline script that validates and prints an EAS job status; no other code.
- Local changes:
  - Removed the "Submitting Feedback" section (it would have an agent send project and environment details to Expo).
  - `agents/openai.yaml` not copied (Codex-only metadata).
  - Removed the `allowed-tools` line so `npx expo` / `eas` commands still ask for permission before running (publishing an OTA update affects installed apps).
- Project precedence: `MOBILE-DESIGN.md` at the repo root wins over anything in this skill (e.g. this app keeps MaterialCommunityIcons, its own colours and its existing `src/theme/`; do not introduce SF Symbols or a second theme system).
