import { expect, test } from "vitest";
import { liveNotices } from "./notices";

const kinds = (r: Parameters<typeof liveNotices>[0]) => liveNotices(r).map((n) => n.kind);

test("حرارة 110 فأعلى تنبيه توقف", () => {
  expect(kinds({ "0105": 110 })).toEqual(["stop"]);
  expect(kinds({ "0105": 109 })).toEqual([]);
});
test("دورات صفر أثناء السير معلومة وليست عطلاً", () => {
  expect(kinds({ "010C": 0, "010D": 40 })).toEqual(["info"]);
  expect(kinds({ "010C": 0 })).toEqual(["info"]);
  expect(kinds({ "010C": 1500, "010D": 40 })).toEqual([]);
});
test("لا تنبيهات دون قراءات", () => expect(kinds({})).toEqual([]));
