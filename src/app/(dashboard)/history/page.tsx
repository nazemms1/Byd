"use client";

import { useState } from "react";
import { FaultList } from "@/components/fault-list";
import { Icon } from "@/components/icons";
import { ShareReport } from "@/components/share-report";
import { Alert, Button, PageTitle, Panel } from "@/components/ui";
import { removeSession } from "@/lib/cloud/use-cloud";
import type { Session } from "@/lib/db/sessions";
import { download } from "@/lib/download";
import { summarizeFaults } from "@/lib/faults";
import { formatDate, toJsonReport, toTextReport } from "@/lib/report";
import { useDiag } from "@/lib/session/use-diag";
import { useActiveCar } from "@/lib/use-cars";
import { useSessions } from "@/lib/use-sessions";

const BADGE = {
  stop: "bg-stop-soft text-stop",
  soon: "bg-soon-soft text-soon",
  monitor: "bg-accent-soft text-accent",
  ok: "bg-ok-soft text-ok",
};

function FaultBadge({ faults }: Pick<Session, "faults">) {
  if (!faults) return <span className="text-sm text-muted">لم تُفحص الأعطال</span>;
  const { worst, incomplete, text } = summarizeFaults(faults);
  const tone = worst ?? (incomplete ? "soon" : "ok");
  return <span className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${BADGE[tone]}`}>{text}</span>;
}

function SessionRow({ session, active, onDelete }: { session: Session; active: boolean; onDelete: () => void }) {
  const [includeVin, setIncludeVin] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const name = `byd-${new Date(session.startedAt).toISOString().slice(0, 16).replace(/[:T]/g, "-")}`;
  const options = { includeVin, carName: useActiveCar().name };

  return (
    <details className="group border-t border-line first:border-t-0">
      <summary className="flex list-none items-center gap-4 p-4 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="min-w-0">
            <span className="block font-semibold">{session.source}</span>
            <span className="mt-0.5 block text-sm text-muted">
              {formatDate(session.startedAt)}، القراءات: {session.samples.length}
            </span>
          </span>
          <FaultBadge faults={session.faults} />
        </span>
        <Icon name="chevron" className="size-5 text-muted group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-5 border-t border-line p-4 sm:p-5">
        {session.faults && <FaultList faults={session.faults} />}
        {session.vin && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-accent"
              checked={includeVin}
              onChange={(e) => setIncludeVin(e.target.checked)}
            />
            تضمين رقم الهيكل في الملف المحفوظ
          </label>
        )}
        <ShareReport label="إرسال التقرير" name={`${name}.txt`} text={() => toTextReport(session, { carName: options.carName })} />
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <Button variant="quiet" onClick={() => download(`${name}.txt`, "text/plain;charset=utf-8", toTextReport(session, options))}>
            تقرير نصي
          </Button>
          <Button variant="quiet" onClick={() => download(`${name}.json`, "application/json", toJsonReport(session, options))}>
            ملف JSON
          </Button>
          {!active && !confirming && (
            <Button variant="danger" className="col-span-2 sm:ms-auto" onClick={() => setConfirming(true)}>
              حذف الجلسة
            </Button>
          )}
          {!active && confirming && (
            <>
              <Button variant="danger" className="sm:ms-auto" onClick={onDelete}>
                تأكيد الحذف
              </Button>
              <Button variant="quiet" onClick={() => setConfirming(false)}>
                إبقاء الجلسة
              </Button>
            </>
          )}
        </div>
        {active && <p className="text-sm text-muted">هذه الجلسة جارية الآن. أنهها من شاشة الاتصال لتتمكن من حذفها.</p>}
      </div>
    </details>
  );
}

export default function HistoryPage() {
  const { sessionId } = useDiag();
  const { sessions, failed } = useSessions();
  const [deleteFailed, setDeleteFailed] = useState(false);
  const car = useActiveCar();

  const remove = (id: string) =>
    removeSession(id).then(
      () => setDeleteFailed(false),
      () => setDeleteFailed(true),
    );

  return (
    <>
      <PageTitle title="السجل">جلسات السيارة المختارة: {car.name}.</PageTitle>
      {deleteFailed && <Alert tone="stop">تعذّر حذف الجلسة.</Alert>}
      {failed && <Alert tone="stop">تعذّر الوصول إلى السجل المحفوظ على هذا الجهاز.</Alert>}
      {!failed && sessions === null && <p className="text-muted">جارٍ التحميل…</p>}
      {sessions?.length === 0 && <Panel>لا جلسات محفوظة بعد. تُحفظ الجلسة تلقائياً عند الاتصال.</Panel>}
      {sessions && sessions.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          {sessions.map((s) => (
            <SessionRow key={s.id} session={s} active={s.id === sessionId} onDelete={() => void remove(s.id)} />
          ))}
        </div>
      )}
    </>
  );
}
