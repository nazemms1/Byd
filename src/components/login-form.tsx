"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type ComponentProps } from "react";
import { authMessage, credentialsProblem, type AuthMode } from "@/lib/cloud/auth";
import { enterCloud, loadFirebase, useCloud } from "@/lib/cloud/use-cloud";
import { Button } from "./ui";

const TEXT: Record<AuthMode, { title: string; hint: string; action: string; busy: string }> = {
  signin: { title: "تسجيل الدخول", hint: "أهلاً بك. ادخل للوصول إلى سياراتك.", action: "دخول", busy: "جارٍ الدخول…" },
  signup: { title: "إنشاء حساب", hint: "حساب واحد يجمع سياراتك وفحوصاتها.", action: "إنشاء الحساب", busy: "جارٍ إنشاء الحساب…" },
  reset: { title: "استعادة كلمة المرور", hint: "نرسل إلى بريدك رابطاً لاختيار كلمة مرور جديدة.", action: "إرسال الرابط", busy: "جارٍ الإرسال…" },
};

const LINK = "min-h-11 font-semibold text-accent underline-offset-4 hover:underline";

function Field({ label, ...props }: { label: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input id={id} className="mt-1.5 min-h-13 w-full rounded-xl border border-line bg-panel px-4" {...props} />
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const { account, error: cloudError } = useCloud();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const text = TEXT[mode];
  const shownError = error ?? cloudError;

  useEffect(() => {
    if (account) router.replace("/");
  }, [account, router]);

  const change = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setSent(false);
  };

  const submit = async () => {
    const problem = credentialsProblem(mode, { name, email, password });
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      const firebase = await loadFirebase();
      if (mode === "reset") {
        await firebase.sendReset(email.trim());
        setSent(true);
      } else {
        const enter = mode === "signin" ? firebase.signIn : firebase.signUp;
        await enterCloud(await enter({ name: name.trim(), email: email.trim(), password }));
      }
    } catch (e) {
      setError(authMessage(e));
    }
    setBusy(false);
  };

  return (
    <div className="w-full max-w-md">
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-2 text-muted">{text.hint}</p>
      <form
        noValidate
        className="mt-7 grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {mode === "signup" && <Field label="الاسم" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
        <Field
          label="البريد الإلكتروني"
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {mode !== "reset" && (
          <div>
            <Field
              label="كلمة المرور"
              type={visible ? "text" : "password"}
              dir="ltr"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
                <input type="checkbox" className="size-5 accent-accent" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
                إظهار كلمة المرور
              </label>
              {mode === "signin" && (
                <button type="button" className={LINK} onClick={() => change("reset")}>
                  نسيت كلمة المرور؟
                </button>
              )}
            </div>
          </div>
        )}
        {shownError && (
          <p role="alert" className="rounded-xl bg-stop-soft p-3 leading-relaxed text-stop">
            {shownError}
          </p>
        )}
        {sent && (
          <p role="status" className="rounded-xl bg-ok-soft p-3 leading-relaxed text-ok">
            إن كان لهذا البريد حساب فستصلك رسالة بعد قليل. راجع مجلد الرسائل غير المرغوبة أيضاً.
          </p>
        )}
        <Button type="submit" disabled={busy} className="min-h-13 text-lg">
          {busy ? text.busy : text.action}
        </Button>
      </form>
      <p className="mt-6 flex flex-wrap items-center gap-x-2 border-t border-line pt-4">
        {mode === "signin" ? "ليس لديك حساب؟" : "لديك حساب؟"}
        <button type="button" className={LINK} onClick={() => change(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "إنشاء حساب" : "تسجيل الدخول"}
        </button>
      </p>
    </div>
  );
}
