import { useId, useState, type ChangeEvent } from "react";
import { Archive, FileAudio, RadioTower } from "lucide-react";
import {
  LABELS,
  messageFields,
  STATUSES,
  type Message,
} from "../lib/product/messages";
import { download } from "../lib/product/download";
import { receiptKey, type Receipt } from "../lib/storage/vault";

export function MessagePreview({ message }: { message: Message }) {
  return (
    <dl className="message-fields" dir="auto">
      {messageFields(message).map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MessageForm({
  draft,
  onChange,
  disabled,
}: {
  draft: Message;
  onChange: (message: Message) => void;
  disabled: boolean;
}) {
  const id = useId();
  if (draft.type === "text")
    return (
      <textarea
        id="message"
        aria-describedby="bytes"
        maxLength={224}
        disabled={disabled}
        value={draft.text}
        onChange={(event) =>
          onChange({ type: "text", text: event.target.value })
        }
      />
    );
  const inspection = draft.type === "inspection";
  return (
    <fieldset className="record-fields" disabled={disabled}>
      <label htmlFor={`${id}-id`}>
        {inspection ? "Equipment ID" : "Task ID"}
      </label>
      <input
        id={`${id}-id`}
        maxLength={32}
        value={inspection ? draft.equipment : draft.task}
        onChange={(event) =>
          onChange(
            inspection
              ? { ...draft, equipment: event.target.value }
              : { ...draft, task: event.target.value },
          )
        }
      />
      <label htmlFor={`${id}-status`}>Status</label>
      <select
        id={`${id}-status`}
        value={draft.status}
        onChange={(event) => onChange({ ...draft, status: event.target.value })}
      >
        {STATUSES[draft.type].map((status) => (
          <option key={status}>{status}</option>
        ))}
      </select>
      <label htmlFor={`${id}-note`}>
        {inspection ? "Observation" : "Outstanding issue (optional)"}
      </label>
      <textarea
        id={`${id}-note`}
        maxLength={96}
        value={inspection ? draft.observation : draft.outstanding}
        onChange={(event) =>
          onChange(
            inspection
              ? { ...draft, observation: event.target.value }
              : { ...draft, outstanding: event.target.value },
          )
        }
      />
      <label htmlFor={`${id}-action`}>
        {inspection ? "Follow-up action" : "Next action"}
      </label>
      <input
        id={`${id}-action`}
        maxLength={72}
        value={inspection ? draft.followUp : draft.next}
        onChange={(event) =>
          onChange(
            inspection
              ? { ...draft, followUp: event.target.value }
              : { ...draft, next: event.target.value },
          )
        }
      />
      {inspection && (
        <>
          <label htmlFor={`${id}-time`}>Timestamp (optional, local time)</label>
          <input
            id={`${id}-time`}
            type="datetime-local"
            value={draft.timestamp ?? ""}
            onChange={(event) =>
              onChange({ ...draft, timestamp: event.target.value })
            }
          />
        </>
      )}
    </fieldset>
  );
}

const receiptStatus: Record<Receipt["status"], string> = {
  decoded: "Raw frame decoded",
  emitted: "Audio played",
  cancelled: "Cancelled",
  verified: "Integrity verified",
  acknowledged: "Integrity verified · ACK played",
  delivered: "Delivered · matching ACK received",
  unconfirmed: "Delivery unconfirmed",
};

export function ReceiptSummary({ receipt }: { receipt: Receipt }) {
  return (
    <>
      <p className="receipt-status">{receiptStatus[receipt.status]}</p>
      <p className="mono receipt-meta">
        {receipt.id} · {receipt.bytes} bytes · {receipt.fragments}{" "}
        {receipt.fragments === 1 ? "fragment" : "fragments"}
      </p>
      <p className="helper">
        {receipt.source === "wav"
          ? "WAV decoded digitally. No acoustic ACK."
          : `Source: ${receipt.source}.`}
        {receipt.durationMs !== undefined &&
          ` ${receipt.direction === "inbox" ? "Receiver" : "Sender"} elapsed time: ${(receipt.durationMs / 1000).toFixed(2)} s.`}
      </p>
    </>
  );
}

export function EchoVault({
  items,
  problem,
  onDelete,
  onClear,
}: {
  items: Receipt[];
  problem: string;
  onDelete: (key: string) => void;
  onClear: () => void;
}) {
  const [tab, setTab] = useState<Receipt["direction"]>("inbox");
  const [confirmClear, setConfirmClear] = useState(false);
  const filtered = items.filter((item) => item.direction === tab);
  return (
    <section
      className="panel product-panel"
      id="vault"
      aria-labelledby="vault-title"
    >
      <div className="panel-head">
        <span className="instrument">
          <Archive size={21} />
        </span>
        <div>
          <h2 id="vault-title">EchoVault</h2>
          <p>Message history on this device.</p>
        </div>
      </div>
      <div className="inline-controls">
        <button
          className="button secondary"
          aria-pressed={tab === "inbox"}
          onClick={() => setTab("inbox")}
        >
          Inbox
        </button>
        <button
          className="button secondary"
          aria-pressed={tab === "outbox"}
          onClick={() => setTab("outbox")}
        >
          Sent messages
        </button>
      </div>
      {problem && (
        <p className="over" role="alert">
          {problem}
        </p>
      )}
      {!filtered.length && (
        <p className="helper">
          {tab === "inbox"
            ? "No messages received or imported."
            : "No transmissions recorded."}
        </p>
      )}
      <div className="vault-list">
        {filtered.map((receipt) => (
          <details key={receiptKey(receipt)}>
            <summary>
              <span>{LABELS[receipt.message.type]}</span>
              <span>
                {receiptStatus[receipt.status]} ·{" "}
                {new Date(receipt.timestamp).toLocaleString()}
              </span>
            </summary>
            <MessagePreview message={receipt.message} />
            <ReceiptSummary receipt={receipt} />
            <div className="inline-controls">
              <button
                className="button secondary"
                onClick={() =>
                  download(
                    new Blob([JSON.stringify(receipt, null, 2)], {
                      type: "application/json",
                    }),
                    `ghostsignal-${receipt.id}.json`,
                  )
                }
              >
                Export JSON
              </button>
              <button
                className="button secondary"
                onClick={() =>
                  download(
                    new Blob(
                      [
                        messageFields(receipt.message)
                          .map(([key, value]) => `${key}: ${value}`)
                          .join("\n"),
                      ],
                      { type: "text/plain" },
                    ),
                    `ghostsignal-${receipt.id}.txt`,
                  )
                }
              >
                Export text
              </button>
              <button
                className="button stop"
                onClick={() => onDelete(receiptKey(receipt))}
              >
                Delete
              </button>
            </div>
          </details>
        ))}
      </div>
      {items.length > 0 &&
        (confirmClear ? (
          <div
            className="inline-controls clear"
            role="group"
            aria-label="Confirm clearing local messages"
          >
            <span>Delete all inbox and sent records?</span>
            <button
              className="button stop"
              onClick={() => {
                onClear();
                setConfirmClear(false);
              }}
            >
              Delete all
            </button>
            <button
              className="button secondary"
              onClick={() => setConfirmClear(false)}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            className="quiet-button"
            onClick={() => setConfirmClear(true)}
          >
            Clear local messages
          </button>
        ))}
    </section>
  );
}

export function Capsules({
  available,
  busy,
  importing,
  status,
  receipt,
  onExport,
  onImport,
  onStop,
}: {
  available: boolean;
  busy: boolean;
  importing: boolean;
  status: string;
  receipt: Receipt | null;
  onExport: () => void;
  onImport: (file: File) => void;
  onStop: () => void;
}) {
  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onImport(file);
  }
  return (
    <section
      className="panel product-panel"
      id="capsules"
      aria-labelledby="capsules-title"
    >
      <div className="panel-head">
        <span className="instrument">
          <FileAudio size={21} />
        </span>
        <div>
          <h2 id="capsules-title">Sound Capsules</h2>
          <p>
            Export the current GSTP message as WAV, or decode a capsule from a
            file.
          </p>
        </div>
      </div>
      <div className="inline-controls">
        <button
          className="button secondary"
          disabled={busy || !available}
          onClick={onExport}
        >
          Download message WAV
        </button>
        {importing ? (
          <button className="button stop" onClick={onStop}>
            Stop decoding
          </button>
        ) : (
          <label className={busy ? "file-button disabled" : "file-button"}>
            <input
              type="file"
              accept=".wav,audio/wav"
              disabled={busy}
              onChange={choose}
            />
            <span className="button secondary">Import WAV</span>
          </label>
        )}
      </div>
      <p className="helper" role="status">
        {status ||
          (!available
            ? "Compose a valid GSTP message to export. Import reads audio directly from a file."
            : "Digital file decoding uses neither the microphone nor a physical transmission.")}
      </p>
      {receipt && (
        <div className="received">
          <MessagePreview message={receipt.message} />
          <ReceiptSummary receipt={receipt} />
        </div>
      )}
    </section>
  );
}

export function DeadZone({
  state,
  online,
  update,
  receiving,
  delivered,
  stored,
  prepare,
  onDisconnect,
}: {
  state: "ready" | "checking" | "unavailable" | "incomplete";
  online: boolean;
  update: boolean;
  receiving: boolean;
  delivered: boolean;
  stored: boolean;
  prepare: () => void;
  onDisconnect: (checked: boolean) => void;
}) {
  const [disconnected, setDisconnected] = useState(false);
  const cacheMessage = {
    ready: "This device’s app assets are cached.",
    checking: "Checking the local app cache…",
    incomplete: "The app cache is incomplete. Reconnect and reload.",
    unavailable:
      "Offline caching requires a production build on HTTPS or localhost.",
  }[state];
  return (
    <section
      className="panel product-panel dead-zone"
      id="dead-zone"
      aria-labelledby="dead-title"
    >
      <div className="panel-head">
        <span className="instrument">
          <RadioTower size={21} />
        </span>
        <div>
          <h2 id="dead-title">The Dead Zone</h2>
          <p>Try a handover with both devices disconnected.</p>
        </div>
      </div>
      <p className="cache-status" role="status">
        {cacheMessage} Browser reports {online ? "online" : "offline"}.
      </p>
      {update && (
        <p className="helper">
          Update cached. Close all GhostSignal tabs and reopen to use it.
        </p>
      )}
      <ol>
        <li>
          Open GhostSignal on both devices and check the cache status on each.
        </li>
        <li>
          Manually turn off Wi-Fi and mobile data on both devices. The browser’s
          indicator can’t prove internet access.
        </li>
        <li>
          On the receiving device, <a href="#receive">start listening</a> in
          GSTP mode. Keep its speaker available for the reply.
        </li>
        <li>
          On the sending device,{" "}
          <a href="#transmit" onClick={prepare}>
            open the handover template
          </a>{" "}
          and send it.
        </li>
        <li>
          Check the verified message on the receiver, <strong>Delivered</strong>{" "}
          on the sender, and the receipt in <a href="#vault">EchoVault</a>.
        </li>
      </ol>
      <label className="checkline">
        <input
          type="checkbox"
          checked={disconnected}
          onChange={(event) => {
            setDisconnected(event.target.checked);
            onDisconnect(event.target.checked);
          }}
        />{" "}
        I disconnected both devices manually.
      </label>
      {disconnected && (
        <p className="helper" role="status">
          {receiving ? "Microphone active. " : ""}
          {delivered ? "Matching acoustic acknowledgement received. " : ""}
          {stored
            ? "Latest acoustic receipt saved here."
            : "Check the console for current acoustic activity."}
        </p>
      )}
    </section>
  );
}
