import { PID_COMMANDS, SUPPORT_COMMANDS } from "./pids";

export const INIT_COMMANDS = ["ATZ", "ATE0", "ATL0", "ATS0", "ATSP0"] as const;

/** القراءة والتهيئة فقط. أي أمر خارجها، ومنها 04 لمسح الأكواد، يُرفض. */
const ALLOWED: ReadonlySet<string> = new Set([
  ...INIT_COMMANDS,
  ...SUPPORT_COMMANDS,
  ...PID_COMMANDS,
  "0101",
  "03",
  "07",
  "0A",
  "0902",
]);

export const isAllowedCommand = (command: string) => ALLOWED.has(command);

export type TransportErrorCode = "blocked" | "disconnected" | "timeout";

const MESSAGES: Record<TransportErrorCode, string> = {
  blocked: "أمر غير مسموح",
  disconnected: "انقطع الاتصال بالقارئ",
  timeout: "لم يرد القارئ ضمن المهلة",
};

export class TransportError extends Error {
  constructor(readonly code: TransportErrorCode) {
    super(MESSAGES[code]);
    this.name = "TransportError";
  }
}

export interface Transport {
  readonly connected: boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  /** يرسل أمراً ويعيد الرد الخام حتى الرمز >. */
  send(command: string, timeoutMs?: number): Promise<string>;
  /** وصف القارئ كما يظهر في سجل الاتصال. */
  describe?(): string;
  /** يُستدعى عند انقطاع غير مقصود. يعيد دالة لإلغاء الاشتراك. */
  onLost(listener: () => void): () => void;
}

/**
 * القواعد المشتركة لكل ناقل: قائمة الأوامر المسموحة، أمر واحد في كل مرة،
 * ومهلة لكل أمر. التنفيذ الفعلي (محاكٍ أو BLE) يوفّر open وclose وexchange فقط.
 */
export abstract class BaseTransport implements Transport {
  private isConnected = false;
  private queue: Promise<unknown> = Promise.resolve();
  private rejectPending: ((error: TransportError) => void) | null = null;
  private listeners = new Set<() => void>();

  protected abstract open(): Promise<void>;
  protected abstract close(): Promise<void>;
  protected abstract exchange(command: string): Promise<string>;

  get connected() {
    return this.isConnected;
  }

  async connect() {
    await this.open();
    this.isConnected = true;
  }

  async disconnect() {
    this.drop("disconnected");
    await this.close();
  }

  onLost(listener: () => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  send(command: string, timeoutMs = 5000): Promise<string> {
    if (!isAllowedCommand(command)) return Promise.reject(new TransportError("blocked"));
    const result = this.queue.then(() => this.run(command, timeoutMs));
    this.queue = result.catch(() => {});
    return result;
  }

  /** يستدعيه التنفيذ عندما ينقطع الاتصال من طرف القارئ. */
  protected linkLost(code: TransportErrorCode = "disconnected") {
    if (!this.isConnected) return;
    this.drop(code);
    this.listeners.forEach((listener) => listener());
  }

  private drop(code: TransportErrorCode) {
    this.isConnected = false;
    this.rejectPending?.(new TransportError(code));
  }

  private run(command: string, timeoutMs: number): Promise<string> {
    if (!this.isConnected) return Promise.reject(new TransportError("disconnected"));
    return new Promise<string>((resolve, reject) => {
      // بعد انتهاء المهلة قد يصل الرد متأخراً ويُنسب لأمر آخر، لذا نغلق الاتصال.
      const timer = setTimeout(() => {
        this.linkLost("timeout");
        void this.close().catch(() => {});
      }, timeoutMs);
      this.rejectPending = reject;
      this.exchange(command).then(resolve, reject).finally(() => clearTimeout(timer));
    }).finally(() => {
      this.rejectPending = null;
    });
  }
}
