import { ConnectError, type BluetoothSupport } from "./ble";
import { Elm327 } from "./elm327";
import type { Transport } from "./transport";

export type CheckId = "browser" | "bluetooth" | "reader" | "service" | "adapter" | "car" | "data";

export interface CheckStep {
  id: CheckId;
  title: string;
  status: "pass" | "fail" | "skipped";
  detail?: string;
  fix?: string;
}

export interface LogEntry {
  command: string;
  reply: string;
  ms: number;
}

export interface CheckResult {
  steps: CheckStep[];
  /** المحادثة الخام مع القارئ، دون رقم الهيكل */
  log: LogEntry[];
}

const STEPS: [CheckId, title: string, fix: string][] = [
  ["browser", "المتصفح يدعم البلوتوث", "افتح التطبيق في Chrome على أندرويد أو الحاسوب، ومن رابط HTTPS أو localhost. على iPhone لا يدعم Safari البلوتوث، فجرّب متصفح Bluefy."],
  ["bluetooth", "البلوتوث مفعّل", "فعّل البلوتوث في الجهاز. على أندرويد فعّل الموقع أيضاً واسمح لـ Chrome بالأجهزة القريبة."],
  ["reader", "الاتصال بالقارئ", "تأكد أن القارئ من نوع BLE، فغيره لا يظهر في القائمة. ثم تأكد أنه موصول ولمبته مضاءة، ولا تقرنه من إعدادات الهاتف، وأغلق أي تطبيق آخر يستخدمه."],
  ["service", "قناة البيانات في القارئ", "تأكد أن الجهاز المختار هو قارئ OBD يدعم BLE. إن كان كذلك فأدخل معرّف خدمته من nRF Connect في شاشة الاتصال."],
  ["adapter", "القارئ يستجيب للأوامر", "افصل القارئ من السيارة عشر ثوانٍ ثم أعد تركيبه. إن تكرر ذلك فقد يكون نسخة مقلّدة لا تنفذ الأوامر."],
  ["car", "السيارة ترد", "ضع السيارة في وضع التشغيل الكامل READY، وثبّت القارئ في المنفذ جيداً، ثم أعد المحاولة."],
  ["data", "وصول قراءة فعلية", "السيارة ترد لكن دون قراءات. أبقها في وضع التشغيل وأعد المحاولة."],
];

export const fixFor = (id: CheckId) => STEPS.find(([step]) => step === id)![2];

interface Environment {
  support: BluetoothSupport;
  /** null إن تعذّر على المتصفح معرفة حالة البلوتوث */
  available: boolean | null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "خطأ غير متوقع");

/** يفحص سلسلة الاتصال خطوة خطوة، ويتوقف عند أول حلقة مقطوعة. */
export async function checkConnection({ support, available }: Environment, transport: Transport): Promise<CheckResult> {
  const log: LogEntry[] = [];
  const recorded: Transport = {
    get connected() {
      return transport.connected;
    },
    connect: () => transport.connect(),
    disconnect: () => transport.disconnect(),
    onLost: (listener) => transport.onLost(listener),
    async send(command, timeoutMs) {
      const start = Date.now();
      const add = (reply: string) => log.push({ command, reply, ms: Date.now() - start });
      try {
        const reply = await transport.send(command, timeoutMs);
        add(reply);
        return reply;
      } catch (e) {
        add(message(e));
        throw e;
      }
    },
  };

  let failure: { id: CheckId; detail?: string } | null = null;
  const details: Partial<Record<CheckId, string>> = {};
  let current: CheckId = "browser";
  try {
    if (support !== "ok") throw new Error(support === "insecure" ? "الصفحة ليست على HTTPS" : "متصفح غير داعم");
    current = "bluetooth";
    if (available === false) throw new Error("البلوتوث مطفأ أو غير موجود");
    current = "reader";
    try {
      await recorded.connect();
    } catch (e) {
      if (e instanceof ConnectError && e.stage === "service") current = "service";
      throw e;
    }
    current = "adapter";
    const elm = new Elm327(recorded);
    details.adapter = await elm.init();
    current = "car";
    const supported = await elm.readSupported();
    details.car = `القراءات المدعومة: ${supported.length}`;
    current = "data";
    let received = false;
    for (const pid of supported) {
      received = (await elm.readPid(pid)) !== null;
      if (received) break;
    }
    if (!received) throw new Error("لم تصل أي قراءة");
  } catch (e) {
    failure = { id: current, detail: message(e) };
  } finally {
    await recorded.disconnect().catch(() => {});
  }

  const failedAt = failure ? STEPS.findIndex(([id]) => id === failure.id) : STEPS.length;
  const steps = STEPS.map(([id, title, fix], i): CheckStep => {
    if (i < failedAt) return { id, title, status: "pass", detail: details[id] };
    if (i > failedAt) return { id, title, status: "skipped" };
    return { id, title, status: "fail", detail: failure?.detail, fix };
  });
  return { steps, log };
}
