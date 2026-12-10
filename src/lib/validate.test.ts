import { describe, expect, it } from "vitest";
import { z } from "zod";
import { InvalidInput, parseArgs, zId, zIds } from "./validate";

describe("parseArgs", () => {
  it("passes valid input through", () => {
    expect(parseArgs(zId, "cmx123")).toBe("cmx123");
    expect(parseArgs(z.object({ q: z.number().int().min(1) }), { q: 2 })).toEqual({ q: 2 });
  });

  it("throws InvalidInput for wrong types, sizes and shapes", () => {
    expect(() => parseArgs(zId, { id: "x" })).toThrow(InvalidInput);
    expect(() => parseArgs(zId, "x".repeat(65))).toThrow(InvalidInput);
    expect(() => parseArgs(zIds, [])).toThrow(InvalidInput);
    expect(() => parseArgs(zIds, Array(201).fill("a"))).toThrow(InvalidInput);
    expect(() => parseArgs(z.number().int().min(1).max(10), Number.NaN)).toThrow(InvalidInput);
  });
});
