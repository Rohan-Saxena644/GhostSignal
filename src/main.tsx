import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  AudioLines,
  FlaskConical,
  Mic,
  Radio,
  Shield,
  Square,
  Volume2,
} from "lucide-react";
import {
  Capsules,
  DeadZone,
  EchoVault,
  MessageForm,
  MessagePreview,
  ReceiptSummary,
} from "./components/ProductPanels";
import { makeCapsule, readCapsule } from "./lib/product/capsules";
import {
  LABELS,
  readMessage,
  writeMessage,
  type Message,
} from "./lib/product/messages";
import { download } from "./lib/product/download";
import { useOffline } from "./lib/product/useOffline";
import { useVault } from "./lib/storage/useVault";
import {
  clearReceipts,
  deleteReceipt,
  markAckPlayed,
  saveReceipt,
  type Receipt,
} from "./lib/storage/vault";
import { MAX_WAV_BYTES } from "./lib/audio/wav";
import { Waveform } from "./components/Waveform";
import { Diagnostics, SignalLevel } from "./components/Diagnostics";
import { runChannelTrials, type ChannelTrial } from "./lib/audio/channel-lab";
import { listen, playMessage, type AudioSignal } from "./lib/audio/audio";
import {
  loopback,
  MAX_MESSAGE_BYTES,
  messageSize,
  PROFILES,
  type Profile,
} from "./lib/modem/modem";
import { withAcousticLink } from "./lib/audio/acoustic-link";
import {
  fragmentCount,
  MAX_PAYLOAD_BYTES,
  prepareTransfer,
} from "./lib/protocol/frames";
import { Receiver } from "./lib/protocol/receiver";
import {
  MAX_ATTEMPTS,
  receiveTransfers,
  sendTransfer,
} from "./lib/protocol/session";
import "./style.css";

type Operation = "tx" | "rx" | "loop" | "wavIn" | "wavOut" | "lab";
type Capture = { audio: AudioSignal; settings: MediaTrackSettings };
const speakerReady = typeof AudioContext !== "undefined";
const localId = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) =>
    part.toString(16).padStart(8, "0"),
  ).join("");
const initial: Record<Message["type"], Message> = {
  text: { type: "text", text: "Pump A ready" },
  inspection: {
    type: "inspection",
    equipment: "",
    status: "Normal",
    observation: "",
    followUp: "",
  },
  handover: {
    type: "handover",
    task: "",
    status: "In progress",
    outstanding: "",
    next: "",
  },
};
const micReady =
  window.isSecureContext &&
  speakerReady &&
  typeof AudioWorkletNode !== "undefined" &&
  Boolean(navigator.mediaDevices?.getUserMedia);

