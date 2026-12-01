# GhostSignal

**When the network dies, sound lives on.**

GhostSignal is a browser acoustic terminal for short text messages. It sends audible fragments, verifies reassembled messages, and exchanges acoustic acknowledgements using [GSTP](docs/PROTOCOL.md). A raw single-frame modem mode is available for troubleshooting. [ggwave](https://github.com/ggerganov/ggwave) provides the underlying modem and its error correction.

## Run locally

Use Node.js 20.19+ on the 20.x line or Node.js 22.12+. From the project folder:

```sh
npm install
npm run dev
```

Once the first successful install generates the lockfile, commit it and use `npm ci` for reproducible installs. Open the localhost URL printed by Vite. For a production build run `npm run build`. The static output is in `dist/`.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

For dependency-free wire protocol checks on Node.js 24 or later, run `npm run test:protocol-native`. It uses in-memory frame transport.

Use **Run loopback** to encode up to 96 bytes and decode its actual PCM in memory. It uses no audio hardware. The automated test suite uses real ggwave WebAssembly when dependencies are installed.

## Verify over the air

1. Open the app on the laptop at localhost. Serve the same build over trusted HTTPS for the phone. A plain HTTP LAN IP is generally insufficient for microphone access.
2. Open the console on the phone using a modern browser, select **Start listening**, and grant microphone permission. Confirm the live waveform responds to nearby sound.
3. Select **GSTP · Acknowledged transfer** on both devices. With the devices close together, send `Pump A ready` from the laptop using **Audible · Fast** at the default volume. Allow the sender to use its microphone for the reply. Check the phone's decoded message and the laptop's **Delivered** status separately.
4. Try a longer message to exercise fragmentation. For a missing ACK trial, silence the phone's speaker before starting and check that the phone shows just one copy while the laptop retries and reports delivery unconfirmed. Restore the phone volume before the next test.
5. If needed, try **Audible · Normal**, a quieter room, and small volume changes at a comfortable level. Disable headphone routing if it prevents speaker output.
6. Stop listening and check that the browser's microphone indicator clears. Record device models, browser versions, profile, volume, distance, conditions, and actual attempts and matches in [project status](docs/PROJECT_STATUS.md).

Label a test using one device's speakers and its microphone as same-device acoustic feedback. A true two-device result requires both pieces of hardware. Chrome and Firefox desktop and a modern mobile browser are targets pending verification. This console does not cache itself for offline reload. Once all required assets are loaded, the sound path requires no network. Messages are audible and unauthenticated. Use harmless text.

GhostSignal code is [Apache 2.0](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and the [Kiro handoff](docs/KIRO_USAGE.md).
