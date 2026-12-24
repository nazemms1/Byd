import type { Faults, Readings, Session } from "../db/sessions";
import { ConnectError } from "../obd/ble";
import type { CheckId } from "../obd/connection-check";
import { Elm327 } from "../obd/elm327";
import { addInterval, EMPTY_TRIP, type FuelSample, type Trip } from "../obd/fuel";
import { PIDS, type PidCommand } from "../obd/pids";
import type { DtcMode } from "../obd/dtc";
import { recorded, type SessionLog } from "../obd/session-log";
import type { Transport } from "../obd/transport";

export interface DiagState {
  status: "idle" | "connecting" | "connected" | "lost" | "error";
  error: string | null;
  /** الحلقة التي توقف عندها آخر اتصال فاشل */
  errorStage: CheckId | null;
  sessionId: string | null;
  source: string;
  simulated: boolean;
  adapter: string;
  supported: PidCommand[];
  readings: Readings;
  /** آخر القراءات بالترتيب، لرسم المنحنيات */
  recent: Readings[];
  trip: Trip;
  faults: Faults | null;
  faultsBusy: boolean;
  faultsError: string | null;
  saveFailed: boolean;
}

export const IDLE_STATE: DiagState = {
  status: "idle",
  error: null,
  errorStage: null,
  sessionId: null,
  source: "",
  simulated: false,
  adapter: "",
  supported: [],
  readings: {},
  recent: [],
  trip: EMPTY_TRIP,
  faults: null,
  faultsBusy: false,
  faultsError: null,
  saveFailed: false,
};

interface Options {
  save: (session: Session) => Promise<void>;
  now: () => number;
  newId: () => string;
  /** السيارة المختارة وقت بدء الجلسة */
  carId?: () => string;
  log?: SessionLog;
  /** الفاصل بين القراءات، أو null لإيقاف القراءة التلقائية */
  pollMs: number | null;
}

const SAVE_EVERY = 5;
const RECENT_LIMIT = 60;
/** تُسأل السيارة عن القراءات البطيئة مرة كل هذا العدد من الدورات. */
const SLOW_EVERY = 10;
const messageOf = (e: unknown) => (e instanceof Error ? e.message : "خطأ غير متوقع");

/** ينسّق الاتصال والقراءة الدورية والحفظ، دون اعتماد على React. */
export class DiagController {
  private state = IDLE_STATE;
  private listeners = new Set<() => void>();
  private transport: Transport | null = null;
  private elm: Elm327 | null = null;
  private session: Session | null = null;
  private lastSample: FuelSample | null = null;
  private polls = 0;
  private slow: Readings = {};
  private stopListening = () => {};
  /** يتغير مع كل اتصال أو فصل، فتتجاهل العمليات القديمة نتائجها. */
  private generation = 0;

  constructor(private readonly options: Options) {}

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  async connect(transport: Transport, source: { label: string; simulated: boolean }) {
    const closing = this.disconnect();
    const { generation } = this;
    await closing;
    if (generation !== this.generation) return; // فصلٌ أو اتصالٌ أحدث سبقنا
    const { log } = this.options;
    // المحاكي لا يُسجَّل، كي لا يمحو سجل آخر محاولة حقيقية
    if (log && !source.simulated) log.start(source.label);
    this.transport = log && !source.simulated ? recorded(transport, log) : transport;
    this.state = { ...IDLE_STATE, source: source.label, simulated: source.simulated };
    await this.link();
  }

  /** يعيد الاتصال بالقارئ نفسه ويكمل الجلسة الجارية. */
  async reconnect() {
    if (this.transport && (this.state.status === "lost" || this.state.status === "error")) await this.link();
  }

  async disconnect() {
    this.generation++;
    this.stopListening();
    const { transport, session } = this;
    this.transport = this.elm = this.session = this.lastSample = null;
    if (session) {
      session.endedAt = this.options.now();
      await this.save(session);
    }
    await transport?.disconnect().catch(() => {});
    if (transport) this.set(IDLE_STATE);
  }

