# Project status

## Phase 5 — Public HTTPS release verified, submission pending

- Built the static release and verified the contents of `release/ghostsignal-static.zip`. The GitHub Pages workflow runs the full checks before packaging `dist/`. Lint, TypeScript, the production build and all **27** Vitest and native tests passed locally after the Kiro regression was applied.
- Firefox 160.0 ran the production build at a local HTTPS subpath with a development certificate accepted by the test browser. It confirmed a secure context, scoped service-worker control, offline reload after origin shutdown, real PCM and WAV decoding, EchoVault and diagnostics. The microphone lifecycle check used synthetic input.
- Created a 65-second captioned WebM demo from actual Firefox captures and the verified Kiro regression. The [submission draft](SUBMISSION.md) includes judging instructions and the Kiro write-up.
- GitHub Pages run `47165828403` succeeded for `b4420c8` on December 3, 2026. A fresh Firefox profile confirmed the public HTTPS secure context, service-worker control, real ggwave WAV export and import, and IndexedDB persistence. The local production build also reloaded after origin shutdown and returned 16/16 software PCM matches. Microphone start and stop were verified with Firefox's synthetic input.
- Kiro CLI 3.8.1 generated a regression test for a missing required asset during service-worker update. The test passed and failed as expected in an isolated copy where the worker swallowed the install error. See the [Kiro handoff](KIRO_USAGE.md).
- The public YouTube upload and physical device trial are pending. [Trial worksheet](CHANNEL_TRIALS.md)

## Phase 4 — Diagnostics implemented, physical checks deferred

- Added a live digital peak level indicator and a cancellable software PCM test with JSON export. The 16-case matrix covers both audible profiles, 17- and 96-byte messages, clean PCM, −30 dB gain, seeded noise at nominal 6 dB SNR, and +18 dB gain with hard clipping.
- Firefox 160.0 ran all **16/16 exact matches** after the localhost origin was stopped. The clipping cases limited 21.6–29.0% of samples. At a 360 px viewport the report table stayed within the page width. Verified JSON export, cancellation with partial results, and zero microphone requests during PCM trials. These counts describe the fixed digital test matrix.
- In Firefox with synthetic microphone input, **Start listening** made one capture request and showed the peak meter. **Stop listening** ended the track and removed the meter. The final build also passed the Phase 3 offline reload and EchoVault browser checks again.
- Lint, TypeScript and the production build passed. Vitest passed **15/15**, the native protocol suite passed **7/7**, and the native product suite passed **4/4**.
- The [channel trial worksheet](CHANNEL_TRIALS.md) covers same-device feedback, two-device DATA/ACK, offline handover and a missing-ACK control. The user will run physical checks at the end of the project. No physical results or Kiro work are recorded. See the [Kiro handoff](KIRO_USAGE.md) for the remaining Kiro tasks.

## Phase 3 — Product implemented and verified in Firefox, physical trial pending

- Added equipment inspection and handover templates, application-level validation before ACK, and local receipts with payload size, fragment count and observed sender or receiver elapsed time when available.
- EchoVault implements IndexedDB inbox and sent history, detail, JSON/text export, deletion and clear. WAV capsules use the real ggwave PCM path and GSTP reconstruction. Digital imports have their own source label and never send an ACK.
- Added a PWA manifest, scoped build-versioned cache with delayed update activation, an offline cache probe, and a Dead Zone handover guide that requires manual disconnection. No app or service was deployed.
- Installed dependencies with Node 26.13.1 and npm 11.20.0 and generated `package-lock.json`. Lint, TypeScript and the production build passed. Vitest passed **13/13**, including real ggwave PCM tests, maximum-size GSTP reconstruction and a structured WAV round trip. The native protocol suite passed **7/7** using in-memory frames and the native product suite passed **4/4**, including a service-worker mock.
- Real PCM loopback exposed premature ggwave end-marker detection on some 96-byte frames. Set the modem's marker threshold to 10 and added regression fixtures for both audible profiles. A targeted software probe decoded **513/513** maximum-length ASCII inputs on each profile at that threshold. Acoustic sensitivity is still unmeasured.
- In a fresh Firefox 160.0 headless profile, loaded the production build at a localhost subpath and confirmed that its service worker controlled the page. After shutting down the origin and confirming a direct request failed, completed four normal reloads, decoded real ggwave PCM using cached assets and imported a structured handover WAV twice. Verified one IndexedDB receipt across reloads, inspected the JSON and text exports, and confirmed that individual deletion and clear persisted.
- Same-device acoustic feedback, a physical two-device DATA/ACK handover with networking disabled, mobile PWA installation and browser service-worker updates remain untested. No audio device was exposed under `/dev/snd`. No Kiro session occurred. See the [Kiro handoff](KIRO_USAGE.md) and [README verification steps](../README.md).

