import { describe, expect, test } from "vitest";
import { addCar, carOf, MAIN_CAR, mergeCar, parseCarStore, removeCar, restoreCars, updateCar } from "./cars";
import { DEFAULT_GARAGE } from "./garage";

test("أول تشغيل: سيارة واحدة تأخذ بيانات الصيانة القديمة", () => {
  const store = parseCarStore(null, JSON.stringify({ odometer: 12_000 }));
  expect(store.active).toBe(MAIN_CAR);
  expect(store.cars[MAIN_CAR].garage.odometer).toBe(12_000);
  expect(store.cars[MAIN_CAR].updatedAt).toBeGreaterThan(0);
  expect(parseCarStore(null, null).cars[MAIN_CAR].updatedAt).toBe(0);
});

test("المحفوظ يُقرأ كما كُتب، والتالف يُهمل", () => {
  const store = addCar(parseCarStore(null, null), { id: "c2", name: " سيارة أخي ", note: "" }, 5);
  expect(parseCarStore(JSON.stringify(store), null)).toEqual(store);
  expect(store.cars.c2.name).toBe("سيارة أخي");
  expect(store.active).toBe("c2");
  const broken = { active: "ghost", cars: { x: { name: 3 }, c2: store.cars.c2 } };
  const parsed = parseCarStore(JSON.stringify(broken), null);
  expect(Object.keys(parsed.cars).sort()).toEqual(["c2", MAIN_CAR].sort());
  expect(parsed.active).toBe(MAIN_CAR);
});

test("التعديل يحدّث وقت السيارة وحدها", () => {
  const store = addCar(parseCarStore(null, null), { id: "c2", name: "ب", note: "" }, 5);
  const next = updateCar(store, "c2", (c) => ({ ...c, garage: { ...c.garage, odometer: 9 } }), 7);
  expect(next.cars.c2).toMatchObject({ updatedAt: 7, garage: { odometer: 9 } });
  expect(next.cars[MAIN_CAR]).toBe(store.cars[MAIN_CAR]);
  // تعديلان في اللحظة نفسها يجب أن يتميزا
  expect(updateCar(next, "c2", (c) => c, 7).cars.c2.updatedAt).toBe(8);
});

test("حذف السيارة الحالية ينقل الاختيار إلى الرئيسية", () => {
  const store = removeCar(addCar(parseCarStore(null, null), { id: "c2", name: "ب", note: "" }, 5), "c2", 9);
  expect(store.active).toBe(MAIN_CAR);
  expect(store.cars.c2).toMatchObject({ deleted: true, updatedAt: 9 });
});

test("الجلسات القديمة دون سيارة تتبع الرئيسية", () => {
  expect(carOf({})).toBe(MAIN_CAR);
  expect(carOf({ carId: "c2" })).toBe("c2");
});

describe("دمج تعديلين متزامنين", () => {
  const car = { id: "c", name: "أ", note: "", garage: DEFAULT_GARAGE, updatedAt: 1, deleted: false };
  const refuel = (id: string) => ({ id, date: "2026-12-01", odometer: 100, litres: 10, full: true });
  test("لا تضيع تعبئة من أي جهاز", () => {
    const a = { ...car, updatedAt: 5, name: "المحلي", garage: { ...DEFAULT_GARAGE, refuels: [refuel("1")] } };
    const b = { ...car, updatedAt: 9, garage: { ...DEFAULT_GARAGE, refuels: [refuel("2")] } };
    const merged = mergeCar(a, b);
    expect(merged.garage.refuels.map((r) => r.id).sort()).toEqual(["1", "2"]);
    expect(merged.name).toBe("المحلي");
    expect(merged.updatedAt).toBeGreaterThan(9);
  });
  test("حذف من جهاز وتعديل من آخر يُبقي السيارة", () => {
    expect(mergeCar({ ...car, deleted: true }, car).deleted).toBe(false);
  });
});
test("استعادة نسخة تضيف السيارات وتدمج الموجود دون حذف", () => {
  const store = parseCarStore(null, JSON.stringify({ odometer: 500 }));
  const main = { ...store.cars[MAIN_CAR], garage: { ...DEFAULT_GARAGE, odometer: 900 } };
  const extra = { ...main, id: "c2", name: "ب" };
  const next = restoreCars(store, [main, extra], 50);
  expect(next.cars[MAIN_CAR].garage.odometer).toBe(900);
  expect(next.cars[MAIN_CAR].updatedAt).toBe(50);
  expect(next.cars.c2.name).toBe("ب");
  expect(next.active).toBe(MAIN_CAR);
});
