import { DateTime } from "luxon";

export type DashboardParams = Record<string, string | string[] | undefined>;
export function queryValue(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }
export function dashboardPeriod(params: DashboardParams, timezone: string, now = new Date()) {
  const zone = DateTime.now().setZone(timezone).isValid ? timezone : "America/Manaus";
  const today = DateTime.fromJSDate(now, { zone }).startOf("day");
  const preset = queryValue(params.periodo) ?? "30";
  let end = today.plus({ days: 1 });
  let start = end.minus({ days: ["7", "30", "90"].includes(preset) ? Number(preset) : 30 });
  let error: string | undefined;
  if (preset === "custom") {
    const inputStart = DateTime.fromISO(queryValue(params.de) ?? "", { zone }).startOf("day");
    const inputEnd = DateTime.fromISO(queryValue(params.ate) ?? "", { zone }).startOf("day").plus({ days: 1 });
    if (!inputStart.isValid || !inputEnd.isValid || inputStart >= inputEnd || inputEnd > end || inputEnd.diff(inputStart, "days").days > 366) error = "Escolha um intervalo válido de até um ano, sem datas futuras. Exibindo os últimos 30 dias.";
    else { start = inputStart; end = inputEnd; }
  }
  const days = Math.round(end.diff(start, "days").days);
  return { zone, start: start.toJSDate(), end: end.toJSDate(), previousStart: start.minus({ days }).toJSDate(), days, startISO: start.toISODate()!, endISO: end.minus({ days: 1 }).toISODate()!, preset: error ? "30" : ["7", "30", "90", "custom"].includes(preset) ? preset : "30", error };
}
export function durationLabel(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  if (seconds < 60) return "< 1 min";
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `${(seconds / 3600).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;
  return `${(seconds / 86400).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`;
}

export function dashboardBucketSeconds(period: ReturnType<typeof dashboardPeriod>) {
  const start = DateTime.fromJSDate(period.start, { zone: period.zone });
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
  let size = 3600;
  for (let day = 0; day <= period.days; day++) size = gcd(size, Math.abs(Math.round(start.plus({ days: day }).offset * 60)));
  return size;
}
export function periodChange(current: number, previous: number) {
  if (!previous) return current ? "Sem base no período anterior" : "Sem variação";
  const delta = (current - previous) / previous * 100;
  return `${delta > 0 ? "+" : ""}${delta.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% em relação ao período anterior`;
}
