import { describe, expect, it } from "vitest";
import {
  buildPhrases,
  canonicalQuery,
  mergeSynonyms,
  correctWord,
  editDistance,
  normalizeText,
  singular,
  suggestPhrases,
  toTsQuery,
  tokenize,
  understandQuery,
  type Vocabulary,
} from "./search-text";

const vocab: Vocabulary = new Map([
  ["copper", 3], ["bottle", 9], ["bottles", 3], ["backpack", 4], ["backpacks", 1], ["steel", 4], ["insulated", 2],
  ["leather", 3], ["tote", 3], ["totes", 1], ["black", 6], ["sling", 2], ["laptop", 3], ["sleeve", 1], ["750ml", 1], ["1l", 3],
]);

describe("normalizeText", () => {
  it("lower-cases, strips accents and punctuation", () => {
    expect(normalizeText("  Café—Tote!! ")).toBe("cafe tote");
  });
  it("writes units one way", () => {
    expect(normalizeText("1 Litre bottle")).toBe("1l bottle");
    expect(normalizeText("1000 ml")).toBe("1l");
    expect(normalizeText("1500ml flask")).toBe("1.5l flask");
    expect(normalizeText("750 ML")).toBe("750ml");
    expect(normalizeText("30 ltr bag")).toBe("30l bag");
    expect(normalizeText('Sleeve 14"')).toBe("sleeve 14 inch");
    expect(normalizeText("15.6 in laptop")).toBe("15.6 inch laptop");
  });
  it("keeps dots only inside numbers", () => {
    expect(normalizeText("bag. bottle...")).toBe("bag bottle");
  });
  it("caps the length", () => {
    expect(normalizeText("a".repeat(500)).length).toBe(80);
  });
});

describe("tokenize", () => {
  it("drops stop words, repeats and stray letters", () => {
    expect(tokenize("best bottle for the kids x bottle")).toEqual(["bottle", "kids"]);
  });
  it("keeps numbers and sizes", () => {
    expect(tokenize("1l 2 bottle")).toEqual(["1l", "2", "bottle"]);
  });
});

describe("editDistance", () => {
  it("counts a swap as one edit", () => {
    expect(editDistance("botlte", "bottle")).toBe(1);
    expect(editDistance("copr", "copper")).toBe(2);
    expect(editDistance("abc", "abc")).toBe(0);
  });
  it("stops early when too different", () => {
    expect(editDistance("a", "abcdefgh", 2)).toBe(3);
  });
});

describe("correctWord", () => {
  it("fixes typos against the shop's words", () => {
    expect(correctWord("botle", vocab)).toBe("bottle");
    expect(correctWord("bottel", vocab)).toBe("bottle");
    expect(correctWord("coper", vocab)).toBe("copper");
    expect(correctWord("lether", vocab)).toBe("leather");
    expect(correctWord("backpak", vocab)).toBe("backpak"); // a synonym key, handled there
    expect(correctWord("bakpack", vocab)).toBe("backpack");
  });
  it("leaves known words, plurals, word starts, numbers and short words alone", () => {
    expect(correctWord("bottle", vocab)).toBe("bottle");
    expect(correctWord("slings", vocab)).toBe("slings");
    expect(correctWord("back", vocab)).toBe("back");
    expect(correctWord("750ml", vocab)).toBe("750ml");
    expect(correctWord("xy", vocab)).toBe("xy");
  });
  it("leaves words nothing is close to", () => {
    expect(correctWord("umbrella", vocab)).toBe("umbrella");
  });
  it("completes a half-typed misspelling only while typing", () => {
    expect(correctWord("botl", vocab, true)).toBe("bottle");
    expect(correctWord("insl", vocab, true)).toBe("insulated");
  });
  it("prefers the singular when the plural is more common", () => {
    expect(correctWord("botl", new Map([["bottles", 9], ["bottle", 2]]), true)).toBe("bottle");
  });
});

