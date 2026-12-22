import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BICUBIC, LANCZOS, crop, pyRound, resize } from "./resize";

interface Fixture {
  width: number;
  height: number;
  data: string;
  cases: { filter: "lanczos" | "bicubic"; width: number; height: number; data: string }[];
}
const fixture = JSON.parse(readFileSync(new URL("./fixtures/resize.json", import.meta.url), "utf8")) as Fixture;
const bytes = (b64: string) => new Uint8ClampedArray(Buffer.from(b64, "base64"));

describe("resize matches Pillow exactly", () => {
  const src = { width: fixture.width, height: fixture.height, data: bytes(fixture.data) };
  for (const c of fixture.cases) {
    it(`${c.filter} ${src.width}x${src.height} to ${c.width}x${c.height}`, () => {
      const out = resize(src, c.width, c.height, c.filter === "lanczos" ? LANCZOS : BICUBIC);
      expect(out.width).toBe(c.width);
      expect(out.height).toBe(c.height);
      expect(Buffer.from(out.data).equals(Buffer.from(bytes(c.data)))).toBe(true);
    });
  }
});

describe("crop and rounding", () => {
  it("crops the same box as Pillow", () => {
    const img = { width: 3, height: 2, data: new Uint8ClampedArray([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6]) };
    expect([...crop(img, 1, 0, 3, 2).data]).toEqual([2, 2, 2, 3, 3, 3, 5, 5, 5, 6, 6, 6]);
  });

  it("rounds halves to even, like Python", () => {
    expect([pyRound(0.5), pyRound(1.5), pyRound(2.5), pyRound(2.4), pyRound(2.6)]).toEqual([0, 2, 2, 2, 3]);
  });
});
