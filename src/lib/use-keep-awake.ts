"use client";

import { useEffect, useSyncExternalStore } from "react";
import { WakeLockKeeper } from "./wake-lock";

let held = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** يُستدعى مرة واحدة من الغلاف العام. */
export function useKeepAwake(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    const keeper = new WakeLockKeeper(() => navigator.wakeLock.request("screen"), document, (value) => {
      held = value;
      listeners.forEach((listener) => listener());
    });
    void keeper.start();
    return () => void keeper.stop();
  }, [active]);
}

export const useScreenAwake = () => useSyncExternalStore(subscribe, () => held, () => false);
