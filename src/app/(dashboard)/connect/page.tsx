"use client";

import { useState } from "react";
import { LogActions } from "@/components/log-actions";
import { ReaderPanel } from "@/components/reader-panel";
import { Alert, Button, LinkButton, PageTitle, Panel } from "@/components/ui";
import { fixFor } from "@/lib/obd/connection-check";
import { MockTransport, SCENARIOS, type ScenarioId } from "@/lib/obd/mock";
import { useScreenAwake } from "@/lib/use-keep-awake";
import { useActiveCar } from "@/lib/use-cars";
import { diag, useDiag, useHasLog } from "@/lib/session/use-diag";

function CurrentSession() {
  const { adapter, source, supported, simulated } = useDiag();
  const hasLog = useHasLog();
  const awake = useScreenAwake();
  const car = useActiveCar();
  const rows = [
    ["السيارة", car.name],
    ["المصدر", source],
    ["القارئ", adapter],
    ["القراءات المتاحة", supported.length],
  ];
  return (
    <>
      <PageTitle title="الجلسة الجارية">تُحفظ القراءات تلقائياً في السجل.</PageTitle>
      <Panel>
        <dl className="grid gap-5 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="mt-1 text-lg font-semibold">
                <bdi>{value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 max-w-prose text-sm leading-relaxed text-muted">
          {awake
            ? "الشاشة ستبقى مضاءة حتى تنهي الجلسة. أبقِ التطبيق ظاهراً، فالانتقال إلى تطبيق آخر قد يوقف التسجيل."
            : "لم يسمح المتصفح بإبقاء الشاشة مضاءة. أوقف توفير البطارية أو أطل مدة إضاءة الشاشة، لأن انطفاءها قد يوقف التسجيل."}
        </p>
        {!simulated && hasLog && (
          <div className="mt-5 border-t border-line pt-5">
            <p className="mb-3">إن ظهرت قراءة غريبة أو انقطع الاتصال، أرسل السجل لمعرفة السبب.</p>
            <LogActions />
          </div>
        )}
        <div className="mt-6 grid gap-3 border-t border-line pt-5 sm:flex">
          <LinkButton href="/checkup">الفحص الشامل</LinkButton>
          <LinkButton href="/live" variant="quiet">
            القراءات الحية
          </LinkButton>
          <Button variant="danger" className="sm:ms-auto" onClick={() => void diag.disconnect()}>
            إنهاء الجلسة
          </Button>
        </div>
      </Panel>
    </>
  );
}

export default function ConnectPage() {
  const { status, error, errorStage } = useDiag();
  const hasLog = useHasLog();
  const car = useActiveCar();
  const [selected, setSelected] = useState<ScenarioId>("healthy");
  if (status === "connected" || status === "lost") return <CurrentSession />;

  const connecting = status === "connecting";
  // بعد الفشل يظهر السجل تحت رسالة الخطأ مباشرة
  const logPanel = hasLog && (
    <Panel>
      <h2 className="mb-3 text-lg font-bold">سجل آخر اتصال بالقارئ</h2>
      <LogActions />
    </Panel>
  );
  const connect = () => {
    const scenario = SCENARIOS.find((s) => s.id === selected)!;
    void diag.connect(new MockTransport(selected), { label: `محاكي: ${scenario.name}`, simulated: true });
  };

  return (
    <>
      <PageTitle title="الاتصال">
        اتصل بقارئ السيارة، أو جرّب التطبيق على المحاكي. لا تستخدمه أثناء القيادة.
      </PageTitle>
      <Panel className="flex items-center gap-4">
        <p className="flex-1">
          <span className="block text-sm text-muted">ستُحفظ الجلسة باسم</span>
          <bdi className="text-lg font-bold">{car.name}</bdi>
        </p>
        <LinkButton href="/cars" variant="quiet">
          تغيير السيارة
        </LinkButton>
      </Panel>
      {status === "error" && (
        <Alert tone="stop" title="تعذّر الاتصال">
          <p>{error}</p>
          {errorStage && <p className="mt-1 font-semibold">الحل: {fixFor(errorStage)}</p>}
          <LinkButton href="/connection-check" variant="quiet" className="mt-3">
            فحص المشكلة خطوة خطوة
          </LinkButton>
        </Alert>
      )}
      {status === "error" && logPanel}
      <ReaderPanel />
      {status !== "error" && logPanel}
      <div className="mt-3">
        <h2 className="text-lg font-bold">المحاكي</h2>
        <p className="mt-1 text-muted">قيم افتراضية للتجربة، وليست من سيارتك.</p>
      </div>
      <fieldset disabled={connecting}>
        <legend className="sr-only">سيناريو المحاكي</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {SCENARIOS.map((s) => (
            <label
              key={s.id}
              className="flex cursor-pointer items-center gap-4 rounded-2xl border border-line bg-panel p-4 hover:bg-raised has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-3 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="scenario"
                className="size-5 shrink-0 accent-accent outline-none"
                checked={selected === s.id}
                onChange={() => setSelected(s.id)}
              />
              <span>
                <span className="block font-semibold">{s.name}</span>
                <span className="mt-0.5 block text-sm text-muted">{s.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Button variant="quiet" onClick={connect} disabled={connecting} className="sm:self-start sm:px-10">
        بدء المحاكاة
      </Button>
    </>
  );
}
