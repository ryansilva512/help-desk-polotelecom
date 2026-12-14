import { describe, expect, it } from "vitest";
import { brandingStyle, contrastText, DEFAULT_BRANDING, parseBranding } from "@/lib/branding";
import { dashboardBucketSeconds, dashboardPeriod, durationLabel, periodChange } from "@/lib/dashboard";

describe("aparência da organização", () => {
  it("recupera padrões sem aceitar cores CSS arbitrárias", () => {
    expect(parseBranding(null)).toEqual(DEFAULT_BRANDING);
    expect(parseBranding({ branding: { primaryColor: "url(example)", menuColor: "#ffffff", displayName: "Suporte" } })).toMatchObject({ primaryColor: DEFAULT_BRANDING.primaryColor, menuColor: "#ffffff", displayName: "Suporte" });
  });
  it("escolhe texto legível para fundos claros e escuros e isola variáveis da marca", () => {
    expect(contrastText("#ffffff")).toBe("#000000");
    expect(contrastText("#000000")).toBe("#ffffff");
    expect(brandingStyle(DEFAULT_BRANDING)).toHaveProperty("--org-primary", "#2c74d6");
    expect(brandingStyle(DEFAULT_BRANDING)).not.toHaveProperty("--danger");
  });
});

describe("períodos do dashboard", () => {
  const now = new Date("2026-11-27T14:00:00Z");
  it("usa datas locais e intervalos exclusivos sem depender do fuso do banco", () => {
    const period = dashboardPeriod({}, "America/Manaus", now);
    expect(period.start.toISOString()).toBe("2026-10-29T04:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-11-28T04:00:00.000Z");
    expect(period.days).toBe(30);
    expect(period.previousStart.toISOString()).toBe("2026-09-29T04:00:00.000Z");
  });
  it("respeita horário de verão e compara o mesmo número de dias locais", () => {
    const period = dashboardPeriod({ periodo: "custom", de: "2026-03-07", ate: "2026-03-09" }, "America/New_York", now);
    expect(period.days).toBe(3);
    expect(period.end.getTime() - period.start.getTime()).toBe(71 * 3600000);
  });
  it.each([["America/Manaus", 3600], ["America/New_York", 3600], ["Asia/Kolkata", 1800], ["Asia/Kathmandu", 900], ["Pacific/Chatham", 900]] as const)("alinha os agrupamentos às fronteiras de datas em %s", (zone, expected) => {
    expect(dashboardBucketSeconds(dashboardPeriod({}, zone, now))).toBe(expected);
  });
  it.each([{ periodo: "custom", de: "2024-01-01", ate: "2026-01-01" }, { periodo: "custom", de: "inválida", ate: "2026-11-27" }, { periodo: "custom", de: "2026-11-27", ate: "2026-12-01" }])("explica o fallback para intervalos inválidos", params => {
    const period = dashboardPeriod(params, "America/Manaus", now);
    expect(period.error).toBeTruthy(); expect(period.days).toBe(30); expect(period.preset).toBe("30");
  });
  it("não apresenta ausência de dados como zero de tempo ou crescimento infinito", () => {
    expect(durationLabel(null)).toBe("—"); expect(durationLabel(0)).toBe("< 1 min");
    expect(periodChange(5, 0)).toBe("Sem base no período anterior"); expect(periodChange(0, 5)).toContain("-100%");
  });
});
