export type PidCommand =
  | "0104" | "0105" | "010C" | "010D" | "010F" | "0111" | "011F" | "0121" | "012F"
  | "0130" | "0131" | "0142" | "0146" | "015B" | "015C" | "015E" | "01A6";

export interface PidDefinition {
  label: string;
  unit: string;
  /** عدد خانات العرض بعد الفاصلة */
  digits: number;
  /** عدد بايتات البيانات المطلوبة */
  size: number;
  decode: (bytes: number[]) => number;
  /** قراءة تتغير ببطء، فتُسأل السيارة عنها على فترات متباعدة */
  slow?: boolean;
}

const byte = (b: number[]) => b[0];
const word = (b: number[]) => 256 * b[0] + b[1];
const percent = (b: number[]) => (b[0] * 100) / 255;
const celsius = (b: number[]) => b[0] - 40;

export const PIDS: Record<PidCommand, PidDefinition> = {
  "010D": { label: "السرعة", unit: "كم/س", digits: 0, size: 1, decode: byte },
  "010C": { label: "دورات المحرك", unit: "دورة/د", digits: 0, size: 2, decode: (b) => word(b) / 4 },
  "0105": { label: "حرارة سائل التبريد", unit: "°م", digits: 0, size: 1, decode: celsius },
  "015C": { label: "حرارة زيت المحرك", unit: "°م", digits: 0, size: 1, decode: celsius },
  "0142": { label: "جهد وحدة التحكم", unit: "فولت", digits: 1, size: 2, decode: (b) => word(b) / 1000 },
  "015B": { label: "شحن البطارية الهجينة", unit: "%", digits: 0, size: 1, decode: percent },
  "012F": { label: "مستوى الوقود", unit: "%", digits: 0, size: 1, decode: percent },
  "015E": { label: "معدل استهلاك الوقود", unit: "لتر/س", digits: 1, size: 2, decode: (b) => word(b) / 20 },
  "0104": { label: "حمل المحرك", unit: "%", digits: 0, size: 1, decode: percent },
  "0111": { label: "فتحة الخانق", unit: "%", digits: 0, size: 1, decode: percent },
  "010F": { label: "حرارة هواء السحب", unit: "°م", digits: 0, size: 1, decode: celsius },
  "0146": { label: "حرارة الجو", unit: "°م", digits: 0, size: 1, decode: celsius, slow: true },
  "011F": { label: "زمن عمل المحرك", unit: "ثانية", digits: 0, size: 2, decode: word, slow: true },
  "01A6": {
    label: "عداد المسافة",
    unit: "كم",
    digits: 0,
    size: 4,
    decode: (b) => (b[0] * 2 ** 24 + b[1] * 2 ** 16 + b[2] * 256 + b[3]) / 10,
    slow: true,
  },
  "0131": { label: "المسافة منذ مسح الأكواد", unit: "كم", digits: 0, size: 2, decode: word, slow: true },
  "0130": { label: "دورات التسخين منذ مسح الأكواد", unit: "مرة", digits: 0, size: 1, decode: byte, slow: true },
  "0121": { label: "المسافة ولمبة المحرك مضاءة", unit: "كم", digits: 0, size: 2, decode: word, slow: true },
};

export const PID_COMMANDS = Object.keys(PIDS) as PidCommand[];

/** أوامر السؤال عن القراءات المدعومة، كل منها يغطي 32 قراءة. */
export const SUPPORT_COMMANDS = ["0100", "0120", "0140", "0160", "0180", "01A0"] as const;

/** يفك خريطة البتات لردود أوامر الدعم. */
export function decodeSupported(base: number, bytes: number[]): number[] {
  const pids: number[] = [];
  for (let i = 0; i < 32; i++) {
    if (bytes[i >> 3] & (0x80 >> (i & 7))) pids.push(base + i + 1);
  }
  return pids;
}
