import type { Message } from "../product/messages";

export interface Receipt {
  id: string;
  direction: "inbox" | "outbox";
  source: "acoustic" | "wav" | "raw";
  status:
    | "verified"
    | "acknowledged"
    | "delivered"
    | "unconfirmed"
    | "cancelled"
    | "emitted"
    | "decoded";
  message: Message;
  timestamp: number;
  bytes: number;
  fragments: number;
  durationMs?: number;
}

const STORE = "receipts";
export const receiptKey = (
  record: Pick<Receipt, "direction" | "source" | "id">,
) => `${record.direction}/${record.source}/${record.id}`;

function openVault() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("ghostsignal", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const database = await openVault();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function listReceipts(): Promise<Receipt[]> {
  const rows: Receipt[] = await transact("readonly", (store) => store.getAll());
  return rows.sort((a, b) => b.timestamp - a.timestamp);
}

export const saveReceipt = (record: Receipt) =>
  transact("readwrite", (store) => store.put(record, receiptKey(record)));
export const deleteReceipt = (key: string) =>
  transact("readwrite", (store) => store.delete(key));
export const clearReceipts = () =>
  transact("readwrite", (store) => store.clear());

export async function markAckPlayed(id: string) {
  const database = await openVault();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      const key = receiptKey({ id, direction: "inbox", source: "acoustic" });
      const request: IDBRequest<Receipt | undefined> = store.get(key);
      request.onsuccess = () => {
        if (request.result)
          store.put(
            { ...request.result, status: "acknowledged" } satisfies Receipt,
            key,
          );
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}
