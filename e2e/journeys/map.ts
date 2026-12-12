/**
 * The journey map: who uses the store, what each of them may do, and what should happen at every step.
 *
 * This file is the source of truth for the journey suite (`npm run test:journeys`):
 * - every `j.step("ID", …)` in a spec must name a step listed here (an unknown id fails the run), so the map
 *   and the tests can't drift apart;
 * - the HTML report (`journey-report/index.html`) and the committed map (`docs/testing/journey-map.html`,
 *   `npm run journeys:map`) are both drawn from it.
 * Steps with `auto: false` are not automated yet: they show up in the map as "manual" so the gaps stay visible.
 */

export type Role = "guest" | "customer" | "admin" | "owner";

export const ROLES: { id: Role; name: string; who: string }[] = [
  { id: "guest", name: "Guest", who: "Anyone browsing without logging in." },
  { id: "customer", name: "Customer", who: "Logged in with a phone number and a one-time code." },
  { id: "admin", name: "Admin", who: "Shop staff: phone code + authenticator app code. Runs the catalog and orders." },
  { id: "owner", name: "Owner", who: "An admin who also manages other admins and reads the activity log." },
];

/** What each role may do. `true` = allowed, `false` = refused, a string = allowed with a condition. */
export const PERMISSIONS: { what: string; guest: boolean | string; customer: boolean | string; admin: boolean | string; owner: boolean | string }[] = [
  { what: "Browse, search, filter and sort products", guest: true, customer: true, admin: true, owner: true },
  { what: "Add to cart", guest: "kept in a cookie, merged at login", customer: true, admin: true, owner: true },
  { what: "Check out and pay", guest: false, customer: true, admin: true, owner: true },
  { what: "See and cancel their own orders, download invoices", guest: false, customer: "own orders only", admin: "own orders only", owner: "own orders only" },
  { what: "Write a review", guest: false, customer: "only for products they bought", admin: "only for products they bought", owner: "only for products they bought" },
  { what: "Download / delete their own data", guest: false, customer: true, admin: true, owner: true },
  { what: "Open the admin panel", guest: false, customer: false, admin: "after the authenticator code", owner: "after the authenticator code" },
  { what: "Add, edit, hide products and categories", guest: false, customer: false, admin: true, owner: true },
  { what: "Ship orders, add notes, issue invoices", guest: false, customer: false, admin: true, owner: true },
  { what: "Refund, delete, bulk delete, export CSV", guest: false, customer: false, admin: "re-asks the authenticator code", owner: "re-asks the authenticator code" },
  { what: "Hide / delete reviews", guest: false, customer: false, admin: true, owner: true },
  { what: "Add / remove admins, read the activity log", guest: false, customer: false, admin: false, owner: true },
];

export type Step = { id: string; title: string; does: string; expect: string; auto?: false };
export type Journey = { id: string; role: Role; title: string; goal: string; spec?: string; steps: Step[] };

