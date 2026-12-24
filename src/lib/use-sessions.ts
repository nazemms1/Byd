"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { carOf } from "./cars";
import { listSessions, type Session } from "./db/sessions";
import { useDiag } from "./session/use-diag";
import { useCars } from "./use-cars";

const listeners = new Set<() => void>();
/** يُستدعى بعد تعديل السجل من خارج الشاشة، مثل المزامنة. */
export const sessionsChanged = () => listeners.forEach((listener) => listener());

/** جلسات كل السيارات، وتُقرأ من جديد عند تغيّر حالة الاتصال أو السجل. */
export function useAllSessions() {
  const { status } = useDiag();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(
    () =>
      listSessions().then(
        (all) => setSessions(all),
        () => setFailed(true),
      ),
    [],
  );

  useEffect(() => {
    void reload();
    listeners.add(reload);
    return () => void listeners.delete(reload);
  }, [reload, status]);

  return { sessions, failed };
}

/** جلسات السيارة المختارة. */
export function useSessions() {
  const { active } = useCars();
  const { sessions: all, failed } = useAllSessions();
  const sessions = useMemo(() => all && all.filter((s) => carOf(s) === active), [all, active]);
  return { sessions, failed };
}
