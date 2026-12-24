"use client";

import { useState, type ChangeEvent } from "react";
import { AccountPanel } from "@/components/account-panel";
import { Alert, Button, PageTitle, Panel, type Tone } from "@/components/ui";
import { createBackup, parseBackup, sessionsToRestore } from "@/lib/backup";
import { restoreCars } from "@/lib/cars";
import { listSessions, saveSession } from "@/lib/db/sessions";
import { download } from "@/lib/download";
import { formatDate } from "@/lib/report";
import { dayKey } from "@/lib/stats";
import { changeCars, readCars } from "@/lib/use-cars";
import { install, useInstall } from "@/lib/use-install";

function InstallPanel() {
  const state = useInstall();
  return (
    <Panel>
      <h2 className="text-lg font-bold">التثبيت على الجهاز</h2>
      <p className="mt-2 max-w-prose leading-relaxed text-muted">
        {state === "installed"
          ? "التطبيق مثبّت، ويفتح دون إنترنت."
          : "يظهر كتطبيق مستقل بأيقونته، ويفتح دون إنترنت بعد أول زيارة."}
      </p>
      {state === "ready" && (
        <Button className="mt-4 w-full sm:w-auto sm:px-10" onClick={() => void install()}>
          تثبيت التطبيق
        </Button>
      )}
      {state === "manual" && (
        <p className="mt-3 leading-relaxed">من قائمة Chrome (النقاط الثلاث) اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت».</p>
      )}
    </Panel>
  );
}

function BackupPanel() {
  const [result, setResult] = useState<{ tone: Tone; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const attempt = async (action: () => Promise<string>) => {
    setBusy(true);
    setResult(null);
    try {
      setResult({ tone: "ok", text: await action() });
    } catch (error) {
      const text = error instanceof Error && /[\u0600-\u06FF]/.test(error.message) ? error.message : "تعذّر الوصول إلى بيانات هذا الجهاز.";
      setResult({ tone: "stop", text });
    }
    setBusy(false);
  };

  const save = () =>
    attempt(async () => {
      const now = Date.now();
      const sessions = await listSessions();
      download(`byd-backup-${dayKey(now)}.json`, "application/json", createBackup(sessions, Object.values(readCars().cars), now));
      return `جُهّز ملف النسخة، وعدد الجلسات فيه ${sessions.length}. احفظه خارج هذا الجهاز أيضاً.`;
    });

  const restore = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // للسماح باختيار الملف نفسه مرة أخرى
    if (!file) return;
    void attempt(async () => {
      const backup = parseBackup(await file.text());
      const missing = sessionsToRestore(await listSessions(), backup.sessions);
      for (const session of missing) await saveSession(session);
      changeCars((store) => restoreCars(store, backup.cars, Date.now()));
      return `استُعيدت نسخة ${formatDate(backup.createdAt)}. الجلسات المضافة: ${missing.length} من ${backup.sessions.length}.`;
    });
  };

  return (
    <Panel>
      <h2 className="text-lg font-bold">النسخة الاحتياطية</h2>
      <p className="mt-2 max-w-prose leading-relaxed text-muted">
        ملف تحتفظ به بنفسك، نسخة إضافية فوق المزامنة. يشمل السيارات والجلسات والأعطال والصيانة والتعبئات.
      </p>
      <div className="mt-4 grid gap-3 sm:flex">
        <Button onClick={() => void save()} disabled={busy}>
          حفظ نسخة احتياطية
        </Button>
        <label className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line px-5 font-semibold hover:bg-raised has-disabled:opacity-50 has-focus-visible:outline-3 has-focus-visible:outline-accent">
          استعادة من ملف
          <input type="file" accept="application/json,.json" className="sr-only" onChange={restore} disabled={busy} />
        </label>
      </div>
      {result && (
        <div className="mt-4">
          <Alert tone={result.tone}>{result.text}</Alert>
        </div>
      )}
      <ul className="mt-4 list-inside list-disc space-y-1.5 text-sm leading-relaxed text-muted">
        <li>الاستعادة تضيف ولا تحذف شيئاً من هذا الجهاز.</li>
        <li>الملف يحوي رقم الهيكل إن قرأه التطبيق، فلا ترسله إلى أحد. للفني استخدم التقرير من السجل.</li>
      </ul>
    </Panel>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageTitle title="التطبيق والبيانات" />
      <AccountPanel />
      <InstallPanel />
      <BackupPanel />
    </>
  );
}
