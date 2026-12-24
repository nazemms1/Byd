"use client";

import { useSyncExternalStore } from "react";
import { saveSession } from "../db/sessions";
import { readCars } from "../use-cars";
import { DiagController, IDLE_STATE } from "./controller";

/** نسخة واحدة للتطبيق كله، فيستمر الاتصال عند التنقل بين الشاشات. */
export const diag = new DiagController({
  save: saveSession,
  now: () => Date.now(),
  newId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  pollMs: 1000,
  carId: () => readCars().active,
});

export const useDiag = () => useSyncExternalStore(diag.subscribe, diag.getState, () => IDLE_STATE);
