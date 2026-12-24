import "fake-indexeddb/auto";
import { expect, test, vi } from "vitest";
import { listSessions, saveSession, type Session } from "../db/sessions";
import { EMPTY_TRIP } from "../obd/fuel";
import { connectionLog } from "../session/use-diag";
import { changeCars, readCars } from "../use-cars";
import { enterCloud } from "./use-cloud";

const memory = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
});
vi.stubGlobal("navigator", { onLine: false }); // كي لا يتصل الاختبار بـ Firebase

const account = (uid: string) => ({ uid, displayName: uid, email: null });
const session: Session = {
  id: "s1", startedAt: 1, endedAt: 2, source: "قارئ", simulated: false, adapter: "ELM327", vin: null,
  supported: [], samples: [], faults: null, trip: EMPTY_TRIP,
};

test("بيانات الجهاز تبقى لأول حساب ولصاحبها، وتُمسح قبل دخول حساب آخر", async () => {
  changeCars((store) => ({ ...store, cars: { ...store.cars, friend: { ...store.cars.main, id: "friend", name: "سيارة صديق" } } }));
  await saveSession(session);

  await enterCloud(account("a"));
  await enterCloud(account("a"));
  expect((await listSessions()).map((s) => s.id)).toEqual(["s1"]);
  expect(Object.keys(readCars().cars)).toContain("friend");

  connectionLog.start("قارئ");
  connectionLog.add("ATZ", "ok");
  await enterCloud(account("b"));
  expect(connectionLog.available).toBe(false);
  expect(await listSessions()).toEqual([]);
  expect(Object.keys(readCars().cars)).toEqual(["main"]);
});
