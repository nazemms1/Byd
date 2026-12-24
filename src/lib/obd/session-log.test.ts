import { describe, expect, test } from "vitest";
import { MockTransport } from "./mock";
import { recorded, safeReply, SessionLog } from "./session-log";

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};
function make(storage = memory()) {
  let clock = 0;
  const log = new SessionLog({ now: () => clock, storage: () => storage, about: () => "المتصفح: X" });
  return { log, storage, tick: (ms: number) => (clock += ms) };
}

describe("safeReply: رقم الهيكل لا يدخل السجل", () => {
  const vin = "014\r0:490201574D57\r1:48383030333232\r\r";
  test("رد 0902 يُخفى كاملاً", () => {
    expect(safeReply("0902", vin)).toMatch(/مخفي/);
    expect(safeReply("0902", vin)).not.toMatch(/4902|574D|4838/);
    expect(safeReply("0902", "48383030333232\r")).not.toContain("4838");
  });
  test("رسائل الحالة تبقى لأنها لا تحوي رقماً", () => {
    expect(safeReply("0902", "NO DATA\r>")).toBe("NO DATA\r>");
    expect(safeReply("0902", "?\r")).toBe("?\r");
  });
  test("رد هيكل متأخر يُخفى ولو نُسب لأمر آخر", () => {
    expect(safeReply("010C", "49 02 01 57 4D 57\r410C1AF8")).toMatch(/مخفي/);
    expect(safeReply("010C", "0:490201574D57")).toMatch(/مخفي/);
  });
  test("بقية الردود كما هي، ولو ظهر 4902 داخل قيمة", () => {
    expect(safeReply("010C", "410C4902\r")).toBe("410C4902\r");
  });
});

describe("SessionLog", () => {
  test("النص فيه المصدر والأوامر بزمنها", () => {
    const { log, tick } = make();
    log.start("قارئ بلوتوث");
    tick(1500);
    log.add("ATZ", "ELM327 v1.5", 40);
    log.add("0902", "014\r0:490201574D\r", 90);
    expect(log.text()).toContain("قارئ بلوتوث");
    expect(log.text()).toContain("المتصفح: X");
    expect(log.text()).toContain('+1.5s ATZ [40ms] "ELM327 v1.5"');
    expect(log.text()).not.toContain("574D");
  });
  test("لا سجل قبل أي محاولة", () => {
    const { log } = make();
    expect(log.text()).toBeNull();
    expect(log.available).toBe(false);
  });
  test("يُبقي البداية والنهاية ويذكر عدد ما حُذف من الوسط", () => {
    const { log } = make();
    log.start("x");
    for (let i = 0; i < 1000; i++) log.add(`C${i}`, "r");
    const text = log.text()!;
    expect(text).toContain(" C0 ");
    expect(text).toContain(" C999 ");
    expect(text).not.toContain(" C300 ");
    expect(text).toContain("520");
  });
  test("يبقى بعد إغلاق التطبيق، ومحاولة جديدة تحل محله", () => {
    const { log, storage } = make();
    log.start("x");
    log.add("ATZ", "ok");
    log.flush();
    const reopened = make(storage).log;
    expect(reopened.available).toBe(true);
    expect(reopened.text()).toContain("ATZ");
    reopened.start("y");
    reopened.add("ATE0", "OK");
    expect(reopened.text()).not.toContain("ATZ");
  });
  test("يُبلغ المشتركين عند ظهور أول سجل فقط", () => {
    const { log } = make();
    let calls = 0;
    log.subscribe(() => calls++);
    log.start("x");
    log.add("ATZ", "ok");
    log.add("ATE0", "OK");
    expect(calls).toBe(1);
  });
  test("المسح يزيله من الذاكرة ومن الجهاز", () => {
    const { log, storage } = make();
    log.start("x");
    log.add("ATZ", "ok");
    log.flush();
    log.clear();
    expect(log.available).toBe(false);
    expect(make(storage).log.text()).toBeNull();
  });
  test("تخزين ممنوع لا يكسر شيئاً", () => {
    const log = new SessionLog({ now: () => 0, storage: () => { throw new Error("denied"); } });
    log.start("x");
    log.add("ATZ", "ok");
    log.flush();
    expect(log.text()).toContain("ATZ");
  });
});

describe("recorded", () => {
  test("يسجل الاتصال والأوامر والمرفوض منها والفصل ويحفظ", async () => {
    const { log, storage } = make();
    log.start("x");
    const transport = recorded(new MockTransport("healthy", { latencyMs: 0 }), log);
    await transport.connect();
    await transport.send("ATZ");
    await expect(transport.send("04")).rejects.toThrow();
    await transport.disconnect();
    for (const part of ["اتصال", "ATZ", "أمر غير مسموح", "فصل"]) expect(log.text()).toContain(part);
    expect(make(storage).log.text()).toContain("ATZ");
  });
  test("يسجل الانقطاع ويُبلغ المشترك", async () => {
    const { log } = make();
    log.start("x");
    const transport = recorded(new MockTransport("disconnect", { latencyMs: 0 }), log);
    let lost = 0;
    transport.onLost(() => lost++);
    await transport.connect();
    for (let i = 0; i < 200 && transport.connected; i++) await transport.send("010C").catch(() => {});
    expect(lost).toBe(1);
    expect(log.text()).toContain("انقطاع");
  });
  test("يسجل سبب فشل الاتصال ووصف القارئ", async () => {
    const { log } = make();
    log.start("x");
    class Broken extends MockTransport {
      protected async open(): Promise<void> {
        throw new Error("لا قارئ");
      }
      describe() {
        return "الجهاز: OBDII";
      }
    }
    await expect(recorded(new Broken("healthy"), log).connect()).rejects.toThrow("لا قارئ");
    expect(log.text()).toContain("لا قارئ");
    expect(log.text()).toContain("OBDII");
  });
});
