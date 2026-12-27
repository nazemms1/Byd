import { describe, expect, test } from "vitest";
import { googleCalendarUrl, serviceEvents, toIcs } from "./calendar";
import { DEFAULT_GARAGE, type Garage, type ServiceId } from "./garage";

const NOW = new Date(2026, 11, 27, 12).getTime();
const garage = (dates: Partial<Record<ServiceId, string>>): Garage => ({
  ...DEFAULT_GARAGE,
  service: Object.fromEntries(
    Object.entries(DEFAULT_GARAGE.service).map(([id, r]) => [id, { ...r, date: dates[id as ServiceId] ?? null }]),
  ) as Garage["service"],
});

describe("مواعيد الصيانة للتقويم", () => {
  test("موعد لكل بند له تاريخ ومدة بالأشهر فقط", () => {
    const events = serviceEvents(garage({ engineOil: "2026-12-01", sparkPlugs: "2026-12-01" }), "سيارتي", NOW);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: "engineOil", date: "2027-12-01", title: "صيانة سيارتي: زيت المحرك وفلتره" });
  });
  test("ما فات موعده يوضع اليوم ويُذكر ذلك", () => {
    const [event] = serviceEvents(garage({ engineOil: "2025-01-10" }), "س", NOW);
    expect(event.date).toBe("2026-12-27");
    expect(event.details).toContain("فات موعدها");
  });
  test("لا تواريخ، لا مواعيد", () => expect(serviceEvents(garage({}), "س", NOW)).toEqual([]));

  const events = [{ id: "engineOil" as const, date: "2027-01-31", title: "صيانة، طويلة العنوان جداً حتى يُطوى السطر في الملف", details: "أ; ب, ج" }];
  test("ملف تقويم صحيح: أسطر لا تتجاوز 75 بايتاً، وحدث يوم كامل مع تذكير", () => {
    const ics = toIcs(events, NOW);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain(`SUMMARY:${events[0].title}`);
    expect(unfolded).toContain("DESCRIPTION:أ\\; ب\\, ج");
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201");
    expect(unfolded).toContain("TRIGGER:-P7D");
  });
  test("رابط تقويم Google ليوم كامل", () => {
    const url = new URL(googleCalendarUrl(events[0]));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("dates")).toBe("20270131/20270201");
    expect(url.searchParams.get("text")).toBe(events[0].title);
  });
});
