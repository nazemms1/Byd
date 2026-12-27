"use client";

import { useState } from "react";
import { shareText, type ShareOutcome } from "@/lib/share";
import { Button } from "./ui";

const DONE: Record<ShareOutcome, string> = {
  shared: "أُرسل التقرير.",
  copied: "نُسخ التقرير. الصقه في واتساب أو أي محادثة.",
  cancelled: "",
  failed: "تعذّرت المشاركة والنسخ من هذا المتصفح.",
};

/** يرسل تقريراً عبر قائمة المشاركة في الهاتف. التقرير المرسل لا يحمل رقم الهيكل. */
export function ShareReport({ label, name, text }: { label: string; name: string; text: () => string }) {
  const [note, setNote] = useState("");
  return (
    <div className="contents">
      <Button onClick={async () => setNote(DONE[await shareText(name, text())])}>{label}</Button>
      <p role="status" className="text-sm text-muted empty:hidden">
        {note}
      </p>
    </div>
  );
}
