"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_STORE } from "../cars";
import { deleteSession, listSessions, saveSession } from "../db/sessions";
import { connectionLog, diag } from "../session/use-diag";
import { changeCars, readCars, subscribeCars } from "../use-cars";
import { sessionsChanged } from "../use-sessions";
import { EMPTY_SYNC, syncOnce, type LocalData, type SyncState } from "./sync";

export interface CloudState {
  /** false أثناء التوليد على الخادم، قبل قراءة الحساب المحفوظ */
  ready: boolean;
  account: { uid: string; name: string } | null;
  status: "idle" | "syncing" | "offline" | "error";
  lastAt: number | null;
  error: string | null;
}
interface Saved {
  account: CloudState["account"];
  /** صاحب حالة المزامنة، ويبقى بعد تسجيل الخروج */
  owner: string | null;
  lastAt: number | null;
  sync: SyncState;
}

const KEY = "byd-cloud";
const EDIT_DELAY = 4000;
const NOTHING: Saved = { account: null, owner: null, lastAt: null, sync: EMPTY_SYNC };
const SIGNED_OUT: CloudState = {
  ready: true, account: null, status: "idle", lastAt: null, error: null };

const SERVER_STATE: CloudState = { ...SIGNED_OUT, ready: false };

const listeners = new Set<() => void>();
let saved: Saved | null = null;
let state: CloudState | null = null;
let running: Promise<void> | null = null;
let again = false;
let applying = false;

function readSaved(): Saved {
  if (!saved) {
    try {
      saved = { ...NOTHING, ...JSON.parse(localStorage.getItem(KEY) ?? "null") };
    } catch {
      saved = NOTHING;
    }
  }
  return saved!;
}
function writeSaved(patch: Partial<Saved>) {
  saved = { ...readSaved(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // تُعاد المقارنة كاملة في المرة القادمة
  }
}
function read(): CloudState {
  state ??= { ...SIGNED_OUT, account: readSaved().account, lastAt: readSaved().lastAt };
  return state;
}
function set(patch: Partial<CloudState>) {
  state = { ...read(), ...patch };
  listeners.forEach((listener) => listener());
}

const local: LocalData = {
  listSessions,
  saveSession,
  deleteSession,
  getCars: () => readCars().cars,
  putCar(car) {
    applying = true;
    changeCars((store) => ({
      active: car.deleted && store.active === car.id ? "main" : store.active,
      cars: { ...store.cars, [car.id]: car },
    }));
    applying = false;
  },
  getState: () => readSaved().sync,
  setState: (sync) => writeSaved({ sync }),
  activeSessionId: () => diag.getState().sessionId,
};

// يُحمَّل عند الحاجة فقط، فيبقى فتح التطبيق سريعاً ودون إنترنت
let loading: Promise<typeof import("./firebase")> | null = null;
export const loadFirebase = () =>
  (loading ??= import("./firebase").catch((error) => {
    loading = null;
    throw error;
  }));

function messageOf(error: unknown): string {
  const { code = "", message = "" } = (error ?? {}) as { code?: string; message?: string };
  if (/permission/i.test(`${code} ${message}`)) return "رفضت قاعدة البيانات الوصول. سجّل الخروج ثم ادخل من جديد.";
  return "تعذّرت المزامنة. بياناتك محفوظة على هذا الجهاز، وسنحاول مرة أخرى.";
}

/** تنتهي بـ true إن وصلت كل البيانات. */
export async function syncNow(): Promise<boolean> {
  if (!read().account) return false;
  if (running) {
    again = true;
    await running;
    return read().status === "idle";
  }
  running = (async () => {
    do {
      again = false;
      if (!navigator.onLine) return set({ status: "offline" });
      set({ status: "syncing", error: null });
      try {
        const firebase = await loadFirebase();
        const user = await new Promise<{ uid: string } | null>((resolve) => {
          const stop = firebase.watchUser((u) => {
            resolve(u);
            queueMicrotask(() => stop());
          });
        });
        const { account } = read();
        if (!account) return; // سجّل الخروج أثناء الانتظار
        if (user?.uid !== account.uid) {
          writeSaved({ account: null });
          return set({ account: null, status: "error", error: "انتهت جلسة الدخول. سجّل الدخول من جديد." });
        }
        await syncOnce(firebase.remoteFor(account.uid), local);
        const lastAt = Date.now();
        writeSaved({ lastAt });
        set({ status: "idle", lastAt });
      } catch (error) {
        set(navigator.onLine ? { status: "error", error: messageOf(error) } : { status: "offline" });
      } finally {
        sessionsChanged();
      }
    } while (again && read().account);
  })().finally(() => {
    running = null;
  });
  await running;
  return read().status === "idle";
}

/** يفتح التطبيق للحساب. بيانات حساب سابق على هذا الجهاز تُمسح كي لا تُرفع إلى غير صاحبها. */
export async function enterCloud(user: { uid: string; displayName: string | null; email: string | null }) {
  const { owner } = readSaved();
  const account = { uid: user.uid, name: user.displayName || user.email || "حسابك" };
  if (owner !== user.uid) {
    if (owner) {
      for (const { id } of await listSessions()) await deleteSession(id);
      changeCars(() => DEFAULT_STORE);
      connectionLog.clear();
      sessionsChanged();
    }
    writeSaved({ owner: user.uid, lastAt: null, sync: EMPTY_SYNC });
  }
  writeSaved({ account });
  set({ account, status: "idle", error: null, lastAt: readSaved().lastAt });
  void syncNow();
}

export async function signOutOfCloud() {
  writeSaved({ account: null });
  set(SIGNED_OUT);
  await loadFirebase().then((f) => f.leave(), () => {});
}

/** يحذف الجلسة هنا، ويسجل الحذف ليصل إلى السحابة. */
export async function removeSession(id: string) {
  await deleteSession(id);
  const { sync } = readSaved();
  if (sync.sessions[id]) writeSaved({ sync: { ...sync, deleted: [...sync.deleted, id] } });
  sessionsChanged();
  void syncNow();
}

/** يراقب ما يستدعي المزامنة. يُستدعى مرة من الغلاف العام. */
export function startCloud() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let status = diag.getState().status;
  const now = () => void syncNow();
  const onVisible = () => document.visibilityState === "visible" && now();
  const stops = [
    subscribeCars(() => {
      if (applying) return;
      clearTimeout(timer);
      timer = setTimeout(now, EDIT_DELAY);
    }),
    diag.subscribe(() => {
      const next = diag.getState().status;
      if (next === "idle" && status !== "idle") now(); // انتهت الجلسة وحُفظت
      status = next;
    }),
  ];
  window.addEventListener("online", now);
  document.addEventListener("visibilitychange", onVisible);
  now();
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
    window.removeEventListener("online", now);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export const useCloud = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    read,
    () => SERVER_STATE,
  );
