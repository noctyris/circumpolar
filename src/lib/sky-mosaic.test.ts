import { describe, expect, it } from "vitest";
import type { PlanetariumPicture } from "./planetarium";
import {
  createSkyImageProjector,
  estimateFieldOfView,
  fitMosaicView,
  meanSkyCenter,
  orientFieldOfViewForAspect,
  projectSkyPoint,
  projectSkyVector,
  skyBasis,
  skyTangentOffset,
  skyVector,
} from "./sky-mosaic";

function picture(overrides: Partial<PlanetariumPicture> = {}): PlanetariumPicture {
  return {
    id: 1,
    target: "M42",
    publicid: "target",
    capture_date: "2025-01-01",
    optics: "Newton",
    camera: "ZWO ASI120MM-S",
    focal_length: 750,
    capture_data: [{ filter: "L", count: 10, exposure: 30 }],
    target_category: "Ciel profond",
    upload_date: "2025-01-02",
    ra: 10,
    dec: 20,
    ...overrides,
  } as PlanetariumPicture;
}

describe("field of view", () => {
  it("computes the ZWO ASI120 field at 750 mm", () => {
    const fov = estimateFieldOfView({ focal_length: 750, camera: "ZWO ASI120MM-S" });
    expect(fov.widthDeg).toBeCloseTo(0.367, 2);
    expect(fov.heightDeg).toBeCloseTo(0.275, 2);
  });

  it("uses a phone-sized sensor for ISOCELL cameras", () => {
    const fov = estimateFieldOfView({
      focal_length: 6.14,
      camera: "Samsung ISOCELL HP3 Discovery Edition",
    });
    expect(fov.widthDeg).toBeCloseTo(73.3, 1);
    expect(fov.heightDeg).toBeCloseTo(58.4, 1);
  });

  it("falls back to a small default field when focal length is missing", () => {
    expect(estimateFieldOfView({ camera: "ZWO ASI120MM-S" })).toEqual({
      widthDeg: 1,
      heightDeg: 0.75,
    });
  });

  it("swaps the field for portrait images and keeps the image aspect", () => {
    const fov = { widthDeg: 0.4, heightDeg: 0.3 };
    const landscape = orientFieldOfViewForAspect(fov, 4 / 3);
    expect(landscape.widthDeg).toBeCloseTo(0.4, 5);
    expect(landscape.heightDeg).toBeCloseTo(0.3, 5);
    const portrait = orientFieldOfViewForAspect(fov, 3 / 4);
    expect(portrait.widthDeg).toBeCloseTo(0.3, 5);
    expect(portrait.heightDeg).toBeCloseTo(0.4, 5);

    const square = orientFieldOfViewForAspect(fov, 1);
    expect(square.widthDeg).toBeCloseTo(0.4, 5);
    expect(square.heightDeg).toBeCloseTo(0.4, 5);
  });
});

describe("stereographic sky projection", () => {
  const view = { ra: 0, dec: 0 };

  it("maps the view center to the origin and visible depth", () => {
    const point = projectSkyPoint(0, 0, view);
    expect(point.x).toBeCloseTo(0, 6);
    expect(point.y).toBeCloseTo(0, 6);
    expect(point.z).toBeCloseTo(1, 6);
    expect(point.visible).toBe(true);
  });

  it("maps 90 degrees east to the left and north up at a radius of 2", () => {
    const east = projectSkyPoint(90, 0, view);
    expect(east.x).toBeCloseTo(-2, 5);
    expect(east.y).toBeCloseTo(0, 5);
    expect(east.visible).toBe(true);

    const north = projectSkyPoint(0, 90, view);
    expect(north.x).toBeCloseTo(0, 5);
    expect(north.y).toBeCloseTo(2, 5);
  });

  it("hides the antipodal point", () => {
    expect(projectSkyPoint(180, 0, view).visible).toBe(false);
  });

  it("projects a precomputed vector with a shared basis like projectSkyPoint", () => {
    const shifted = { ra: 123, dec: -20 };
    const basis = skyBasis(shifted);
    const projected = projectSkyVector(skyVector(40, 10), basis);
    const reference = projectSkyPoint(40, 10, shifted);
    expect(projected.visible).toBe(reference.visible);
    expect(projected.x).toBeCloseTo(reference.x, 8);
    expect(projected.y).toBeCloseTo(reference.y, 8);
    expect(projected.z).toBeCloseTo(reference.z, 8);
  });

  it("builds tangent offsets toward the local north", () => {
    const north = skyTangentOffset(120, 30, 0, 0.001);
    expect(north.ra).toBeCloseTo(120, 4);
    expect(north.dec).toBeGreaterThan(30);
    expect(north.dec).toBeCloseTo(30 + 0.001 * 180 / Math.PI, 3);
  });

  it("computes a mean center and fits all images in the view", () => {
    expect(meanSkyCenter([{ ra: 10, dec: 20 }]).ra).toBeCloseTo(10, 4);
    expect(meanSkyCenter([{ ra: 10, dec: 20 }]).dec).toBeCloseTo(20, 4);
    expect(meanSkyCenter([])).toEqual({ ra: 0, dec: 0 });

    const images = [
      picture({ id: 1, ra: 100, dec: 40 }),
      picture({ id: 2, ra: 110, dec: 50 }),
    ];
    const fit = fitMosaicView(images, 800, 600);
    expect(fit.pxPerDegree).toBeGreaterThan(0);

    const radius = Math.min(800, 600) * 0.42;
    for (const entry of images) {
      const projection = projectSkyPoint(entry.ra, entry.dec, fit.center);
      const distance = Math.hypot(projection.x, projection.y) * (180 / Math.PI) * fit.pxPerDegree;
      expect(distance).toBeLessThanOrEqual(radius + 1);
    }
  });
});

