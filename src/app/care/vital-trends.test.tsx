import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VitalTrend } from "./vital-trends";

const date = new Intl.DateTimeFormat("en", { timeZone: "UTC" });
const readings = [
  {
    id: "first",
    measuredAt: "2026-12-01T10:00:00Z",
    source: "Patient report",
    value: 70,
  },
  {
    id: "second",
    measuredAt: "2026-12-04T10:00:00Z",
    source: "Clinician measured",
    value: 70,
  },
];

describe("VitalTrend", () => {
  it("omits charts without two comparable readings", () => {
    expect(
      renderToStaticMarkup(
        <VitalTrend
          label="Weight (kg)"
          readings={readings.slice(0, 1)}
          date={date}
        />,
      ),
    ).toBe("");
  });

  it("renders a finite flat trend and an accessible source table", () => {
    const markup = renderToStaticMarkup(
      <VitalTrend label="Weight (kg)" readings={readings} date={date} />,
    );
    expect(markup).toContain('points="16,54 304,54"');
    expect(markup).toContain("Weight (kg) measurements");
    expect(markup).toContain("Patient report");
    expect(markup).toContain("Clinician measured");
  });
});
