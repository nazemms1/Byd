import type { Garage, ServiceId } from "./garage";
import { SERVICE_ITEMS } from "./maintenance-items";
import { dayKey } from "./stats";

export interface ServiceEvent {
  id: ServiceId;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  details: string;
}

/** المواعيد التي لها تاريخ. ما يُحسب بالكيلومترات وحدها لا تاريخ له. ما فات موعده يوضع اليوم. */
export function serviceEvents(garage: Garage, carName: string, now: number): ServiceEvent[] {
  const today = dayKey(now);
  return SERVICE_ITEMS.flatMap(([id, name]) => {
    const { date, everyKm, everyMonths } = garage.service[id];
    if (!date || everyMonths === null) return [];
    const [y, m, d] = date.split("-").map(Number);
    const due = dayKey(new Date(y, m - 1 + everyMonths, d).getTime());
    const late = due < today;
    const details = `آخر صيانة: ${date}. تتكرر كل ${everyMonths} شهراً أو ${everyKm} كم، أيهما أسبق.${late ? " فات موعدها." : ""}`;
    return [{ id, date: late ? today : due, title: `صيانة ${carName}: ${name}`, details }];
  });
}

/** بداية يوم كامل ونهايته بصيغة التقويم، والنهاية هي اليوم التالي. */
function range(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return [date, dayKey(new Date(y, m - 1, d + 1).getTime())].map((day) => day.replaceAll("-", ""));
}

const escape = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

/** صيغة التقويم تحدد السطر بـ75 بايتاً، والحرف العربي يأخذ أكثر من بايت. */
function fold(line: string) {
  const encoder = new TextEncoder();
  let out = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

export function toIcs(events: ServiceEvent[], now: number): string {
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d+/g, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//byd-diag//maintenance//AR",
    ...events.flatMap(({ id, date, title, details }) => {
      const [start, end] = range(date);
      return [
        "BEGIN:VEVENT",
        `UID:${id}-${start}@byd-diag`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${start}`,
        `DTEND;VALUE=DATE:${end}`,
        `SUMMARY:${escape(title)}`,
        `DESCRIPTION:${escape(details)}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escape(title)}`,
        "TRIGGER:-P7D",
        "END:VALARM",
        "END:VEVENT",
      ];
    }),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}

export function googleCalendarUrl({ date, title, details }: ServiceEvent) {
  const query = new URLSearchParams({ action: "TEMPLATE", text: title, dates: range(date).join("/"), details });
  return `https://calendar.google.com/calendar/render?${query}`;
}
