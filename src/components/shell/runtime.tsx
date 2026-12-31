"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { startEntry } from "@/stores/entry";
import { useInstall, type InstallPromptEvent } from "@/stores/install";
import { useSync } from "@/stores/sync";

/** Things that run once for the whole app: installing, the service worker that opens it without a connection, the sync, and the keyboard. */
export function Runtime() {
  const here = usePathname();
  useEffect(() => {
    const { setPrompt } = useInstall.getState();
    const offer = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const installed = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", installed);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => {
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  // The other device may have changed something: look when the app comes back into view, and every minute while it stays there.
  useEffect(() => {
    void useSync.getState().boot();
    const look = () => {
      if (document.visibilityState === "visible" && useSync.getState().on) void useSync.getState().run();
    };
    const timer = setInterval(look, 60_000);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, []);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      startEntry();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
  // "Catat" on the icon of the installed app.
  useEffect(() => {
    if (here !== "/" || !new URLSearchParams(location.search).has("catat")) return;
    history.replaceState(null, "", "/");
    const timer = setTimeout(startEntry, 600);
    return () => clearTimeout(timer);
  }, [here]);
  return null;
}
