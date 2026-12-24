"use client";

import { useState } from "react";
import { signOutOfCloud, syncNow, useCloud, type CloudState } from "@/lib/cloud/use-cloud";
import { formatDate } from "@/lib/report";
import { diag, useDiag } from "@/lib/session/use-diag";
import { Alert, Button, Panel } from "./ui";

function statusText({ status, lastAt }: CloudState) {
  if (status === "syncing") return "جارٍ المزامنة…";
  if (status === "offline") return "لا إنترنت الآن. ستكتمل المزامنة عند عودته.";
  return lastAt ? `آخر مزامنة: ${formatDate(lastAt)}` : "لم تكتمل أي مزامنة بعد.";
}

export function AccountPanel() {
  const cloud = useCloud();
  const { account, status, error } = cloud;
  const session = useDiag().status;
  const [warned, setWarned] = useState(false);

  const leave = async () => {
    if (session !== "idle") await diag.disconnect();
    if (!warned && !(await syncNow())) return setWarned(true);
    await signOutOfCloud();
  };

  return (
    <Panel>
      <h2 className="text-lg font-bold">الحساب والمزامنة</h2>
      <p className="mt-2 font-semibold">{account?.name}</p>
      <p role="status" className="mt-1 text-muted">
        {statusText(cloud)}
      </p>
      {error && (
        <div className="mt-4">
          <Alert tone="stop">{error}</Alert>
        </div>
      )}
      {warned && (
        <div className="mt-4">
          <Alert tone="soon">لم تُرفع آخر بياناتك بعد. إن دخل شخص آخر من هذا الجهاز فستضيع. الأفضل أن تنتظر عودة الإنترنت.</Alert>
        </div>
      )}
      <div className="mt-4 grid gap-3 sm:flex">
        <Button onClick={() => void syncNow()} disabled={status === "syncing"}>
          مزامنة الآن
        </Button>
        <Button variant={warned ? "danger" : "quiet"} onClick={() => void leave()}>
          {warned ? "الخروج رغم ذلك" : "تسجيل الخروج"}
        </Button>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-muted">لا يُرفع رقم الهيكل ولا جلسات المحاكي.</p>
    </Panel>
  );
}
