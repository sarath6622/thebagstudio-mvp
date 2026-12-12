/**
 * Search synonyms (D-082). A word customers type → other words that should also match.
 * Keys and values are lower-case single words; plurals don't need entries (search stems "bottles" → "bottle").
 * A key is also kept as a match for itself, so adding a synonym never hides products that use the word.
 * Add a line when the shop sees searches that find nothing for something it sells.
 */
export const SEARCH_SYNONYMS: Record<string, string[]> = {
  // Bags
  rucksack: ["backpack"],
  bagpack: ["backpack"], // very common spelling in India
  backpak: ["backpack"],
  schoolbag: ["backpack"],
  duffle: ["duffel"],
  duffel: ["duffle", "weekender"],
  luggage: ["duffel", "weekender", "travel"],
  travel: ["duffel", "weekender", "luggage"],
  trolley: ["duffel", "weekender", "luggage"],
  gym: ["duffel"],
  crossbody: ["sling"],
  sling: ["crossbody"],
  purse: ["sling", "tote"],
  handbag: ["tote", "sling"],
  shopping: ["tote", "market"],
  jhola: ["tote"],
  thaila: ["tote"],
  office: ["laptop", "work", "executive"],
  messenger: ["laptop"],
  sleeve: ["laptop"],
  // Bottles
  flask: ["bottle", "insulated"],
  thermos: ["insulated", "flask"],
  thermo: ["insulated", "flask"],
  tumbler: ["bottle", "sipper"],
  water: ["bottle", "sipper"],
  kids: ["kid", "child"],
  children: ["kid", "kids"],
  steel: ["stainless"],
  ss: ["stainless", "steel"],
  tamba: ["copper"], // Hindi
  hot: ["insulated"],
  cold: ["insulated"],
};
