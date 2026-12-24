import { expect, test } from "vitest";
import { checkConnection, fixFor, type CheckStep } from "./connection-check";
import { ConnectError } from "./ble";
import { MockTransport } from "./mock";
import { BaseTransport } from "./transport";

class Broken extends BaseTransport {
  constructor(private error: Error | null, private reply = "NO DATA\r>") { super(); }
  protected async open() { if (this.error) throw this.error; }
  protected async close() {}
  protected async exchange(c: string) { return c === "ATZ" ? "ELM327 v1.5\r>" : c.startsWith("AT") ? "OK\r>" : this.reply; }
}
const ready = { support: "ok", available: true } as const;
const summary = (steps: CheckStep[]) => steps.map((s) => `${s.id}:${s.status}`);

test("كل الخطوات تنجح مع محاكٍ سليم ويُغلق الاتصال", async () => {
  const transport = new MockTransport("healthy", { latencyMs: 0 });
  const { steps, log } = await checkConnection(ready, transport);
  expect(steps.every((s) => s.status === "pass")).toBe(true);
  expect(log[0]).toMatchObject({ command: "ATZ" });
  expect(transport.connected).toBe(false);
});
test("متصفح غير مناسب يوقف الفحص عند أول خطوة", async () => {
  const { steps } = await checkConnection({ support: "insecure", available: null }, new Broken(null));
  expect(summary(steps)).toEqual(["browser:fail", "bluetooth:skipped", "reader:skipped", "service:skipped", "adapter:skipped", "car:skipped", "data:skipped"]);
  expect(steps[0].fix).toMatch(/HTTPS/);
});
test("بلوتوث مطفأ", async () => {
  expect(summary((await checkConnection({ support: "ok", available: false }, new Broken(null))).steps)[1]).toBe("bluetooth:fail");
});
test("خدمة غير معروفة تُنسب لخطوتها لا لخطوة الاتصال", async () => {
  const { steps } = await checkConnection(ready, new Broken(new ConnectError("service", "x")));
  expect(summary(steps).slice(2, 5)).toEqual(["reader:pass", "service:fail", "adapter:skipped"]);
});
test("القارئ يعمل والسيارة لا ترد", async () => {
  const { steps, log } = await checkConnection(ready, new Broken(null));
  expect(summary(steps).slice(4)).toEqual(["adapter:pass", "car:fail", "data:skipped"]);
  expect(log.at(-1)).toMatchObject({ command: "0100", reply: "NO DATA\r>" });
});

test("حل كل حلقة متاح لشاشة الاتصال، ويذكر BLE وBluefy", () => {
  expect(fixFor("reader")).toMatch(/BLE/);
  expect(fixFor("browser")).toMatch(/Bluefy/);
});
