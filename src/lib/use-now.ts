"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;

const subscribe = (listener: () => void) => {
  const timer = setInterval(listener, MINUTE);
  return () => clearInterval(timer);
};

/** الوقت الحالي بدقة دقيقة، أو null أثناء التوليد على الخادم. */
export const useNow = () =>
  useSyncExternalStore<number | null>(subscribe, () => Math.floor(Date.now() / MINUTE) * MINUTE, () => null);