describe("spherical image projection", () => {
  const viewBasis = skyBasis({ ra: 0, dec: 0 });

  it("centres images and maps a small field on the sky sphere", () => {
    const project = createSkyImageProjector(
      {
        ra: 0,
        dec: 0,
        widthDeg: 1,
        heightDeg: 0.75,
        rotationDeg: 0,
        mirrored: false,
      },
      viewBasis
    );

    const center = project(0, 0);
    expect(center.x).toBeCloseTo(0, 6);
    expect(center.y).toBeCloseTo(0, 6);
    expect(center.visible).toBe(true);

    const expectedRight = 2 * Math.tan(((0.5 * Math.PI) / 180) / 2);
    const expectedTop = 2 * Math.tan(((0.375 * Math.PI) / 180) / 2);
    expect(project(1, 0).x).toBeCloseTo(expectedRight, 6);
    expect(project(-1, 0).x).toBeCloseTo(-expectedRight, 6);
    expect(project(0, -1).y).toBeCloseTo(expectedTop, 6);
  });

  it("matches the sky projection at the image centre", () => {
    const projected = createSkyImageProjector(
      {
        ra: 40,
        dec: 20,
        widthDeg: 2,
        heightDeg: 1.5,
      },
      viewBasis
    )(0, 0);
    const reference = projectSkyPoint(40, 20, { ra: 0, dec: 0 });

    expect(projected.x).toBeCloseTo(reference.x, 6);
    expect(projected.y).toBeCloseTo(reference.y, 6);
  });

  it("rotates and mirrors the image around its centre", () => {
    const options = {
      ra: 0,
      dec: 0,
      widthDeg: 1,
      heightDeg: 0.75,
    };
    const mirrored = createSkyImageProjector(
      { ...options, rotationDeg: 0, mirrored: true },
      viewBasis
    );
    expect(mirrored(1, 0).x).toBeLessThan(0);
    expect(mirrored(0, -1).y).toBeGreaterThan(0);

    const rotated = createSkyImageProjector(
      { ...options, rotationDeg: 90, mirrored: false },
      viewBasis
    );
    expect(rotated(0, -1).x).toBeGreaterThan(0);
    expect(rotated(1, 0).y).toBeLessThan(0);
  });

  it("curves wide fields instead of drawing flat rectangles", () => {
    const project = createSkyImageProjector(
      {
        ra: 0,
        dec: 0,
        widthDeg: 60,
        heightDeg: 45,
        rotationDeg: 0,
        mirrored: false,
      },
      viewBasis
    );

    const expectedEdge = 2 * Math.tan(((30 * Math.PI) / 180) / 2);
    expect(project(1, 0).x).toBeCloseTo(expectedEdge, 6);

    const topMiddle = project(0, -1);
    const topLeft = project(-1, -1);
    const topRight = project(1, -1);
    expect(Math.abs(topMiddle.y - (topLeft.y + topRight.y) / 2)).toBeGreaterThan(0.01);
  });
});
