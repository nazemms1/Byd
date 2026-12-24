import { expect, test } from "vitest";
import { WakeLockKeeper } from "./wake-lock";

class FakeLock extends EventTarget {
  released = false;
  async release() {
    this.released = true;
    this.dispatchEvent(new Event("release"));
  }
}
function setup(fail = false) {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
  const locks: FakeLock[] = [];
  const states: boolean[] = [];
  const request = async () => {
    if (fail) throw new DOMException("no", "NotAllowedError");
    locks.push(new FakeLock());
    return locks.at(-1)! as unknown as WakeLockSentinel;
  };
  const keeper = new WakeLockKeeper(request, page, (held) => states.push(held));
  const show = (v: DocumentVisibilityState) => {
    page.visibilityState = v;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return { keeper, locks, states, show };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

test("يمسك القفل ويحرره", async () => {
  const { keeper, locks, states } = setup();
  await keeper.start();
  await keeper.stop();
  expect(locks.map((l) => l.released)).toEqual([true]);
  expect(states).toEqual([true, false]);
});
test("يعيد طلب القفل عند الرجوع إلى الصفحة", async () => {
  const { keeper, locks, show } = setup();
  await keeper.start();
  show("hidden");
  await locks[0].release(); // المتصفح يحرره تلقائياً
  show("visible");
  await flush();
  expect(locks).toHaveLength(2);
  await keeper.stop();
  show("visible");
  await flush();
  expect(locks).toHaveLength(2);
});
test("إيقاف أثناء الطلب لا يترك قفلاً معلّقاً", async () => {
  const { keeper, locks } = setup();
  const starting = keeper.start();
  await keeper.stop();
  await starting;
  expect(locks.every((l) => l.released)).toBe(true);
});
test("رفض المتصفح لا يسبب خطأ", async () => {
  const { keeper, states } = setup(true);
  await keeper.start();
  expect(states.at(-1)).toBe(false);
});
