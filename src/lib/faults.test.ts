import { expect, test } from "vitest";
import { summarizeFaults } from "./faults";

const f = (stored: string[] | null, pending: string[] | null = [], permanent: string[] | null = []) =>
  summarizeFaults({ readAt: 0, stored, pending, permanent });

test("سليمة فقط عندما ترد السيارة على القوائم الثلاث دون أكواد", () => {
  expect(f([])).toEqual({ total: 0, worst: null, incomplete: false, text: "لا أكواد أعطال" });
  expect(f([], [], null)).toMatchObject({ incomplete: true, text: "قراءة الأعطال غير مكتملة" });
});
test("الكود المكرر بين القوائم يُعدّ مرة", () => {
  expect(f(["P0171"], ["P0171"])).toMatchObject({ total: 1, text: "كود عطل واحد" });
});
test("الأشد خطورة يحدد الحالة", () => {
  expect(f(["P0420", "P0217"], ["P0300"])).toMatchObject({ total: 3, worst: "stop" });
});
test("الكود غير المعروف يستدعي الفحص ولا يُعامل كبسيط", () => {
  expect(f(["P1A3C", "P0420"])).toMatchObject({ worst: "soon", text: "كودا عطل" });
});
test("صياغة العدد", () => {
  expect(f(["P0101", "P0102", "P0103", "P0106"]).text).toBe("4 أكواد أعطال");
});
