import { mergeCar, type Car } from "../cars";
import type { Session } from "../db/sessions";

export const DELETED = "deleted";

export interface SyncState {
  /** بصمة كل جلسة عند آخر مزامنة ناجحة */
  sessions: Record<string, string>;
  /** updatedAt لكل سيارة عند آخر مزامنة ناجحة */
  cars: Record<string, number>;
  /** جلسات حذفها المستخدم ولم يصل حذفها بعد */
  deleted: string[];
}
export const EMPTY_SYNC: SyncState = { sessions: {}, cars: {}, deleted: [] };

export interface RemoteData {
  load(): Promise<{ cars: Record<string, Car>; index: Record<string, string> }>;
  putCar(car: Car): Promise<void>;
  getSession(id: string): Promise<Session | null>;
  putSession(session: Session, signature: string): Promise<void>;
  deleteSession(id: string): Promise<void>;
}

export interface LocalData {
  listSessions(): Promise<Session[]>;
  saveSession(session: Session): Promise<void>;
  deleteSession(id: string): Promise<unknown>;
  getCars(): Record<string, Car>;
  putCar(car: Car): void;
  getState(): SyncState;
  setState(state: SyncState): void;
  activeSessionId(): string | null;
}

export const signature = (s: Session) => `${s.samples.length}.${s.faults?.readAt ?? 0}.${s.endedAt ?? 0}`;

/** مزامنة واحدة. الحالة تُحفظ بعد كل خطوة، فيكمل الانقطاع من حيث توقف. */
export async function syncOnce(remote: RemoteData, local: LocalData): Promise<void> {
  const { cars, index } = await remote.load();
  await syncCars(cars, remote, local);
  await syncSessions(index, remote, local);
}

async function syncCars(remoteCars: Record<string, Car>, remote: RemoteData, local: LocalData) {
  const done = (car: Car) => {
    const state = local.getState();
    local.setState({ ...state, cars: { ...state.cars, [car.id]: car.updatedAt } });
  };
  for (const id of new Set([...Object.keys(remoteCars), ...Object.keys(local.getCars())])) {
    // تُقرأ الآن لا قبل الحلقة، لأن المستخدم قد يعدّل أثناء المزامنة
    const mine: Car | undefined = local.getCars()[id];
    const theirs: Car | undefined = remoteCars[id];
    const last = local.getState().cars[id] ?? 0;
    const changedHere = mine && mine.updatedAt !== last;
    const changedThere = theirs && theirs.updatedAt !== last;
    if (!theirs || (changedHere && !changedThere)) {
      await remote.putCar(mine);
      done(mine);
    } else if (!mine || (changedThere && !changedHere)) {
      local.putCar(theirs);
      done(theirs);
    } else if (changedHere && changedThere && mine.updatedAt !== theirs.updatedAt) {
      const merged = mergeCar(mine, theirs);
      local.putCar(merged);
      await remote.putCar(merged);
      done(merged);
    } else {
      done(theirs);
    }
  }
}

async function syncSessions(index: Record<string, string>, remote: RemoteData, local: LocalData) {
  const all = await local.listSessions();
  const mine = new Map(all.map((s) => [s.id, s]));
  const active = local.activeSessionId();

  const mark = (id: string, sig: string | null) => {
    const state = local.getState();
    const sessions = { ...state.sessions };
    if (sig === null) delete sessions[id];
    else sessions[id] = sig;
    local.setState({ ...state, sessions, deleted: state.deleted.filter((d) => d !== id) });
  };

  for (const id of local.getState().deleted) {
    if (!mine.has(id) && index[id] !== DELETED) {
      await remote.deleteSession(id);
      index[id] = DELETED;
    }
    mark(id, null);
  }

  for (const session of all) {
    const { id } = session;
    if (session.simulated || id === active) continue;
    const sig = signature(session);
    const synced = local.getState().sessions[id];
    if (index[id] === DELETED && synced !== undefined) {
      await local.deleteSession(id);
      mark(id, null);
    } else if (index[id] === sig) {
      if (synced !== sig) mark(id, sig);
    } else if (index[id] === undefined || synced !== sig) {
      // رقم الهيكل لا يغادر الجهاز
      await remote.putSession({ ...session, vin: null }, sig);
      mark(id, sig);
    } else {
      await pull(id, session);
    }
  }
  for (const [id, sig] of Object.entries(index)) {
    if (sig !== DELETED && !mine.has(id)) await pull(id);
  }

  async function pull(id: string, current?: Session) {
    const theirs = await remote.getSession(id);
    if (!theirs) return;
    await local.saveSession({ ...theirs, vin: current?.vin ?? null });
    mark(id, signature(theirs));
  }
}
