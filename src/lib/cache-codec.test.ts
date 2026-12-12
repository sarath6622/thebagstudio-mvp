import { describe, expect, it } from "vitest";
import { decodeFromCache, encodeForCache } from "./cache-codec";

/** What Next's data cache does to a value: JSON there and back. */
const throughCache = (v: unknown) => decodeFromCache(JSON.parse(JSON.stringify(encodeForCache(v))));

describe("cache codec", () => {
  it("keeps dates as dates, at any depth, through the JSON cache", () => {
    const at = new Date("2026-12-12T10:30:00.000Z");
    const value = { id: "p1", createdAt: at, reviews: [{ createdAt: at, user: { name: "Asha" } }], price: 159900, ratingAvg: 4.5 };
    const back = throughCache(value) as typeof value;
    expect(back).toEqual(value);
    expect(back.createdAt).toBeInstanceOf(Date);
    expect(back.reviews[0].createdAt).toBeInstanceOf(Date);
  });

  it("returns the same shape whether or not the value went through the cache (first call vs hit)", () => {
    const value = { a: new Date(0), b: [1, "x", null, true], c: { d: null } };
    expect(decodeFromCache(encodeForCache(value))).toEqual(throughCache(value));
  });

  it("leaves plain strings and objects that only look a bit like dates alone", () => {
    const value = { slug: "2026-12-12", meta: { $date: "x", other: 1 }, title: null };
    expect(throughCache(value)).toEqual(value);
  });

  it("drops undefined fields like JSON would, so both paths agree", () => {
    expect(throughCache({ a: 1, b: undefined })).toEqual({ a: 1 });
    expect(decodeFromCache(encodeForCache({ a: 1, b: undefined }))).toEqual({ a: 1 });
  });
});
