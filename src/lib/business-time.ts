import { DateTime } from "luxon";

export type BusinessInterval = {
  weekday: number;
  startTime: string;
  endTime: string;
};

function timeParts(value: string) {
  const [hour = "0", minute = "0", second = "0"] = value.split(":");
  return { hour: Number(hour), minute: Number(minute), second: Number(second), millisecond: 0 };
}

export function addBusinessMinutes(input: {
  start: Date;
  minutes: number;
  timezone: string;
  intervals: BusinessInterval[];
  holidays: ReadonlySet<string>;
}) {
  if (input.minutes <= 0) return input.start;
  let cursor = DateTime.fromJSDate(input.start, { zone: "utc" }).setZone(input.timezone);
  let remainingSeconds = Math.round(input.minutes * 60);
  let inspectedDays = 0;

  while (remainingSeconds > 0) {
    if (inspectedDays++ > 3660) throw new Error("Não foi possível calcular o prazo no calendário configurado.");
    const isoDate = cursor.toISODate();
    const dayIntervals = input.holidays.has(isoDate ?? "")
      ? []
      : input.intervals.filter(({ weekday }) => weekday === cursor.weekday);

    for (const interval of dayIntervals) {
      const intervalStart = cursor.startOf("day").set(timeParts(interval.startTime));
      const intervalEnd = cursor.startOf("day").set(timeParts(interval.endTime));
      const effectiveStart = cursor > intervalStart ? cursor : intervalStart;
      if (effectiveStart >= intervalEnd) continue;

      const available = Math.floor(intervalEnd.diff(effectiveStart, "seconds").seconds);
      if (remainingSeconds <= available) {
        return effectiveStart.plus({ seconds: remainingSeconds }).toUTC().toJSDate();
      }
      remainingSeconds -= available;
    }

    cursor = cursor.plus({ days: 1 }).startOf("day");
  }

  return cursor.toUTC().toJSDate();
}

export function businessSecondsBetween(input: {
  start: Date;
  end: Date;
  timezone: string;
  intervals: BusinessInterval[];
  holidays: ReadonlySet<string>;
}) {
  if (input.end.getTime() <= input.start.getTime()) return 0;
  let cursor = DateTime.fromJSDate(input.start, { zone: "utc" }).setZone(input.timezone);
  const end = DateTime.fromJSDate(input.end, { zone: "utc" }).setZone(input.timezone);
  let totalSeconds = 0;
  let inspectedDays = 0;

  while (cursor < end) {
    if (inspectedDays++ > 3660) throw new Error("Não foi possível calcular o intervalo no calendário configurado.");
    const dayStart = cursor.startOf("day");
    const isoDate = dayStart.toISODate();
    const dayIntervals = input.holidays.has(isoDate ?? "")
      ? []
      : input.intervals.filter(({ weekday }) => weekday === dayStart.weekday);

    for (const interval of dayIntervals) {
      const intervalStart = dayStart.set(timeParts(interval.startTime));
      const intervalEnd = dayStart.set(timeParts(interval.endTime));
      const effectiveStart = cursor > intervalStart ? cursor : intervalStart;
      const effectiveEnd = end < intervalEnd ? end : intervalEnd;
      if (effectiveEnd > effectiveStart) totalSeconds += Math.floor(effectiveEnd.diff(effectiveStart, "seconds").seconds);
    }

    cursor = dayStart.plus({ days: 1 });
  }
  return totalSeconds;
}
