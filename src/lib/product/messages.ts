export const LABELS = {
  text: "Plain text",
  inspection: "Equipment inspection",
  handover: "Operational handover",
} as const;
export type Message =
  | { type: "text"; text: string }
  | {
      type: "inspection";
      equipment: string;
      status: string;
      observation: string;
      followUp: string;
      timestamp?: string;
    }
  | {
      type: "handover";
      task: string;
      status: string;
      outstanding: string;
      next: string;
    };

const TAG = "GSREC1:";
const INSPECTION = ["Normal", "Needs attention", "Out of service"] as const;
const HANDOVER = ["Complete", "In progress", "Blocked"] as const;
export const STATUSES = { inspection: INSPECTION, handover: HANDOVER };

function field(value: unknown, max: number, required = true): value is string {
  return (
    typeof value === "string" &&
    value.length <= max &&
    !value.includes("\0") &&
    (!required || !!value.trim())
  );
}

export function readMessage(wire: string): Message | undefined {
  if (!wire.startsWith(TAG))
    return field(wire, 224) ? { type: "text", text: wire } : undefined;
  try {
    const row: unknown = JSON.parse(wire.slice(TAG.length));
    if (!Array.isArray(row)) return;
    if (row[0] === 0 && row.length === 2 && field(row[1], 224))
      return { type: "text", text: row[1] };
    if (row[0] !== 1 && row[0] !== 2) return;
    const [kind, id, code, note, action, time] = row;
    if (
      !field(id, 32) ||
      typeof code !== "number" ||
      !Number.isInteger(code) ||
      code < 0 ||
      code > 2 ||
      !field(note, 96, kind === 1) ||
      !field(action, 72)
    )
      return;
    if (kind === 2 && row.length === 5) {
      return {
        type: "handover",
        task: id,
        status: HANDOVER[code],
        outstanding: note,
        next: action,
      };
    }
    if (kind !== 1 || row.length < 5 || row.length > 6) return;
    if (row.length === 6) {
      if (
        typeof time !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)
      )
        return;
      const parsed = new Date(time + "Z");
      if (
        !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 16) !== time
      )
        return;
    }
    return {
      type: "inspection",
      equipment: id,
      status: INSPECTION[code],
      observation: note,
      followUp: action,
      timestamp: time,
    };
  } catch {
    // Reject malformed structured data.
  }
}

export function writeMessage(message: Message) {
  if (message.type === "text")
    return message.text.startsWith(TAG)
      ? TAG + JSON.stringify([0, message.text])
      : message.text;
  const statuses: readonly string[] = STATUSES[message.type];
  const code = statuses.indexOf(message.status);
  if (message.type === "handover")
    return (
      TAG +
      JSON.stringify([2, message.task, code, message.outstanding, message.next])
    );
  const row = [
    1,
    message.equipment,
    code,
    message.observation,
    message.followUp,
  ];
  if (message.timestamp) row.push(message.timestamp);
  return TAG + JSON.stringify(row);
}

export function messageFields(message: Message): [string, string][] {
  if (message.type === "text") return [["Message", message.text]];
  if (message.type === "handover")
    return [
      ["Task", message.task],
      ["Status", message.status],
      ["Outstanding issue", message.outstanding || "None entered"],
      ["Next action", message.next],
    ];
  const fields: [string, string][] = [
    ["Equipment", message.equipment],
    ["Status", message.status],
    ["Observation", message.observation],
    ["Follow-up", message.followUp],
  ];
  if (message.timestamp)
    fields.push(["Timestamp (sender local time)", message.timestamp]);
  return fields;
}
