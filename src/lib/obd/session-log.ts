import type { Transport } from "./transport";

const KEY = "byd-reader-log";
/** نحتفظ ببداية المحادثة (التهيئة) وبآخرها (حيث يقع العطل عادة) */
const HEAD = 80;
const TAIL = 400;

/** بيانات ست عشرية يمكن أن تكون رقم الهيكل */
const HEX_DATA = /[0-9A-F]{4}/i;
/** سطر يبدأ برأس رد رقم الهيكل، ولو وصل متأخراً بعد أمر آخر */
const VIN_LINE = /(^|[\r\n])([0-9A-F]:)?4902/i;

export function safeReply(command: string, reply: string): string {
  const compact = reply.replace(/ /g, "");
  if (!(command === "0902" ? HEX_DATA : VIN_LINE).test(compact)) return reply;
  return `[رقم الهيكل مخفي، عدد الأسطر: ${reply.split(/[\r\n]+/).filter((l) => l.trim() && l.trim() !== ">").length}]`;
}

interface Entry {
  at: number;
  command: string;
  reply: string;
  ms: number;
}

interface Options {
  now: () => number;
  storage: () => Pick<Storage, "getItem" | "setItem">;
  /** سطر يعرّف الجهاز، كالمتصفح ونظامه */
  about?: () => string;
}

const line = (e: Entry) => `+${(e.at / 1000).toFixed(1)}s ${e.command} [${e.ms}ms] ${JSON.stringify(e.reply)}`;

/** محادثة آخر اتصال بقارئ حقيقي، دون رقم الهيكل. تبقى على الجهاز حتى تُشارَك. */
export class SessionLog {
  private header: string[] = [];
  private startedAt = 0;
  private head: Entry[] = [];
  private tail: Entry[] = [];
  private dropped = 0;
  private saved: string | null | undefined;
  private listeners = new Set<() => void>();

  constructor(private readonly options: Options) {}

  get available() {
    return this.head.length > 0 || this.stored() !== null;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  start(source: string) {
    this.startedAt = this.options.now();
    this.header = ["سجل اتصال BYD Seal 05", `البداية: ${new Date(this.startedAt).toISOString()}`, `المصدر: ${source}`];
    const about = this.options.about?.();
    if (about) this.header.push(about);
    this.head = [];
    this.tail = [];
    this.dropped = 0;
  }

  add(command: string, reply: string, ms = 0) {
    const had = this.available;
    const entry = { at: this.options.now() - this.startedAt, command, reply: safeReply(command, reply), ms };
    if (this.head.length < HEAD) this.head.push(entry);
    else if (this.tail.push(entry) > TAIL) {
      this.tail.shift();
      this.dropped++;
    }
    if (!had) this.listeners.forEach((listener) => listener());
  }

  text(): string | null {
    if (!this.head.length) return this.stored();
    const gap = this.dropped ? [`… حُذف من الوسط: ${this.dropped} …`] : [];
    return [...this.header, "", ...this.head.map(line), ...gap, ...this.tail.map(line)].join("\n");
  }

  clear() {
    this.head = [];
    this.tail = [];
    this.dropped = 0;
    this.saved = null;
    try {
      this.options.storage().setItem(KEY, "");
    } catch {
      // لا شيء محفوظ أصلاً
    }
    this.listeners.forEach((listener) => listener());
  }

  /** يحفظ ما سُجّل، كي لا يضيع إن أغلق الهاتف التطبيق. */
  flush() {
    if (!this.head.length) return;
    this.saved = this.text();
    try {
      this.options.storage().setItem(KEY, this.saved!);
    } catch {
      // يبقى في الذاكرة حتى إغلاق الصفحة
    }
  }

  private stored() {
    if (this.saved === undefined) {
      try {
        this.saved = this.options.storage().getItem(KEY) || null;
      } catch {
        this.saved = null;
      }
    }
    return this.saved;
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : "خطأ غير متوقع");

/** يلف أي ناقل ويسجل كل ما يمر فيه. */
export function recorded(transport: Transport, log: SessionLog): Transport {
  const describe = () => {
    const about = transport.describe?.();
    if (about) log.add("القارئ", about);
  };
  transport.onLost(() => {
    log.add("انقطاع", "انقطع الاتصال من طرف القارئ");
    log.flush();
  });
  return {
    get connected() {
      return transport.connected;
    },
    async connect() {
      const started = Date.now();
      try {
        await transport.connect();
        log.add("اتصال", "تم", Date.now() - started);
        describe();
      } catch (e) {
        log.add("اتصال", `فشل: ${message(e)}`, Date.now() - started);
        describe();
        log.flush();
        throw e;
      }
    },
    async disconnect() {
      await transport.disconnect();
      log.add("فصل", "تم");
      log.flush();
    },
    onLost: (listener) => transport.onLost(listener),
    async send(command, timeoutMs) {
      const started = Date.now();
      try {
        const reply = await transport.send(command, timeoutMs);
        log.add(command, reply, Date.now() - started);
        return reply;
      } catch (e) {
        log.add(command, `! ${message(e)}`, Date.now() - started);
        log.flush();
        throw e;
      }
    },
  };
}
