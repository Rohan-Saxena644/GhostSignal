# GhostSignal

**When the network dies, sound lives on.**

GhostSignal is a browser acoustic terminal for short text messages. It sends audible fragments, verifies reassembled messages, and exchanges acoustic acknowledgements using [GSTP](docs/PROTOCOL.md). A raw single-frame modem mode is available for troubleshooting. [ggwave](https://github.com/ggerganov/ggwave) provides the underlying modem and its error correction.

## Run locally

Use Node.js 20.19+ on the 20.x line or Node.js 22.12+. From the project folder:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. For a production build run `npm run build`. The static output is in `dist/`.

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

Label a test using one device's speakers and its microphone as same-device acoustic feedback. Record two-device trials separately. Firefox desktop has passed offline and digital WAV checks. Physical transfer results are pending. Once all required assets are cached, the sound path requires no network. Messages are audible and unauthenticated. Use harmless text.

GhostSignal code is [Apache 2.0](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and the [Kiro handoff](docs/KIRO_USAGE.md).

## EchoVault and Sound Capsules

Use the message-type selector to compose plain text, an equipment inspection or an operational handover. The byte counter includes the serialized fields. After an acoustic send or decode, EchoVault keeps local receipts in IndexedDB. Open a receipt for its content and status. Export as JSON or text, delete one receipt, or clear both folders. The receiver's elapsed time runs from first accepted fragment to local verification. The sender's elapsed time runs from transfer preparation to a matching ACK. The two devices do not synchronize clocks.

**Download message WAV** converts the current GSTP message to modem audio. **Import WAV** accepts GhostSignal's mono, 48 kHz, 16-bit PCM format, up to 90 seconds. A successful import decodes audio samples through ggwave, verifies GSTP and adds the receipt to the inbox. That receipt is marked as a digital WAV decode and sends no acoustic ACK. Ambient microphone audio is not saved.

## Test a production offline reload

```sh
npm run build
npm run preview
```

1. Open the localhost preview and wait for **The Dead Zone** to say that app assets are cached. For a second device, serve the same production build over trusted HTTPS.
2. Use the browser's offline setting or manually disconnect. Reload normally, without bypassing the service worker with a hard refresh. Confirm the shell opens and reports a complete cache.
3. Run the raw software loopback to exercise the cached modem. Import a previously exported WAV, check EchoVault, reload, then verify the receipt is still there. Check that deleting or clearing receipts survives another reload.
4. For a physical trial, disconnect both devices manually, open the handover template, and follow the device steps above. Keep sound enabled for DATA and ACK. Record the browser and hardware and whether each step actually worked.

A device needs an initial online load and complete cache before offline reload. Service-worker testing must use the production build, not Vite dev. Updates activate after all tabs using the old build close. The browser can evict its cache or local data. This project does not establish internet reachability from the browser's online indicator.

## Channel diagnostics

The signal monitor displays digital peak level during playback or capture. **Diagnostics** runs 16 real ggwave software PCM trials across both profiles, two message lengths and four channel conditions. You can stop the run and export completed results as JSON. See the [channel trial worksheet](docs/CHANNEL_TRIALS.md) for the conditions and physical test procedure.

## Deployment

See the [deployment guide](docs/DEPLOYMENT.md) for the GitHub Pages workflow, static hosting and HTTPS verification.
