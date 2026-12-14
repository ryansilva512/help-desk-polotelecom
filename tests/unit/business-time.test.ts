import { describe, expect, it } from "vitest";
import { addBusinessMinutes, businessSecondsBetween } from "@/lib/business-time";

const intervals = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00:00", endTime: "18:00:00" }));

describe("addBusinessMinutes", () => {
  it("respeita o fuso de Manaus e atravessa o fim de semana", () => {
    const start = new Date("2026-09-04T21:00:00.000Z"); // sexta, 17h em Manaus
    const result = addBusinessMinutes({ start, minutes: 120, timezone: "America/Manaus", intervals, holidays: new Set() });
    expect(result.toISOString()).toBe("2026-09-07T13:00:00.000Z"); // segunda, 09h
  });

  it("pula feriados configurados", () => {
    const start = new Date("2026-09-07T12:00:00.000Z");
    const result = addBusinessMinutes({ start, minutes: 60, timezone: "America/Manaus", intervals, holidays: new Set(["2026-09-07"]) });
    expect(result.toISOString()).toBe("2026-09-08T13:00:00.000Z");
  });

  it("calcula somente segundos úteis entre duas datas", () => {
    const result = businessSecondsBetween({
      start: new Date("2026-09-04T20:00:00.000Z"),
      end: new Date("2026-09-07T14:30:00.000Z"),
      timezone: "America/Manaus",
      intervals,
      holidays: new Set(),
    });
    expect(result).toBe(16_200); // sexta 16h–18h + segunda 08h–10h30
  });
});
