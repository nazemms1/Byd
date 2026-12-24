import { describe, expect, test } from "vitest";
import { BaseTransport, isAllowedCommand, TransportError } from "./transport";

/** ناقل بسيط يتحكم الاختبار بلحظة وصول ردّه. */
class ManualTransport extends BaseTransport {
  sent: string[] = [];
  replies: ((raw: string) => void)[] = [];
  protected async open() {}
  protected async close() {}
  protected exchange(command: string) {
    this.sent.push(command);
    return new Promise<string>((resolve) => this.replies.push(resolve));
  }
  cutLink() {
    this.linkLost();
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const codeOf = (p: Promise<unknown>) =>
  p.then(() => "resolved", (e) => (e instanceof TransportError ? e.code : e));

describe("قائمة الأوامر المسموحة", () => {
  test.each(["ATZ", "ATE0", "ATL0", "ATS0", "ATSP0", "0100", "010C", "012F", "015E", "03", "07", "0A", "0902"])(
    "تسمح بـ %s",
    (c) => expect(isAllowedCommand(c)).toBe(true),
  );
  test.each(["04", "0 4", "04\r", "03\r04", "2F1234", "3101FF00", "ATSH7E0", "ATPP", "", "01"])(
    "ترفض %j",
    (c) => expect(isAllowedCommand(c)).toBe(false),
  );
});

describe("BaseTransport", () => {
  test("لا يصل أمر المسح 04 إلى القارئ", async () => {
    const t = new ManualTransport();
    await t.connect();
    expect(await codeOf(t.send("04"))).toBe("blocked");
    expect(t.sent).toEqual([]);
  });

  test("لا يرسل أمراً جديداً قبل وصول رد السابق", async () => {
    const t = new ManualTransport();
    await t.connect();
    const first = t.send("03");
    const second = t.send("07");
    await flush();
    expect(t.sent).toEqual(["03"]);
    t.replies[0]("4300>");
    expect(await first).toBe("4300>");
    await flush();
    expect(t.sent).toEqual(["03", "07"]);
    t.replies[1]("4700>");
    expect(await second).toBe("4700>");
  });

  test("يرفض الإرسال دون اتصال", async () => {
    expect(await codeOf(new ManualTransport().send("03"))).toBe("disconnected");
  });

  test("انتهاء المهلة يغلق الاتصال كي لا يُنسب رد متأخر لأمر لاحق", async () => {
    const t = new ManualTransport();
    let lost = 0;
    t.onLost(() => lost++);
    await t.connect();
    expect(await codeOf(t.send("03", 10))).toBe("timeout");
    expect(t.connected).toBe(false);
    expect(lost).toBe(1);
  });

  test("انقطاع الاتصال ينهي الأمر المعلّق فوراً", async () => {
    const t = new ManualTransport();
    await t.connect();
    const pending = codeOf(t.send("03"));
    await flush();
    t.cutLink();
    expect(await pending).toBe("disconnected");
  });

  test("الفصل المقصود لا يُبلَّغ كانقطاع", async () => {
    const t = new ManualTransport();
    let lost = 0;
    t.onLost(() => lost++);
    await t.connect();
    await t.disconnect();
    expect(lost).toBe(0);
    expect(t.connected).toBe(false);
  });
});
