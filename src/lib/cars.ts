import { mergeGarage } from "./backup-merge";
import { DEFAULT_GARAGE, parseGarage, type Garage } from "./garage";

export interface Car {
  id: string;
  name: string;
  note: string;
  garage: Garage;
  /** 0 تعني أن السيارة لم تُعدَّل منذ إنشائها تلقائياً */
  updatedAt: number;
  /** تبقى السيارة المحذوفة كعلامة كي يصل الحذف إلى الأجهزة الأخرى */
  deleted: boolean;
}

export interface CarStore {
  active: string;
  cars: Record<string, Car>;
}

export const MAIN_CAR = "main";
const NAME_LIMIT = 60;

const mainCar = (garage: Garage, updatedAt: number): Car => ({
  id: MAIN_CAR,
  name: "BYD Seal 05",
  note: "أتلانتيك بلو، DM-i هجينة",
  garage,
  updatedAt,
  deleted: false,
});

export const DEFAULT_STORE: CarStore = { active: MAIN_CAR, cars: { [MAIN_CAR]: mainCar(DEFAULT_GARAGE, 0) } };

export const carOf = (session: { carId?: string }) => session.carId ?? MAIN_CAR;

export function parseCar(raw: unknown): Car | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { id, name, note, garage, updatedAt, deleted } = raw as Record<string, unknown>;
  // المعرّف يدخل في مسار قاعدة البيانات
  if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id) || typeof name !== "string" || typeof updatedAt !== "number") return null;
  return {
    id,
    name: name.slice(0, NAME_LIMIT),
    note: typeof note === "string" ? note.slice(0, NAME_LIMIT) : "",
    garage: parseGarage(JSON.stringify(garage ?? null)),
    updatedAt,
    deleted: deleted === true,
  };
}

/** legacyGarage: ما حُفظ قبل دعم أكثر من سيارة. */
export function parseCarStore(json: string | null, legacyGarage: string | null): CarStore {
  let raw: Partial<CarStore> | null = null;
  try {
    raw = JSON.parse(json ?? "null");
  } catch {
    // محفوظ تالف: نبدأ من جديد
  }
  const cars: CarStore["cars"] = {};
  for (const value of Object.values(raw?.cars ?? {})) {
    const car = parseCar(value);
    if (car) cars[car.id] = car;
  }
  cars[MAIN_CAR] ??= legacyGarage ? mainCar(parseGarage(legacyGarage), 1) : DEFAULT_STORE.cars[MAIN_CAR];
  const active = raw?.active;
  return { active: typeof active === "string" && cars[active] && !cars[active].deleted ? active : MAIN_CAR, cars };
}

export function updateCar(store: CarStore, id: string, change: (car: Car) => Car, now: number): CarStore {
  const car = store.cars[id];
  return { ...store, cars: { ...store.cars, [id]: { ...change(car), updatedAt: Math.max(now, car.updatedAt + 1) } } };
}

export function addCar(store: CarStore, { id, name, note }: Pick<Car, "id" | "name" | "note">, now: number): CarStore {
  const car: Car = { id, name: name.trim().slice(0, NAME_LIMIT), note: note.trim().slice(0, NAME_LIMIT), garage: DEFAULT_GARAGE, updatedAt: now, deleted: false };
  return { active: id, cars: { ...store.cars, [id]: car } };
}

/** السيارة الرئيسية لا تُحذف. */
export function removeCar(store: CarStore, id: string, now: number): CarStore {
  if (id === MAIN_CAR) return store;
  const next = updateCar(store, id, (car) => ({ ...car, deleted: true }), now);
  return { ...next, active: next.active === id ? MAIN_CAR : next.active };
}

/** عند تعديل السيارة على جهازين دون اتصال: تُجمع الصيانة، والاسم من الجهاز الحالي. */
export const mergeCar = (local: Car, other: Car): Car => ({
  ...local,
  garage: mergeGarage(local.garage, other.garage),
  deleted: local.deleted && other.deleted,
  updatedAt: Math.max(local.updatedAt, other.updatedAt) + 1,
});

/** استعادة نسخة احتياطية: تضيف وتدمج، ولا تحذف سيارة موجودة. */
export function restoreCars(store: CarStore, backup: Car[], now: number): CarStore {
  const cars = { ...store.cars };
  for (const car of backup) {
    const mine = cars[car.id];
    const merged = mine ? mergeCar(mine, car) : car;
    cars[car.id] = { ...merged, updatedAt: Math.max(now, merged.updatedAt) };
  }
  return { ...store, cars };
}
