import type { Garage, ServiceRecord } from "./garage";

const isNewer = (a: ServiceRecord, b: ServiceRecord) =>
  (a.date ?? "") !== (b.date ?? "") ? (a.date ?? "") > (b.date ?? "") : (a.km ?? -1) > (b.km ?? -1);

/** يدمج دون حذف: يبقى الأحدث من كل صيانة وفحص، وتُجمع التعبئات. سعة الخزان تؤخذ من النسخة. */
export function mergeGarage(local: Garage, backup: Garage): Garage {
  const service = { ...backup.service };
  for (const id of Object.keys(service) as (keyof typeof service)[]) {
    if (isNewer(local.service[id], service[id])) service[id] = local.service[id];
  }
  const levels = { ...backup.levels };
  for (const [id, level] of Object.entries(local.levels) as [keyof typeof levels, NonNullable<(typeof levels)["coolant"]>][]) {
    if (level.at >= (levels[id]?.at ?? 0)) levels[id] = level;
  }
  const odometers = [local.odometer, backup.odometer].filter((km) => km !== null);
  return {
    tankLitres: backup.tankLitres,
    odometer: odometers.length ? Math.max(...odometers) : null,
    service,
    levels,
    refuels: [...new Map([...backup.refuels, ...local.refuels].map((r) => [r.id, r])).values()],
  };
}
