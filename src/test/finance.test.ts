import { describe, expect, it } from "vitest";
import { buildSchedule, compound, invoiceDueDate, invoiceMonth, splitInstallments } from "@/lib/finance";

describe("finance rules", () => {
  it("splits installments keeping the total", () => {
    const parts = splitInstallments(100, 3);
    expect(parts).toEqual([33.34, 33.33, 33.33]);
  });
  it("schedules installments one month apart", () => {
    const s = buildSchedule("2026-01-15", 300, 3, "installments");
    expect(s.map((x) => x.date)).toEqual(["2026-01-15", "2026-02-15", "2026-03-15"]);
    expect(s.map((x) => x.amount)).toEqual([100, 100, 100]);
  });
  it("repeats the full amount when repeating monthly", () => {
    expect(buildSchedule("2026-01-05", 50, 2, "repeat").map((x) => x.amount)).toEqual([50, 50]);
  });
  it("moves purchases after closing day to next bill", () => {
    expect(invoiceMonth("2026-03-10", 10)).toBe("2026-03");
    expect(invoiceMonth("2026-03-11", 10)).toBe("2026-04");
  });
  it("puts due date in following month when due day is before closing", () => {
    const d = invoiceDueDate("2026-03", 25, 5);
    expect([d.getMonth(), d.getDate()]).toEqual([3, 5]);
  });
  it("compounds 12% a year into exactly 12% after 12 months", () => {
    const rows = compound({ initial: 1000, monthly: 0, annualRate: 12, months: 12 });
    expect(rows.at(-1)!.total).toBeCloseTo(1120, 6);
  });
});
