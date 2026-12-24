import { describe, expect, test } from "vitest";
import type { Session } from "../db/sessions";
import { ConnectError } from "../obd/ble";
import { economy } from "../obd/fuel";
import { MockTransport, type ScenarioId } from "../obd/mock";
import { PID_COMMANDS } from "../obd/pids";
import { SessionLog } from "../obd/session-log";
import { DiagController } from "./controller";

function setup(id: ScenarioId) {
  let clock = 1_000_000;
  let ids = 0;
  const saved: Session[] = [];
  const controller = new DiagController({
    save: async (s) => void saved.push(structuredClone(s)),
    now: () => clock,
    newId: () => `id${++ids}`,
    pollMs: null, // الاختبار يستدعي poll بنفسه
  });
  const transport = new MockTransport(id, { latencyMs: 0 });
  const connect = () => controller.connect(transport, { label: id, simulated: true });
  return { controller, connect, saved, transport, tick: (ms: number) => (clock += ms) };
}

describe("DiagController", () => {
  test("اتصال ثم قراءة وحفظ", async () => {
    const { controller, connect, saved } = setup("healthy");
    await connect();
    expect(controller.getState()).toMatchObject({ status: "connected", adapter: "ELM327 v1.5" });
    await controller.poll();
    expect(Object.keys(controller.getState().readings)).toHaveLength(PID_COMMANDS.length);
    await controller.disconnect();
    expect(controller.getState().status).toBe("idle");
    expect(saved.at(-1)).toMatchObject({ id: "id1", simulated: true, endedAt: 1_000_000 });
    expect(saved.at(-1)!.samples).toHaveLength(1);
  });

  test("القراءة التي ترد NO DATA لا تظهر", async () => {
    const { controller, connect } = setup("nodata");
    await connect();
    await controller.poll();
    const { readings } = controller.getState();
    expect(readings["010D"]).toBeDefined();
    expect("015B" in readings).toBe(false);
  });

  test("يعلن معرّف الجلسة الجارية ثم يمسحه عند إنهائها", async () => {
    const { controller, connect } = setup("healthy");
    await connect();
    expect(controller.getState().sessionId).toBe("id1");
    await controller.disconnect();
    expect(controller.getState().sessionId).toBeNull();
  });

  test("يحتفظ بآخر 60 قراءة للرسم ويمسحها عند الانقطاع", async () => {
    const { controller, connect, tick } = setup("healthy");
    await connect();
    for (let i = 0; i < 65; i++) {
      await controller.poll();
      tick(1000);
    }
    const { recent, readings } = controller.getState();
    expect(recent).toHaveLength(60);
    expect(recent.at(-1)).toEqual(readings);

    const cut = setup("disconnect");
    await cut.connect();
    while (cut.controller.getState().status === "connected") await cut.controller.poll();
    expect(cut.controller.getState().recent).toEqual([]);
  });

  test("القراءات البطيئة تُسأل كل عشر دورات وتبقى قيمتها بينها", async () => {
    const { controller, connect, transport } = setup("healthy");
    await connect();
    const sent: string[] = [];
    const send = transport.send.bind(transport);
    transport.send = (command, ms) => (sent.push(command), send(command, ms));
    for (let i = 0; i < 11; i++) await controller.poll();
    expect(sent.filter((x) => x === "01A6")).toHaveLength(2);
    expect(sent.filter((x) => x === "010D")).toHaveLength(11);
    expect(controller.getState().readings["01A6"]).toBeGreaterThan(0);
  });

  test("قراءة الأعطال تدخل السجل", async () => {
    const { controller, connect, saved } = setup("faults");
    await connect();
    await controller.readFaults();
    const expected = { mil: true, stored: ["P0171", "P0420", "P1A3C"], pending: ["P0300"], permanent: [] };
    expect(controller.getState().faults).toMatchObject(expected);
    expect(saved.at(-1)!.faults).toMatchObject(expected);
  });

  test("الانقطاع يظهر ويمسح القراءات القديمة، وإعادة الاتصال تكمل الجلسة نفسها", async () => {
    const { controller, connect, saved, tick } = setup("disconnect");
    await connect();
    for (let i = 0; i < 50 && controller.getState().status === "connected"; i++) {
      await controller.poll();
      tick(1000);
    }
    expect(controller.getState()).toMatchObject({ status: "lost", readings: {} });
    const before = saved.at(-1)!.samples.length;
    expect(before).toBeGreaterThan(0);
    await controller.reconnect();
    await controller.poll();
    await controller.disconnect();
    expect(controller.getState().status).toBe("idle");
    expect(saved.at(-1)!.id).toBe("id1");
    expect(saved.at(-1)!.samples.length).toBe(before + 1);
  });

  test("رحلة المحاكي تطابق الحساب اليدوي: 6.67 لتر/100كم", async () => {
    const { controller, connect, tick } = setup("trip");
    await connect();
    for (let i = 0; i <= 60; i++) {
      await controller.poll();
      tick(1000);
    }
    const { trip } = controller.getState();
    expect(trip.km).toBeCloseTo(1, 6); // دقيقة على 60 كم/س
    expect(trip.litres).toBeCloseTo(4 / 60, 6);
    expect(economy(trip)).toBeCloseTo(6.6667, 3);
  });

  test("فشل الاتصال يظهر كخطأ", async () => {
    const { controller, transport, connect } = setup("healthy");
    transport.connect = async () => {
      throw new Error("لم يُعثر على القارئ");
    };
    await connect();
    expect(controller.getState()).toMatchObject({ status: "error", error: "لم يُعثر على القارئ" });
  });

  test("فشل الحفظ يظهر للمستخدم ولا يوقف القراءة", async () => {
    const controller = new DiagController({
      save: async () => { throw new Error("quota"); },
      now: () => 0, newId: () => "x", pollMs: null,
    });
    await controller.connect(new MockTransport("healthy", { latencyMs: 0 }), { label: "", simulated: true });
    await controller.poll();
    expect(controller.getState()).toMatchObject({ status: "connected", saveFailed: true });
  });

  test("الفصل قبل أن ينفتح الناقل لا يترك اتصالاً مفتوحاً", async () => {
    const { controller, transport, connect } = setup("healthy");
    const open = transport.connect.bind(transport);
    let release = () => {};
    transport.connect = async () => {
      await new Promise<void>((r) => (release = r));
      await open();
    };
    const connecting = connect();
    while (controller.getState().status !== "connecting") await Promise.resolve();
    await controller.disconnect();
    release();
    await connecting;
    expect(controller.getState().status).toBe("idle");
    expect(transport.connected).toBe(false);
  });

  test("الفصل أثناء الاتصال لا يعيد الحالة إلى متصل", async () => {
    const { controller, connect } = setup("healthy");
    const connecting = connect();
    await controller.disconnect();
    await connecting;
    expect(controller.getState().status).toBe("idle");
  });
});

