# GhostSignal

GhostSignal resurrects acoustic modems for small nearby operational exchanges. Read [project status](docs/PROJECT_STATUS.md) before changing scope. Phases 1 and 2 were authorized. Obtain explicit user authorization before starting Phase 3.

- Use real ggwave samples and decoder output. Label software PCM loopback, same-device acoustic feedback, and two-device physical tests separately.
- Keep the React UI, Web Audio resources, modem binding and GSTP protocol separate. Validate UTF-8 byte lengths and treat decoded data as untrusted. Keep microphone use explicit, visible and stoppable.
- Keep dependencies local at runtime. The project is a static app. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` when dependencies are available.
- Keep root `.kiro` tracked and use [Kiro handoff](docs/KIRO_USAGE.md) for real Kiro work. Record test outcomes and session activity only when observed. Keep account identifiers and credentials private.
