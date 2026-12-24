// يُشغَّل بعد البناء: يكتب في out/sw.js قائمة كل ما يلزم للعمل دون إنترنت
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const SKIP = /^(sw\.js$|_headers$|404\.html$|_not-found)/;

export const precacheUrls = (files) =>
  files
    .filter((file) => !SKIP.test(file))
    // Cloudflare يقدّم live.html على العنوان ‎/live
    .map((file) => "/" + file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, ""))
    .sort();

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const files = readdirSync("out", { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative("out", join(entry.parentPath, entry.name)).split(sep).join("/"));
  const urls = precacheUrls(files);
  const worker = readFileSync("out/sw.js", "utf8");
  if (!worker.includes("self.PRECACHE")) throw new Error("out/sw.js: لا مكان لقائمة الملفات");
  writeFileSync("out/sw.js", worker.replace("self.PRECACHE", JSON.stringify(urls)));
  console.log(`precache: ${urls.length} files`);
}
