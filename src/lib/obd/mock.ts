import type { PidCommand } from "./pids";
import { PID_COMMANDS } from "./pids";
import { BaseTransport } from "./transport";

export type ScenarioId = "healthy" | "faults" | "overheat" | "ev" | "nodata" | "disconnect" | "trip";

type Values = Record<PidCommand, number>;

interface Scenario {
  id: ScenarioId;
  name: string;
  description: string;
  /** القيم حسب الثواني المنقضية منذ الاتصال */
  values: (seconds: number) => Values;
  stored?: string[];
  pending?: string[];
  noData?: PidCommand[];
  /** عدد القراءات الحية قبل انقطاع الاتصال */
  dropAfter?: number;
}

const cruise = (s: number): Values => ({
  "010C": 1650 + 150 * Math.sin(s / 4),
  "010D": Math.round(55 + 10 * Math.sin(s / 6)),
  "0105": 88,
  "0142": 14.1,
  "015B": 62,
  "012F": 70,
  "015E": 3.2 + 0.6 * Math.sin(s / 4),
  "0104": 34 + 6 * Math.sin(s / 4),
  "0111": 18 + 4 * Math.sin(s / 4),
  "010F": 31,
  "0146": 27,
  "015C": 92,
  "011F": 600 + s,
  "01A6": 18450,
  "0131": 2140,
  "0130": 52,
  "0121": 0,
});

/** قيم افتراضية للتطوير، وليست قياسات من سيارة. */
export const SCENARIOS: Scenario[] = [
  { id: "healthy", name: "سيارة سليمة", description: "قراءات طبيعية دون أكواد", values: cruise },
  {
    id: "faults",
    name: "أعطال مسجّلة",
    description: "أكواد مخزّنة، منها كود غير معروف، وكود معلّق",
    values: cruise,
    stored: ["0171", "0420", "1A3C"],
    pending: ["0300"],
  },
  {
    id: "overheat",
    name: "حرارة محرك مرتفعة",
    description: "حرارة سائل التبريد فوق الحد",
    values: (s) => ({ ...cruise(s), "0105": Math.min(112 + Math.floor(s / 5), 120), "015C": 124 }),
    stored: ["0217"],
  },
  {
    id: "ev",
    name: "سير على الكهرباء",
    description: "السيارة تتحرك ومحرك البنزين متوقف",
    values: (s) => ({ ...cruise(s), "010C": 0, "015E": 0, "0105": 45, "015C": 48, "0104": 0, "011F": 0 }),
  },
  {
    id: "nodata",
    name: "قراءة غير مدعومة",
    description: "شحن البطارية يرد NO DATA",
    values: cruise,
    noData: ["015B"],
  },
  {
    id: "disconnect",
    name: "انقطاع الاتصال",
    description: "ينقطع القارئ بعد عدة قراءات",
    values: cruise,
    dropAfter: 60,
  },
  {
    id: "trip",
    name: "رحلة وقود ثابتة",
    description: "60 كم/س و4 لتر/س، أي 6.7 لتر/100 كم",
    values: () => ({ ...cruise(0), "010D": 60, "015E": 4 }),
  },
];

const hex = (value: number, bytes: number) =>
  Math.round(value).toString(16).toUpperCase().padStart(bytes * 2, "0");

/** عكس معادلات pids.ts */
const ENCODE: Record<PidCommand, (v: number) => string> = {
  "010C": (v) => hex(v * 4, 2),
  "010D": (v) => hex(v, 1),
  "0105": (v) => hex(v + 40, 1),
  "0142": (v) => hex(v * 1000, 2),
  "015B": (v) => hex((v * 255) / 100, 1),
  "012F": (v) => hex((v * 255) / 100, 1),
  "015E": (v) => hex(v * 20, 2),
  "0104": (v) => hex((v * 255) / 100, 1),
  "0111": (v) => hex((v * 255) / 100, 1),
  "010F": (v) => hex(v + 40, 1),
  "0146": (v) => hex(v + 40, 1),
  "015C": (v) => hex(v + 40, 1),
  "011F": (v) => hex(v, 2),
  "01A6": (v) => hex(v * 10, 4),
  "0131": (v) => hex(v, 2),
  "0130": (v) => hex(v, 1),
  "0121": (v) => hex(v, 2),
};

function supportMask(base: number): string {
  const pids = PID_COMMANDS.map((c) => parseInt(c.slice(2), 16));
  const bits = Array.from({ length: 32 }, (_, i) => {
    const pid = base + i + 1;
    const continues = i === 31 && pids.some((p) => p > pid);
    return continues || pids.includes(pid) ? "1" : "0";
  });
  return parseInt(bits.join(""), 2).toString(16).toUpperCase().padStart(8, "0");
}

/** يقسم الرد كما يفعل ELM327: سطر واحد حتى 7 بايتات، وإلا إطارات مرقّمة. */
function frame(payload: string): string {
  const length = payload.length / 2;
  if (length <= 7) return payload;
  const lines = [length.toString(16).toUpperCase().padStart(3, "0"), `0:${payload.slice(0, 12)}`];
  for (let at = 12, n = 1; at < payload.length; at += 14, n++) {
    lines.push(`${(n % 16).toString(16).toUpperCase()}:${payload.slice(at, at + 14).padEnd(14, "0")}`);
  }
  return lines.join("\r");
}

const MOCK_VIN = "LTEST000000000000";

export class MockTransport extends BaseTransport {
  private readonly scenario: Scenario;
  private readonly latencyMs: number;
  private startedAt = 0;
  private liveReads = 0;

  constructor(id: ScenarioId, { latencyMs = 30 }: { latencyMs?: number } = {}) {
    super();
    this.scenario = SCENARIOS.find((s) => s.id === id)!;
    this.latencyMs = latencyMs;
  }

  protected async open() {
    this.startedAt = Date.now();
    this.liveReads = 0;
  }

  protected async close() {}

  protected async exchange(command: string): Promise<string> {
    if (this.latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    const { dropAfter } = this.scenario;
    if (command in ENCODE && dropAfter !== undefined && ++this.liveReads > dropAfter) {
      this.linkLost();
      return "";
    }
    return `${this.reply(command)}\r\r>`;
  }

  private reply(command: string): string {
    const { stored = [], pending = [], noData = [], values } = this.scenario;
    const dtcs = (service: string, codes: string[]) => frame(service + hex(codes.length, 1) + codes.join(""));
    switch (command) {
      case "ATZ":
        return "\r\rELM327 v1.5";
      case "ATE0":
        return "ATE0\rOK";
      case "0101":
        return `4101${hex(stored.length + (stored.length ? 0x80 : 0), 1)}000000`;
      case "03":
        return dtcs("43", stored);
      case "07":
        return dtcs("47", pending);
      case "0A":
        return dtcs("4A", []);
      case "0902":
        return frame("490201" + [...MOCK_VIN].map((c) => hex(c.charCodeAt(0), 1)).join(""));
      case "0100":
      case "0120":
      case "0140":
      case "0160":
      case "0180":
      case "01A0":
        return `41${command.slice(2)}${supportMask(parseInt(command.slice(2), 16))}`;
    }
    if (command.startsWith("AT")) return "OK";
    const pid = command as PidCommand;
    if (noData.includes(pid)) return "NO DATA";
    return `41${pid.slice(2)}${ENCODE[pid](values((Date.now() - this.startedAt) / 1000)[pid])}`;
  }
}
