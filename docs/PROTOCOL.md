# GhostSignal Transfer Protocol v1

GSTP carries short UTF-8 text through ggwave's variable-length audible frames. Both consoles must select GSTP. The raw modem mode still exchanges a single ggwave text frame and has no delivery acknowledgement.

## Wire format

All frames are ASCII `GS1.` followed by canonical, unpadded base64url. Offsets below refer to decoded binary bytes. Multibyte lengths are big endian.

| Frame | Binary fields |
| --- | --- |
| DATA | Type `01` at offset 0, 8-byte random transfer ID at 1, zero-based index at 9, fragment count at 10, 2-byte payload length at 11, fragment bytes at 13 |
| END | Type `02`, same 8-byte ID, 16-byte digest |
| ACK | Type `03`, same 8-byte ID, 16-byte digest |

The adapter accepts up to 96 ASCII bytes per modem input. After the four-byte prefix, 92 base64url characters hold 69 bytes. A 13-byte DATA header leaves **56 bytes** of fragment content. The envelope is the first 16 bytes of SHA-256 followed by 1–224 UTF-8 bytes, giving at most five DATA frames and one END frame per attempt. V1 treats the implicit application message type as text and rejects NUL, whitespace-only and invalid UTF-8 after assembly. Software PCM loopback has carried a full-size GSTP payload with the pinned modem. The physical channel limit remains unmeasured.

## Sequence and state

1. Sender obtains microphone access from the user's **Send** action, assembles DATA, and plays DATA followed by END. Modem decoding is suspended during local playback. There is 250 ms of silence between speaker frames.
2. Receiver accepts distinct DATA indices in any order. Repeating a fragment is idempotent. Conflicting metadata for an active ID is ignored. END with missing data is ignored. Receipt of a fresh matching END is required before verification and ACK, even if the last DATA entry just arrived.
3. Receiver assembles and checks the embedded digest, END digest and newly computed digest. On success it reveals the message, waits 700 ms, then plays ACK and resumes decoding. A duplicate END for a retained verified ID reissues ACK with no duplicate display. A failed integrity check discards the assembly so a clean retry can rebuild it.
4. Sender switches to decoding after local playback and waits up to six seconds for ACK. ACK must match the current transfer's ID and digest. After a timeout, the sender retransmits the whole message, keeping the ID and digest. There are at most three total attempts. A missing ACK leaves delivery unconfirmed, even if the receiver reconstructed the message.

Sender transitions are preparing → transmitting → waiting → delivered, or waiting → retrying → transmitting. A final timeout or error goes to failed. Stop cancels the operation and closes associated capture and playback resources. The receiver follows listening → collecting → verifying → acknowledging → listening. Incomplete or corrupt messages return to listening without acknowledgement. The UI exposes local playback and acknowledgement receipt separately.

## Bounds and limitations

The receiver retains at most four active assemblies and 64 completed IDs. Each expires after 180 seconds, starting at first DATA or successful verification respectively. Oldest completed IDs are evicted at capacity. Cleanup of expired entries is lazy on input. Stopping reception drops incomplete assemblies while retaining IDs already verified in that mode. There is no persistent replay protection. Duplicate suppression is local to a console and subject to these bounds.

The 128-bit truncated SHA-256 digest detects corruption but gives no confidentiality or sender authentication. Frames use ggwave's modem error correction, with whole-message validation above it. A device that knows the frames can forge messages or ACKs. The protocol assumes one active sender/receiver pair in hearing range. It has no channel reservation, collision arbitration, selective retransmission, or precise latency guarantees. Current timing values are engineering defaults pending physical testing.

## Structured application payloads

Phase 3 retains the GSTP v1 wire format. The application interprets the verified payload as plain text, except for the reserved prefix `GSREC1:` followed by a compact JSON tuple:

- `[0, text]` escapes text that begins with the reserved prefix.
- `[1, equipment, status, observation, followUp, timestamp?]` is an equipment inspection.
- `[2, task, status, outstanding, next]` is an operational handover.

Inspection statuses 0–2 mean Normal, Needs attention, and Out of service. Handover statuses 0–2 mean Complete, In progress, and Blocked. The optional timestamp uses a local civil time in `YYYY-MM-DDTHH:mm` with no zone offset. The GSTP byte cap includes the prefix, JSON and timestamp. The console validates the record schema after GSTP integrity verification and before it acknowledges. Older Phase 2 consoles can still receive these payloads as text.
