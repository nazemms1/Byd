"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Alert, Button, LinkButton, PageTitle, Panel } from "@/components/ui";
import { BleTransport, bluetoothSupport } from "@/lib/obd/ble";
import { checkConnection, type CheckResult, type CheckStep } from "@/lib/obd/connection-check";
import { useDiag } from "@/lib/session/use-diag";

const MARK: Record<CheckStep["status"], { className: string; icon: "check" | "alert" | null; label: string }> = {
  pass: { className: "bg-ok-soft text-ok", icon: "check", label: "نجحت" },
  fail: { className: "bg-stop-soft text-stop", icon: "alert", label: "توقفت هنا" },
  skipped: { className: "bg-raised text-muted", icon: null, label: "لم تُفحص" },
};

const logText = ({ steps, log }: CheckResult) =>
  [
    ...steps.map((s) => `${s.id}: ${s.status}${s.detail ? ` (${s.detail})` : ""}`),
    "",
    ...log.map((e) => `${e.command} [${e.ms}ms] ${JSON.stringify(e.reply)}`),
  ].join("\n");

export default function ConnectionCheckPage() {
  const { status } = useDiag();
  const [result, setResult] = useState<CheckResult | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const inUse = status === "connected" || status === "connecting";

  const run = async () => {
    setRunning(true);
    setCopied(false);
    const support = bluetoothSupport(navigator, window.isSecureContext);
    // سؤال سريع لا يُسقط إذن الضغطة الذي تحتاجه نافذة اختيار القارئ
    const available = support === "ok" ? await navigator.bluetooth.getAvailability?.().catch(() => null) : null;
    setResult(await checkConnection({ support, available: available ?? null }, new BleTransport({ bluetooth: navigator.bluetooth })));
    setRunning(false);
  };

  const failed = result?.steps.find((s) => s.status === "fail");

  return (
    <>
      <PageTitle title="فحص الاتصال">
        يجرّب كل حلقة بين المتصفح والسيارة بالترتيب، ويخبرك أين توقفت وماذا تفعل.
      </PageTitle>
      {inUse ? (
        <Alert tone="ok" title="الاتصال يعمل الآن">
          <p>أنهِ الجلسة الجارية أولاً إن أردت إعادة فحص الاتصال.</p>
          <LinkButton href="/connect" variant="quiet" className="mt-3">
            الجلسة الجارية
          </LinkButton>
        </Alert>
      ) : (
        <Button className="sm:self-start sm:px-10" onClick={() => void run()} disabled={running}>
          {running ? "جارٍ الفحص…" : result ? "إعادة الفحص" : "بدء فحص الاتصال"}
        </Button>
      )}
      {failed && (
        <Alert tone="stop" title={`المشكلة عند: ${failed.title}`}>
          <p>{failed.detail}</p>
          <p className="mt-1 font-semibold">الحل: {failed.fix}</p>
        </Alert>
      )}
      {result && !failed && (
        <Alert tone="ok" title="الاتصال سليم بالكامل">
          <LinkButton href="/connect" className="mt-2">
            الاتصال بالسيارة
          </LinkButton>
        </Alert>
      )}
      {result && (
        <Panel>
          <ol className="divide-y divide-line">
            {result.steps.map((step) => {
              const { className, icon, label } = MARK[step.status];
              return (
                <li key={step.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${className}`}>
                    {icon && <Icon name={icon} className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{step.title}</span>
                    {step.status === "pass" && step.detail && <span className="block text-sm text-muted">{step.detail}</span>}
                  </span>
                  <span className="shrink-0 text-sm text-muted">{label}</span>
                </li>
              );
            })}
          </ol>
          <Button
            variant="quiet"
            className="mt-5 w-full sm:w-auto"
            onClick={() => navigator.clipboard.writeText(logText(result)).then(() => setCopied(true), () => setCopied(false))}
          >
            {copied ? "نُسخ السجل التقني" : "نسخ السجل التقني للمساعدة"}
          </Button>
          <p className="mt-2 text-sm text-muted">السجل يحوي أوامر القارئ وردودها فقط، دون رقم الهيكل.</p>
        </Panel>
      )}
      <Panel>
        <h2 className="text-lg font-bold">قبل الفحص</h2>
        <ul className="mt-3 list-inside list-disc space-y-1.5 leading-relaxed marker:text-accent">
          <li>القارئ موصول بمنفذ OBD2 ولمبته مضاءة.</li>
          <li>السيارة متوقفة وفي وضع التشغيل READY.</li>
          <li>لا يوجد تطبيق آخر متصل بالقارئ، مثل Car Scanner.</li>
        </ul>
      </Panel>
    </>
  );
}
