# Channel trials

## Software PCM loopback

Open **Diagnostics** in GhostSignal and select **Run channel test**. Both audible profiles encode the same two fixed messages. The app decodes the resulting audio with ggwave at 48 kHz.

| Condition | PCM processing |
| --- | --- |
| Clean PCM | Original encoder output |
| Low level | −30 dB gain |
| Added white noise | Seeded uniform noise at a nominal 6 dB signal-to-noise ratio, based on the RMS of the encoded audio |
| Overdrive with hard clipping | +18 dB gain, with samples limited to −1 through +1 |

An exact match requires exactly one decoded frame with the original text. Audio time is the length of the encoded audio. Clipped percentage is the share of processed samples that exceeded full scale before limiting. Export the JSON report to retain the condition, counts and outcomes. A stopped test can export completed rows. These trials exercise raw ggwave PCM in software.

## Same-device acoustic feedback

GhostSignal uses half-duplex audio. For this check, use a separate local playback surface and the console's receiver on the same physical device. Export a handover WAV, start GSTP listening, then play the WAV on that device's speakers in a separate player. Count a successful DATA verification on the console. Record receiver ACK playback separately. The file player cannot listen for an ACK.

## Two-device physical trials

Load the same production build on both devices over trusted HTTPS or localhost and follow the [over-the-air setup](../README.md#verify-over-the-air). Set both consoles to GSTP. Use the same audible profile for DATA and ACK within each trial. Start at a comfortable output level.

1. Use the same short test message and direction for each baseline. Send it three times on each audible profile with the devices 0.5 m apart in a quiet room.
2. Choose a baseline profile and change one condition per run. Increase the distance to 2 m, add steady room noise, or switch to a longer handover. Repeat each condition three times. Record approximate distance and describe the noise and orientation.
3. Once both devices show a complete cache in **The Dead Zone**, manually disable Wi-Fi and mobile data. Reload normally and repeat the handover. Record the receiver's exact message and the sender's **Delivered** status independently.
4. Run one missing-ACK control with the receiver's speaker muted. Check that the receiver shows one verified message while the sender eventually reports delivery unconfirmed. Restore the speaker and stop both microphones.

The signal monitor reports peak level in dBFS from recent analyser samples. A near-full-scale indication reflects digital headroom. Record microphone processing settings when reported by the browser. Use the sender receipt for elapsed time through a matching ACK. Use the receiver receipt for the time between its first accepted fragment and local verification.

| Test kind | Sender and receiver models, OS and browsers | Profile | Distance and room | Output settings | Payload bytes | Attempts | Exact DATA | ACK received | Elapsed times and observations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | |

Record actual runs in the [project status](PROJECT_STATUS.md). Keep software loopback, same-device acoustic feedback, and two-device results separately identified.
