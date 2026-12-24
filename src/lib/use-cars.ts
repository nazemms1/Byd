"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_STORE, parseCarStore, type Car, type CarStore } from "./cars";

const KEY = "byd-cars";
const LEGACY_KEY = "byd-garage";
const listeners = new Set<() => void>();
let current: CarStore | null = null;

export function readCars(): CarStore {
  if (!current) {
    try {
      current = parseCarStore(localStorage.getItem(KEY), localStorage.getItem(LEGACY_KEY));
    } catch {
      current = DEFAULT_STORE; // التخزين ممنوع: نعمل بالقيم الافتراضية
    }
  }
  return current;
}

export function changeCars(change: (store: CarStore) => CarStore) {
  current = change(readCars());
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // يبقى التعديل حتى إغلاق الصفحة
  }
  listeners.forEach((listener) => listener());
}

export const subscribeCars = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useCars = () => useSyncExternalStore(subscribeCars, readCars, () => DEFAULT_STORE);

export function useActiveCar(): Car {
  const { active, cars } = useCars();
  return cars[active];
}
