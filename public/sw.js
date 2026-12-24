// يحفظ التطبيق للعمل دون إنترنت. لكل بناء مخزن مستقل، والاسم يأتي من ‎?v=
const PREFIX = "byd-app-";
const CACHE = PREFIX + new URL(location.href).searchParams.get("v");
const TIMEOUT = 4000;
// تكتب scripts/precache.mjs القائمة هنا بعد البناء
const FILES = self.PRECACHE;

async function store(cache, path) {
  const response = await fetch(path, { cache: "reload" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  // نسخة جديدة لأن الرد المعاد توجيهه لا يصلح جواباً للصفحة
  await cache.put(path, new Response(await response.blob(), { headers: response.headers }));
}

self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(FILES.map((path) => store(cache, path))))
      .then(() => self.skipWaiting()),
  ),
);

self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

// رقم ‎?_rsc يتغير حسب الشاشة الحالية مع أن المحتوى واحد، فالمفتاح هو المسار وحده
const cached = (path) => caches.open(CACHE).then((cache) => cache.match(path, { ignoreSearch: true, ignoreVary: true }));

async function networkFirst(request, path) {
  const saved = await cached(path);
  const network = fetch(request);
  if (!saved) return network;
  // تغطية ضعيفة: لا ننتظر الشبكة طويلاً ما دامت لدينا نسخة
  const late = new Promise((resolve) => setTimeout(resolve, TIMEOUT, saved));
  return Promise.race([network.then((response) => (response.ok ? response : saved), () => saved), late]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cached(url.pathname).then((hit) => hit ?? fetch(request)));
  } else {
    event.respondWith(networkFirst(request, url.pathname));
  }
});
