import data from "@/data/repairs-ar.json";

/** من يمكنه تنفيذ الإصلاح بأمان */
export type RepairLevel = "owner" | "technician" | "specialist";

export interface RepairGuide {
  who: RepairLevel;
  steps: string[];
}

const GUIDES = new Map(
  Object.values(data).flatMap(({ codes, who, steps }) =>
    codes.map((code): [string, RepairGuide] => [code, { who: who as RepairLevel, steps }]),
  ),
);

/** null للكود غير المعروف، فلا نخترع له خطوات. */
export const repairFor = (code: string): RepairGuide | null => GUIDES.get(code) ?? null;
