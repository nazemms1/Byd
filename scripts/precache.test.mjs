import { expect, test } from "vitest";
import { precacheUrls } from "./precache.mjs";

test("الصفحات بعناوينها النظيفة، دون ملفات الخادم وصفحات الخطأ", () => {
  const files = ["index.html", "live.html", "live.txt", "live/__next._tree.txt", "_next/static/a.js",
    "icon-192.png", "sw.js", "_headers", "404.html", "_not-found.html", "_not-found/__next._tree.txt"];
  expect(precacheUrls(files)).toEqual(["/", "/_next/static/a.js", "/icon-192.png", "/live", "/live.txt", "/live/__next._tree.txt"]);
});
