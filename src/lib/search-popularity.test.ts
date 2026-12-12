import { describe, expect, it } from "vitest";
import { MIN_NETWORKS, isHidden, isLoggableQuery, networkKey, rankPopular, type QueryStat } from "./search-popularity";

const stat = (query: string, o: Partial<QueryStat> = {}): QueryStat => ({
  query,
  searches: 10,
  people: 8,
  networks: MIN_NETWORKS,
  found: 10,
  clicks: 3,
  lastResults: 5,
  recentPeople: 2,
  recentNetworks: 1,
  ...o,
});
const none = { pinned: [], hidden: [] };

describe("rankPopular", () => {
  it("orders popular searches by people", () => {
    const { popular } = rankPopular([stat("tote", { people: 3 }), stat("backpack", { people: 9 })], none);
    expect(popular).toEqual(["backpack", "tote"]);
  });
  it("needs enough different networks (one network can't fake popularity)", () => {
    const { popular } = rankPopular([stat("spam word", { people: 500, searches: 500, found: 500, networks: MIN_NETWORKS - 1 })], none);
    expect(popular).toEqual([]);
  });
  it("only offers searches that find products", () => {
    const { popular } = rankPopular([stat("umbrella", { lastResults: 0 }), stat("bottle", { found: 4, searches: 10 })], none);
    expect(popular).toEqual([]);
  });
  it("puts pinned first and leaves hidden out", () => {
    const { popular } = rankPopular([stat("backpack"), stat("bad word bag", { people: 99 })], { pinned: ["school bag", "bad"], hidden: ["bad"] });
    expect(popular).toEqual(["school bag", "backpack"]);
  });
  it("trends when this week beats the weekly average at least twice", () => {
    // 30 days: 6 people this week, 4 in the 23 days before (~1.2 a week) → 5×
    const rising = stat("rain cover", { people: 10, recentPeople: 6, recentNetworks: 4 });
    // steady: 3 this week, 9 before (~2.7 a week) → ~1.1×
    const steady = stat("tote", { people: 12, recentPeople: 3, recentNetworks: 3 });
    const fewNetworks = stat("odd", { people: 10, recentPeople: 9, recentNetworks: 1 });
    expect(rankPopular([rising, steady, fewNetworks], none).trending).toEqual(["rain cover"]);
  });
});

describe("isHidden", () => {
  it("hides the search and searches containing the word", () => {
    expect(isHidden("xyz", ["xyz"])).toBe(true);
    expect(isHidden("xyz bag", ["xyz"])).toBe(true);
    expect(isHidden("xyzbag", ["xyz"])).toBe(false);
    expect(isHidden("cheap leather tote", ["leather tote"])).toBe(true);
    expect(isHidden("leather", ["leather tote"])).toBe(false);
  });
});

describe("what is logged", () => {
  it("skips phone numbers, PIN codes and one-letter searches", () => {
    expect(isLoggableQuery("9876543210")).toBe(false);
    expect(isLoggableQuery("98 7654 3210")).toBe(false); // phone in groups (review on PR #7)
    expect(isLoggableQuery("9876 543 210")).toBe(false); // "9876-543-210" after normalising
    expect(isLoggableQuery("+91 98765 43210")).toBe(false);
    expect(isLoggableQuery("688 004")).toBe(false);
    expect(isLoggableQuery("1000 ml bottle")).toBe(true);
    expect(isLoggableQuery("688004")).toBe(false);
    expect(isLoggableQuery("a")).toBe(false);
    expect(isLoggableQuery("bottle 750ml")).toBe(true);
    expect(isLoggableQuery("trailhead 30")).toBe(true);
  });
  it("keys networks without revealing the address, and groups neighbours", () => {
    expect(networkKey("1.2.3.4")).toBe(networkKey("1.2.3.99"));
    expect(networkKey("1.2.3.4")).not.toBe(networkKey("1.2.4.4"));
    expect(networkKey("1.2.3.4")).not.toContain("1.2.3");
  });
});