function App() {
  const [draft, setDraft] = useState<Message>(initial.text);
  const [imported, setImported] = useState<Receipt | null>(null);
  const [capsuleStatus, setCapsuleStatus] = useState("");
  const [lastSent, setLastSent] = useState<Receipt | null>(null);
  const [deadZoneSince, setDeadZoneSince] = useState(Infinity);
  const vault = useVault();
  const offline = useOffline();
  const [mode, setMode] = useState<"gstp" | "raw">("gstp");
  const [profile, setProfile] = useState<Profile>("fast");
  const [volume, setVolume] = useState(25);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [output, setOutput] = useState<AudioSignal | null>(null);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [received, setReceived] = useState<{
    receipt: Receipt;
    count: number;
  } | null>(null);
  const [txStatus, setTxStatus] = useState("");
  const [rxStatus, setRxStatus] = useState("");
  const [loopStatus, setLoopStatus] = useState("");
  const [trials, setTrials] = useState<ChannelTrial[]>([]);
  const [labStopped, setLabStopped] = useState(false);
  const [error, setError] = useState<{
    operation: Operation;
    detail: string;
  } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const receiver = useRef<Receiver | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  const message =
    mode === "raw" && draft.type === "text" ? draft.text : writeMessage(draft);
  const size = messageSize(message);
  const limit = mode === "gstp" ? MAX_PAYLOAD_BYTES : MAX_MESSAGE_BYTES;
  const valid =
    message.trim().length > 0 &&
    size <= limit &&
    !message.includes("\0") &&
    (mode === "raw" || Boolean(readMessage(message)));
  const save = (receipt: Receipt) => {
    void vault.mutate(() => saveReceipt(receipt));
  };
  const record = (receipt: Receipt) => {
    setReceived((previous) => ({ receipt, count: (previous?.count ?? 0) + 1 }));
    save(receipt);
  };
  function selectMode(next: typeof mode) {
    setMode(next);
    if (next === "raw" && draft.type !== "text") setDraft(initial.text);
    setTxStatus("");
    setRxStatus("");
    setReceived(null);
    setError(null);
    if (next === "gstp") receiver.current = null;
  }
  const monitor = {
    capture: (audio: AudioSignal, settings: MediaTrackSettings) => {
      setCapture({ audio, settings });
    },
    output: setOutput,
  };

  async function run(kind: Operation, file?: File) {
    if (controller.current) return;
    const current = new AbortController();
    controller.current = current;
    setOperation(kind);
    setError(null);
    const { signal } = current;
    let sent: Receipt | undefined;
    try {
      if (kind === "lab") {
        setTrials([]);
        setLabStopped(false);
        await runChannelTrials(signal, (trial) =>
          setTrials((previous) => [...previous, trial]),
        );
      } else if (kind === "wavOut") {
        setCapsuleStatus("Encoding real modem audio…");
        const { id, wav } = await makeCapsule(message, profile, signal);
        download(
          new Blob([wav], { type: "audio/wav" }),
          `ghostsignal-${id}.wav`,
        );
        setCapsuleStatus(
          "WAV prepared. Open it on another device to decode the capsule.",
        );
      } else if (kind === "wavIn" && file) {
        setImported(null);
        setCapsuleStatus("Decoding audio from the WAV…");
        if (file.size > MAX_WAV_BYTES)
          throw new Error("This WAV exceeds the capsule size limit.");
        const recovered = await readCapsule(await file.arrayBuffer(), signal);
        const receipt: Receipt = {
          ...recovered,
          direction: "inbox",
          source: "wav",
          status: "verified",
          timestamp: Date.now(),
        };
        const saved = await vault.mutate(() => saveReceipt(receipt));
        setImported(receipt);
        setCapsuleStatus(
          `Verified ${LABELS[recovered.message.type].toLowerCase()} from WAV. ${saved ? "Saved to EchoVault." : "Could not save to EchoVault."}`,
        );
      } else if (kind === "tx" && mode === "gstp") {
        setTxStatus("Opening microphone for the acknowledgement…");
        await withAcousticLink(
          signal,
          profile,
          volume,
          monitor,
          async (link, active) => {
            setTxStatus("Preparing the transfer…");
            const transfer = await prepareTransfer(message);
            active.throwIfAborted();
            const start = performance.now();
            const receipt: Receipt = {
              id: transfer.id,
              message: readMessage(message) ?? draft,
              direction: "outbox",
              source: "acoustic",
              status: "unconfirmed",
              bytes: size,
              fragments: fragmentCount(size),
              timestamp: Date.now(),
            };
            sent = receipt;
            await sendTransfer(transfer, link, active, (state) => {
              if (state.kind === "transmitting") {
                setTxStatus(
                  `Sending ${transfer.frames.length} frames · attempt ${state.attempt}/${MAX_ATTEMPTS}`,
                );
              } else if (state.kind === "waiting") {
                setTxStatus(
                  `Waiting for acoustic acknowledgement · attempt ${state.attempt}/${MAX_ATTEMPTS}`,
                );
              } else if (state.kind === "delivered") {
                receipt.status = "delivered";
                receipt.durationMs = performance.now() - start;
                setTxStatus(
                  "Delivered · matching acoustic acknowledgement received.",
                );
              } else if (state.kind === "failed") {
                setTxStatus(
                  "Delivery unconfirmed · no matching acknowledgement.",
                );
              }
            });
          },
        );
      } else if (kind === "rx" && mode === "gstp") {
        setRxStatus("Opening microphone…");
        await withAcousticLink(
          signal,
          profile,
          volume,
          monitor,
          (link, active) => {
            setRxStatus("Listening for GSTP frames.");
            receiver.current ??= new Receiver(undefined, (wire) =>
              Boolean(readMessage(wire)),
            );
            return receiveTransfers(
              receiver.current,
              link,
              active,
              (event) => {
                if (event.kind === "progress") {
                  setRxStatus(
                    `Received ${event.received}/${event.total} fragments.`,
                  );
                } else if (event.kind === "invalid") {
                  setRxStatus(
                    "Integrity or record validation failed. No acknowledgement sent.",
                  );
                } else {
                  if (event.message !== undefined) {
                    const decoded = readMessage(event.message);
                    if (decoded)
                      record({
                        ...event.receipt,
                        id: event.id,
                        message: decoded,
                        direction: "inbox",
                        source: "acoustic",
                        status: "verified",
                        timestamp: Date.now(),
                      });
                  }
                  setRxStatus(
                    "Integrity verified. Waiting to send acknowledgement.",
                  );
                }
              },
              (playing, id) => {
                setRxStatus(
                  playing
                    ? "Playing acoustic acknowledgement…"
                    : "Acknowledgement played. Listening again.",
                );
                if (!playing) {
                  setReceived((previous) =>
                    previous?.receipt.id === id
                      ? {
                          ...previous,
                          receipt: {
                            ...previous.receipt,
                            status: "acknowledged",
                          },
                        }
                      : previous,
                  );
                  void vault.mutate(() => markAckPlayed(id));
                }
              },
            );
          },
        );
      } else if (kind === "tx") {
        setTxStatus("Preparing audio…");
        await playMessage(
          message,
          profile,
          volume,
          signal,
          (audio, duration) => {
            setOutput(audio);
            setTxStatus(`Playing · ${duration.toFixed(2)} s of audio`);
          },
        );
        signal.throwIfAborted();
        sent = {
          id: localId(),
          direction: "outbox",
          source: "raw",
          status: "emitted",
          message: draft,
          timestamp: Date.now(),
          bytes: size,
          fragments: 1,
        };
        setTxStatus(
          "Playback finished. Confirm reception on the other device.",
        );
      } else if (kind === "rx") {
        setRxStatus("Opening microphone…");
        await listen(
          signal,
          (audio, settings) => {
            setCapture({ audio, settings });
            setRxStatus("Listening for an acoustic frame.");
          },
          (text) =>
            record({
              id: localId(),
              direction: "inbox",
              source: "raw",
              status: "decoded",
              message: { type: "text", text },
              timestamp: Date.now(),
              bytes: messageSize(text),
              fragments: 1,
            }),
        );
      } else {
        setLoopStatus("Running software loopback…");
        const result = await loopback(message, profile);
        if (result.decoded.length !== 1 || result.decoded[0] !== message) {
          throw new Error(
            "The decoder did not return exactly one matching message.",
          );
        }
        setLoopStatus(
          `Exact match · ${size} bytes decoded · ${result.duration.toFixed(2)} s of encoded audio`,
        );
      }
    } catch (cause) {
      if (!mounted.current) return;
      if (signal.aborted) {
        if (kind === "tx") setTxStatus("Transmission stopped.");
        if (kind === "rx") setRxStatus("Microphone stopped.");
        if (kind === "wavIn") setCapsuleStatus("WAV decoding stopped.");
        if (kind === "lab") setLabStopped(true);
        if (sent && sent.status !== "delivered") sent.status = "cancelled";
      } else {
        const detail =
          cause instanceof DOMException && cause.name === "NotAllowedError"
            ? "Permission was denied. Check the browser’s microphone permissions or audio settings."
            : cause instanceof Error
              ? cause.message
              : "The audio operation failed.";
        setError({ operation: kind, detail });
        if (kind === "tx") setTxStatus("");
        if (kind === "rx") setRxStatus("");
        if (kind === "loop") setLoopStatus("");
        if (kind === "wavIn" || kind === "wavOut") setCapsuleStatus(detail);
      }
    } finally {
      if (sent) {
        save(sent);
        if (mounted.current) setLastSent(sent);
      }
      if (kind === "rx") receiver.current?.discardIncomplete();
      if (controller.current === current) controller.current = null;
      if (mounted.current) {
        setOperation(null);
        setOutput(null);
        setCapture(null);
      }
    }
  }

  const signal = output ?? capture?.audio;
  const source = output
    ? "Speaker output"
    : capture
      ? "Microphone input"
      : "No active audio";
  return (
    <>
      <a className="skip" href="#console">
        Skip to console
      </a>
      <header className="topbar">
        <div className="wrap header-inner">
          <a className="brand" href="#console">
            <img src="./ghost.svg" alt="" />
            Ghost<span>Signal</span>
          </a>
          <nav aria-label="Console">
            <a href="#transmit">Transmit</a>
            <a href="#receive">Receive</a>
            <a href="#vault">EchoVault</a>
            <a href="#capsules">Capsules</a>
            <a href="#dead-zone">Dead Zone</a>
            <a href="#diagnostics">Diagnostics</a>
          </nav>
          <span className="header-status mono">
            <i className={signal ? "dot active" : "dot"} />
            {capture ? "Microphone active" : source}
          </span>
        </div>
      </header>
      <main id="console" className="wrap" tabIndex={-1}>
        <section className="intro">
          <div className="eyebrow mono">
            <Radio size={15} /> Acoustic terminal
          </div>
          <h1>
            When the network dies,
            <br />
            <em>sound lives on.</em>
          </h1>
          <p>
            Send a short message through ordinary speakers and microphones. No
            internet connection is needed for the transfer once both consoles
            are loaded.
          </p>
        </section>

        <section className="scope" aria-labelledby="monitor-title">
          <div className="scope-head">
            <h2 id="monitor-title">
              <Activity size={18} /> Signal monitor
            </h2>
            <span className="mono scope-source">
              <i className={signal ? "dot active" : "dot"} />
              {source}
            </span>
          </div>
          <div className="scope-grid">
            <Waveform signal={signal ?? null} />
            {!signal && (
              <span className="scope-empty">
                Transmit or listen to see live audio
              </span>
            )}
          </div>
          <div className="scope-foot mono">
            {signal ? (
              <SignalLevel key={source} signal={signal} />
            ) : (
              <span>Time domain</span>
            )}
            <span>
              {signal
                ? `${(signal.sampleRate / 1000).toFixed(1)} kHz sample rate`
                : "Awaiting audio"}
            </span>
          </div>
        </section>

        <div className="mode-select">
          <label htmlFor="mode">Link mode</label>
          <select
            id="mode"
            value={mode}
            disabled={operation !== null}
            onChange={(event) =>
              selectMode(event.target.value === "gstp" ? "gstp" : "raw")
            }
          >
            <option value="gstp">GSTP · Acknowledged transfer</option>
            <option value="raw">Raw modem · Single frame</option>
          </select>
        </div>
        <div className="panels">
          <section
            className="panel"
            id="transmit"
            aria-labelledby="transmit-title"
          >
            <div className="panel-head">
              <span className="instrument">
                <AudioLines size={21} />
              </span>
              <div>
                <h2 id="transmit-title">Transmit</h2>
                <p>
                  {mode === "gstp"
                    ? "Send a message and listen for an acknowledgement."
                    : "Send one audible frame."}
                </p>
              </div>
            </div>
            <div className="field-top">
              <label htmlFor={mode === "gstp" ? "message-type" : "message"}>
                {mode === "gstp" ? "Message type" : "Message"}
              </label>
              <span id="bytes" className={size > limit ? "mono over" : "mono"}>
                {size} / {limit} bytes
              </span>
            </div>
            {mode === "gstp" && (
              <select
                id="message-type"
                value={draft.type}
                disabled={operation !== null}
                onChange={(event) =>
                  setDraft(initial[event.target.value as Message["type"]])
                }
              >
                {Object.entries(LABELS).map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            )}
            {mode === "gstp" && draft.type === "text" && (
              <label className="sr-only" htmlFor="message">
                Message text
              </label>
            )}
            <MessageForm
              draft={draft}
              disabled={operation !== null}
              onChange={setDraft}
            />
            {mode === "gstp" &&
              draft.type !== "text" &&
              !valid &&
              size <= limit && (
                <p className="helper">
                  Complete the required fields before sending.
                </p>
              )}
            {size > limit && (
              <p className="over">Shorten the message to fit the byte limit.</p>
            )}
            {mode === "gstp" && valid && (
              <p className="rx-meta mono">
                {fragmentCount(size)} data{" "}
                {fragmentCount(size) === 1 ? "fragment" : "fragments"} + end
                marker
              </p>
            )}
            <div className="options">
              <div>
                <label htmlFor="profile">Profile</label>
                <select
                  id="profile"
                  disabled={operation !== null}
                  value={profile}
                  onChange={(event) =>
                    setProfile(event.target.value as Profile)
                  }
                >
                  {Object.entries(PROFILES).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="volume-label" htmlFor="volume">
                  <span>Volume</span>
                  <span className="mono">{volume}%</span>
                </label>
                <input
                  id="volume"
                  disabled={operation !== null}
                  type="range"
                  min="5"
                  max="65"
                  value={volume}
                  onChange={(event) => setVolume(Number(event.target.value))}
                />
              </div>
            </div>
            {operation === "tx" ? (
              <button
                className="button stop"
                onClick={() => {
                  controller.current?.abort();
                }}
              >
                <Square size={16} /> Stop transmission
              </button>
            ) : (
              <button
                className="button primary"
                disabled={
                  !speakerReady ||
                  (mode === "gstp" && !micReady) ||
                  !valid ||
                  operation !== null
                }
                onClick={() => void run("tx")}
              >
                <Volume2 size={18} />{" "}
                {mode === "gstp"
                  ? "Send and await acknowledgement"
                  : "Play acoustic signal"}
              </button>
            )}
            <p className="helper" role="status">
              {txStatus ||
                (!speakerReady
                  ? "Web Audio is unavailable in this browser."
                  : mode === "gstp" && !micReady
                    ? "GSTP needs microphone access over HTTPS or localhost."
                    : "Nearby microphones can hear this signal. Use harmless text.")}
            </p>
            {error?.operation === "tx" && (
              <p className="over" role="alert">
                {error.detail}
              </p>
            )}
            {lastSent && operation !== "tx" && (
              <details className="receipt-details">
                <summary>Latest send receipt</summary>
                <ReceiptSummary receipt={lastSent} />
              </details>
            )}
          </section>

          <section
            className="panel receiver"
            id="receive"
            aria-labelledby="receive-title"
          >
            <div className="panel-head">
              <span className="instrument">
                <Mic size={21} />
              </span>
              <div>
                <h2 id="receive-title">Receive</h2>
                <p>
                  {mode === "gstp"
                    ? "Verify messages and automatically acknowledge them by sound."
                    : "Decode sound from your microphone."}
                </p>
              </div>
            </div>
            <div className="received" aria-live="polite">
              <div className="field-top">
                <span>Latest decoded message</span>
                {received && (
                  <span className="mono timestamp">
                    {new Date(received.receipt.timestamp).toLocaleTimeString()}
                  </span>
                )}
              </div>
              {received ? (
                <>
                  <MessagePreview message={received.receipt.message} />
                  <ReceiptSummary receipt={received.receipt} />
                </>
              ) : (
                <p className="empty">No message received yet.</p>
              )}
            </div>
            <p className="rx-meta mono">
              {received?.count ?? 0} {mode === "gstp" ? "verified" : "decoded"}{" "}
              {received?.count === 1 ? "message" : "messages"}
              {capture?.settings.sampleRate
                ? ` · Input ${(capture.settings.sampleRate / 1000).toFixed(1)} kHz`
                : ""}
            </p>
            {operation === "rx" ? (
              <button
                className="button stop"
                onClick={() => {
                  controller.current?.abort();
                }}
              >
                <Square size={16} /> Stop listening
              </button>
            ) : (
              <button
                className="button secondary"
                disabled={!micReady || operation !== null}
                onClick={() => void run("rx")}
              >
                <Mic size={17} /> Start listening
              </button>
            )}
            <p className="helper" role="status">
              {rxStatus ||
                (micReady
                  ? "Microphone off. Audio is never recorded. Decoded messages are stored locally."
                  : "Microphone capture requires HTTPS or localhost and AudioWorklet support.")}
            </p>
            {capture && (
              <p className="track-settings">
                Reported processing: echo{" "}
                {setting(capture.settings.echoCancellation)}, noise suppression{" "}
                {setting(capture.settings.noiseSuppression)}, auto gain{" "}
                {setting(capture.settings.autoGainControl)}.
              </p>
            )}
            {error?.operation === "rx" && (
              <p className="over" role="alert">
                {error.detail}
              </p>
            )}
          </section>
        </div>

        <DeadZone
          {...offline}
          receiving={operation === "rx" && Boolean(capture) && mode === "gstp"}
          delivered={
            lastSent?.status === "delivered" &&
            lastSent.timestamp >= deadZoneSince
          }
          stored={vault.items.some(
            (item) =>
              item.source === "acoustic" && item.timestamp >= deadZoneSince,
          )}
          onDisconnect={(disconnected) =>
            setDeadZoneSince(disconnected ? Date.now() : Infinity)
          }
          prepare={() => {
            if (operation !== null) return;
            selectMode("gstp");
            const sample: Message = {
              type: "handover",
              task: "PUMP-A",
              status: "In progress",
              outstanding: "Gauge needs a second check.",
              next: "Verify pressure at next shift.",
            };
            setDraft(sample);
          }}
        />
        <Capsules
          available={mode === "gstp" && valid}
          busy={operation !== null}
          importing={operation === "wavIn"}
          status={capsuleStatus}
          receipt={imported}
          onExport={() => void run("wavOut")}
          onImport={(file) => void run("wavIn", file)}
          onStop={() => controller.current?.abort()}
        />
        <EchoVault
          items={vault.items}
          problem={vault.problem}
          onDelete={(key) => {
            void vault.mutate(() => deleteReceipt(key));
          }}
          onClear={() => {
            void vault.mutate(clearReceipts);
            setReceived(null);
            setLastSent(null);
            setImported(null);
            setCapsuleStatus("");
          }}
        />

        <section
          id="loopback"
          className="panel loop"
          aria-labelledby="loop-title"
        >
          <div className="panel-head">
            <span className="instrument">
              <FlaskConical size={21} />
            </span>
            <div>
              <h2 id="loop-title">Software loopback</h2>
              <p>
                Test a single raw modem frame, up to {MAX_MESSAGE_BYTES} bytes,
                without speakers or microphone.
              </p>
            </div>
          </div>
          <button
            className="button secondary"
            disabled={
              !valid ||
              draft.type !== "text" ||
              size > MAX_MESSAGE_BYTES ||
              operation !== null
            }
            onClick={() => void run("loop")}
          >
            Run loopback
          </button>
          {loopStatus && (
            <p className="loop-result" role="status">
              {loopStatus}
            </p>
          )}
          {error?.operation === "loop" && (
            <p className="loop-result over" role="alert">
              {error.detail}
            </p>
          )}
        </section>
        <Diagnostics
          trials={trials}
          running={operation === "lab"}
          stopped={labStopped}
          error={error?.operation === "lab" ? error.detail : undefined}
          busy={operation !== null}
          onRun={() => void run("lab")}
          onStop={() => controller.current?.abort()}
        />
      </main>
      <footer className="wrap">
        <span>
          <Shield size={15} /> Messages are unauthenticated. Avoid sensitive
          data.
        </span>
        <span>
          Acoustic modem by{" "}
          <a href="https://github.com/ggerganov/ggwave">ggwave</a>
        </span>
      </footer>
    </>
  );
}

function setting(value: boolean | string | undefined) {
  return value === undefined
    ? "unreported"
    : value === false
      ? "off"
      : value === true
        ? "on"
        : value;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
