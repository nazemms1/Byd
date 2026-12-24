"use client";

import { useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}
export type InstallState = "installed" | "ready" | "manual";

let promptEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  // يصل الحدث مرة واحدة وقد يسبق فتح شاشة الإعدادات، لذا نلتقطه عند تحميل الوحدة
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    notify();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const read = (): InstallState =>
  window.matchMedia("(display-mode: standalone)").matches ? "installed" : promptEvent ? "ready" : "manual";

export const useInstall = () => useSyncExternalStore<InstallState | null>(subscribe, read, () => null);

export async function install() {
  const event = promptEvent;
  promptEvent = null; // لا يصلح الحدث إلا مرة واحدة
  await event?.prompt();
  notify();
}
