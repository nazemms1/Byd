"use client";

import { useState, useSyncExternalStore } from "react";
import { BleTransport, bluetoothSupport, normalizeServiceId, type BluetoothSupport } from "@/lib/obd/ble";
import { diag, useDiag } from "@/lib/session/use-diag";
import { Button, Panel } from "./ui";

const PROBLEM: Record<Exclude<BluetoothSupport, "ok">, string> = {
  insecure: "المتصفح لا يسمح بالبلوتوث إلا عبر HTTPS أو localhost. افتح التطبيق من رابط يبدأ بـ https.",
  unsupported: "هذا المتصفح لا يدعم البلوتوث. استخدم Chrome على أندرويد أو الحاسوب. على iPhone لا يدعمه Safari ولا Chrome، فجرّب متصفح Bluefy.",
};

const GUIDE: [title: string, text: string][] = [
  ["القارئ", "يجب أن يكون من نوع BLE (Bluetooth 4.0 فأحدث). البلوتوث العادي والواي فاي لا يعملان هنا."],
  ["أندرويد", "استخدم Chrome، وفعّل البلوتوث والموقع، واسمح بـ«الأجهزة القريبة» إن سُئلت."],
  ["iPhone", "Safari لا يدعم هذا الاتصال. متصفح Bluefy قد يعمل، ولم يُجرَّب مع هذا الموقع بعد."],
  ["قبل الخروج", "افتح الموقع وسجّل دخولك مرة وأنت متصل بالإنترنت، فيعمل بعدها دونه."],
  ["الإقران", "لا تقرن القارئ من إعدادات البلوتوث في الهاتف، بل اختره من القائمة هنا."],
  ["المنفذ", "منفذ OBD2 يكون عادة تحت لوحة القيادة من جهة السائق. تأكد أن لمبة القارئ مضاءة."],
  ["إن لم تظهر قراءات", "جرّب تطبيق Car Scanner المجاني. إن لم يقرأ هو أيضاً فالمشكلة في القارئ أو السيارة."],
];

const useSupport = () =>
  useSyncExternalStore<BluetoothSupport | null>(
    () => () => {},
    () => bluetoothSupport(navigator, window.isSecureContext),
    () => null,
  );

export function ReaderPanel() {
  const support = useSupport();
  const { status } = useDiag();
  const [serviceInput, setServiceInput] = useState("");
  const serviceId = normalizeServiceId(serviceInput);
  const invalid = serviceInput.trim() !== "" && !serviceId;

  const connect = () => {
    const transport = new BleTransport({ bluetooth: navigator.bluetooth, serviceId: serviceId ?? undefined });
    void diag.connect(transport, { label: "قارئ بلوتوث", simulated: false });
  };

  return (
    <Panel>
      <h2 className="text-lg font-bold">قارئ السيارة</h2>
      <ol className="mt-3 list-inside list-decimal space-y-1 leading-relaxed marker:font-semibold marker:text-accent">
        <li>أوقف السيارة وركّب القارئ في منفذ OBD2.</li>
        <li>شغّل السيارة على وضع التشغيل.</li>
        <li>اضغط الزر واختر القارئ من القائمة.</li>
      </ol>
      {support && support !== "ok" && <p className="mt-4 rounded-xl bg-soon-soft p-3 text-soon">{PROBLEM[support]}</p>}
      <Button className="mt-5 w-full sm:w-auto sm:px-10" onClick={connect} disabled={support !== "ok" || invalid || status === "connecting"}>
        {status === "connecting" ? "جارٍ الاتصال…" : "اختيار القارئ والاتصال"}
      </Button>
      <details className="mt-4 rounded-xl border border-line px-4">
        <summary className="flex min-h-12 items-center font-semibold">أول مرة تستخدم القارئ؟</summary>
        <dl className="space-y-3 pb-4 leading-relaxed">
          {GUIDE.map(([title, text]) => (
            <div key={title}>
              <dt className="font-semibold text-accent">{title}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details className="mt-3">
        <summary className="inline-flex min-h-11 items-center text-sm text-muted">القارئ لا يعمل؟ أدخل معرّف خدمته</summary>
        <label className="mt-1 block max-w-md">
          <span className="text-sm">معرّف الخدمة من تطبيق nRF Connect، مثل FFF0</span>
          <input
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            value={serviceInput}
            onChange={(e) => setServiceInput(e.target.value)}
            aria-invalid={invalid}
            aria-describedby={invalid ? "service-error" : undefined}
            className="mt-2 min-h-12 w-full rounded-xl border border-line bg-raised px-4 aria-invalid:border-stop"
          />
        </label>
        {invalid && (
          <p id="service-error" className="mt-2 text-sm text-stop">
            اكتب أربع خانات مثل FFF0، أو المعرّف الكامل.
          </p>
        )}
      </details>
    </Panel>
  );
}
