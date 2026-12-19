import { describe, expect, it } from "vitest";
import { parseAstapSolution, shouldAutoSolveOrientation } from "./plate-solution";

const image28Ini = `PLTSOLVD=T
CRVAL1= 1.7893844585603276E+002
CRVAL2= 4.1720923766846958E+001
CD1_1= 2.8614512968971558E-004
CD1_2=-1.2325587448937427E-005
CD2_1=-1.2059403047121790E-005
CD2_2=-2.8618000215613126E-004
`;

const image12Ini = `PLTSOLVD=T
CRVAL1= 2.7095144692663854E+002
CRVAL2=-2.4377693253888303E+001
CD1_1=-2.777485E-004
CD1_2=-6.836040E-005
CD2_1= 6.820254E-005
CD2_2=-2.786091E-004
`;

describe("parseAstapSolution", () => {
  it("extracts the center and rotation of a normal image", () => {
    const solution = parseAstapSolution(image28Ini);

    expect(solution).not.toBeNull();
    expect(solution?.ra).toBeCloseTo(178.938446, 5);
    expect(solution?.dec).toBeCloseTo(41.720924, 5);
    expect(solution?.skyRotation).toBeCloseTo(177.53, 1);
    expect(solution?.skyMirrored).toBe(false);
  });

  it("detects mirrored images from the CD matrix", () => {
    const solution = parseAstapSolution(image12Ini);

    expect(solution?.skyMirrored).toBe(true);
    expect(solution?.skyRotation).toBeCloseTo(166.17, 1);
  });

  it("rejects failed or incomplete solutions", () => {
    expect(parseAstapSolution("PLTSOLVD=F")).toBeNull();
    expect(parseAstapSolution(image28Ini.replace("CD2_2=-2.8618000215613126E-004", ""))).toBeNull();
  });
});

describe("shouldAutoSolveOrientation", () => {
  it("requires coordinates, a deep-sky category and a missing rotation", () => {
    expect(
      shouldAutoSolveOrientation({
        target_category: "Ciel profond",
        ra: 10,
        dec: 20,
        sky_rotation: null,
      })
    ).toBe(true);
    expect(
      shouldAutoSolveOrientation({
        target_category: "Open Field",
        ra: 10,
        dec: 20,
        sky_rotation: undefined,
      })
    ).toBe(true);
    expect(
      shouldAutoSolveOrientation({
        target_category: "Ciel profond",
        ra: 10,
        dec: 20,
        sky_rotation: 12,
      })
    ).toBe(false);
    expect(
      shouldAutoSolveOrientation({
        target_category: "Ciel profond",
        ra: null,
        dec: 20,
        sky_rotation: null,
      })
    ).toBe(false);
    expect(
      shouldAutoSolveOrientation({
        target_category: "Lunaire",
        ra: 10,
        dec: 20,
        sky_rotation: null,
      })
    ).toBe(false);
  });
});
