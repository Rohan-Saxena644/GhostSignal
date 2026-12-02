# Kiroween submission draft

## Title and category

**GhostSignal** · **Resurrection**

## Short description

GhostSignal brings the acoustic modem back as a browser tool for nearby handovers when the network is unavailable.

## Project description

GhostSignal sends short messages through ordinary speakers and microphones. A receiver verifies the reassembled message before playing an acknowledgement. The sender shows delivery when it receives a matching reply. The console supports plain text, equipment inspections and operational handovers.

EchoVault keeps receipts on the device and exports them as text or JSON. Sound Capsules store the actual modem audio in a WAV that another GhostSignal console can decode. A production build caches its own assets for offline reload after the initial visit. The Dead Zone guides a disconnected handover, and channel diagnostics run controlled software PCM trials with ggwave.

GhostSignal uses React, TypeScript, Web Audio, ggwave WebAssembly, IndexedDB and a versioned service worker. GSTP adds fragment reassembly, integrity checking and bounded retries. The digest checks integrity. The system provides no sender authentication or confidentiality.

## Judging instructions

Open the HTTPS app. For a single-device software demo, choose **Operational handover**, enter a task and next action, then download and import its WAV from **Sound Capsules**. The verified record appears in **EchoVault**. For an over-the-air trial, open the app on two devices and follow the [channel trial procedure](CHANNEL_TRIALS.md).

The recorded software evidence includes verified offline reload, a real ggwave handover WAV round trip, IndexedDB persistence, and 16 matching cases in the fixed PCM diagnostics matrix. Add measured physical outcomes only after running those trials.

## Demo edit

The local `release/ghostsignal-software-demo.webm` clip shows actual Firefox captures of the production app, with captions identifying the WAV and software tests. Use it as the software segment of the final demo.

| Time | Footage |
| --- | --- |
| 0:00–0:10 | Introduce the acoustic modem and why GhostSignal uses it. |
| 0:10–1:20 | Film both devices. Show cache readiness, disable connectivity, start the receiver, and send a short GSTP message. Keep the verified receiver record and the sender's matching ACK visible. Use only a successful measured take and label any speed changes. |
| 1:20–2:03 | Add the software clip showing structured messages, WAV export and import, offline reload, receipts and diagnostics. |
| 2:03–2:25 | Describe the actual Kiro task, how it changed the project and what the subsequent check showed. |

## Fill in before submission

- Live app HTTPS URL verified from a signed-out browser.
- Public GitHub repository URL with the open-source license and visible root `.kiro`.
- Public YouTube link to the final demo under three minutes.
- Kiro write-up based on actual work, including the task, features used, resulting changes and observed verification. Use the [Kiro handoff](KIRO_USAGE.md) to record this.
- Physical results and footage from the trials actually run.

The published cutoff is December 4, 2026 at 2:00 p.m. Pacific time, which is December 5 at 3:30 a.m. IST. [Official Kiroween rules](https://kiroween.devpost.com/rules)
