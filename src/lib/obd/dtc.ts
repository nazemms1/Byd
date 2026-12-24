import dictionary from "@/data/dtc-ar.json";

export type DtcMode = "03" | "07" | "0A";
export type Severity = "stop" | "soon" | "monitor";

export interface DtcEntry {
  title: string;
  causes: string;
  advice: string;
  severity: Severity;
}

export type DtcExplanation =
  | ({ code: string; known: true } & DtcEntry)
  | { code: string; known: false; title: "غير معروف" };

const DICTIONARY = new Map(Object.entries(dictionary as Record<string, DtcEntry>));

/** بايتان: أعلى بتّين للحرف، ثم بتّان للرقم الأول، والباقي ثلاث خانات ست عشرية. */
export function decodeDtc(a: number, b: number): string {
  const rest = (((a & 0x0f) << 8) | b).toString(16).toUpperCase().padStart(3, "0");
  return "PCBU"[a >> 6] + ((a >> 4) & 0b11) + rest;
}

/**
 * يستخرج الأكواد من ردود كل الوحدات.
 * على CAN يلي رقمَ الخدمة بايتُ العدد فيكون ما بعده فردي الطول (1+2n)،
 * وعلى النواقل الأقدم ستة بايتات ثابتة دون عدد.
 */
export function parseDtcMessages(mode: DtcMode, messages: number[][]): string[] {
  const service = 0x40 + parseInt(mode, 16);
  if (!messages.length) throw new Error("لا يوجد رد");
  const codes = new Set<string>();
  for (const [head, ...body] of messages) {
    if (head !== service) throw new Error("رد لا يخص الأمر المرسل");
    const isCan = body.length % 2 === 1;
    const pairs = isCan ? body.slice(1) : body;
    const count = isCan ? body[0] : pairs.length / 2;
    if (!body.length || pairs.length < count * 2) throw new Error("رد أكواد مبتور");
    for (let i = 0; i < count; i++) {
      const [a, b] = [pairs[2 * i], pairs[2 * i + 1]];
      if (a || b) codes.add(decodeDtc(a, b));
    }
  }
  return [...codes];
}

export function explainDtc(code: string): DtcExplanation {
  const entry = DICTIONARY.get(code);
  return entry ? { code, known: true, ...entry } : { code, known: false, title: "غير معروف" };
}