export const JOURNEYS: Journey[] = [
  {
    id: "GST",
    role: "guest",
    title: "Browse the shop",
    goal: "A first-time visitor looks around, finds products and fills a cart without logging in.",
    spec: "e2e/journeys/1-guest.spec.ts",
    steps: [
      { id: "GST-1", title: "Home page", does: "Open the home page.", expect: "Logo, category strip and product cards show. Phones get the bottom bar (Home, Shop, Community, Cart, Log in); wider screens get the header links." },
      { id: "GST-2", title: "Open a category", does: "Tap the “Totes” category.", expect: "The product list shows only totes and the Category filter shows Totes as chosen." },
      { id: "GST-3", title: "Filter by colour", does: "Open the filters (the Filters button on phones), tick a colour, close the sheet.", expect: "Only products of that colour remain, a removable chip names the filter, and the URL keeps it (so Back and sharing work)." },
      { id: "GST-4", title: "Clear filters", does: "Tap “Clear all”.", expect: "All products come back and the chips disappear." },
      { id: "GST-5", title: "Sort by price", does: "Choose “Price: low to high”.", expect: "Cards are ordered cheapest first." },
      { id: "GST-6", title: "Search", does: "Search for “bottle”.", expect: "Bottles are listed, products with “bottle” in their name first (ones that only mention it in the description come after). The search box shows “bottle”." },
      { id: "GST-7", title: "Product page", does: "Open a product.", expect: "Photos, name, price, MRP crossed out with % off, stock note, Add to cart and Buy now. The reviews section offers “Log in to write a review”." },
      { id: "GST-8", title: "Add to cart", does: "Tap Add to cart.", expect: "The button says “Added” for a moment and the cart count goes up by one." },
      { id: "GST-9", title: "Cart", does: "Open the cart and tap + then −.", expect: "The line shows photo, name, stock, price. Quantity and totals update; a free-delivery hint shows below ₹999." },
      { id: "GST-10", title: "Checkout needs login", does: "Tap Checkout.", expect: "The login page opens and will come back to checkout afterwards." },
      { id: "GST-11", title: "Info pages", does: "Open Community, What's new and every policy link in the footer.", expect: "Each page opens with its heading; nothing is cut off." },
    ],
  },
  {
    id: "ADM",
    role: "admin",
    title: "Add a new product",
    goal: "Shop staff list a new bag, with photo, price, stock and GST details, and it appears in the store.",
    spec: "e2e/journeys/2-story.spec.ts",
    steps: [
      { id: "ADM-1", title: "Sign in", does: "Log in with the admin phone number, then enter the authenticator code.", expect: "The admin dashboard opens, with the admin sidebar (a menu button on phones) and no shop header." },
      { id: "ADM-2", title: "Open “Add product”", does: "Go to Products and tap “Add product”.", expect: "An empty product editor opens: details on the left, preview / price / GST on the right (stacked on phones)." },
      { id: "ADM-3", title: "Details", does: "Type the name, pick the category “Totes”, write a description.", expect: "The title in the sticky bar and the store preview follow the name; “Unsaved changes” appears." },
      { id: "ADM-4", title: "Photo", does: "Add a photo.", expect: "The thumbnail shows with “Cover” and “New” badges, and the store preview uses it." },
      { id: "ADM-5", title: "Price, stock and GST", does: "Price ₹1,499, MRP ₹1,999, stock 5, HSN 4202, GST 18%.", expect: "The preview shows ₹1,499, “25% OFF” and “Only 5 left”; the note under the prices says shoppers save ₹500." },
      { id: "ADM-6", title: "Create", does: "Tap “Create product”.", expect: "Back on the product list, the new product is listed as visible with stock 5." },
      { id: "ADM-7", title: "Live in the store", does: "Open the store's product list and search for the product.", expect: "The new product appears with its photo and discount." },
    ],
  },
  {
    id: "BUY",
    role: "customer",
    title: "Buy the new product",
    goal: "A shopper finds the product, logs in at checkout, pays, and sees the order confirmed.",
    spec: "e2e/journeys/2-story.spec.ts",
    steps: [
      { id: "BUY-1", title: "Find it", does: "As a guest, search for the new product and open it.", expect: "Price ₹1,499 with ₹1,999 crossed out and 25% off; “Hurry, only 5 left in stock”." },
      { id: "BUY-2", title: "Add two", does: "Set quantity to 2 and tap Add to cart.", expect: "“Added”; the cart holds 2 of it." },
      { id: "BUY-3", title: "Log in at checkout", does: "Cart → Checkout → enter phone number and the code → enter a name.", expect: "Checkout opens with the same cart: 2 items, ₹2,998 (the guest cart was kept)." },
      { id: "BUY-4", title: "Delivery details", does: "Fill name, phone, address and PIN 682001.", expect: "City and state fill in by themselves (Ernakulam, Kerala)." },
      { id: "BUY-5", title: "Pay", does: "Continue to payment and pay with the test gateway.", expect: "The order page says Confirmed, with the order number, items and total ₹2,998 (free delivery)." },
      { id: "BUY-6", title: "My orders", does: "Open My orders.", expect: "The new order is listed at the top; the cart is now empty." },
      { id: "BUY-7", title: "Pay with Razorpay (test mode)", does: "Same as BUY-5 with PAYMENT_PROVIDER=razorpay.", expect: "Razorpay's window opens, Netbanking → Success confirms the order.", auto: false },
    ],
  },
  {
    id: "FUL",
    role: "admin",
    title: "Ship the order",
    goal: "Staff see the new order, ship it with tracking, and the tax invoice is issued.",
    spec: "e2e/journeys/2-story.spec.ts",
    steps: [
      { id: "FUL-1", title: "Order list", does: "Open Orders.", expect: "The new order is at the top as Confirmed, with the customer and total." },
      { id: "FUL-2", title: "Order detail", does: "Open the order.", expect: "Items, delivery address, payment and history show; sticky action bar on top." },
      { id: "FUL-3", title: "Ship", does: "Enter courier and tracking number, tap “Save & ship”.", expect: "“Saved.”; after reload the order is Shipped and a tax invoice number TBS/yy-yy/nnnnn is linked." },
      { id: "FUL-4", title: "Stock went down", does: "Open the product in the admin.", expect: "Stock is now 3 (5 − 2 sold) and the Sales card shows 2 units sold." },
      { id: "FUL-5", title: "Refund", does: "On a paid order, tap Refund…, enter the authenticator code.", expect: "The refund is listed on the order and a credit note is issued.", auto: false },
    ],
  },
  {
    id: "AFT",
    role: "customer",
    title: "After the purchase",
    goal: "The customer tracks the order, gets the invoice and reviews the product.",
    spec: "e2e/journeys/2-story.spec.ts",
    steps: [
      { id: "AFT-1", title: "Tracking", does: "Open the order.", expect: "Status Shipped with the courier and tracking number, and a “Tax invoice” link." },
      { id: "AFT-2", title: "Invoice", does: "Open the tax invoice.", expect: "A printable invoice with the order number, CGST + SGST (Kerala), and a Print button." },
      { id: "AFT-3", title: "Review", does: "On the product page, tap “Write a customer review”, give 5 stars, a headline and some text, submit.", expect: "“Thanks! Your review is live.” and the review shows on the page." },
      { id: "AFT-4", title: "Account", does: "Open the account page.", expect: "Name and phone, signed-in devices, Download my data and Delete my account." },
    ],
  },
  {
    id: "MOD",
    role: "admin",
    title: "Moderate and retire",
    goal: "Staff hide a review and take the product off the store.",
    spec: "e2e/journeys/2-story.spec.ts",
    steps: [
      { id: "MOD-1", title: "Hide the review", does: "Reviews → find the new review → Hide.", expect: "It is marked Hidden." },
      { id: "MOD-2", title: "Gone from the store", does: "As a guest, open the product page.", expect: "The hidden review isn't shown." },
      { id: "MOD-3", title: "Hide the product", does: "Edit the product, switch off “Visible in store”, save.", expect: "The list shows it hidden; the store's product page says the page can't be found and search doesn't list it." },
      { id: "MOD-4", title: "Delete a product", does: "Delete a product without orders; enter the authenticator code when asked.", expect: "It disappears from the list; one with orders is hidden instead.", auto: false },
    ],
  },
  {
    id: "TOUR",
    role: "admin",
    title: "Every admin page opens",
    goal: "Each page in the admin menu opens, with its tables and controls, on every screen size.",
    spec: "e2e/journeys/3-admin-tour.spec.ts",
    steps: [
      { id: "TOUR-1", title: "Dashboard", does: "Menu → Dashboard.", expect: "Stat cards and charts." },
      { id: "TOUR-2", title: "Reports", does: "Menu → Reports, open the date range picker, close it.", expect: "Report figures; the picker opens over the page and closes with Escape." },
      { id: "TOUR-3", title: "Orders", does: "Menu → Orders, open the first order.", expect: "A filterable table; the order detail page opens." },
      { id: "TOUR-4", title: "Customers", does: "Menu → Customers, open the first customer.", expect: "A table of customers; the customer page shows their orders." },
      { id: "TOUR-5", title: "Payment issues", does: "Menu → Payment issues.", expect: "The daily payment check page." },
      { id: "TOUR-6", title: "Products", does: "Menu → Products, open the first product.", expect: "A table with stock and visibility; the product editor opens filled in." },
      { id: "TOUR-7", title: "Categories", does: "Menu → Categories.", expect: "The category tree with an add form." },
      { id: "TOUR-8", title: "Reviews", does: "Menu → Reviews.", expect: "Tabs All / Visible / Hidden with counts." },
      { id: "TOUR-9", title: "Admins & security", does: "Menu → Admins & security.", expect: "Backup codes section; the admin list (controls for owners only)." },
      { id: "TOUR-10", title: "Back to the shop", does: "Log out from the admin menu.", expect: "Signed out and back in the store.", auto: false },
    ],
  },
  {
    id: "ACC",
    role: "guest",
    title: "Who can't get in",
    goal: "Pages are refused to people who aren't allowed, and the refusal is polite.",
    spec: "e2e/journeys/4-access.spec.ts",
    steps: [
      { id: "ACC-1", title: "Guest is asked to log in", does: "As a guest, open /account, /orders, /checkout and /admin.", expect: "Each sends you to the login page, which returns you there afterwards." },
      { id: "ACC-2", title: "Customer can't open the admin", does: "As a customer, open /admin.", expect: "Sent back to the store." },
      { id: "ACC-3", title: "Admin can't open owner pages", does: "As an admin who isn't the owner, open /admin/activity.", expect: "Sent to the dashboard; the menu has no Activity log." },
      { id: "ACC-4", title: "Someone else's order", does: "As another customer, open the first customer's order link.", expect: "“This page could not be found.” (covered by e2e/checkout.spec.ts)", auto: false },
    ],
  },
];

const BY_ID = new Map(JOURNEYS.flatMap((j) => j.steps.map((s) => [s.id, { ...s, journey: j }] as const)));

export function stepById(id: string) {
  const s = BY_ID.get(id);
  if (!s) throw new Error(`Journey step "${id}" isn't in e2e/journeys/map.ts. Add it there first.`);
  return s;
}
