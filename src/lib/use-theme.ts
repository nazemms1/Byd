"use client";

import { useSyncExternalStore } from "react";
import { parseTheme, THEME_KEY, type Theme } from "./theme";

const listeners = new Set<() => void>();
const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(listener: () => void) {
  const media = systemDark();
  listeners.add(listener);
  media.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", listener);
  };
}

const current = (): Theme =>
  parseTheme(document.documentElement.dataset.theme ?? null) ?? (systemDark().matches ? "dark" : "light");

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // التخزين ممنوع: يبقى الاختيار حتى إغلاق الصفحة
  }
  listeners.forEach((listener) => listener());
}

/** null أثناء التوليد على الخادم، حيث لا يُعرف وضع الجهاز. */
export const useTheme = () => useSyncExternalStore<Theme | null>(subscribe, current, () => null);
