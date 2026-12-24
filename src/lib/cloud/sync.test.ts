import { beforeEach, describe, expect, test } from "vitest";
import { addCar, MAIN_CAR, parseCarStore, updateCar, type Car, type CarStore } from "../cars";
import type { Session } from "../db/sessions";
import { DELETED, EMPTY_SYNC, signature, syncOnce, type LocalData, type RemoteData, type SyncState } from "./sync";

const session = (id: string, samples = 1, over: Partial<Session> = {}): Session => ({
  id, startedAt: 1, endedAt: 9, source: "قارئ بلوتوث", simulated: false, adapter: "ELM327", vin: "LTEST000000000000", supported: ["010D"],
  samples: Array.from({ length: samples }, (_, i) => ({ t: i, values: { "010D": 50 } })), faults: null, trip: { km: 1, litres: 0 }, ...over,
});

class Cloud implements RemoteData {
  cars: Record<string, Car> = {};
  index: Record<string, string> = {};
  sessions: Record<string, Session> = {};
  reads = 0;
  fail = false;
  private guard() { if (this.fail) throw new Error("network"); }
  async load() { this.guard(); return structuredClone({ cars: this.cars, index: this.index }); }
  async putCar(car: Car) { this.guard(); this.cars[car.id] = structuredClone(car); }
  async getSession(id: string) { this.guard(); this.reads++; return structuredClone(this.sessions[id] ?? null); }
  async putSession(s: Session, sig: string) { this.guard(); this.sessions[s.id] = structuredClone(s); this.index[s.id] = sig; }
  async deleteSession(id: string) { this.guard(); delete this.sessions[id]; this.index[id] = DELETED; }
}

class Device implements LocalData {
  store: CarStore = parseCarStore(null, null);
  sessions = new Map<string, Session>();
  state: SyncState = EMPTY_SYNC;
  active: string | null = null;
  constructor(private cloud: Cloud) {}
  listSessions = async () => [...this.sessions.values()];
  saveSession = async (s: Session) => void this.sessions.set(s.id, s);
  deleteSession = async (id: string) => void this.sessions.delete(id);
  getCars = () => this.store.cars;
  putCar = (car: Car) => { this.store = { ...this.store, cars: { ...this.store.cars, [car.id]: car } }; };
  getState = () => this.state;
  setState = (s: SyncState) => { this.state = s; };
  activeSessionId = () => this.active;
  sync = () => syncOnce(this.cloud, this);
  userDeletes(id: string) { this.sessions.delete(id); this.state = { ...this.state, deleted: [...this.state.deleted, id] }; }
  setKm(km: number, now: number) { this.store = updateCar(this.store, MAIN_CAR, (c) => ({ ...c, garage: { ...c.garage, odometer: km } }), now); }
}

let cloud: Cloud, a: Device, b: Device;
beforeEach(() => { cloud = new Cloud(); a = new Device(cloud); b = new Device(cloud); });

describe("الجلسات", () => {
  test("تنتقل من جهاز إلى آخر دون رقم الهيكل", async () => {
    await a.saveSession(session("s", 3));
    await a.sync(); await b.sync();
    expect(b.sessions.get("s")!.samples).toHaveLength(3);
    expect(JSON.stringify(cloud)).not.toContain("LTEST");
    expect(a.sessions.get("s")!.vin).toBe("LTEST000000000000");
  });
  test("المحاكي والجلسة الجارية لا يُرفعان", async () => {
    await a.saveSession(session("sim", 1, { simulated: true }));
    await a.saveSession(session("live"));
    a.active = "live";
    await a.sync();
    expect(cloud.index).toEqual({});
    a.active = null;
    await a.sync();
    expect(Object.keys(cloud.index)).toEqual(["live"]);
  });
  test("لا يعيد التنزيل إن لم يتغير شيء", async () => {
    await a.saveSession(session("s")); await a.sync(); await b.sync(); await b.sync(); await a.sync();
    expect(cloud.reads).toBe(1);
  });
  test("تحديث جلسة مرفوعة يصل إلى الجهاز الآخر ويحفظ رقم هيكله", async () => {
    await a.saveSession(session("s", 1)); await a.sync(); await b.sync();
    b.sessions.set("s", { ...b.sessions.get("s")!, vin: "LOCAL" });
    await a.saveSession(session("s", 5)); await a.sync(); await b.sync();
    expect(b.sessions.get("s")).toMatchObject({ vin: "LOCAL" });
    expect(b.sessions.get("s")!.samples).toHaveLength(5);
  });
  test("الحذف ينتشر ولا تعود الجلسة", async () => {
    await a.saveSession(session("s")); await a.sync(); await b.sync();
    b.userDeletes("s"); await b.sync(); await a.sync(); await b.sync();
    expect([a.sessions.size, b.sessions.size, cloud.index.s]).toEqual([0, 0, DELETED]);
    expect(b.state.deleted).toEqual([]);
  });
  test("استعادة نسخة احتياطية تعيد جلسة محذوفة", async () => {
    await a.saveSession(session("s")); await a.sync(); await b.sync();
    a.userDeletes("s"); await a.sync();
    await a.saveSession(session("s")); await a.sync(); 
    expect(a.sessions.size).toBe(1);
    expect(cloud.index.s).toBe(signature(session("s")));
  });
  test("انقطاع الشبكة لا يضيع حذفاً ولا جلسة", async () => {
    await a.saveSession(session("s")); await a.sync();
    a.userDeletes("s"); await a.saveSession(session("n"));
    cloud.fail = true;
    await expect(a.sync()).rejects.toThrow();
    cloud.fail = false; await a.sync();
    expect(cloud.index).toEqual({ s: DELETED, n: signature(session("n")) });
  });
});

describe("السيارات", () => {
  test("جهاز جديد يأخذ السيارات والصيانة", async () => {
    a.setKm(5000, 10);
    a.store = addCar(a.store, { id: "c2", name: "سيارة ثانية", note: "" }, 11);
    await a.sync(); await b.sync();
    expect(b.store.cars[MAIN_CAR].garage.odometer).toBe(5000);
    expect(b.store.cars.c2.name).toBe("سيارة ثانية");
  });
  test("آخر تعديل متتابع يصل دون دمج", async () => {
    a.setKm(5000, 10); await a.sync(); await b.sync();
    b.setKm(4000, 5); await b.sync(); await a.sync(); // تصحيح إلى رقم أقل، وساعة الجهاز متأخرة
    expect(a.store.cars[MAIN_CAR].garage.odometer).toBe(4000);
  });
  test("تعديلان دون اتصال يُدمجان عند الجهازين", async () => {
    await a.sync(); await b.sync();
    a.setKm(5000, 10); b.setKm(6000, 11);
    await a.sync(); await b.sync(); await a.sync();
    expect(a.store.cars[MAIN_CAR]).toEqual(b.store.cars[MAIN_CAR]);
    expect(a.store.cars[MAIN_CAR].garage.odometer).toBe(6000);
  });
  test("تعديل أثناء المزامنة لا يُستبدل", async () => {
    a.setKm(1, 10); await a.sync();
    const load = cloud.load.bind(cloud);
    cloud.load = async () => { const r = await load(); b.setKm(77, 50); return r; };
    await b.sync(); cloud.load = load; await b.sync();
    expect(cloud.cars[MAIN_CAR].garage.odometer).toBe(77);
  });
});
