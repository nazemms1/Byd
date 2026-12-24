import { expect, test } from "vitest";
import { parseTheme, THEME_KEY, THEME_SCRIPT } from "./theme";

test("يقبل القيمتين المعروفتين فقط", () => {
  expect(["light", "dark", "blue", "", null].map(parseTheme)).toEqual(["light", "dark", null, null, null]);
});

function runScript(getItem: (key: string) => string | null) {
  const dataset: Record<string, string> = {};
  new Function("localStorage", "document", THEME_SCRIPT)({ getItem }, { documentElement: { dataset } });
  return dataset;
}

test("السكربت المبكر يطبّق الاختيار المحفوظ", () => {
  expect(runScript((k) => (k === THEME_KEY ? "light" : null))).toEqual({ theme: "light" });
});
test("السكربت المبكر يترك وضع الجهاز عند غياب اختيار صالح أو منع التخزين", () => {
  expect(runScript(() => null)).toEqual({});
  expect(runScript(() => "x")).toEqual({});
  expect(runScript(() => { throw new Error("denied"); })).toEqual({});
});
