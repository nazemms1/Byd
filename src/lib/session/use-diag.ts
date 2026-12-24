"use client";

import { useSyncExternalStore } from "react";
import { saveSession } from "../db/sessions";
import { SessionLog } from "../obd/session-log";
import { readCars } from "../use-cars";
import { DiagController, IDLE_STATE } from "./controller";

export const connectionLog = new SessionLog({
  now: () => Date.now(),
  storage: () => localStorage,
  about: () => `المتصفح: ${navigator.userAgent}`,
});
// قد يغلق الهاتف التطبيق وهو في الخلفية، فنحفظ السجل قبل ذلك
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && connectionLog.flush());
}

/** نسخة واحدة للتطبيق كله، فيستمر الاتصال عند التنقل بين الشاشات. */
export const diag = new DiagController({
  save: saveSession,
  now: () => Date.now(),
  newId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  pollMs: 1000,
  carId: () => readCars().active,
  log: connectionLog,
});

export const useHasLog = () =>
  useSyncExternalStore(connectionLog.subscribe, () => connectionLog.available, () => false);

export const useDiag = () => useSyncExternalStore(diag.subscribe, diag.getState, () => IDLE_STATE);
