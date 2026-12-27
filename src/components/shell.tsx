"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { startCloud, useCloud } from "@/lib/cloud/use-cloud";
import type { DiagState } from "@/lib/session/controller";
import { diag, useDiag } from "@/lib/session/use-diag";
import { useActiveCar } from "@/lib/use-cars";
import { useKeepAwake } from "@/lib/use-keep-awake";
import { setTheme, useTheme } from "@/lib/use-theme";
import { Icon, type IconName } from "./icons";
import { OfflineSetup } from "./offline-setup";
import { SignOut } from "./sign-out";
import { Alert, Button } from "./ui";

type Tab = [href: string, label: string, icon: IconName];

const MAIN_TABS: Tab[] = [
  ["/", "الرئيسية", "home"],
  ["/live", "القراءات", "gauge"],
  ["/checkup", "الفحص", "stethoscope"],
  ["/stats", "الإحصاءات", "chart"],
  ["/maintenance", "الصيانة", "wrench"],
];

const MORE_TABS: Tab[] = [
  ["/cars", "السيارات", "car"],
  ["/fuel", "الوقود", "fuel"],
  ["/history", "السجل", "history"],
  ["/connect", "الاتصال", "plug"],
  ["/connection-check", "فحص الاتصال", "signal"],
  ["/control", "التحكم بالسيارة", "lock"],
  ["/settings", "التطبيق والبيانات", "save"],
];

const ROUTES = [...[...MAIN_TABS, ...MORE_TABS].map(([href]) => href), "/login"];

const STATUS: Record<DiagState["status"], { label: string; dot: string }> = {
  idle: { label: "غير متصل", dot: "bg-brand-muted" },
  connecting: { label: "جارٍ الاتصال", dot: "bg-[#f5bd5f]" },
  connected: { label: "متصل", dot: "bg-[#63d297]" },
  lost: { label: "انقطع الاتصال", dot: "bg-[#ff9b90]" },
  error: { label: "تعذّر الاتصال", dot: "bg-[#ff9b90]" },
};

function StatusLink() {
  const { status, simulated } = useDiag();
  const { label, dot } = STATUS[status];
  return (
    <Link href="/connect" className="flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-3 text-sm leading-tight font-semibold hover:bg-white/20">
      <span className={`size-2.5 shrink-0 rounded-full ${dot}`} />
      {/* على أضيق الهواتف تكفي النقطة، ويبقى النص لقارئ الشاشة */}
      <span role="status" className="max-[360px]:sr-only">
        {label}
        {simulated && " (محاكٍ)"}
      </span>
    </Link>
  );
}

function ThemeToggle() {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? "الوضع الفاتح" : "الوضع الداكن";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      title={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
    >
      {/* على الخادم لا يُعرف وضع الجهاز، فتظهر الأيقونة بعد التحميل */}
      {theme && <Icon name={next === "light" ? "sun" : "moon"} className="size-5" />}
    </button>
  );
}

function SideLinks({ tabs, pathname }: { tabs: Tab[]; pathname: string }) {
  return (
    <ul className="space-y-1">
      {tabs.map(([href, label, icon]) => (
        <li key={href}>
          <Link
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`flex min-h-12 items-center gap-3 rounded-xl px-4 ${
              pathname === href ? "bg-white font-bold text-[#0a3450]" : "text-brand-muted hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon name={icon} className="size-5" />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Brand({ className = "" }: { className?: string }) {
  const { name } = useActiveCar();
  return (
    <Link href="/" className={`block leading-tight ${className}`}>
      <bdi className="block truncate text-lg font-bold">{name}</bdi>
      <span className="block truncate text-xs text-brand-muted max-[400px]:hidden">مركز تشخيص السيارة</span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { status, saveFailed } = useDiag();
  const pathname = usePathname();
  useKeepAwake(status === "connected");
  useEffect(startCloud, []);
  const { account, ready } = useCloud();
  const router = useRouter();
  useEffect(() => {
    if (ready && !account) router.replace("/login");
  }, [ready, account, router]);

  return (
    <div className="min-h-dvh lg:flex" inert={!account}>
      {/* الصفحات تُولَّد مسبقاً دون معرفة الحساب، فتُغطّى حتى نتأكد منه */}
      {!account && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-deep text-2xl font-bold text-white">
          <bdi>BYD Seal 05</bdi>
        </div>
      )}
      <OfflineSetup routes={ROUTES} />
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto bg-brand-deep p-5 text-white lg:flex">
        <Brand />
        <nav aria-label="الشاشات" className="flex-1 space-y-6">
          <SideLinks tabs={MAIN_TABS} pathname={pathname} />
          <div className="border-t border-white/15 pt-6">
            <SideLinks tabs={MORE_TABS} pathname={pathname} />
          </div>
        </nav>
        <div className="flex gap-2 *:first:flex-1">
          <StatusLink />
          <ThemeToggle />
          <SignOut iconOnly />
        </div>
      </aside>

      <header className="sticky top-0 z-10 flex h-16 items-center gap-2 bg-brand-deep px-4 text-white lg:hidden">
        <Brand className="min-w-27 flex-1" />
        <StatusLink />
        <ThemeToggle />
        <SignOut iconOnly />
      </header>

      <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-5 px-4 pt-5 pb-28 lg:px-8 lg:py-8">
        {status === "lost" && (
          <Alert tone="stop" title="انقطع الاتصال بالقارئ">
            <p>ما سُجّل قبل الانقطاع محفوظ.</p>
            <Button className="mt-3" onClick={() => void diag.reconnect()}>
              إعادة الاتصال
            </Button>
          </Alert>
        )}
        {saveFailed && <Alert tone="soon">تعذّر حفظ الجلسة على هذا الجهاز. القراءة مستمرة لكن السجل قد يضيع.</Alert>}
        {children}
      </main>

      <nav
        aria-label="الشاشات الرئيسية"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {MAIN_TABS.map(([href, label, icon]) => {
            const active = pathname === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${active ? "font-bold text-accent" : "text-muted"}`}
                >
                  <span className={`rounded-full px-4 py-0.5 ${active ? "bg-accent-soft" : ""}`}>
                    <Icon name={icon} className="size-5" />
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
