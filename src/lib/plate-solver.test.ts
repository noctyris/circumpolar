import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { solvePictureOrientation } from "./plate-solver";

const solutionIni = `PLTSOLVD=T
CRVAL1= 1.7893844585603276E+002
CRVAL2= 4.1720923766846958E+001
CD1_1= 2.8614512968971558E-004
CD1_2=-1.2325587448937427E-005
CD2_1=-1.2059403047121790E-005
CD2_2=-2.8618000215613126E-004
`;

const solveInput = {
  publicID: "test/preview",
  focalLength: 250,
  camera: "ZWO ASI533MC Pro",
  ra: 178.93864,
  dec: 41.721176,
};

function previewPng(): Uint8Array {
  const buffer = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer);
  buffer.writeUInt32BE(1600, 16);
  buffer.writeUInt32BE(1200, 20);
  return new Uint8Array(buffer);
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("PLATE_SOLVER_URL", "https://presearch.opossum-polaris.ts.net");
  vi.stubEnv("PLATE_SOLVER_SECRET", "shared-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("solvePictureOrientation (solveur distant)", () => {
  it("envoie l'aperçu PNG au service distant et lit sa solution", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(previewPng(), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(solutionIni, {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const solution = await solvePictureOrientation(solveInput);

    expect(solution?.skyRotation).toBeCloseTo(177.53, 1);
    expect(solution?.skyMirrored).toBe(false);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [endpoint, init] = fetchMock.mock.calls[1];
    const url = new URL(String(endpoint));
    expect(url.origin + url.pathname).toBe(
      "https://presearch.opossum-polaris.ts.net/solve"
    );
    expect(url.searchParams.get("ra")).toBe((178.93864 / 15).toFixed(6));
    expect(url.searchParams.get("spd")).toBe((90 + 41.721176).toFixed(6));
    expect(Number(url.searchParams.get("fov"))).toBeGreaterThan(0);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer shared-secret",
      "Content-Type": "image/png",
    });
    expect((init?.body as Uint8Array)[0]).toBe(0x89);
  });

  it("renvoie null quand le service distant ne trouve pas de solution", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(previewPng(), { status: 200 }))
        .mockResolvedValueOnce(new Response('{"error":"no solution"}', { status: 422 }))
    );

    await expect(solvePictureOrientation(solveInput)).resolves.toBeNull();
  });

  it("signale une erreur du service distant", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(previewPng(), { status: 200 }))
        .mockResolvedValueOnce(new Response('{"error":"solver busy"}', { status: 503 }))
    );

    await expect(solvePictureOrientation(solveInput)).rejects.toThrow(
      "Solveur distant en erreur (503)"
    );
  });

  it("exige le secret partagé", async () => {
    vi.stubEnv("PLATE_SOLVER_SECRET", "");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response(previewPng(), { status: 200 }))
    );

    await expect(solvePictureOrientation(solveInput)).rejects.toThrow(
      "PLATE_SOLVER_SECRET"
    );
  });
});
