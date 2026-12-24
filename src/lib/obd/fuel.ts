export interface FuelSample {
  /** ميلي ثانية */
  t: number;
  /** كم/س */
  speed: number | null;
  /** لتر/س */
  rate: number | null;
}

export interface Trip {
  km: number;
  litres: number;
}

export const EMPTY_TRIP: Trip = { km: 0, litres: 0 };

/** فجوة أطول من هذا تعني انقطاعاً، فلا نفترض ما حدث خلالها. */
const MAX_GAP_MS = 5000;

export const isContinuous = (from: number, to: number) => to > from && to - from <= MAX_GAP_MS;

/** يضيف المسافة والوقود بين عيّنتين متتاليتين، بمتوسط قيمتيهما. */
export function addInterval(trip: Trip, a: FuelSample, b: FuelSample): Trip {
  const ms = b.t - a.t;
  if (!isContinuous(a.t, b.t)) return trip;
  if (a.speed === null || b.speed === null || a.rate === null || b.rate === null) return trip;
  const hours = ms / 3_600_000;
  return {
    km: trip.km + ((a.speed + b.speed) / 2) * hours,
    litres: trip.litres + ((a.rate + b.rate) / 2) * hours,
  };
}

/** لتر لكل 100 كم، أو null إذا كانت المسافة صفراً. */
export const economy = ({ km, litres }: Trip): number | null => (km > 0 ? (litres / km) * 100 : null);
