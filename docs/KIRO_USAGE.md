# Kiro usage

Phases 1–4 source and handoff were prepared in Codex. Sign in directly in Kiro. Keep credentials and account identifiers out of the repository and session notes.

## December 3, 2026 · Offline update regression

Kiro CLI 3.8.1 used the offline-product spec, worker source, and existing Node tests to generate a regression for a required asset failing to download during an update. The test checks that the new install rejects, the incomplete cache reports unready, and the previously installed worker still serves its cached shell.

After reviewing and applying Kiro's test in `tests/product.node.ts`, `npm run test:product-native` passed 5/5. An isolated copy with the worker intentionally swallowing the install error failed the new test as expected. This session used the CLI and spec context. Hook execution has yet to be verified.

Open this repository in Kiro. Check its IDE version or run `kiro-cli --version`. The checked-in hook follows the documented IDE 1.x and CLI V3 JSON format. Verify event and matcher support in the installed version before depending on the hook. For an older version, create the equivalent hook from that version's supported interface.

Use the [acoustic modem spec](../.kiro/specs/acoustic-modem/requirements.md) and [tasks](../.kiro/specs/acoustic-modem/tasks.md) to drive substantive review and regression work. Run the actual WASM suite and review capture cancellation and sample rate handling. The [GSTP tasks](../.kiro/specs/gstp/tasks.md) cover packet bounds, receiver lifetime, and generated ACK-loss and cancellation schedules. The [offline product tasks](../.kiro/specs/offline-product/tasks.md) cover service worker updates, IndexedDB behavior and real WAV reconstruction. The [channel diagnostics tasks](../.kiro/specs/channel-diagnostics/tasks.md) cover the sample processing and the recorded outcomes. For actual Kiro work, record the tool version, task, resulting change and test result here. Verify hook execution in the installed workspace before describing it in a submission.

References: [Kiro docs](https://kiro.dev/docs/), [steering](https://kiro.dev/docs/steering/), [hooks](https://kiro.dev/docs/hooks/) and [CLI hooks redirect](https://kiro.dev/docs/cli/hooks/). Devpost requires substantive Kiro use and a visible root `.kiro` directory. [Official rules](https://kiroween.devpost.com/rules)
