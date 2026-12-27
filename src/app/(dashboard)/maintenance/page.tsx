"use client";

import { DateField, NumberField } from "@/components/fields";
import { Icon } from "@/components/icons";
import { Button, LinkButton, PageTitle, Panel } from "@/components/ui";
import { googleCalendarUrl, serviceEvents, toIcs, type ServiceEvent } from "@/lib/calendar";
import { download } from "@/lib/download";
import { levelState, serviceStatus, type LevelState, type ServiceId, type ServiceRecord, type ServiceStatus } from "@/lib/garage";
import { LEVEL_ITEMS, SERVICE_ITEMS } from "@/lib/maintenance-items";
import { latestOdometer } from "@/lib/odometer";
import { dayKey } from "@/lib/stats";
import { useActiveCar } from "@/lib/use-cars";
import { updateGarage, useGarage } from "@/lib/use-garage";
import { useNow } from "@/lib/use-now";
import { useSessions } from "@/lib/use-sessions";

const LEVEL: Record<LevelState, { label: string; className: string }> = {
  unknown: { label: "لم يُفحص", className: "bg-raised text-muted" },
  stale: { label: "حان وقت فحصه", className: "bg-soon-soft text-soon" },
  ok: { label: "جيد", className: "bg-ok-soft text-ok" },
  low: { label: "ناقص", className: "bg-stop-soft text-stop" },
};

const SERVICE: Record<ServiceStatus["state"], string> = {
  unknown: "bg-raised text-muted",
  ok: "bg-ok-soft text-ok",
  soon: "bg-soon-soft text-soon",
  due: "bg-stop-soft text-stop",
};

const BADGE = "shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold";
const ROW = "flex min-h-16 list-none items-center gap-3 px-4 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden";

function serviceText({ state, kmLeft, daysLeft }: ServiceStatus) {
  if (state === "unknown") return "سجّل آخر صيانة";
  if (state === "due") return "حان الموعد";
  const parts = [
    kmLeft !== null && `${Math.round(kmLeft).toLocaleString("en")} كم`,
    daysLeft !== null && (daysLeft > 60 ? `${Math.round(daysLeft / 30)} شهراً` : `${daysLeft} يوماً`),
  ];
  return `بعد ${parts.filter(Boolean).join(" أو ")}`;
}

const setService = (id: ServiceId, patch: Partial<ServiceRecord>) =>
  updateGarage((g) => ({ ...g, service: { ...g.service, [id]: { ...g.service[id], ...patch } } }));

interface ServiceRowProps {
  id: ServiceId;
  name: string;
  odometer: number | null;
  now: number;
  event: ServiceEvent | undefined;
}

function ServiceRow({ id, name, odometer, now, event }: ServiceRowProps) {
  const record = useGarage().service[id];
  const status = serviceStatus(record, odometer, now);
  return (
    <details className="group border-t border-line first:border-t-0">
      <summary className={ROW}>
        <span className="flex-1 font-semibold">{name}</span>
        <span className={`${BADGE} ${SERVICE[status.state]}`}>{serviceText(status)}</span>
        <Icon name="chevron" className="size-5 text-muted group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 px-4 pt-2 pb-5 sm:grid-cols-2 sm:px-5">
        <NumberField label="العداد عند آخر صيانة (كم)" value={record.km} onChange={(km) => setService(id, { km })} />
        <DateField label="تاريخ آخر صيانة" max={dayKey(now)} value={record.date} onChange={(date) => setService(id, { date })} />
        <NumberField label="تتكرر كل (كم)" min={1} value={record.everyKm} onChange={(v) => v && setService(id, { everyKm: v })} />
        {record.everyMonths !== null && (
          <NumberField label="أو كل (شهر)" min={1} value={record.everyMonths} onChange={(v) => v && setService(id, { everyMonths: v })} />
        )}
        <Button variant="quiet" className="sm:justify-self-start" onClick={() => setService(id, { km: odometer ?? record.km, date: dayKey(now) })}>
          تمّت اليوم
        </Button>
        {event && (
          <LinkButton href={googleCalendarUrl(event)} target="_blank" rel="noreferrer" variant="quiet" className="sm:justify-self-start">
            أضف إلى تقويم Google
          </LinkButton>
        )}
      </div>
    </details>
  );
}

