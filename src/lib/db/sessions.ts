import type { Trip } from "../obd/fuel";
import type { PidCommand } from "../obd/pids";

export type Readings = Partial<Record<PidCommand, number>>;

/** null في أي قائمة تعني أن السيارة لم ترد، لا أنها خالية من الأعطال. */
export interface Faults {
  readAt: number;
  /** لمبة المحرك. null تعني أن السيارة لم ترد، وتغيب في الجلسات القديمة. */
  mil?: boolean | null;
  stored: string[] | null;
  pending: string[] | null;
  permanent: string[] | null;
}

export interface Session {
  id: string;
  startedAt: number;
  endedAt: number | null;
  source: string;
  simulated: boolean;
  adapter: string;
  vin: string | null;
  supported: PidCommand[];
  samples: { t: number; values: Readings }[];
  faults: Faults | null;
  trip: Trip;
  /** تغيب في الجلسات المسجلة قبل دعم أكثر من سيارة */
  carId?: string;
}

const STORE = "sessions";
let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("byd-diag", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = null; // للسماح بمحاولة لاحقة
    throw error;
  });
  return database;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(STORE, mode);
  const request = action(tx.objectStore(STORE));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const saveSession = async (session: Session) => void (await run("readwrite", (s) => s.put(session)));

export const deleteSession = (id: string) => run("readwrite", (s) => s.delete(id));

export async function listSessions(): Promise<Session[]> {
  const all = await run<Session[]>("readonly", (s) => s.getAll());
  return all.sort((a, b) => b.startedAt - a.startedAt);
}
