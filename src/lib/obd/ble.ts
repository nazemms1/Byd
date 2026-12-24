import { BaseTransport, TransportError } from "./transport";

const shortId = (id: string) => `0000${id}-0000-1000-8000-00805f9b34fb`;

/** خدمات شائعة في قارئات ELM327 BLE. المتصفح يمنع أي خدمة لم تُذكر عند طلب القارئ. */
const KNOWN_SERVICES = [
  shortId("fff0"),
  shortId("ffe0"),
  shortId("18f0"),
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
];

/** أصغر حمولة يضمنها BLE لكل كتابة */
const CHUNK_SIZE = 20;

/** يقبل FFF0 أو 0xFFF0 أو المعرّف الكامل، ويعيد null لغيرها. */
export function normalizeServiceId(input: string): string | null {
  const id = input.trim().toLowerCase().replace(/^0x/, "");
  if (/^[0-9a-f]{4}$/.test(id)) return shortId(id);
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? id : null;
}

export type BluetoothSupport = "ok" | "insecure" | "unsupported";

export function bluetoothSupport(nav: { bluetooth?: unknown }, secure: boolean): BluetoothSupport {
  if (!secure) return "insecure";
  return nav.bluetooth ? "ok" : "unsupported";
}

/** خطأ اتصال يحدد الحلقة التي توقف عندها. */
export class ConnectError extends Error {
  constructor(
    readonly stage: "reader" | "service",
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ConnectError";
  }
}

interface Options {
  bluetooth: Bluetooth | undefined;
  /** معرّف كامل لخدمة غير شائعة، كما يظهر في nRF Connect */
  serviceId?: string;
  connectTimeoutMs?: number;
}

interface Channel {
  notify: BluetoothRemoteGATTCharacteristic;
  write: BluetoothRemoteGATTCharacteristic;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export class BleTransport extends BaseTransport {
  private device: BluetoothDevice | null = null;
  private channel: Channel | null = null;
  private buffer = "";
  private onReply: ((raw: string) => void) | null = null;
  private found: string[] = [];
  private used = "";
  private readonly services: string[];

  constructor(private readonly options: Options) {
    super();
    const { serviceId } = options;
    this.services = [...new Set([...(serviceId ? [serviceId] : []), ...KNOWN_SERVICES])];
  }

  describe() {
    if (!this.device) return "";
    const found = this.found.join("، ") || "لا شيء";
    return `الجهاز: ${this.device.name || "بلا اسم"} | الخدمات الظاهرة: ${found}${this.used && ` | المستعملة: ${this.used}`}`;
  }

  protected async open() {
    this.device ??= await this.pickDevice();
    const { gatt } = this.device;
    let server: BluetoothRemoteGATTServer;
    try {
      server = await withTimeout(gatt!.connect(), this.options.connectTimeoutMs ?? 15_000);
    } catch {
      gatt?.disconnect(); // يلغي محاولة ما زالت معلّقة
      throw new ConnectError("reader", "تعذّر الاتصال بالقارئ. تأكد أنه موصول بالسيارة وغير متصل بتطبيق آخر");
    }
    const channel = await this.findChannel(server);
    channel.notify.addEventListener("characteristicvaluechanged", this.handleData);
    await channel.notify.startNotifications();
    this.channel = channel;
  }

  protected async close() {
    this.channel?.notify.removeEventListener("characteristicvaluechanged", this.handleData);
    this.channel = this.onReply = null;
    this.device?.gatt?.disconnect();
  }

  protected async exchange(command: string): Promise<string> {
    const { channel } = this;
    if (!channel) throw new TransportError("disconnected");
    this.buffer = "";
    const reply = new Promise<string>((resolve) => (this.onReply = resolve));
    const bytes = new TextEncoder().encode(`${command}\r`);
    try {
      for (let at = 0; at < bytes.length; at += CHUNK_SIZE) {
        const chunk = bytes.slice(at, at + CHUNK_SIZE);
        if (channel.write.properties.writeWithoutResponse) await channel.write.writeValueWithoutResponse(chunk);
        else await channel.write.writeValueWithResponse(chunk);
      }
    } catch {
      this.linkLost();
      void this.close();
      throw new TransportError("disconnected");
    }
    return reply;
  }

  private async pickDevice(): Promise<BluetoothDevice> {
    const { bluetooth } = this.options;
    if (!bluetooth) throw new ConnectError("reader", "هذا المتصفح لا يدعم البلوتوث. استخدم Chrome على أندرويد أو الحاسوب");
    try {
      // أسماء القارئات تختلف كثيراً، لذا تُعرض كل الأجهزة القريبة
      const device = await bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: this.services });
      device.addEventListener("gattserverdisconnected", () => this.linkLost());
      return device;
    } catch (e) {
      const cancelled = e instanceof DOMException && e.name === "NotFoundError";
      throw new ConnectError("reader", cancelled ? "لم تختر قارئاً" : "لم يسمح المتصفح باستخدام البلوتوث. فعّله وتحقق من الأذونات", {
        cause: e,
      });
    }
  }

  /** يختار الخاصيتين حسب قدراتهما لا حسب معرّفيهما، لأن المعرّفات تختلف بين القارئات. */
  private async findChannel(server: BluetoothRemoteGATTServer): Promise<Channel> {
    const found = await server.getPrimaryServices().catch(() => []);
    this.found = found.map((s) => s.uuid);
    const ordered = this.services.flatMap((id) => found.find((s) => s.uuid === id) ?? []);
    for (const service of ordered) {
      const characteristics = await service.getCharacteristics().catch(() => []);
      const notify = characteristics.find((c) => c.properties.notify || c.properties.indicate);
      const writable = characteristics.filter((c) => c.properties.write || c.properties.writeWithoutResponse);
      const write = writable.find((c) => c !== notify) ?? writable[0];
      if (notify && write) {
        this.used = `${service.uuid}، الكتابة ${write.properties.writeWithoutResponse ? "دون رد" : "برد"}`;
        return { notify, write };
      }
    }
    throw new ConnectError("service", "لم أجد خدمة قراءة معروفة في هذا الجهاز. أدخل معرّف خدمته كما يظهر في تطبيق nRF Connect");
  }

  private handleData = (event: Event) => {
    const { value } = event.target as BluetoothRemoteGATTCharacteristic;
    if (!value || !this.onReply) return;
    this.buffer += new TextDecoder().decode(value);
    const end = this.buffer.indexOf(">");
    if (end === -1) return;
    const resolve = this.onReply;
    this.onReply = null;
    resolve(this.buffer.slice(0, end));
  };
}
