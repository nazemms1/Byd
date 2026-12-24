"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import "@/lib/use-install";

/** يسجّل عامل الخدمة، ثم يجهّز كل الشاشات لتُفتح دون إنترنت ودون إعادة تحميل تقطع اتصال القارئ. */
export function OfflineSetup({ routes }: { routes: string[] }) {
  const router = useRouter();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    if (process.env.NODE_ENV !== "production") {
      void serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.unregister()));
      return;
    }
    const prepare = () => routes.forEach((route) => router.prefetch(route));
    const onControl = () => {
      router.refresh(); // ما جُلب قبل عمل العامل لم يُحفظ، فنجلبه من جديد
      prepare();
    };
    serviceWorker.addEventListener("controllerchange", onControl);
    if (serviceWorker.controller) prepare();
    void serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_BUILD}`).catch(() => {});
    void navigator.storage?.persist?.();
    return () => serviceWorker.removeEventListener("controllerchange", onControl);
  }, [router, routes]);

  return null;
}
