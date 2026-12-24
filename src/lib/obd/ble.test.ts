import { describe, expect, test } from "vitest";
import { BleTransport, bluetoothSupport, normalizeServiceId } from "./ble";
import { Elm327 } from "./elm327";

const long = (id: string) => `0000${id}-0000-1000-8000-00805f9b34fb`;

type Props = Partial<Record<"notify" | "indicate" | "write" | "writeWithoutResponse", boolean>>;

class FakeCharacteristic extends EventTarget {
  value?: DataView;
  notifying = false;
  writes: string[] = [];
  onWrite: (text: string) => void = () => {};
  constructor(readonly uuid: string, readonly properties: Props) {
    super();
  }
  async startNotifications() {
    this.notifying = true;
    return this;
  }
  private async take(data: BufferSource) {
    const text = new TextDecoder().decode(data);
    this.writes.push(text);
    this.onWrite(text);
  }
  writeValueWithResponse = (d: BufferSource) => this.take(d);
  writeValueWithoutResponse = (d: BufferSource) => this.take(d);
  emit(text: string) {
    this.value = new DataView(new TextEncoder().encode(text).buffer);
    this.dispatchEvent(new Event("characteristicvaluechanged"));
  }
}

/** قارئ وهمي على مستوى GATT: يرد على الأوامر مجزأةً كما يفعل القارئ الحقيقي. */
function fakeReader(serviceId: string, chars: FakeCharacteristic[], replies: Record<string, string> = {}) {
  const device = Object.assign(new EventTarget(), { name: "OBDII" }) as EventTarget & { name: string; gatt: unknown };
  const log = { requests: 0, connects: 0, options: null as RequestDeviceOptions | null };
  const notify = chars.find((c) => c.properties.notify || c.properties.indicate);
  let pending = "";
  for (const c of chars) {
    c.onWrite = (text) => {
      pending += text;
      if (!pending.endsWith("\r")) return;
      const reply = replies[pending.slice(0, -1)];
      pending = "";
      if (reply) for (const part of reply.match(/[^]{1,7}/g)!) setTimeout(() => notify!.emit(part), 0);
    };
  }
  const gatt = {
    connected: false,
    async connect() {
      log.connects++;
      gatt.connected = true;
      return gatt;
    },
    disconnect() {
      if (!gatt.connected) return;
      gatt.connected = false;
      device.dispatchEvent(new Event("gattserverdisconnected"));
    },
    async getPrimaryServices() {
      return [{ uuid: serviceId, getCharacteristics: async () => chars }];
    },
  };
  device.gatt = gatt;
  const bluetooth = {
    async requestDevice(options: RequestDeviceOptions) {
      log.requests++;
      log.options = options;
      return device;
    },
  } as unknown as Bluetooth;
  return { bluetooth, gatt, log };
}

const uart = () => new FakeCharacteristic(long("ffe1"), { notify: true, writeWithoutResponse: true });

describe("normalizeServiceId", () => {
  test.each([
    ["FFF0", long("fff0")],
    ["0xFFE0", long("ffe0")],
    [" E7810A71-73AE-499D-8C15-FAA9AEF0C3F2 ", "e7810a71-73ae-499d-8c15-faa9aef0c3f2"],
    ["xyz", null],
    ["", null],
  ])("%j", (input, out) => expect(normalizeServiceId(input)).toBe(out));
});

test("bluetoothSupport يميّز غياب HTTPS عن متصفح غير داعم", () => {
  expect(bluetoothSupport({ bluetooth: {} }, true)).toBe("ok");
  expect(bluetoothSupport({}, true)).toBe("unsupported");
  expect(bluetoothSupport({}, false)).toBe("insecure");
});