## Phase 2 — GSTP implemented, software verification completed during Phase 3

- Added the [GSTP v1 wire specification](PROTOCOL.md), indexed fragmentation, bounded reassembly, duplicate suppression, and whole-message integrity using truncated SHA-256.
- The default console mode now exchanges an acoustic ACK after an explicit end marker and receiver turnaround. The sender retries the complete message at most twice. The raw modem mode remains available.
- Ran `npm run test:protocol-native` with Node 26.13.1. **7/7 passed**, covering all 224 allowed payload sizes, reorder and duplicates, quotas and expiry, ACK matching and loss, integrity rejection and recovery, bounded retry, and cancellation. Link tests used in-memory frames. They exercised neither ggwave nor audio hardware.
- Added fast-check properties and a full-size GSTP test using the actual ggwave WASM. The Phase 2 install retry failed with `ENOTFOUND registry.npmjs.org`. The Phase 3 verification above records the later successful install and checks.
- Two-device DATA/ACK delivery and acoustic channel timing remain unmeasured. See the [Kiro handoff](KIRO_USAGE.md) for the protocol review and device tasks.

## Phase 1 — Modem implemented, software verification completed during Phase 3

- Empty Git repository at start. Added React, strict TypeScript, Vite, Tailwind, ESLint, Prettier and Vitest configuration. The static console has speaker playback, AudioWorklet capture, a live time-domain monitor and a separate software loopback control.
- The real modem adapter targets Georgi Gerganov's pinned `ggwave@0.4.0` npm distribution. It uses variable-length frames, 48 kHz float PCM for playback, the capture context's reported rate for decoding, and two audible transmit profiles. The app caps text at 96 UTF-8 bytes. This is an app bound, not a measured physical-channel maximum.
- Playback completion means audio playback ended. Receive UI displays plain text only after a modem decode. Capture is muted on the output path and releases tracks and the modem when stopped. Messages are volatile. The production build is configured to include third-party notices.
- Kiro steering, a draft modem spec, a scoped hook and a substantive verification handoff are in the root workspace. No Kiro session occurred.

### Observed verification during Phase 1

| Check | Actual result |
| --- | --- |
| Environment | Node 26.13.1, npm 11.20.0, Git 2.43.0, Firefox 160.0 and Zed 1.30.2. Chromium and Kiro executables were not found on PATH. |
| Dependency installation | `npm install` failed with `ENOTFOUND registry.npmjs.org` in the managed shell. No npm lockfile or installed dependencies were produced. |
| Lint, TypeScript, Vitest, build | Commands attempted. ESLint, TypeScript and Vitest executables were unavailable, and the build stopped at its TypeScript step. |
| Source checks | Node parsed the runtime modem and audio TypeScript, Vite config, Vitest test source and worklet/ESLint JavaScript. A Node harness with a stub AudioWorklet host checked exact PCM batching across chunk boundaries and smoke-tested the hook's regex. This was neither a type check nor a modem test. |
| WASM initialization, encode, decode, software loopback | Real-modem tests are written but unrun. Dependency installation is required. |
| Browser and physical testing | Pending. No audio hardware device was exposed under `/dev/snd` in the managed shell. No speaker-to-microphone transfer or browser compatibility was claimed. |

For physical verification, follow the device procedure in [README](../README.md). Record the precise browser and device combinations and counts of attempts and matches.

The official [Kiroween rules](https://kiroween.devpost.com/rules) list December 4, 2026 at 2:00 p.m. Pacific time as the submission cutoff (December 5, 3:30 a.m. IST). Review them again before submission.
