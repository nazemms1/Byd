import { parseDtcMessages, type DtcMode } from "./dtc";
import { decodeSupported, PID_COMMANDS, PIDS, SUPPORT_COMMANDS, type PidCommand } from "./pids";
import { INIT_COMMANDS, type Transport } from "./transport";

export type ParsedResponse =
  | { kind: "data"; messages: number[][] }
  | { kind: "no-data" }
  | { kind: "error"; message: string };

const toLines = (raw: string) =>
  raw
    .replace(/[>\0]/g, "")
    .replace(/SEARCHING\.*/g, "")
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter(Boolean);

const toBytes = (hex: string) => (hex.match(/../g) ?? []).map((h) => parseInt(h, 16));

/** يحوّل رد ELM327 إلى رسائل بايتات، ويجمع الردود الموزعة على عدة أسطر. */
export function parseResponse(raw: string): ParsedResponse {
  const lines = toLines(raw);
  const error = (message: string): ParsedResponse => ({ kind: "error", message });
  if (!lines.length) return error("رد فارغ");
  if (lines.includes("NO DATA")) return { kind: "no-data" };

  const messages: number[][] = [];
  let open: { length: number; next: number; bytes: number[] } | null = null;

  for (const line of lines) {
    const text = line.replace(/\s/g, "").toUpperCase();
    const frame = /^([0-9A-F]):((?:[0-9A-F]{2})+)$/.exec(text);
    if (frame) {
      if (!open || parseInt(frame[1], 16) !== open.next % 16) return error("إطارات غير مرتبة");
      open.next++;
      open.bytes.push(...toBytes(frame[2]));
      if (open.bytes.length >= open.length) {
        messages.push(open.bytes.slice(0, open.length));
        open = null;
      }
      continue;
    }
    if (open) return error("رد ناقص");
    if (/^[0-9A-F]{3}$/.test(text)) open = { length: parseInt(text, 16), next: 0, bytes: [] };
    else if (/^(?:[0-9A-F]{2})+$/.test(text)) messages.push(toBytes(text));
    else return error(line);
  }
  return open ? error("رد ناقص") : { kind: "data", messages };
}

/** أول سؤال يجعل القارئ يجرّب البروتوكولات واحداً تلو الآخر، وقد يستغرق ثواني كثيرة. */
const SEARCH_TIMEOUT_MS = 20_000;

/** أوامر ELM327 فوق أي ناقل. */
export class Elm327 {
  constructor(private readonly transport: Transport) {}

  /** يهيّئ القارئ ويعيد اسمه كما ورد في رد ATZ. */
  async init(): Promise<string> {
    const [reset, ...rest] = INIT_COMMANDS;
    const banner = toLines(await this.transport.send(reset)).find((l) => l !== reset);
    if (!banner) throw new Error("لم يعرّف القارئ عن نفسه");
    for (const command of rest) {
      if (!toLines(await this.transport.send(command)).includes("OK")) {
        throw new Error(`رفض القارئ أمر التهيئة ${command}`);
      }
    }
    return banner;
  }

  /** القراءات التي يعرفها التطبيق وتعلن السيارة دعمها. */
  async readSupported(): Promise<PidCommand[]> {
    const supported = new Set<number>();
    for (const command of SUPPORT_COMMANDS) {
      const base = parseInt(command.slice(2), 16);
      const replies = await this.query(command, 4, base === 0 ? SEARCH_TIMEOUT_MS : undefined);
      if (!replies.length && base === 0) throw new Error("السيارة لا ترد. تأكد أنها في وضع التشغيل");
      replies.flatMap((bytes) => decodeSupported(base, bytes)).forEach((pid) => supported.add(pid));
      if (!supported.has(base + 0x20)) break;
    }
    return PID_COMMANDS.filter((c) => supported.has(parseInt(c.slice(2), 16))).sort();
  }

  /** القيمة، أو null إن لم ترد السيارة برد صالح لهذا الأمر. */
  async readPid(command: PidCommand): Promise<number | null> {
    const [bytes] = await this.query(command, PIDS[command].size);
    return bytes ? PIDS[command].decode(bytes) : null;
  }

  /** الأكواد، أو null إن لم ترد السيارة. null لا تعني خلوّها من الأعطال. */
  async readDtcs(mode: DtcMode): Promise<string[] | null> {
    const response = parseResponse(await this.transport.send(mode));
    if (response.kind === "error") throw new Error(`تعذّرت قراءة الأكواد: ${response.message}`);
    if (response.kind === "no-data") return null;
    const replies = response.messages.filter(([head]) => head !== 0x7f); // 7F = رفض الأمر
    return replies.length ? parseDtcMessages(mode, replies) : null;
  }

  /** حالة لمبة المحرك وعدد الأكواد المؤكدة، أو null إن لم ترد السيارة. */
  async readMil(): Promise<{ on: boolean; count: number } | null> {
    const replies = await this.query("0101", 4);
    if (!replies.length) return null;
    return {
      on: replies.some(([a]) => (a & 0x80) !== 0),
      count: replies.reduce((sum, [a]) => sum + (a & 0x7f), 0),
    };
  }

  async readVin(): Promise<string | null> {
    const [bytes] = await this.query("0902", 18);
    if (!bytes) return null;
    const vin = String.fromCharCode(...bytes.slice(1).filter((b) => b !== 0));
    return /^[A-Z0-9]{17}$/.test(vin) ? vin : null;
  }

  /** بيانات كل رد يطابق رأسه الأمر المرسل، دون الرأس. */
  private async query(command: string, minBytes: number, timeoutMs?: number): Promise<number[][]> {
    const response = parseResponse(await this.transport.send(command, timeoutMs));
    if (response.kind !== "data") return [];
    const [service, pid] = toBytes(command);
    return response.messages
      .filter((m) => m[0] === service + 0x40 && m[1] === pid && m.length >= minBytes + 2)
      .map((m) => m.slice(2));
  }
}
