import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { EMPTY_TRIP } from "../obd/fuel";
import { deleteSession, listSessions, saveSession, type Session } from "./sessions";

const make = (id: string, startedAt: number): Session => ({
  id, startedAt, endedAt: null, source: "محاكي", simulated: true, adapter: "ELM327", vin: null,
  supported: ["010D"], samples: [{ t: startedAt, values: { "010D": 60 } }], faults: null, trip: EMPTY_TRIP,
});

test("يحفظ ويحدّث ويرتّب الأحدث أولاً ويحذف", async () => {
  await saveSession(make("a", 1));
  await saveSession(make("b", 2));
  await saveSession({ ...make("a", 1), endedAt: 9 });
  const all = await listSessions();
  expect(all.map((s) => s.id)).toEqual(["b", "a"]);
  expect(all[1].endedAt).toBe(9);
  expect(all[0].samples).toEqual([{ t: 2, values: { "010D": 60 } }]);
  await deleteSession("b");
  expect((await listSessions()).map((s) => s.id)).toEqual(["a"]);
});
