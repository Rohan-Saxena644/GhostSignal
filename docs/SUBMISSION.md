# Kiroween submission draft

## Submit on a short timeline

1. Open the verified GitHub Pages URL in a signed-out browser and copy it for Devpost. [Deployment guide](DEPLOYMENT.md)
2. Upload the 65-second `release/ghostsignal-kiroween-final.webm` to YouTube as **Public**. It shows the live app, offline test, and Kiro regression.
3. Enter the live app, public GitHub repository and public YouTube URLs in Devpost. Select **Resurrection** and use the description, judging instructions, and Kiro write-up below.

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

## How we used Kiro

We gave Kiro CLI 3.8.1 the offline-product spec, service-worker source, and existing test fixture. Kiro generated a regression test for a missing asset during an update. It verifies that the failed install leaves the previous release's cached shell available. We reviewed the test, ran the five native product checks, and confirmed the regression detects a worker that swallows the install error in an isolated copy. [Kiro handoff](KIRO_USAGE.md)

## Demo video

The local `release/ghostsignal-kiroween-final.webm` includes Firefox captures of the deployed app, offline reload, and the Kiro-generated assertions and observed test output. The `.srt` file contains the caption text and timings. For an extended edit, add observed two-device footage and keep the total under three minutes.

## Fill in before submission

- Live app HTTPS URL verified from a signed-out browser.
- Public GitHub repository URL with the open-source license and visible root `.kiro`.
- Public YouTube link to the final demo under three minutes.
- Physical results and footage for any over-the-air trial described in the submission.

The published cutoff is December 4, 2026 at 2:00 p.m. Pacific time, which is December 5 at 3:30 a.m. IST. [Official Kiroween rules](https://kiroween.devpost.com/rules)
