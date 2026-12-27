"use client";

import { useId, useRef, useState } from "react";
import { signOutOfCloud, syncNow, useCloud } from "@/lib/cloud/use-cloud";
import { diag, useDiag } from "@/lib/session/use-diag";
import { Icon } from "./icons";
import { Alert, Button } from "./ui";

/** زر الخروج مع تأكيد: من يخرج دون إنترنت لا يستطيع الدخول حتى يعود. */
export function SignOut({ iconOnly = false }: { iconOnly?: boolean }) {
  const { account } = useCloud();
  const session = useDiag().status;
  const dialog = useRef<HTMLDialogElement>(null);
  /** يتغير مع كل فتح أو إغلاق، فلا تُكمل محاولة أُلغيت */
  const attempt = useRef(0);
  const title = useId();
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unsynced, setUnsynced] = useState(false);

  const ask = () => {
    attempt.current++;
    setOffline(!navigator.onLine);
    setBusy(false);
    setUnsynced(false);
    dialog.current?.showModal();
  };

  const leave = async () => {
    const mine = attempt.current;
    setBusy(true);
    if (session !== "idle") await diag.disconnect();
    const synced = unsynced || (await syncNow());
    if (mine !== attempt.current) return;
    if (!synced) {
      setBusy(false);
      return setUnsynced(true);
    }
    dialog.current?.close();
    await signOutOfCloud();
  };

  return (
    <>
      {iconOnly ? (
        <button
          type="button"
          onClick={ask}
          aria-label="تسجيل الخروج"
          title="تسجيل الخروج"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
        >
          <Icon name="logout" className="size-5" />
        </button>
      ) : (
        <Button variant="quiet" onClick={ask}>
          تسجيل الخروج
        </Button>
      )}
      <dialog
        ref={dialog}
        aria-labelledby={title}
        onClose={() => attempt.current++}
        className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border border-line bg-panel p-5 text-start text-base text-ink backdrop:bg-black/60"
      >
        <h2 id={title} className="text-lg font-bold">
          تسجيل الخروج؟
        </h2>
        <p className="mt-2 font-semibold">
          <bdi>{account?.name}</bdi>
        </p>
        <p className="mt-2 leading-relaxed">
          {offline ? "أنت غير متصل بالإنترنت، فلن تستطيع الدخول من جديد حتى يعود." : "ستحتاج إلى الإنترنت وكلمة المرور للدخول من جديد."}
        </p>
        {session !== "idle" && session !== "error" && <p className="mt-2 leading-relaxed">سينتهي الاتصال بالقارئ.</p>}
        {unsynced && (
          <div className="mt-4">
            <Alert tone="soon">لم تُرفع آخر بياناتك بعد. إن دخل شخص آخر من هذا الجهاز فستضيع. الأفضل أن تنتظر عودة الإنترنت.</Alert>
          </div>
        )}
        {/* الإلغاء أولاً، فيقع عليه التركيز عند الفتح */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="quiet" onClick={() => dialog.current?.close()}>
            إلغاء
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void leave()}>
            {busy ? "لحظة…" : unsynced ? "الخروج رغم ذلك" : "تسجيل الخروج"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
