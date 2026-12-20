import { describe, expect, it } from "vitest";
import {
  countPlanetariumCategories,
  filterPlanetariumBySearch,
  filterPlanetariumPictures,
  hasSkyCoordinates,
  normalizeRa,
  parsePlanetariumCategories,
  serializePlanetariumCategories,
} from "./planetarium";
import type { Picture } from "@/types";

function picture(overrides: Partial<Picture>): Picture {
  return {
    id: 1,
    target: "M42",
    publicid: "target",
    capture_date: "2025-01-01",
    optics: "Newton",
    camera: "ASI",
    capture_data: [],
    target_category: "Ciel profond",
    upload_date: "2025-01-02",
    ...overrides,
  };
}

describe("planetarium categories", () => {
  it("defaults to deep-sky and accepts explicit selections", () => {
    expect(parsePlanetariumCategories(undefined)).toEqual(["Ciel profond"]);
    expect(parsePlanetariumCategories(null)).toEqual(["Ciel profond"]);
    expect(parsePlanetariumCategories("")).toEqual([]);
    expect(parsePlanetariumCategories("Lunaire, Solaire,Lunaire")).toEqual([
      "Lunaire",
      "Solaire",
    ]);
    expect(parsePlanetariumCategories("all")).toHaveLength(6);
    expect(parsePlanetariumCategories("inconnue")).toEqual(["Ciel profond"]);
  });

  it("serializes back to stable query values", () => {
    expect(serializePlanetariumCategories(["Ciel profond"])).toBeNull();
    expect(serializePlanetariumCategories([])).toBe("");
    expect(serializePlanetariumCategories(["Solaire", "Ciel profond"])).toBe(
      "Ciel profond,Solaire"
    );
    expect(serializePlanetariumCategories(["Lunaire"])).toBe("Lunaire");
    expect(serializePlanetariumCategories([
      "Ciel profond",
      "Lunaire",
      "Solaire",
      "Planétaire",
      "Système solaire",
      "Open Field",
    ])).toBe("all");
  });
});

describe("planetarium filtering", () => {
  it("requires finite sky coordinates in range", () => {
    expect(hasSkyCoordinates(picture({ ra: 10, dec: 20 }))).toBe(true);
    expect(hasSkyCoordinates(picture({ ra: 10 }))).toBe(false);
    expect(hasSkyCoordinates(picture({ ra: Number.NaN, dec: 20 }))).toBe(false);
    expect(hasSkyCoordinates(picture({ ra: 10, dec: 95 }))).toBe(false);
  });

  it("keeps only positioned pictures from the selected categories", () => {
    const images = [
      picture({ id: 1, ra: 12, dec: 40 }),
      picture({ id: 2, ra: 120, dec: -20, target_category: "Lunaire" }),
      picture({ id: 3, target_category: "Ciel profond" }),
    ];

    expect(filterPlanetariumPictures(images, ["Ciel profond"]).map((p) => p.id)).toEqual([1]);
    expect(filterPlanetariumPictures(images, ["Ciel profond", "Lunaire"]).map((p) => p.id)).toEqual([
      1, 2,
    ]);
    expect(filterPlanetariumPictures(images, [])).toEqual([]);
  });

  it("filters positioned pictures by title, target or category, ignoring accents", () => {
    const images = [
      picture({
        id: 1,
        ra: 12,
        dec: 40,
        title: "Grande Nébuleuse d'Orion",
        target: "M42",
      }),
      picture({
        id: 2,
        ra: 120,
        dec: -20,
        target: "Voie Lactée",
        target_category: "Open Field",
      }),
    ];

    const positioned = filterPlanetariumPictures(images, ["Ciel profond", "Open Field"]);
    expect(filterPlanetariumBySearch(positioned, "nebuleuse").map((p) => p.id)).toEqual([1]);
    expect(filterPlanetariumBySearch(positioned, "m42").map((p) => p.id)).toEqual([1]);
    expect(filterPlanetariumBySearch(positioned, "open field").map((p) => p.id)).toEqual([2]);
    expect(filterPlanetariumBySearch(positioned, "  ").map((p) => p.id)).toEqual([1, 2]);
    expect(filterPlanetariumBySearch(positioned, "inconnu")).toEqual([]);
  });

  it("counts positioned pictures per category", () => {
    const counts = countPlanetariumCategories([
      picture({ id: 1, ra: 1, dec: 1 }),
      picture({ id: 2, ra: 2, dec: 2 }),
      picture({ id: 3, ra: 3, dec: 3, target_category: "Open Field" }),
    ]);

    expect(counts).toEqual({ "Ciel profond": 2, "Open Field": 1 });
  });

  it("normalizes right ascension into 0–360", () => {
    expect(normalizeRa(-10)).toBe(350);
    expect(normalizeRa(370)).toBe(10);
  });
});