test("الجلسة تُنسب إلى السيارة المختارة وقت الاتصال", async () => {
  const saved: Session[] = [];
  let car = "c1";
  const c = new DiagController({ save: async (s) => void saved.push(structuredClone(s)), now: () => 1, newId: () => "id", pollMs: null, carId: () => car });
  await c.connect(new MockTransport("healthy", { latencyMs: 0 }), { label: "x", simulated: true });
  car = "c2";
  await c.disconnect();
  expect(saved.at(-1)!.carId).toBe("c1");
});

describe("سجل الاتصال وموضع العطل", () => {
  const newLog = () => new SessionLog({ now: () => 0, storage: () => ({ getItem: () => null, setItem: () => {} }) });
  const withLog = (log: SessionLog) => new DiagController({ save: async () => {}, now: () => 0, newId: () => "id", pollMs: null, log });
  const real = { label: "قارئ بلوتوث", simulated: false };

  test("يسجل محادثة القارئ الحقيقي دون رقم الهيكل، ولا يسجل المحاكي", async () => {
    const log = newLog();
    const controller = withLog(log);
    await controller.connect(new MockTransport("healthy", { latencyMs: 0 }), { label: "محاكي", simulated: true });
    expect(log.text()).toBeNull();
    await controller.connect(new MockTransport("healthy", { latencyMs: 0 }), real);
    expect(log.text()).toContain("ATZ");
    expect(log.text()).toMatch(/ 0902 \[\d+ms\] "\[رقم الهيكل مخفي/);
    await controller.disconnect();
  });

  class Broken extends MockTransport {
    constructor(private readonly at: "reader" | "service" | "adapter" | "car") {
      super("healthy", { latencyMs: 0 });
    }
    protected async open() {
      if (this.at === "reader") throw new Error("لا قارئ");
      if (this.at === "service") throw new ConnectError("service", "لا خدمة");
      await super.open();
    }
    protected async exchange(command: string) {
      if (this.at === "adapter" && command === "ATZ") return "\r>";
      if (this.at === "car" && command === "0100") return "NO DATA\r>";
      return super.exchange(command);
    }
  }

  test.each(["reader", "service", "adapter", "car"] as const)("يحدد الحلقة التي توقف عندها الاتصال: %s", async (at) => {
    const log = newLog();
    const controller = withLog(log);
    await controller.connect(new Broken(at), real);
    expect(controller.getState()).toMatchObject({ status: "error", errorStage: at });
    expect(log.text()).toContain(controller.getState().error!);
  });
});
