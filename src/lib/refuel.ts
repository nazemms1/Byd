export interface Refuel {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  odometer: number;
  litres: number;
  /** هل امتلأ الخزان؟ الحساب يحتاج تعبئتين كاملتين. */
  full: boolean;
}

export interface RefuelEconomy {
  /** لتر/100 كم لكل المسافة بين أول خزان ممتلئ وآخره */
  average: number | null;
  /** الأحدث أولاً */
  entries: (Refuel & { economy: number | null })[];
}

/** بين خزانين ممتلئين، الوقود المستهلك يساوي ما أضيف بعد الأول. */
export function refuelEconomy(refuels: Refuel[]): RefuelEconomy {
  let lastFull: number | null = null;
  let pending = 0;
  let totalKm = 0;
  let totalLitres = 0;
  const entries = [...refuels]
    .sort((a, b) => a.odometer - b.odometer)
    .map((r) => {
      pending += r.litres;
      if (!r.full) return { ...r, economy: null };
      const km = lastFull === null ? 0 : r.odometer - lastFull;
      const economy = km > 0 ? (pending / km) * 100 : null;
      if (economy !== null) {
        totalKm += km;
        totalLitres += pending;
      }
      lastFull = r.odometer;
      pending = 0;
      return { ...r, economy };
    });
  return { average: totalKm > 0 ? (totalLitres / totalKm) * 100 : null, entries: entries.reverse() };
}

/** الخزان قد يستوعب أكثر من سعته المعلنة بقليل. */
const OVERFILL = 1.1;

export function refuelProblem(draft: { odometer: number | null; litres: number | null }, tankLitres: number): string | null {
  if (!draft.odometer) return "أدخل قراءة العداد.";
  if (!draft.litres) return "أدخل عدد اللترات.";
  if (draft.litres > tankLitres * OVERFILL)
    return `اللترات أكبر من سعة الخزان (${tankLitres}). صحّح الرقم، أو عدّل السعة من شاشة الصيانة.`;
  return null;
}
