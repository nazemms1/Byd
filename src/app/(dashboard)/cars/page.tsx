"use client";

import { useState } from "react";
import { TextField } from "@/components/fields";
import { Alert, Button, PageTitle, Panel } from "@/components/ui";
import { addCar, carOf, MAIN_CAR, removeCar, updateCar, type Car } from "@/lib/cars";
import { useDiag } from "@/lib/session/use-diag";
import { changeCars, useCars } from "@/lib/use-cars";
import { useAllSessions } from "@/lib/use-sessions";

function CarForm({ car, onDone }: { car?: Car; onDone: () => void }) {
  const [name, setName] = useState(car?.name ?? "");
  const [note, setNote] = useState(car?.note ?? "");
  const save = () => {
    if (!name.trim()) return;
    changeCars((store) =>
      car
        ? updateCar(store, car.id, (c) => ({ ...c, name: name.trim(), note: note.trim() }), Date.now())
        : addCar(store, { id: crypto.randomUUID(), name, note }, Date.now()),
    );
    onDone();
  };
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <TextField label="اسم السيارة" placeholder="مثل: BYD Song Plus" value={name} onChange={setName} />
      <TextField label="ملاحظة (اختياري)" placeholder="مثل: اللون أو صاحبها" value={note} onChange={setNote} />
      <div className="grid grid-cols-2 gap-3 sm:flex">
        <Button type="submit" disabled={!name.trim()}>
          حفظ
        </Button>
        <Button variant="quiet" onClick={onDone}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}

function CarRow({ car, active, locked, sessions }: { car: Car; active: boolean; locked: boolean; sessions: number }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  if (mode === "edit") {
    return (
      <Panel>
        <CarForm car={car} onDone={() => setMode("view")} />
      </Panel>
    );
  }
  return (
    <Panel className={active ? "border-accent bg-accent-soft" : ""}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-40 flex-1">
          <h2 className="text-lg font-bold">
            <bdi>{car.name}</bdi>
          </h2>
          <p className="text-muted">
            {car.note && <>{car.note}، </>}الجلسات: {sessions}
          </p>
        </div>
        {active ? (
          <span className="font-semibold text-accent">المختارة الآن</span>
        ) : (
          <Button disabled={locked} onClick={() => changeCars((store) => ({ ...store, active: car.id }))}>
            اختيار
          </Button>
        )}
        <Button variant="quiet" onClick={() => setMode("edit")}>
          تعديل
        </Button>
        {car.id !== MAIN_CAR && !(active && locked) && (
          <Button variant="danger" onClick={() => setMode("delete")}>
            حذف
          </Button>
        )}
      </div>
      {mode === "delete" && (
        <div className="mt-4 border-t border-line pt-4">
          {sessions > 0 ? (
            <p>لهذه السيارة جلسات محفوظة. اخترها ثم احذف جلساتها من السجل أولاً.</p>
          ) : (
            <Button variant="danger" onClick={() => changeCars((store) => removeCar(store, car.id, Date.now()))}>
              تأكيد حذف السيارة وبيانات صيانتها
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}

export default function CarsPage() {
  const { active, cars } = useCars();
  const { status } = useDiag();
  const { sessions } = useAllSessions();
  const [adding, setAdding] = useState(false);
  const locked = status !== "idle" && status !== "error";

  return (
    <>
      <PageTitle title="السيارات">لكل سيارة فحوصاتها وإحصاءاتها وصيانتها. اختر السيارة قبل الاتصال بها.</PageTitle>
      {locked && <Alert tone="info">لا يمكن تبديل السيارة أثناء الجلسة. أنهِ الجلسة أولاً.</Alert>}
      {Object.values(cars)
        .filter((car) => !car.deleted)
        .map((car) => (
          <CarRow
            key={car.id}
            car={car}
            active={car.id === active}
            locked={locked}
            sessions={sessions?.filter((s) => carOf(s) === car.id).length ?? 0}
          />
        ))}
      {adding ? (
        <Panel>
          <h2 className="mb-4 text-lg font-bold">سيارة جديدة</h2>
          <CarForm onDone={() => setAdding(false)} />
        </Panel>
      ) : (
        <Button variant="quiet" className="sm:self-start sm:px-10" disabled={locked} onClick={() => setAdding(true)}>
          إضافة سيارة
        </Button>
      )}
    </>
  );
}
