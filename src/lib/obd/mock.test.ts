import { describe, expect, test } from "vitest";
import { Elm327 } from "./elm327";
import { MockTransport, SCENARIOS, type ScenarioId } from "./mock";
import { PID_COMMANDS } from "./pids";

async function start(id: ScenarioId) {
  const transport = new MockTransport(id, { latencyMs: 0 });
  await transport.connect();
  const elm = new Elm327(transport);
  return { transport, elm };
}
const ALL = [...PID_COMMANDS].sort();

test.each(SCENARIOS.map((s) => s.id))("%s: ATZ والتهيئة والقراءات المدعومة", async (id) => {
  const { elm } = await start(id);
  expect(await elm.init()).toMatch(/ELM327/);
  expect(await elm.readSupported()).toEqual(ALL);
});

describe("السيناريوهات", () => {
  test("سليمة: لا أكواد في الخدمات الثلاث", async () => {
    const { elm } = await start("healthy");
    expect([await elm.readDtcs("03"), await elm.readDtcs("07"), await elm.readDtcs("0A")]).toEqual([[], [], []]);
    expect(await elm.readVin()).toHaveLength(17);
  });
  test("أعطال: المخزنة برد متعدد الأسطر وكود معلّق", async () => {
    const { transport, elm } = await start("faults");
    expect(await transport.send("03")).toContain("0:");
    expect(await elm.readDtcs("03")).toEqual(["P0171", "P0420", "P1A3C"]);
    expect(await elm.readDtcs("07")).toEqual(["P0300"]);
  });
  test("لمبة المحرك تتبع الأكواد المخزنة", async () => {
    expect(await (await start("faults")).elm.readMil()).toEqual({ on: true, count: 3 });
    expect(await (await start("healthy")).elm.readMil()).toEqual({ on: false, count: 0 });
  });
  test("حرارة مرتفعة", async () => {
    const { elm } = await start("overheat");
    expect(await elm.readPid("0105")).toBeGreaterThanOrEqual(110);
  });
  test("كهرباء: دورات صفر والسيارة تسير", async () => {
    const { elm } = await start("ev");
    expect(await elm.readPid("010C")).toBe(0);
    expect(await elm.readPid("015E")).toBe(0);
    expect(await elm.readPid("010D")).toBeGreaterThan(0);
  });
  test("قراءة معلنة لكنها ترد NO DATA", async () => {
    const { transport, elm } = await start("nodata");
    expect(await transport.send("015B")).toContain("NO DATA");
    expect(await elm.readPid("015B")).toBeNull();
    expect(await elm.readPid("010D")).not.toBeNull();
  });
  test("انقطاع أثناء القراءة ثم نجاح إعادة الاتصال", async () => {
    const { transport, elm } = await start("disconnect");
    let lost = 0;
    transport.onLost(() => lost++);
    await expect(
      (async () => {
        for (let i = 0; i < 100; i++) await elm.readPid("010D");
      })(),
    ).rejects.toMatchObject({ code: "disconnected" });
    expect(lost).toBe(1);
    await transport.connect();
    expect(await elm.readPid("010D")).not.toBeNull();
  });
  test("رحلة ثابتة: 60 كم/س و4 لتر/س", async () => {
    const { elm } = await start("trip");
    expect(await elm.readPid("010D")).toBe(60);
    expect(await elm.readPid("015E")).toBe(4);
  });
});
