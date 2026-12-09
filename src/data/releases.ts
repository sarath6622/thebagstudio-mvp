/**
 * Release history shown at /releases. Newest first.
 * Update this with every change that ships (see CLAUDE.md → "Release notes").
 * Keep `version` in sync with package.json.
 */
export type Release = {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  summary?: string;
  added?: string[];
  changed?: string[];
  fixed?: string[];
  removed?: string[];
};

export const releases: Release[] = [
  {
    version: "0.3.0",
    date: "2026-12-09",
    title: "New look: The Bag Studio navy and gold",
    summary: "The store now matches The Bag Studio's brand: navy and gold, the TBS logo, and clearer, thumb-friendly screens for shopping on a phone.",
    added: [
      "TBS logo in the header and footer, plus a TBS app icon for browser tabs and phone home screens",
      "Home page banner with The Bag Studio's own bag photo and the line \"Kerala's leading bag retailer\"",
      "Cart → Address → Payment progress bar, so shoppers can see how close they are to finishing",
      "Discount badges (for example \"29% OFF\") on product photos",
      "Category buttons under the search bar, with the current category highlighted",
    ],
    changed: [
      "Colours are now navy and gold (from the store banner) instead of brown and orange",
      "Headings use Montserrat, a bold font that matches the logo",
      "Every main button (Buy now, Checkout, Get OTP, Pay) is gold, so the next step is always easy to spot",
      "\"Buy now\" goes straight to checkout instead of the cart",
      "Quantity +/- buttons and form fields are larger and easier to tap",
      "Product cards show the price, MRP and stock warnings more clearly",
      "The state field at checkout starts on Kerala",
      "Category links and the bottom menu are hidden during checkout and payment, so nothing gets in the way",
      "The demo login message is written for customers (\"Demo mode\" instead of \"Dev mode\")",
    ],
    fixed: [
      "Cart said \"1 items\" for a single item",
    ],
  },
  {
    version: "0.2.1",
    date: "2026-12-09",
    title: "Demo mode for client preview",
    summary: "Real SMS is on hold until the project is approved and SMS billing and DLT registration are done. The live site uses on-screen login codes so the store can be demoed.",
    added: [
      "Private admin demo PIN: in demo mode the admin number logs in with a secret 6-digit PIN instead of an on-screen code, so visitors can't get into the admin panel",
    ],
    changed: [
      "The live site shows the login code on screen (demo mode) instead of sending an SMS",
      "MSG91 SMS is set up but paused; it will be switched on after DLT approval",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-12-09",
    title: "Ready for Vercel",
    summary: "Moves the store onto production infrastructure: a hosted Postgres database, cloud photo storage and real SMS login codes.",
    added: [
      "PostgreSQL database (Neon on Vercel) with versioned migrations",
      "Photo uploads stored in Vercel Blob in production",
      "Real SMS login codes through Twilio or MSG91 (choose with SMS_PROVIDER)",
      "Photos are resized and compressed on the phone before upload, so uploads are faster and stay under Vercel's size limit",
      "This Releases page",
      "Playwright MCP so new features can be tested live in a browser during development",
      "Project memory docs (CLAUDE.md, docs/context) and a /save-memory skill to hand context to new sessions",
    ],
    changed: [
      "Search and admin product search are explicitly case-insensitive (Postgres is case-sensitive by default)",
      "The on-screen OTP is now off unless OTP_DEV_MODE is exactly \"true\"",
      "Admin login codes are never shown on screen in production, even if dev mode is left on",
      "If the SMS can't be sent, the login screen says so instead of pretending it worked",
      "Maximum photo size per image is 4 MB after compression (was 5 MB)",
      "New scripts: db:local, db:migrate, db:deploy, db:studio, vercel-build",
    ],
    fixed: [
      "Uploading photos larger than 1 MB failed because of the default server action body limit",
    ],
    removed: [
      "SQLite database (replaced by PostgreSQL)",
      "db:push, db:reset and setup scripts (replaced by migrations)",
      "Saving uploads to the server's disk in production (still used locally when no Blob token is set)",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-08",
    title: "First MVP",
    summary: "The first working version of The Bag Studio: a mobile-first store for bags and bottles.",
    added: [
      "Phone number + OTP login with no passwords; new users are asked their name once",
      "Catalog with categories and sub-categories for bags and bottles",
      "Amazon-style filters: category, rating, price ranges, brand, colour, material, capacity, in-stock, plus sorting and search",
      "Product pages with swipeable photo gallery and sticky Add to cart / Buy now bar",
      "Customer reviews with star ratings, up to 5 photos, Verified Purchase badge and rating breakdown",
      "Community page showing every customer photo",
      "Cart that works before login and merges into your account when you log in",
      "Checkout with saved address and a test payment page (UPI, card, net banking, cash on delivery)",
      "Order history and order tracking",
      "Admin panel: dashboard, products with photo upload, categories, orders and review moderation",
      "Bottom navigation bar and mobile filter sheet",
    ],
    fixed: ["New users skipped the \"what's your name\" step after logging in"],
  },
];

export const currentVersion = releases[0].version;
