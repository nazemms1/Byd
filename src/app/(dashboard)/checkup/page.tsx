"use client";

import { FaultList } from "@/components/fault-list";
import { HealthGrid, HealthSummary } from "@/components/health-grid";
import { ShareReport } from "@/components/share-report";
import { Alert, Button, LinkButton, NotConnected, PageTitle, Panel } from "@/components/ui";
import { toCheckupReport } from "@/lib/checkup";
import { assessHealth } from "@/lib/health";
import { formatDate } from "@/lib/report";
import { diag, useDiag } from "@/lib/session/use-diag";
import { useActiveCar } from "@/lib/use-cars";

export default function CheckupPage() {
  const { status, faults, faultsBusy, faultsError, readings, source, simulated } = useDiag();
  const car = useActiveCar();
  const health = faults && assessHealth(readings, faults);

  return (
    <>
      <PageTitle title="الفحص الشامل">
        يقرأ أكواد الأعطال ولمبة المحرك والحرارة والجهد والبطارية، ثم يقيّم كل نظام ويعطيك خطوات الإصلاح.
      </PageTitle>
      {status === "idle" ? (
        <NotConnected icon="stethoscope" what="اتصل بالسيارة أولاً لبدء الفحص." />
      ) : (
        <>
          {faultsError && (
            <Alert tone="stop" title="لم تكتمل القراءة">
              {faultsError}
            </Alert>
          )}
          {health && status !== "lost" && <HealthSummary health={health} />}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              variant={faults ? "quiet" : "primary"}
              className="w-full sm:w-auto sm:px-10"
              onClick={() => void diag.readFaults()}
              disabled={status !== "connected" || faultsBusy}
            >
              {faultsBusy ? "جارٍ الفحص…" : faults ? "إعادة الفحص" : "بدء الفحص الشامل"}
            </Button>
            {faults && (
              <ShareReport
                label="إرسال التقرير للميكانيكي"
                name="byd-checkup.txt"
                text={() => toCheckupReport(car.name, { source, simulated, readings, faults })}
              />
            )}
            {faults && <p className="text-sm text-muted">آخر فحص: {formatDate(faults.readAt)}</p>}
          </div>
          {health && status !== "lost" && <HealthGrid health={health} />}
          {faults && (
            <Panel>
              <h2 className="mb-5 text-xl font-bold">الأكواد وخطوات الإصلاح</h2>
              <FaultList faults={faults} />
            </Panel>
          )}
          {faults && (
            <Panel className="flex flex-wrap items-center justify-between gap-4">
              <p className="max-w-prose leading-relaxed">
                <span className="font-semibold">أكمل الفحص بيدك:</span> السيارة لا ترسل مستوى الزيت والماء وسائل الفرامل، فافحصها من شاشة
                الصيانة.
              </p>
              <LinkButton href="/maintenance" variant="quiet">
                فحص السوائل
              </LinkButton>
            </Panel>
          )}
          <p className="text-sm leading-relaxed text-muted">
            الشرح إرشادي. أي تحذير أحمر في السيارة، أو عطل في الفرامل أو الجهد العالي، يعني التوقف ومراجعة فني.
          </p>
        </>
      )}
    </>
  );
}