describe("BleTransport", () => {
  test("يجمع الرد المجزأ حتى الرمز >", async () => {
    const c = uart();
    const { bluetooth } = fakeReader(long("ffe0"), [c], { "010C": "410C1AF8\r\r>" });
    const t = new BleTransport({ bluetooth });
    await t.connect();
    expect(await t.send("010C")).toBe("410C1AF8\r\r");
    expect(c.writes).toEqual(["010C\r"]);
  });

  test("يستقبل من خاصية ويكتب في الأخرى (FFF1 وFFF2)", async () => {
    const rx = new FakeCharacteristic(long("fff1"), { notify: true, write: true });
    const tx = new FakeCharacteristic(long("fff2"), { write: true });
    const { bluetooth } = fakeReader(long("fff0"), [rx, tx], { "03": "4300\r>" });
    const t = new BleTransport({ bluetooth });
    await t.connect();
    expect(await t.send("03")).toBe("4300\r");
    expect(tx.writes).toEqual(["03\r"]);
    expect(rx.writes).toEqual([]);
  });

  test("بقايا رد قديم لا تختلط بالرد الجديد", async () => {
    const c = uart();
    const { bluetooth } = fakeReader(long("ffe0"), [c], { "03": "4300\r>" });
    const t = new BleTransport({ bluetooth });
    await t.connect();
    c.emit("4101OLD\r>");
    expect(await t.send("03")).toBe("4300\r");
  });

  test("يطلب إذن الخدمات الشائعة والخدمة المدخلة يدوياً", async () => {
    const { bluetooth, log } = fakeReader(long("abcd"), [uart()]);
    await new BleTransport({ bluetooth, serviceId: long("abcd") }).connect();
    const services = log.options!.optionalServices;
    for (const id of [long("fff0"), long("ffe0"), long("18f0"), long("abcd")]) expect(services).toContain(id);
  });

  test("خدمة دون خاصيتي قراءة وكتابة تعطي خطأ يرشد المستخدم", async () => {
    const { bluetooth } = fakeReader(long("fff0"), [new FakeCharacteristic(long("fff1"), { notify: true })]);
    await expect(new BleTransport({ bluetooth }).connect()).rejects.toThrow(/nRF Connect/);
  });

  test("الانقطاع يُبلَّغ، وإعادة الاتصال لا تطلب اختيار القارئ مجدداً", async () => {
    const { bluetooth, gatt, log } = fakeReader(long("ffe0"), [uart()], { "03": "4300\r>" });
    const t = new BleTransport({ bluetooth });
    let lost = 0;
    t.onLost(() => lost++);
    await t.connect();
    const pending = t.send("07").catch((e) => e.code);
    await Promise.resolve();
    gatt.disconnect();
    expect(await pending).toBe("disconnected");
    expect(lost).toBe(1);
    await t.connect();
    expect(await t.send("03")).toBe("4300\r");
    expect(log).toMatchObject({ requests: 1, connects: 2 });
  });

  test("الفصل يغلق GATT", async () => {
    const { bluetooth, gatt } = fakeReader(long("ffe0"), [uart()]);
    const t = new BleTransport({ bluetooth });
    await t.connect();
    await t.disconnect();
    expect(gatt.connected).toBe(false);
  });

  test("إلغاء نافذة الاختيار رسالة مفهومة", async () => {
    const bluetooth = {
      requestDevice: async () => { throw new DOMException("User cancelled", "NotFoundError"); },
    } as unknown as Bluetooth;
    await expect(new BleTransport({ bluetooth }).connect()).rejects.toThrow("لم تختر قارئاً");
  });

  test("قارئ لا يستجيب للاتصال لا يعلّق التطبيق", async () => {
    const { bluetooth, gatt } = fakeReader(long("ffe0"), [uart()]);
    gatt.connect = () => new Promise(() => {});
    await expect(new BleTransport({ bluetooth, connectTimeoutMs: 10 }).connect()).rejects.toThrow(/تعذّر الاتصال/);
  });

  test("بلا دعم في المتصفح يفشل برسالة واضحة", async () => {
    await expect(new BleTransport({ bluetooth: undefined }).connect()).rejects.toThrow(/Chrome/);
  });

  test("تسلسل كامل: تهيئة ثم أكواد متعددة الأسطر", async () => {
    const { bluetooth } = fakeReader(long("ffe0"), [uart()], {
      ATZ: "ATZ\r\r\rELM327 v2.1\r\r>", ATE0: "ATE0\rOK\r\r>", ATL0: "OK\r\r>", ATS0: "OK\r\r>", ATSP0: "OK\r\r>",
      "0100": "SEARCHING...\r410008180000\r\r>",
      "03": "008\r0:430301710420\r1:1A3C0000000000\r\r>",
    });
    const t = new BleTransport({ bluetooth });
    await t.connect();
    const elm = new Elm327(t);
    expect(await elm.init()).toBe("ELM327 v2.1");
    expect(await elm.readSupported()).toEqual(["0105", "010C", "010D"]);
    expect(await elm.readDtcs("03")).toEqual(["P0171", "P0420", "P1A3C"]);
  });
});

describe("وصف القارئ لسجل الاتصال", () => {
  test("يذكر اسم الجهاز والخدمة", async () => {
    const t = new BleTransport({ bluetooth: fakeReader(long("ffe0"), [uart()]).bluetooth });
    await t.connect();
    expect(t.describe()).toContain("OBDII");
    expect(t.describe()).toContain("ffe0");
  });
  test("وإن لم تكن فيه خدمة معروفة يذكر ما وُجد", async () => {
    const t = new BleTransport({ bluetooth: fakeReader(long("abcd"), [uart()]).bluetooth });
    await expect(t.connect()).rejects.toThrow();
    expect(t.describe()).toContain("abcd");
  });
});
