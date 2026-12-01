# Project status

## Phase 2 — GSTP source implemented, verification partially blocked

- Added the [GSTP v1 wire specification](PROTOCOL.md), indexed fragmentation, bounded reassembly, duplicate suppression, and whole-message integrity using truncated SHA-256.
- The default console mode now exchanges an acoustic ACK after an explicit end marker and receiver turnaround. The sender retries the complete message at most twice. The raw modem mode remains available.
- Ran `npm run test:protocol-native` with Node 26.13.1. **7/7 passed**, covering all 224 allowed payload sizes, reorder and duplicates, quotas and expiry, ACK matching and loss, integrity rejection and recovery, bounded retry, and cancellation. Link tests used in-memory frames. They exercised neither ggwave nor audio hardware.
- Added fast-check properties and a full-size GSTP test using the actual ggwave WASM. The install retry still failed with `ENOTFOUND registry.npmjs.org`. Lint, TypeScript, Vitest and the build were attempted and blocked by missing dependencies. There is still no generated npm lockfile.
- Browser verification, real WASM loopback and two-device DATA/ACK trials remain pending. Timing and channel behavior are unmeasured. No Kiro session occurred. See the [Kiro handoff](KIRO_USAGE.md) for the next substantive review and test tasks.
- Phase 3 requires separate authorization.

## Phase 1 — Source implemented, verification partially blocked

- Empty Git repository at start. Added React, strict TypeScript, Vite, Tailwind, ESLint, Prettier and Vitest configuration. The static console has speaker playback, AudioWorklet capture, a live time-domain monitor and a separate software loopback control.
- The real modem adapter targets Georgi Gerganov's pinned `ggwave@0.4.0` npm distribution. It uses variable-length frames, 48 kHz float PCM for playback, the capture context's reported rate for decoding, and two audible transmit profiles. The app caps text at 96 UTF-8 bytes. This is an app bound, not a measured physical-channel maximum.
- Playback completion means audio playback ended. Receive UI displays plain text only after a modem decode. Capture is muted on the output path and releases tracks and the modem when stopped. Messages are volatile. The production build is configured to include third-party notices.
- Kiro steering, a draft modem spec, a scoped hook and a substantive verification handoff are in the root workspace. No Kiro session occurred.

### Observed verification

| Check | Actual result |
| --- | --- |
| Environment | Node 26.13.1, npm 11.20.0, Git 2.43.0, Firefox 160.0 and Zed 1.30.2. Chromium and Kiro executables were not found on PATH. |
| Dependency installation | `npm install` failed with `ENOTFOUND registry.npmjs.org` in the managed shell. No npm lockfile or installed dependencies were produced. |
| Lint, TypeScript, Vitest, build | Commands attempted. ESLint, TypeScript and Vitest executables were unavailable, and the build stopped at its TypeScript step. |
| Source checks | Node parsed the runtime modem and audio TypeScript, Vite config, Vitest test source and worklet/ESLint JavaScript. A Node harness with a stub AudioWorklet host checked exact PCM batching across chunk boundaries and smoke-tested the hook's regex. This was neither a type check nor a modem test. |
| WASM initialization, encode, decode, software loopback | Real-modem tests are written but unrun. Dependency installation is required. |
| Browser and physical testing | Pending. No audio hardware device was exposed under `/dev/snd` in the managed shell. No speaker-to-microphone transfer or browser compatibility was claimed. |

From a network-enabled terminal, run `npm install`, then the four checks and the device procedure in [README](../README.md). Commit the resulting lockfile and root `.kiro` files. Git metadata was read-only in the managed session and no remote was configured. Record the precise browser/device combinations and counts of attempts and matches.

## Pending roadmap

| Phase | Scope |
| --- | --- |
| 3 | Structured records, EchoVault, WAV capsules, receipts, verified offline reload and the Dead Zone. |
| 4 | Diagnostics, controlled channel experiments, measured hardware trials and polish. |
| 5 | HTTPS deployment, documentation, demonstration video and competition submission materials. |

The official [Kiroween rules](https://kiroween.devpost.com/rules) list December 4, 2026 at 2:00 p.m. Pacific time as the submission cutoff (December 5, 3:30 a.m. IST). Review them again before submission.
