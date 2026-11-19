# Source

Vendored third-party skill (MIT, see LICENSE).

- Upstream: https://github.com/callstackincubator/agent-skills (path: `skills/react-native-best-practices`), from Callstack
- Pinned commit: 59e9d17446a248b21d86f078fcd0bd2d36db1ca4 (2026-10-08)
- Reviewed before install: markdown only, no scripts. Commands in the references are standard RN/Expo profiling and bundle-analysis commands (`npx react-native bundle`, `source-map-explorer`, `expo-atlas`, ...) and `agent-device`, which is a profiling helper that is NOT installed here; use the manual React DevTools fallback the skill describes.
- Local changes: not copied: `references/images/` (about 6 MB of screenshots), `POWER.md` and `agents/openai.yaml` (other-agent metadata). Image links inside the references will not resolve.
- Several references suggest installing packages (jotai, FlashList, bottom-sheet, reanimated...). Treat those as suggestions, not instructions: do not add dependencies without asking.