describe("understandQuery", () => {
  it("corrects, adds synonyms and reports the change", () => {
    const q = understandQuery("Copr Botle 1 litre", vocab);
    expect(q.words).toEqual(["copper", "bottle", "1l"]);
    expect(q.corrected).toBe(true);
    expect(q.groups).toEqual([["copper"], ["bottle"], ["1l"]]);
  });
  it("expands synonyms", () => {
    expect(understandQuery("rucksack", vocab).groups).toEqual([["rucksack", "backpack"]]);
    expect(understandQuery("water bottle", vocab).groups).toEqual([["water", "bottle", "sipper"], ["bottle"]]);
  });
  it("can skip corrections (Search instead for …)", () => {
    const q = understandQuery("coper", vocab, { correct: false });
    expect(q.words).toEqual(["coper"]);
    expect(q.corrected).toBe(false);
  });
  it("only fixes the last word as a partial word while typing", () => {
    expect(understandQuery("steel botl", vocab, { partial: true }).words).toEqual(["steel", "bottle"]);
    expect(understandQuery("steel insl", vocab, { partial: true }).words).toEqual(["steel", "insulated"]);
    expect(understandQuery("steel insl ", vocab, { partial: true }).words).toEqual(["steel", "insl"]);
  });
});

describe("shop synonyms", () => {
  it("add to the built-in list", () => {
    const syn = mergeSynonyms([{ term: "bag", value: "Tote, Sling" }, { term: "flask", value: "thermos" }]);
    expect(syn.bag).toEqual(["tote", "sling"]);
    expect(syn.flask).toEqual(["bottle", "insulated", "thermos"]);
    expect(understandQuery("bag", vocab, { synonyms: syn }).groups).toEqual([["bag", "tote", "sling"]]);
  });
  it("keep a shop synonym from being 'corrected'", () => {
    expect(understandQuery("pouchy", vocab, { synonyms: mergeSynonyms([{ term: "pouchy", value: "sling" }]) }).words).toEqual(["pouchy"]);
  });
  it("ignore empty values and inherited object keys", () => {
    expect(mergeSynonyms([{ term: "x", value: "" }]).x).toBeUndefined();
    expect(understandQuery("constructor", vocab).groups).toEqual([["constructor"]]);
  });
});

describe("canonicalQuery", () => {
  it("shows popular searches spelled right", () => {
    expect(canonicalQuery("Bagpack", vocab)).toBe("backpack");
    expect(canonicalQuery("botle", vocab)).toBe("bottle");
    expect(canonicalQuery("the copper  bottle", vocab)).toBe("copper bottle");
  });
  it("keeps real shop words and meaningful synonyms", () => {
    expect(canonicalQuery("thermos", vocab)).toBe("thermos"); // a different word, not a typo
    expect(canonicalQuery("steel bottle", vocab)).toBe("steel bottle");
  });
});

describe("toTsQuery", () => {
  it("ANDs words, ORs synonyms and matches word starts", () => {
    expect(toTsQuery([["rucksack", "backpack"], ["black"]])).toBe("(rucksack:* | backpack:*) & black:*");
  });
  it("matches short words and numbers exactly", () => {
    expect(toTsQuery([["1l"], ["22"], ["bag"]])).toBe("1l & 22 & bag:*");
  });
  it("can OR the words", () => {
    expect(toTsQuery([["red"], ["tote"]], true)).toBe("red:* | tote:*");
  });
  it("never lets anything but letters and numbers through", () => {
    expect(toTsQuery([["a&b"], ["x:*"], ["ok"]])).toBe("ok");
    expect(toTsQuery([])).toBe("");
  });
});

describe("phrases", () => {
  const products = [
    { color: "Black", material: "Leather", brand: "The Bag Studio", category: "Totes" },
    { color: "Black", material: "Canvas", brand: "The Bag Studio", category: "Totes" },
    { color: "Teal", material: "Stainless Steel", brand: "Hydro Studio", category: "Steel Bottles" },
  ];
  const phrases = buildPhrases(products, "The Bag Studio");

  it("singularises category names", () => {
    expect(singular("Steel Bottles")).toBe("steel bottle");
    expect(singular("Laptop Bags")).toBe("laptop bag");
    expect(singular("Accessories")).toBe("accessory");
  });
  it("builds phrases with product counts", () => {
    expect(phrases.get("tote")).toBe(2);
    expect(phrases.get("black tote")).toBe(2);
    expect(phrases.get("leather tote")).toBe(1);
    expect(phrases.get("teal steel bottle")).toBe(1);
    expect(phrases.get("hydro studio")).toBe(1);
    expect(phrases.has("stainless steel steel bottle")).toBe(false); // material already in the category name
    expect(phrases.has("the bag studio")).toBe(false);
  });
  it("suggests phrases starting with what was typed first", () => {
    const q = understandQuery("tot", vocab, { partial: true });
    expect(suggestPhrases(phrases, q)).toEqual(["tote", "black tote", "canvas tote", "leather tote"]);
    expect(suggestPhrases(phrases, understandQuery("black t", vocab, { partial: true }))).toEqual(["black tote"]);
  });
});