export default function MaintenancePage() {
  const garage = useGarage();
  const car = useActiveCar();
  const now = useNow();
  const { sessions } = useSessions();
  const odometer = latestOdometer(sessions ?? [], garage.odometer, garage.refuels);
  if (now === null) return <PageTitle title="الصيانة والسوائل" />;
  const events = serviceEvents(garage, car.name, now);

  return (
    <>
      <PageTitle title="الصيانة والسوائل">
        السيارة لا ترسل مستوى الزيت والماء عبر القارئ، لذا تفحصها بنفسك وتسجّلها هنا، ويذكّرك التطبيق كل 30 يوماً.
      </PageTitle>

      <section className="overflow-hidden rounded-2xl border border-line bg-panel">
        <h2 className="border-b border-line p-4 text-lg font-bold sm:px-5">مستوى الزيوت والماء</h2>
        {LEVEL_ITEMS.map(({ id, name, how, whenLow }) => {
          const state = levelState(garage.levels[id], now);
          const mark = (low: boolean) => updateGarage((g) => ({ ...g, levels: { ...g.levels, [id]: { low, at: Date.now() } } }));
          return (
            <details key={id} className="group border-t border-line first-of-type:border-t-0">
              <summary className={ROW}>
                <Icon name={id === "tyres" ? "gauge" : "drop"} className="size-5 text-accent" />
                <span className="flex-1 font-semibold">{name}</span>
                <span className={`${BADGE} ${LEVEL[state].className}`}>{LEVEL[state].label}</span>
                <Icon name="chevron" className="size-5 text-muted group-open:rotate-180" />
              </summary>
              <div className="px-4 pt-1 pb-5 leading-relaxed sm:px-5">
                <p className="max-w-prose">{how}</p>
                {state === "low" && <p className="mt-3 max-w-prose rounded-xl bg-stop-soft p-3">{whenLow}</p>}
                <div className="mt-4 grid grid-cols-2 gap-3 sm:flex">
                  <Button variant="quiet" onClick={() => mark(false)}>
                    المستوى جيد
                  </Button>
                  <Button variant="danger" onClick={() => mark(true)}>
                    المستوى ناقص
                  </Button>
                </div>
              </div>
            </details>
          );
        })}
      </section>

      <Panel>
        <h2 className="text-lg font-bold">بيانات السيارة</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <NumberField
            label="قراءة العداد الحالية (كم)"
            value={garage.odometer}
            placeholder={odometer ? String(Math.round(odometer)) : undefined}
            onChange={(km) => updateGarage((g) => ({ ...g, odometer: km }))}
          />
          <NumberField
            label="سعة خزان الوقود (لتر)"
            min={1}
            value={garage.tankLitres}
            onChange={(litres) => litres && updateGarage((g) => ({ ...g, tankLitres: litres }))}
          />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          65 لتراً هي السعة المنشورة لنسخة Seal 05 DM-i الصينية. نسخ أخرى سعتها 48 لتراً، فتحقق من دليل سيارتك.
        </p>
      </Panel>

      <section className="overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="border-b border-line p-4 sm:px-5">
          <h2 className="text-lg font-bold">مواعيد الصيانة</h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
            الفترات المبدئية من جدول BYD لطراز Seal U DM-i، لأن جدول Seal 05 غير متوفر لدينا. عدّلها حسب دليل سيارتك، وقد يوصي بفترات أقصر.
          </p>
          {events.length > 0 ? (
            <Button
              variant="quiet"
              className="mt-3 w-full sm:w-auto"
              onClick={() => download("byd-maintenance.ics", "text/calendar;charset=utf-8", toIcs(events, Date.now()))}
            >
              أضف المواعيد إلى التقويم
            </Button>
          ) : (
            <p className="mt-2 text-sm text-muted">سجّل تاريخ آخر صيانة لتضيف مواعيدها إلى تقويم هاتفك.</p>
          )}
          <p className="mt-2 text-sm text-muted">البنود التي تُحسب بالكيلومترات وحدها لا تدخل التقويم.</p>
        </div>
        {SERVICE_ITEMS.map(([id, name]) => (
          <ServiceRow key={id} id={id} name={name} odometer={odometer} now={now} event={events.find((e) => e.id === id)} />
        ))}
      </section>
    </>
  );
}
