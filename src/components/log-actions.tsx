"use client";

import { useState } from "react";
import { connectionLog } from "@/lib/session/use-diag";
import { shareText, type ShareOutcome } from "@/lib/share";
import { Button } from "./ui";

const DONE: Record<ShareOutcome, string> = {
  shared: "أُرسل السجل.",
  copied: "نُسخ السجل. الصقه في أي محادثة.",
  cancelled: "",
  failed: "تعذّرت المشاركة والنسخ من هذا المتصفح.",
};

export function LogActions() {
  const [note, setNote] = useState("");
  const share = async () => {
    const text = connectionLog.text();
    if (text) setNote(DONE[await shareText("byd-reader-log.txt", text)]);
  };
  const copy = () =>
    navigator.clipboard.writeText(connectionLog.text() ?? "").then(
      () => setNote(DONE.copied),
      () => setNote(DONE.failed),
    );
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <Button variant="quiet" onClick={() => void share()}>
          مشاركة سجل الاتصال
        </Button>
        <Button variant="quiet" onClick={() => void copy()}>
          نسخ
        </Button>
      </div>
      <p role="status" className="mt-2 text-sm text-muted">
        {note || "السجل يحوي أوامر القارئ وردودها، دون رقم الهيكل."}
      </p>
    </div>
  );
}
