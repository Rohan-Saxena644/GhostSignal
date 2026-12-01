# Kiro usage

Phases 1 and 2 source and handoff were prepared in Codex. `kiro` and `kiro-cli` were absent from PATH. No Kiro sessions, hook executions or findings have been recorded.

Open this repository in Kiro. Check its IDE version or run `kiro-cli --version`. The checked-in hook follows the documented IDE 1.x and CLI V3 JSON format. Verify event and matcher support in the installed version before depending on the hook. For an older version, create the equivalent hook from that version's supported interface.

Use the [acoustic modem spec](../.kiro/specs/acoustic-modem/requirements.md) and [tasks](../.kiro/specs/acoustic-modem/tasks.md) to drive substantive Phase 1 review and regression work. Run the actual WASM suite, review capture cancellation and sample rate handling, and record the outcome and version here. For Phase 2, open the [GSTP specification tasks](../.kiro/specs/gstp/tasks.md) in Kiro. Have Kiro review packet bounds and receiver lifetime, extend the property suite with generated ACK-loss and cancellation schedules, and compare real modem results for both audible profiles. Verify the GSTP hook from the installed workspace and record the commands and actual findings here. Begin offline and diagnostics specs only after their phases are authorized.

References: [Kiro docs](https://kiro.dev/docs/), [steering](https://kiro.dev/docs/steering/), [hooks](https://kiro.dev/docs/hooks/) and [CLI hooks redirect](https://kiro.dev/docs/cli/hooks/). Devpost requires substantive Kiro use and a visible root `.kiro` directory. [Official rules](https://kiroween.devpost.com/rules)
