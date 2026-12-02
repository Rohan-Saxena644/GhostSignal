import { useEffect, useRef, useState } from "react";
import { listReceipts, type Receipt } from "./vault";

export function useVault() {
  const [items, setItems] = useState<Receipt[]>([]);
  const [problem, setProblem] = useState("");
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    let live = true;
    queue.current = queue.current.then(async () => {
      if (!live) return;
      try {
        const records = await listReceipts();
        if (live) setItems(records);
      } catch {
        if (live) setProblem("Local message storage is unavailable.");
      }
    });
    return () => {
      live = false;
      active.current = false;
    };
  }, []);

  function mutate(task: () => Promise<unknown>) {
    const update = queue.current.then(async () => {
      try {
        await task();
        const records = await listReceipts();
        if (active.current) {
          setItems(records);
          setProblem("");
        }
        return true;
      } catch {
        if (active.current)
          setProblem("Could not update local message storage.");
        return false;
      }
    });
    queue.current = update;
    return update;
  }
  return { items, problem, mutate };
}
