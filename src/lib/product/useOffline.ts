import { useEffect, useState } from "react";

type Offline = "checking" | "ready" | "unavailable" | "incomplete";
let registration: Promise<ServiceWorkerRegistration> | undefined;

function checkWorker(worker: ServiceWorker) {
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel();
    const finish = (ready: boolean) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ready);
    };
    const timer = setTimeout(() => finish(false), 3000);
    channel.port1.onmessage = (event: MessageEvent<{ ready?: boolean }>) =>
      finish(event.data.ready === true);
    try {
      worker.postMessage("CHECK_OFFLINE", [channel.port2]);
    } catch {
      channel.port2.close();
      finish(false);
    }
  });
}

export function useOffline() {
  const available =
    import.meta.env.PROD &&
    window.isSecureContext &&
    "serviceWorker" in navigator;
  const [state, setState] = useState<Offline>(
    available ? "checking" : "unavailable",
  );
  const [online, setOnline] = useState(navigator.onLine);
  const [update, setUpdate] = useState(false);

  useEffect(() => {
    let active = true;
    let check = 0;
    let installed: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;
    const connectivity = () => setOnline(navigator.onLine);
    const verify = () => {
      if (!active || !available) return;
      const version = ++check;
      const controller = navigator.serviceWorker.controller;
      setUpdate(Boolean(installed?.waiting && controller));
      if (controller) {
        void checkWorker(controller).then((ready) => {
          if (active && version === check)
            setState(ready ? "ready" : "incomplete");
        });
      }
    };
    const onWorker = () => {
      if (!active || !available) return;
      if (
        installing?.state === "redundant" &&
        !navigator.serviceWorker.controller
      )
        setState("incomplete");
      verify();
    };
    const trackWorker = () => {
      installing?.removeEventListener("statechange", onWorker);
      installing = installed?.installing ?? null;
      installing?.addEventListener("statechange", onWorker);
      verify();
    };
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    window.addEventListener("focus", verify);
    if (available) {
      navigator.serviceWorker.addEventListener("controllerchange", verify);
      verify();
      const sw = new URL(`${import.meta.env.BASE_URL}sw.js`, document.baseURI);
      registration ??= navigator.serviceWorker
        .register(sw, { updateViaCache: "none" })
        .catch((error: unknown) => {
          registration = undefined;
          throw error;
        });
      void registration.then(
        (result) => {
          if (!active || !available) return;
          installed = result;
          result.addEventListener("updatefound", trackWorker);
          trackWorker();
        },
        () => {
          if (active && !navigator.serviceWorker.controller)
            setState("incomplete");
        },
      );
    }
    return () => {
      active = false;
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
      window.removeEventListener("focus", verify);
      if (available)
        navigator.serviceWorker.removeEventListener("controllerchange", verify);
      installed?.removeEventListener("updatefound", trackWorker);
      installing?.removeEventListener("statechange", onWorker);
    };
  }, [available]);

  return { state, online, update };
}
