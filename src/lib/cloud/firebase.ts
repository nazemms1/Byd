import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { get, getDatabase, ref, set, update } from "firebase/database";
import { parseSession } from "../backup";
import { parseCar, type Car } from "../cars";
import type { Session } from "../db/sessions";
import type { Credentials } from "./auth";
import type { RemoteData } from "./sync";

// معرّفات عامة لتطبيق الويب وليست أسراراً. الحماية في database.rules.json
const app = initializeApp({
  apiKey: "AIzaSyBrDUSlW6iyuOUT3Bocy7zTRvSho-ZmJuA",
  authDomain: "realtimeapp-66a02.firebaseapp.com",
  databaseURL: "https://realtimeapp-66a02-default-rtdb.firebaseio.com",
  projectId: "realtimeapp-66a02",
  appId: "1:929475628347:web:53e79534d88d5066b7bb1e",
});
const auth = getAuth(app);
const db = getDatabase(app);
auth.languageCode = "ar";

export const signIn = async ({ email, password }: Credentials) => (await signInWithEmailAndPassword(auth, email, password)).user;
export async function signUp({ name, email, password }: Credentials) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(user, { displayName: name }).catch(() => {}); // الحساب جاهز ولو لم يُحفظ الاسم
  return user;
}
export const sendReset = (email: string) => sendPasswordResetEmail(auth, email);
export const leave = () => signOut(auth);
export const watchUser = (listener: (user: User | null) => void) => onAuthStateChanged(auth, listener);

const TIMEOUT = 60_000;
/** العمليات تنتظر الشبكة بلا نهاية، فنضع لها حداً. */
const limited = <T>(work: Promise<T>) =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), TIMEOUT))]);

const json = (text: unknown): unknown => (typeof text === "string" ? JSON.parse(text) : null);

/** قاعدة البيانات تُسقط القوائم الفارغة وقيم null، لذا تُحفظ التفاصيل نصاً. */
export function remoteFor(uid: string): RemoteData {
  const at = (path: string) => ref(db, `byd/${uid}/${path}`);
  const read = async (path: string) => (await limited(get(at(path)))).val();
  return {
    async load() {
      const [rawCars, index] = await Promise.all([read("cars"), read("sessionIndex")]);
      const cars: Record<string, Car> = {};
      for (const raw of Object.values<Record<string, unknown>>(rawCars ?? {})) {
        const car = parseCar({ ...raw, garage: json(raw.garage) });
        if (car) cars[car.id] = car;
      }
      return { cars, index: index ?? {} };
    },
    putCar: (car) => limited(set(at(`cars/${car.id}`), { ...car, garage: JSON.stringify(car.garage) })),
    async getSession(id): Promise<Session | null> {
      const raw = await read(`sessions/${id}`);
      return raw && parseSession(json(raw.data));
    },
    putSession: (session, signature) =>
      limited(
        update(at(""), {
          [`sessions/${session.id}`]: {
            carId: session.carId ?? "main",
            date: new Date(session.startedAt).toISOString(),
            codes: [...(session.faults?.stored ?? []), ...(session.faults?.pending ?? [])].join(" "),
            data: JSON.stringify(session),
          },
          [`sessionIndex/${session.id}`]: signature,
        }),
      ),
    deleteSession: (id) => limited(update(at(""), { [`sessions/${id}`]: null, [`sessionIndex/${id}`]: "deleted" })),
  };
}