  /** قراءة واحدة لكل ما تدعمه السيارة. */
  async poll() {
    const { elm, session, generation } = this;
    if (!elm || !session || this.state.status !== "connected") return;
    const readings: Readings = {};
    try {
      const refreshSlow = this.polls++ % SLOW_EVERY === 0;
      if (refreshSlow) this.slow = {};
      for (const pid of session.supported) {
        if (PIDS[pid].slow && !refreshSlow) continue;
        const value = await elm.readPid(pid);
        if (value !== null) (PIDS[pid].slow ? this.slow : readings)[pid] = value;
      }
      Object.assign(readings, this.slow);
    } catch {
      return; // onLost يعالج الانقطاع
    }
    if (generation !== this.generation) return;

    const t = this.options.now();
    const sample: FuelSample = { t, speed: readings["010D"] ?? null, rate: readings["015E"] ?? null };
    if (this.lastSample) session.trip = addInterval(session.trip, this.lastSample, sample);
    this.lastSample = sample;
    session.samples.push({ t, values: readings });
    this.set({ readings, recent: [...this.state.recent, readings].slice(-RECENT_LIMIT), trip: session.trip });
    if (session.samples.length % SAVE_EVERY === 1) await this.save(session);
  }

  async readFaults() {
    const { elm, session, generation } = this;
    if (!elm || !session || this.state.status !== "connected" || this.state.faultsBusy) return;
    this.set({ faultsBusy: true, faultsError: null });
    try {
      const read = (mode: DtcMode) => elm.readDtcs(mode);
      const mil = (await elm.readMil())?.on ?? null;
      const [stored, pending, permanent] = [await read("03"), await read("07"), await read("0A")];
      if (generation !== this.generation) return;
      session.faults = { readAt: this.options.now(), mil, stored, pending, permanent };
      this.set({ faults: session.faults, faultsBusy: false });
      await this.save(session);
    } catch (e) {
      if (generation === this.generation) this.set({ faultsBusy: false, faultsError: messageOf(e) });
    }
  }

  private async link() {
    const transport = this.transport!;
    const generation = ++this.generation;
    const isCurrent = () => generation === this.generation;
    this.stopListening();
    this.stopListening = transport.onLost(() => this.handleLost());
    this.set({ status: "connecting", error: null, errorStage: null });
    let stage: CheckId = "reader";
    try {
      await transport.connect();
      if (!isCurrent()) return void (await transport.disconnect());
      const elm = new Elm327(transport);
      stage = "adapter";
      const adapter = await elm.init();
      stage = "car";
      const supported = await elm.readSupported();
      const vin = await elm.readVin();
      if (!isCurrent()) return;
      this.elm = elm;
      this.polls = 0;
      this.session ??= {
        id: this.options.newId(),
        startedAt: this.options.now(),
        endedAt: null,
        source: this.state.source,
        simulated: this.state.simulated,
        adapter,
        vin,
        supported,
        samples: [],
        faults: null,
        trip: EMPTY_TRIP,
        carId: this.options.carId?.(),
      };
      this.set({ status: "connected", sessionId: this.session.id, adapter, supported: this.session.supported });
      await this.save(this.session);
      void this.pollLoop(generation);
    } catch (e) {
      if (!isCurrent()) return;
      if (e instanceof ConnectError && e.stage === "service") stage = "service";
      if (!this.state.simulated) this.options.log?.add("خطأ", messageOf(e));
      this.stopListening();
      await transport.disconnect().catch(() => {});
      if (isCurrent()) this.set({ status: "error", error: messageOf(e), errorStage: stage });
    }
  }

  private async pollLoop(generation: number) {
    const { pollMs } = this.options;
    if (pollMs === null) return;
    while (generation === this.generation && this.state.status === "connected") {
      await this.poll();
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
  }

  private handleLost() {
    // أثناء الاتصال الأولي يتولى link عرض الخطأ
    if (this.state.status !== "connected") return;
    this.generation++;
    this.elm = this.lastSample = null;
    // القيم القديمة تُمسح كي لا تبدو حية
    this.set({ status: "lost", readings: {}, recent: [], faultsBusy: false });
    if (this.session) void this.save(this.session);
  }

  private async save(session: Session) {
    try {
      await this.options.save(session);
      if (this.state.saveFailed) this.set({ saveFailed: false });
    } catch {
      this.set({ saveFailed: true });
    }
  }

  private set(patch: Partial<DiagState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
}
