"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

interface QueuedEvent {
  eventType:
    | "PAGE_VIEW"
    | "BUTTON_CLICK"
    | "FEATURE_USED"
    | "API_ERROR"
    | "CLIENT_ERROR"
    | "DEAD_CLICK";
  elementId?: string;
  path: string;
  status: "SUCCESS" | "ERROR" | "NO_EFFECT";
  statusCode?: number;
  durationMs?: number;
  errorMessage?: string;
  sessionKey: string;
}

const FLUSH_INTERVAL_MS = 30000;
const MAX_BATCH_BEFORE_FLUSH = 30;
const TRACK_ALL_CLICKS = process.env.NEXT_PUBLIC_TELEMETRY_ALL_CLICKS === "true";

function getOrCreateSessionKey(): string {
  try {
    const existing = window.sessionStorage.getItem("yobpos_session_key");
    if (existing) return existing;
    const next =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem("yobpos_session_key", next);
    return next;
  } catch {
    return `sess-${Date.now()}`;
  }
}

export function TelemetryTracker() {
  const pathname = usePathname();
  const queueRef = useRef<QueuedEvent[]>([]);
  const sessionKeyRef = useRef<string>("");
  const lastClickRef = useRef<{ elementId: string; path: string; ts: number } | null>(null);
  const lastActivityTsRef = useRef<number>(0);
  const clickBurstRef = useRef<Map<string, { count: number; firstTs: number; startActivityTs: number }>>(
    new Map()
  );
  const originalFetchRef = useRef<typeof window.fetch | null>(null);

  function enqueue(ev: Omit<QueuedEvent, "sessionKey">) {
    if (ev.path.startsWith("/admin")) return;
    if (!sessionKeyRef.current) {
      sessionKeyRef.current = getOrCreateSessionKey();
    }
    queueRef.current.push({
      ...ev,
      sessionKey: sessionKeyRef.current,
    });
    if (queueRef.current.length >= MAX_BATCH_BEFORE_FLUSH) {
      flushQueue();
    }
  }

  function flushQueue() {
    if (queueRef.current.length === 0) return;
    const batch = queueRef.current.splice(0, 50);
    const body = JSON.stringify({ events: batch });

    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const ok = navigator.sendBeacon(
          "/api/telemetry",
          new Blob([body], { type: "application/json" })
        );
        if (ok) return;
      }
    } catch {
      // Fallback a fetch
    }

    const rawFetch = originalFetchRef.current || window.fetch;
    rawFetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }

  // Page views
  useEffect(() => {
    if (!pathname) return;
    lastActivityTsRef.current = Date.now();
    clickBurstRef.current.clear();
    if (!pathname.startsWith("/admin")) {
      enqueue({
        eventType: "PAGE_VIEW",
        elementId: "page_load",
        path: pathname,
        status: "SUCCESS",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Global listeners: clicks, dead-clicks, fetch API errors, client errors, flush timer
  useEffect(() => {
    sessionKeyRef.current = getOrCreateSessionKey();

    function handleClick(event: MouseEvent) {
      const currentPath = window.location.pathname;
      if (currentPath.startsWith("/admin")) return;

      const target = event.target as HTMLElement | null;
      const actionable = target?.closest("button, a, [data-track]") as HTMLElement | null;
      if (!actionable) return;

      const rawLabel =
        actionable.getAttribute("data-track") ||
        actionable.getAttribute("aria-label") ||
        (actionable.innerText || "").replace(/\s+/g, " ").trim() ||
        actionable.tagName.toLowerCase();

      const elementId = rawLabel.slice(0, 80);
      const now = Date.now();
      lastClickRef.current = { elementId, path: currentPath, ts: now };

      if (TRACK_ALL_CLICKS || actionable.hasAttribute("data-track")) {
        enqueue({
          eventType: "BUTTON_CLICK",
          elementId,
          path: currentPath,
          status: "SUCCESS",
        });
      }

      // Detección de "dead click" / clics repetidos sin efecto aparente
      const burstKey = `${currentPath}::${elementId}`;
      const prevBurst = clickBurstRef.current.get(burstKey);
      if (prevBurst && now - prevBurst.firstTs <= 1500) {
        const nextCount = prevBurst.count + 1;
        if (nextCount >= 3 && lastActivityTsRef.current <= prevBurst.startActivityTs) {
          enqueue({
            eventType: "DEAD_CLICK",
            elementId,
            path: currentPath,
            status: "NO_EFFECT",
            errorMessage: "Clics repetidos sin respuesta aparente",
          });
          clickBurstRef.current.delete(burstKey);
        } else {
          clickBurstRef.current.set(burstKey, {
            ...prevBurst,
            count: nextCount,
          });
        }
      } else {
        clickBurstRef.current.set(burstKey, {
          count: 1,
          firstTs: now,
          startActivityTs: lastActivityTsRef.current,
        });
      }
    }

    function handleWindowError(ev: ErrorEvent) {
      const currentPath = window.location.pathname;
      if (currentPath.startsWith("/admin")) return;
      const recentClick =
        lastClickRef.current && Date.now() - lastClickRef.current.ts <= 2000
          ? lastClickRef.current.elementId
          : "window_error";

      enqueue({
        eventType: "CLIENT_ERROR",
        elementId: recentClick,
        path: currentPath,
        status: "ERROR",
        errorMessage: (ev.message || "Error de interfaz en navegador").slice(0, 280),
      });
    }

    function handleRejection(ev: PromiseRejectionEvent) {
      const currentPath = window.location.pathname;
      if (currentPath.startsWith("/admin")) return;
      const recentClick =
        lastClickRef.current && Date.now() - lastClickRef.current.ts <= 2000
          ? lastClickRef.current.elementId
          : "unhandled_rejection";

      const msg =
        ev.reason instanceof Error
          ? ev.reason.message
          : typeof ev.reason === "string"
            ? ev.reason
            : "Promesa rechazada sin manejar";

      enqueue({
        eventType: "CLIENT_ERROR",
        elementId: recentClick,
        path: currentPath,
        status: "ERROR",
        errorMessage: msg.slice(0, 280),
      });
    }

    const origFetch = window.fetch.bind(window);
    originalFetchRef.current = origFetch;

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      let reqPath = "";
      try {
        const parsed = new URL(urlStr, window.location.origin);
        if (parsed.origin === window.location.origin) {
          reqPath = parsed.pathname;
        }
      } catch {
        // URL externa o no estándar
      }

      const shouldMonitor =
        reqPath.startsWith("/api/") &&
        !reqPath.startsWith("/api/telemetry") &&
        !reqPath.startsWith("/api/admin");

      if (!shouldMonitor) {
        return origFetch(input, init);
      }

      lastActivityTsRef.current = Date.now();
      const started = Date.now();

      try {
        const response = await origFetch(input, init);
        const durationMs = Date.now() - started;

        if (!response.ok) {
          let errMsg = `HTTP ${response.status}`;
          try {
            const cloned = response.clone();
            const json = await cloned.json();
            if (json && typeof json.error === "string") {
              errMsg = json.error;
            }
          } catch {
            // Cuerpo no JSON
          }

          const currentPath = window.location.pathname;
          if (!currentPath.startsWith("/admin")) {
            const recentClick =
              lastClickRef.current && Date.now() - lastClickRef.current.ts <= 2500
                ? lastClickRef.current.elementId
                : reqPath;

            enqueue({
              eventType: "API_ERROR",
              elementId: recentClick,
              path: reqPath,
              status: "ERROR",
              statusCode: response.status,
              durationMs,
              errorMessage: errMsg.slice(0, 280),
            });
          }
        }

        return response;
      } catch (err) {
        const durationMs = Date.now() - started;
        const currentPath = window.location.pathname;
        if (!currentPath.startsWith("/admin")) {
          const recentClick =
            lastClickRef.current && Date.now() - lastClickRef.current.ts <= 2500
              ? lastClickRef.current.elementId
              : reqPath;

          enqueue({
            eventType: "API_ERROR",
            elementId: recentClick,
            path: reqPath,
            status: "ERROR",
            statusCode: 0,
            durationMs,
            errorMessage:
              err instanceof Error ? err.message.slice(0, 280) : "Fallo de red",
          });
        }
        throw err;
      }
    };

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        flushQueue();
      }
    }

    document.addEventListener("click", handleClick, true);
    window.addEventListener("error", handleWindowError);
    window.addEventListener("unhandledrejection", handleRejection);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    const interval = window.setInterval(flushQueue, FLUSH_INTERVAL_MS);

    return () => {
      flushQueue();
      window.clearInterval(interval);
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("error", handleWindowError);
      window.removeEventListener("unhandledrejection", handleRejection);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (originalFetchRef.current) {
        window.fetch = originalFetchRef.current;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
