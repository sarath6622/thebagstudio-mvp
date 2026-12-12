import { describe, expect, it } from "vitest";
import { affinityBoost, buildAffinity, rankSimilar, rankTogether, similarScore, type SimilarCandidate } from "./recommend";

describe("buildAffinity / affinityBoost", () => {
  it("says nothing until there are enough signals", () => {
    expect(buildAffinity([{ categoryId: "backpacks", color: "Black", weight: 2 }])).toBeNull();
    expect(affinityBoost(null, { categoryId: "backpacks", color: "Black" })).toBe(0);
  });

  it("boosts the categories and colours a shopper looks at, by share", () => {
    const a = buildAffinity([
      { categoryId: "backpacks", color: "Black", weight: 3 },
      { categoryId: "backpacks", color: "Navy", weight: 1 },
      { categoryId: "bottles", color: null, weight: 4 },
    ])!;
    expect(a.categories).toEqual({ backpacks: 0.5, bottles: 0.5 });
    expect(a.colors.black).toBeCloseTo(3 / 8);
    expect(affinityBoost(a, { categoryId: "backpacks", color: "black" })).toBeCloseTo(6 * 0.5 + 4 * (3 / 8));
    expect(affinityBoost(a, { categoryId: "totes", color: "Red" })).toBe(0);
  });

  it("never adds more than 10 points (name matches are worth 25+)", () => {
    const a = buildAffinity([{ categoryId: "c", color: "Tan", weight: 9 }])!;
    expect(affinityBoost(a, { categoryId: "c", color: "Tan" })).toBe(10);
  });

  it("ignores inherited object keys", () => {
    const a = buildAffinity([{ categoryId: "c", color: "Tan", weight: 5 }])!;
    expect(affinityBoost(a, { categoryId: "constructor", color: "toString" })).toBe(0);
  });
});

const p = (id: string, o: Partial<SimilarCandidate> = {}): SimilarCandidate => ({
  id, categoryId: "backpacks", parentId: "bags", price: 200000, color: "Black", material: "Polyester", stock: 5, ratingCount: 0, ...o,
});

describe("rankSimilar", () => {
  const base = p("base");

  it("prefers the same category, then a similar price, colour and material", () => {
    const ranked = rankSimilar(base, [
      p("other-kind", { categoryId: "totes" }),
      p("pricey", { price: 500000 }),
      p("twin"),
      p("other-colour", { color: "Red" }),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["twin", "other-colour", "pricey", "other-kind"]);
  });

  it("leaves out the product itself and moves out-of-stock ones to the end", () => {
    const ranked = rankSimilar(base, [p("base"), p("gone", { stock: 0 }), p("tote", { categoryId: "totes", color: null, material: null })]);
    expect(ranked.map((r) => r.id)).toEqual(["tote", "gone"]);
  });

  it("only gives sibling-category points when both share a parent", () => {
    expect(similarScore(p("x", { parentId: null }), p("y", { categoryId: "other", parentId: null, price: 1, color: null, material: null }))).toBe(0);
  });
});

describe("rankTogether", () => {
  it("needs two customers and corrects for products everyone buys", () => {
    expect(
      rankTogether([
        { id: "bestseller", together: 6, popularity: 400 }, // 0.3
        { id: "companion", together: 4, popularity: 16 }, // 1.0
        { id: "once", together: 1, popularity: 1 },
      ]),
    ).toEqual(["companion", "bestseller"]);
  });
});
