/**
 * `npm run journeys:map`: writes docs/testing/journey-map.html from e2e/journeys/map.ts: roles, who can do
 * what, and what should happen at every step. Commit it whenever map.ts changes.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { renderPage } from "../e2e/journeys/render";

mkdirSync("docs/testing", { recursive: true });
writeFileSync("docs/testing/journey-map.html", renderPage());
console.log("Wrote docs/testing/journey-map.html");
