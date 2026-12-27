"use client";

import Link from "next/link";
import { CarArt } from "@/components/car-art";
import { HealthSummary, StatusBadge } from "@/components/health-grid";
import { Icon, type IconName } from "@/components/icons";
import { LinkButton, Panel } from "@/components/ui";
import { lastCheckup } from "@/lib/checkup";
import type { Session } from "@/lib/db/sessions";
import { summarizeFaults } from "@/lib/faults";
import { levelState, serviceStatus } from "@/lib/garage";
import { assessHealth } from "@/lib/health";
import { LEVEL_ITEMS, SERVICE_ITEMS } from "@/lib/maintenance-items";
import { explainDtc } from "@/lib/obd/dtc";
import { latestOdometer } from "@/lib/odometer";
import { formatDate } from "@/lib/report";
import { dailyStats, dayKey, pickSessions } from "@/lib/stats";
import { useActiveCar } from "@/lib/use-cars";
import { useGarage } from "@/lib/use-garage";
import { useNow } from "@/lib/use-now";
import { useSessions } from "@/lib/use-sessions";
import { useDiag } from "@/lib/session/use-diag";

const HERO_LINK = "inline-flex min-h-12 items-center justify-center rounded-xl px-6 font-semibold";

function Hero({ last }: { last: Session | undefined }) {
  const { status, readings } = useDiag();
  const { name, note } = useActiveCar();
  const { tankLitres } = useGarage();
  const live = status === "connected";
  const sample = last?.samples.at(-1);
  const values = live ? readings : (sample?.values ?? {});
  const { "012F": fuel, "015B": charge, "0105": coolant, "01A6": odometer } = values;
  const figures: [string, string | null, string][] = [
    ["الوقود", fuel === undefined ? null : ((fuel / 100) * tankLitres).toFixed(1), "لتر"],
    ["البطارية", charge === undefined ? null : charge.toFixed(0), "%"],
    ["حرارة المحرك", coolant === undefined ? null : coolant.toFixed(0), "°م"],
    ["العداد", odometer === undefined ? null : Math.round(odometer).toLocaleString("en"), "كم"],
  ];

  return (
    <section className="overflow-hidden rounded-3xl bg-brand text-white">
      <div className="grid items-center gap-x-6 gap-y-2 p-6 sm:p-8 md:grid-cols-2">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">
            <bdi>{name}</bdi>
          </h1>
          {note && <p className="mt-1 text-brand-muted">{note}</p>}
          <Link href="/cars" className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4">
            تبديل السيارة أو إضافة أخرى
          </Link>
        </div>
        <CarArt className="w-full md:row-span-2" />
        <div className="grid gap-3 sm:flex">
          <Link href={live ? "/checkup" : "/connect"} className={`${HERO_LINK} bg-white text-[#0a3450] hover:bg-white/90`}>
            {live ? "بدء الفحص الشامل" : "الاتصال بالسيارة"}
          </Link>
          <Link href={live ? "/live" : "/connection-check"} className={`${HERO_LINK} border border-white/30 hover:bg-white/10`}>
            {live ? "القراءات الحية" : "فحص مشكلة الاتصال"}
          </Link>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-white/15 sm:grid-cols-4">
        {figures.map(([label, value, unit]) => (
          <div key={label} className="bg-brand-deep px-6 py-4">
            <dt className="text-sm text-brand-muted">{label}</dt>
            <dd className="mt-0.5 text-2xl font-bold tabular-nums">
              <bdi>{value ?? "–"}</bdi> {value && <span className="text-sm font-normal text-brand-muted">{unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {!live && sample && (
        <p className="bg-brand-deep px-6 pb-4 text-sm text-brand-muted">
          آخر قراءة: {formatDate(sample.t)}
          {last?.simulated && "، من المحاكي وليست من سيارتك"}
        </p>
      )}
    </section>
  );
}

/** يظهر حين لا تكون السيارة متصلة: نتيجة آخر فحص وزر لفحص جديد. */
function LastCheckup({ sessions }: { sessions: Session[] }) {
  const found = lastCheckup(sessions);
  const action = (
    <LinkButton href="/connect" className="mt-4 w-full sm:w-auto sm:px-10">
      {found ? "فحص جديد" : "افحص السيارة"}
    </LinkButton>
  );
  if (!found) {
    return (
      <Panel>
        <h2 className="text-lg font-bold">آخر فحص</h2>
        <p className="mt-2 leading-relaxed text-muted">لم تُفحص السيارة بعد. الفحص يقرأ أكواد الأعطال ويقيّم أنظمتها.</p>
        {action}
      </Panel>
    );
  }
  const { session, values } = found;
  const { faults } = session;
  const codes = [...new Set([faults.stored, faults.pending, faults.permanent].flatMap((list) => list ?? []))];
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">آخر فحص</h2>
        <StatusBadge status={assessHealth(values, faults).overall} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {formatDate(faults.readAt)}
        {session.simulated && "، من المحاكي وليس من سيارتك"}
      </p>
      <p className="mt-3 font-semibold">{summarizeFaults(faults).text}</p>
      <ul className="mt-1 space-y-1 leading-relaxed">
        {codes.slice(0, 3).map((code) => (
          <li key={code}>
            <bdi>{code}</bdi>: {explainDtc(code).title}
          </li>
        ))}
      </ul>
      {action}
    </Panel>
  );
}

function CardLink({ href, icon, title, children }: { href: string; icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex gap-4 rounded-2xl border border-line bg-panel p-5 hover:bg-raised">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <Icon name={icon} />
      </span>
      <span className="min-w-0 leading-relaxed">
        <span className="block text-lg font-bold">{title}</span>
        <span className="block text-muted">{children}</span>
      </span>
    </Link>
  );
}

export default function HomePage() {
  const { status, readings, faults } = useDiag();
  const { sessions: all } = useSessions();
  const garage = useGarage();
  const now = useNow();
  const { sessions } = pickSessions(all ?? []);
  const today = now === null ? undefined : dailyStats(sessions).find((d) => d.day === dayKey(now));
  const odometer = latestOdometer(all ?? [], garage.odometer, garage.refuels);
  const states = now === null ? [] : SERVICE_ITEMS.map(([id]) => serviceStatus(garage.service[id], odometer, now).state);
  const due = states.filter((s) => s === "due").length;
  const levels = now === null ? [] : LEVEL_ITEMS.map(({ id }) => levelState(garage.levels[id], now));
  const low = levels.filter((s) => s === "low").length;
  const unchecked = levels.filter((s) => s === "unknown" || s === "stale").length;

  return (
    <>
      <Hero last={sessions.find((s) => s.samples.length > 0)} />
      {status === "connected" && faults && <HealthSummary health={assessHealth(readings, faults)} />}
      {status !== "connected" && all && <LastCheckup sessions={sessions} />}
      <div className="grid gap-4 md:grid-cols-2">
        <CardLink href="/stats" icon="chart" title="اليوم">
          {today
            ? `${today.km.toFixed(1)} كم، أقصى سرعة ${today.maxSpeed?.toFixed(0) ?? "–"} كم/س، عدد التسجيلات ${today.sessions}`
            : "لا تسجيلات اليوم. اتصل بالسيارة لبدء التسجيل."}
        </CardLink>
        <CardLink href="/maintenance" icon="drop" title="الزيوت والسوائل">
          {low ? `سوائل ناقصة: ${low}` : unchecked ? `تحتاج فحصاً: ${unchecked}` : "كل المستويات فُحصت وهي جيدة"}
        </CardLink>
        <CardLink href="/maintenance" icon="wrench" title="الصيانة">
          {due
            ? `صيانة حان موعدها: ${due}`
            : states.every((s) => s === "unknown")
              ? "سجّل آخر صيانة ليحسب التطبيق مواعيدك"
              : "لا صيانة مستحقة مما سجّلته"}
        </CardLink>
        <CardLink href="/fuel" icon="fuel" title="الوقود والصرفية">
          اللترات المتبقية، ومعدل الاستهلاك، وسجل التعبئة
        </CardLink>
        <CardLink href="/history" icon="history" title="السجل والتقارير">
          كل الجلسات السابقة مع تقرير جاهز للفني
        </CardLink>
        <CardLink href="/connection-check" icon="signal" title="فحص الاتصال">
          يحدد أين تتوقف مشكلة الاتصال وكيف تحلها
        </CardLink>
        <CardLink href="/control" icon="lock" title="التحكم بالسيارة">
          القفل والتكييف من تطبيق BYD الرسمي
        </CardLink>
        <CardLink href="/settings" icon="save" title="التطبيق والبيانات">
          الحساب والمزامنة والتثبيت على الهاتف
        </CardLink>
      </div>
      {all?.length === 0 && (
        <Panel>لا توجد بيانات بعد. اتصل بقارئ السيارة، أو جرّب المحاكي من شاشة الاتصال لترى كيف يعمل كل شيء.</Panel>
      )}
    </>
  );
}
