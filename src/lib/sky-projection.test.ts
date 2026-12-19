import { describe, expect, it } from "vitest";
import {
  formatDecDegrees,
  formatRaHours,
  projectSky,
  skyRadius,
} from "./sky-projection";

describe("sky projection", () => {
  it("projects the view center to the middle of the disk", () => {
    const point = projectSky(120, 30, { ra: 120, dec: 30 });
    expect(point.x).toBeCloseTo(0, 5);
    expect(point.y).toBeCloseTo(0, 5);
    expect(point.z).toBeCloseTo(1, 5);
  });

  it("places a point 90° east of the center on the right limb", () => {
    const point = projectSky(90, 0, { ra: 0, dec: 0 });
    expect(point.x).toBeCloseTo(1, 5);
    expect(point.y).toBeCloseTo(0, 5);
    expect(point.z).toBeCloseTo(0, 5);
  });

  it("places the north pole at the top when centered on the equator", () => {
    const point = projectSky(0, 90, { ra: 0, dec: 0 });
    expect(point.x).toBeCloseTo(0, 5);
    expect(point.y).toBeCloseTo(1, 5);
    expect(point.z).toBeCloseTo(0, 5);
  });

  it("hides the opposite hemisphere and normalizes RA", () => {
    expect(projectSky(180, 0, { ra: 0, dec: 0 }).z).toBeCloseTo(-1, 5);
    expect(projectSky(-30, 15, { ra: 330, dec: 15 }).z).toBeCloseTo(1, 5);
    expect(skyRadius(330, 15, { ra: 330, dec: 15 })).toBeCloseTo(0, 5);
  });

  it("formats coordinates for the sky labels", () => {
    expect(formatRaHours(30)).toBe("2h00");
    expect(formatRaHours(359.99)).toBe("0h");
    expect(formatDecDegrees(-30)).toBe("−30°");
    expect(formatDecDegrees(12.4)).toBe("+12°");
    expect(formatDecDegrees(0)).toBe("0°");
  });
});
