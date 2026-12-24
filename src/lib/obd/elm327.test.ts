import { describe, expect, test } from "vitest";
import { Elm327, parseResponse } from "./elm327";
import { BaseTransport } from "./transport";

class ScriptedTransport extends BaseTransport {
  sent: string[] = [];
  constructor(private script: Record<string, string>) {
    super();
  }
  protected async open() {}
  protected async close() {}
  protected async exchange(command: string) {
    this.sent.push(command);
    return this.script[command] ?? "NO DATA\r\r>";
  }
}
async function elm(script: Record<string, string>) {
  const t = new ScriptedTransport(script);
  await t.connect();
  return { t, e: new Elm327(t) };
}

describe("parseResponse", () => {
  test("سطر واحد", () => {
    expect(parseResponse("410C1AF8\r\r>")).toEqual({ kind: "data", messages: [[0x41, 0x0c, 0x1a, 0xf8]] });
  });
  test("مسافات و SEARCHING", () => {
    expect(parseResponse("SEARCHING...\r41 0D 3C \r\r>")).toEqual({ kind: "data", messages: [[0x41, 0x0d, 0x3c]] });
  });
  test("SEARCHING ملتصق بالبيانات", () => {
    expect(parseResponse("SEARCHING...410D3C\r>")).toEqual({ kind: "data", messages: [[0x41, 0x0d, 0x3c]] });
  });
  test("عدة وحدات، كل منها بسطر", () => {
    expect(parseResponse("4300\r43010171\r\r>")).toEqual({
      kind: "data",
      messages: [[0x43, 0], [0x43, 1, 0x01, 0x71]],
    });
  });
  test("عدة أسطر: يجمع الإطارات ويحذف الحشو حسب الطول", () => {
    expect(parseResponse("008\r0:430301710420\r1:1A3C0000000000\r\r>")).toEqual({
      kind: "data",
      messages: [[0x43, 3, 0x01, 0x71, 0x04, 0x20, 0x1a, 0x3c]],
    });
  });
  test("إطار ناقص خطأ وليس بيانات", () => {
    expect(parseResponse("014\r0:490201314734\r2:41414141414141\r\r>").kind).toBe("error");
    expect(parseResponse("014\r0:490201314734\r\r>").kind).toBe("error");
  });
  test("NO DATA", () => expect(parseResponse("NO DATA\r\r>").kind).toBe("no-data"));
  test.each(["?", "UNABLE TO CONNECT", "CAN ERROR", "BUFFER FULL", "<RX ERROR", "", "41Z"])(
    "%j خطأ",
    (r) => expect(parseResponse(r + "\r\r>").kind).toBe("error"),
  );
});

describe("Elm327", () => {
  test("التهيئة بالترتيب وتعيد اسم القارئ", async () => {
    const { t, e } = await elm({ ATZ: "\r\rELM327 v1.5\r\r>", ATE0: "ATE0\rOK\r\r>", ATL0: "OK\r\r>", ATS0: "OK\r\r>", ATSP0: "OK\r\r>" });
    expect(await e.init()).toBe("ELM327 v1.5");
    expect(t.sent).toEqual(["ATZ", "ATE0", "ATL0", "ATS0", "ATSP0"]);
  });
  test("التهيئة تفشل إن لم يرد القارئ بـ OK", async () => {
    const { e } = await elm({ ATZ: "ELM327 v1.5\r\r>", ATE0: "?\r\r>" });
    await expect(e.init()).rejects.toThrow();
  });
  test("readSupported يتابع المجموعات ما دام بت المتابعة مرفوعاً", async () => {
    const { t, e } = await elm({ "0100": "410008180001\r>", "0120": "412000020001\r>", "0140": "414040000024\r>" });
    expect(await e.readSupported()).toEqual(["0105", "010C", "010D", "012F", "0142", "015B", "015E"]);
    expect(t.sent).toEqual(["0100", "0120", "0140"]);
  });
  test("readSupported يتوقف دون بت المتابعة", async () => {
    const { t, e } = await elm({ "0100": "410008180000\r>" });
    expect(await e.readSupported()).toEqual(["0105", "010C", "010D"]);
    expect(t.sent).toEqual(["0100"]);
  });
  test("readSupported يفشل إن لم ترد السيارة على 0100", async () => {
    await expect((await elm({})).e.readSupported()).rejects.toThrow();
  });
  test("readPid يعيد القيمة، أو null عند NO DATA أو رد لا يخص الأمر", async () => {
    const { e } = await elm({ "010C": "410C1AF8\r>", "0105": "410D3C\r>" });
    expect(await e.readPid("010C")).toBe(1726);
    expect(await e.readPid("015B")).toBeNull();
    expect(await e.readPid("0105")).toBeNull();
  });
  test("readDtcs: عدم الرد ليس «لا أكواد»", async () => {
    const { e } = await elm({ "03": "4300\r>", "07": "47010300\r>", "0A": "7F0A11\r>" });
    expect(await e.readDtcs("03")).toEqual([]);
    expect(await e.readDtcs("07")).toEqual(["P0300"]);
    expect(await e.readDtcs("0A")).toBeNull();
  });
  test("readMil يفصل بت اللمبة عن عدد الأكواد", async () => {
    expect(await (await elm({ "0101": "410183076500\r>" })).e.readMil()).toEqual({ on: true, count: 3 });
    expect(await (await elm({})).e.readMil()).toBeNull();
  });
  test("readSupported يصل إلى عداد المسافة A6", async () => {
    const { e } = await elm({
      "0100": "410000000001\r>", "0120": "412000000001\r>", "0140": "414000000001\r>",
      "0160": "416000000001\r>", "0180": "418000000001\r>", "01A0": "41A004000000\r>",
    });
    expect(await e.readSupported()).toEqual(["01A6"]);
  });
  test("readVin من رد متعدد الأسطر", async () => {
    const { e } = await elm({ "0902": "014\r0:4902014C5445\r1:53543030303030\r2:30303030303030\r>" });
    expect(await e.readVin()).toBe("LTEST000000000000");
  });
  test("readVin يعيد null إن لم يكن مدعوماً", async () => {
    expect(await (await elm({})).e.readVin()).toBeNull();
  });
});

test("أول سؤال للسيارة يأخذ مهلة أطول لأن القارئ يبحث عن البروتوكول", async () => {
  const timeouts: Record<string, number | undefined> = {};
  const transport = {
    connected: true,
    connect: async () => {},
    disconnect: async () => {},
    onLost: () => () => {},
    send: async (command: string, timeoutMs?: number) => {
      timeouts[command] = timeoutMs;
      return "410008180000\r>";
    },
  };
  await new Elm327(transport).readSupported();
  expect(timeouts["0100"]).toBeGreaterThanOrEqual(15000);
});
