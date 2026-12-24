"use client";

import { useState } from "react";
import { refuelEconomy, refuelProblem } from "@/lib/refuel";
import { dayKey } from "@/lib/stats";
import { updateGarage, useGarage } from "@/lib/use-garage";
import { useNow } from "@/lib/use-now";
import { DateField, NumberField } from "./fields";
import { Button, Panel } from "./ui";

const EMPTY = { date: null as string | null, odometer: null as number | null, litres: null as number | null, full: true };

export function RefuelLog() {
  const { refuels, tankLitres } = useGarage();
  const now = useNow();
  const [draft, setDraft] = useState(EMPTY);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const { average, entries } = refuelEconomy(refuels);
  const today = now === null ? "" : dayKey(now);

  const add = () => {
    const found = refuelProblem(draft, tankLitres);
    setProblem(found);
    if (found) return;
    const { odometer, litres, full } = draft;
    const entry = { id: crypto.randomUUID(), date: draft.date ?? dayKey(Date.now()), odometer: odometer!, litres: litres!, full };
    updateGarage((g) => ({ ...g, refuels: [...g.refuels, entry] }));
    setDraft(EMPTY);
  };

  return (
    <Panel>
      <h2 className="text-lg font-bold">سجل التعبئة</h2>
      <p className="mt-1 max-w-prose leading-relaxed text-muted">
        يحسب الصرفية الفعلية دون قارئ. سجّل كل تعبئة، فأي تعبئة منسية تجعل الرقم أقل من الحقيقة.
      </p>
      <p className="mt-4">
        {average === null ? (
          "تظهر الصرفية بعد تعبئتين كاملتين."
        ) : (
          <>
            <bdi className="text-4xl font-bold tabular-nums">{average.toFixed(1)}</bdi>{" "}
            <span className="text-muted">لتر/100 كم في المتوسط</span>
          </>
        )}
      </p>
      <form
        className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <NumberField label="قراءة العداد (كم)" value={draft.odometer} onChange={(odometer) => setDraft({ ...draft, odometer })} />
        <NumberField label="اللترات" decimal value={draft.litres} onChange={(litres) => setDraft({ ...draft, litres })} />
        <DateField label="التاريخ" max={today} value={draft.date ?? today} onChange={(date) => setDraft({ ...draft, date })} />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={draft.full}
            onChange={(e) => setDraft({ ...draft, full: e.target.checked })}
          />
          امتلأ الخزان بالكامل
        </label>
        <Button type="submit">إضافة التعبئة</Button>
        {problem && (
          <p role="alert" className="text-stop sm:col-span-3">
            {problem}
          </p>
        )}
      </form>
      {entries.length > 0 && (
        <ul className="mt-5 divide-y divide-line border-t border-line">
          {entries.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold tabular-nums">
                  {r.litres} لتر{r.full ? "" : " (جزئية)"}
                  {r.economy !== null && `، الصرفية ${r.economy.toFixed(1)}`}
                </span>
                <span className="block text-sm text-muted tabular-nums">
                  <bdi>{r.date}</bdi> عند {r.odometer.toLocaleString("en")} كم
                </span>
              </span>
              <Button
                variant="danger"
                onClick={() => {
                  if (confirming !== r.id) return setConfirming(r.id);
                  updateGarage((g) => ({ ...g, refuels: g.refuels.filter((x) => x.id !== r.id) }));
                }}
              >
                {confirming === r.id ? "تأكيد الحذف" : "حذف"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
