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
    version: "0.26.0",
    date: "2026-12-12",
    title: "Recently viewed, similar products and bought together",
    summary: "The shop now remembers what each shopper looked at and searched for, so they can pick up where they left off, and suggests products that go well together.",
    added: [
      "\"Recently viewed\" on the home page and on product pages: the products a shopper opened lately, newest first, with a Clear link",
      "\"Recent searches\" at the top of the empty search box, each with × to remove it and a Clear link for all of them",
      "\"Frequently bought together\" on product pages: products other customers bought in the same order (shown once at least two different customers did, only products in stock right now)",
      "Account → Search & browsing history: how many searches and viewed products are saved, with Clear buttons, and a short note on what they're used for",
    ],
    fixed: [
      "\"Download my data\" now includes the customer's searches and viewed products, and \"Delete my account\" deletes their viewed products and unlinks their searches from them. The privacy notice lists search and browsing history and how long it's kept, so customers are shown the updated notice at their next login",
    ],
    changed: [
      "\"You may also like\" is now \"Similar products\": the same kind of product first, then a similar price, colour or material, with out-of-stock products last",
      "Search results sorted by \"Best match\" lean slightly towards the categories and colours a shopper looks at or has bought (for example, someone who browses totes sees totes first when searching \"bag\"). What was typed always matters most, and other sorts are not affected",
      "To make this work, the shop now records which products each visitor opens. A guest's history is linked to their device (not their name or number), and a customer's history is hidden from the next person on that device once they sign out (and that person's views are never added to it); signed-in customers see their own on every device. Nobody else sees it, admins included, customers can clear it at any time, and it is deleted after 90 days",
    ],
  },
  {
    version: "0.25.0",
    date: "2026-12-12",
    title: "Popular searches and real bestsellers",
    summary: "The shop now learns from what customers search for and buy: popular and trending searches in the search box, bestsellers based on real sales, and a search report in the admin.",
    added: [
      "Tapping the empty search box shows trending searches and the searches most people make. A search is only offered to others once people on several different networks have made it and it finds products, so it can't be faked",
      "While typing, searches other customers made come first in the suggestions",
      "A \"Bestselling\" sort on every product list, based on units sold in paid orders over the last 30 days (or the last year while sales are few). Choose a category, then Bestselling, to see what's popular in it",
      "Admin → Search: how often each search is made, by how many people, how many products it finds and how often a product is opened from it. Separate lists show searches that found nothing (products to stock, words to add) and searches where nobody opened anything",
      "Admin → Search → Search words: pin searches to offer everyone (useful while the shop is new), hide searches that should never be suggested, and add your own synonyms. Every change is in the activity log",
    ],
    changed: [
      "The home page Bestsellers row now shows the products that actually sell best, topped up with featured products while there are few sales. \"See all\" opens the Bestselling list",
      "To make this work, the shop now records each search: the words, how many products it found and which product was opened. Searches are counted, never shown per customer, searches that look like phone numbers or PIN codes aren't recorded, and the record is deleted after 90 days",
    ],
    fixed: ["Searching for certain unusual words (such as \"constructor\") could show an error page"],
  },
  {
    version: "0.24.0",
    date: "2026-12-12",
    title: "Smarter search with suggestions",
    summary: "Search now suggests products, categories and searches while you type, forgives spelling mistakes and shows the best matches first.",
    added: [
      "Suggestions while typing in the search box: matching searches, categories and products with their photo and price. Tap a suggestion to go straight there, or tap ↖ to put it in the box and keep typing. Works with the keyboard too (arrow keys, Enter, Escape)",
      "Spelling mistakes are fixed: \"lether tote\" shows leather totes and says \"Showing results for leather tote\", with a link to search exactly what was typed instead",
      "Search understands other words for the same thing (\"rucksack\" or \"bagpack\" finds backpacks, \"flask\" finds bottles, \"jhola\" finds totes) and sizes written different ways (\"1 litre\", \"1000 ml\" and \"1L\" are the same)",
      "When nothing has every word of a search, products matching some of the words are shown, with a note saying so",
    ],
    changed: [
      "Search results are ordered by how well they match (\"Best match\"): products named after the search come first, then matches in the category, colour or material, then in the description. Out-of-stock products move to the end instead of mixing in",
      "\"bottles\" and \"bottle\" now find the same products, and searching a size such as \"750ml\" works",
      "A search with no results suggests checking the spelling and offers links to browse Bags and Bottles",
    ],
  },
  {
    version: "0.23.0",
    date: "2026-12-12",
    title: "GST tax invoices and credit notes",
    summary: "Every order now gets a proper GST tax invoice when it ships, with its own number in a series that never skips, and every refund after that gets a credit note. Customers can print or save their invoice from their order. Before launch, each product needs its HSN code and GST rate, and the shop's GSTIN has to be filled in.",
    added: [
      "Tax invoice, issued automatically when an order is marked shipped (or delivered by hand). It shows the HSN code, taxable value and GST of each item: CGST + SGST for orders delivered in Kerala, IGST for the rest of India. Numbers run TBS/26-27/00001, 00002… and start again each April",
      "Credit note for every refund on an order that has an invoice (numbered CN/26-27/00001…), showing which invoice it reduces and why",
      "Customers: a \"Tax invoice\" link on their shipped orders, to print it or save it as a PDF",
      "Products: HSN code and GST rate, in a new GST box in the product editor. An order can't be marked shipped until every item in it has both",
      "Reports: a GST register with each month's invoices less credit notes (taxable value, GST, total), and a CSV per month for your accountant",
      "Order page: a Tax invoice box listing the invoice and any credit notes",
      "\"Ready for real customers?\" now lists products without an HSN code or GST rate, and the shop's GSTIN if it's missing",
    ],
    changed: [
      "The order page's print button shows the packing slip until the order ships, then the tax invoice. Printing several orders at once from the orders list prints packing slips",
      "Download my data now lists a customer's invoice and credit note numbers",
    ],
    fixed: [
      "On phones, a long payment reference no longer pushes the order page wider than the screen",
    ],
  },
  {
    version: "0.22.0",
    date: "2026-12-12",
    title: "Policies, contact details and control over your data",
    summary: "The shop now has the pages a real store needs (and Razorpay asks for before going live): contact, shipping, returns and refunds, privacy and terms. Customers can download or delete their own data. The business's legal name, address and grievance officer still need to be filled in before launch.",
    added: [
      "Contact us, Shipping, Returns & refunds, Privacy notice and Terms pages, linked from the footer on every page and from the account page",
      "The footer now shows on phones too, with links to these pages",
      "Download my data: on their account page, a customer can download everything the shop holds about them",
      "Delete my account: a customer can delete their account themselves. Their name, number, saved address, cart, reviews and photos are erased; past orders are kept for tax records. It waits until any open order has been delivered or cancelled",
      "The login page and checkout say which terms and policies apply, with links, and the shop records which version of the privacy notice each customer accepted",
      "Owners: \"Ready for real customers?\" now lists the business details still missing (legal name, address, contact, grievance officer)",
    ],
    changed: [
      "Records of logins and signed-in devices are kept for a year (as India's data protection rules require), then deleted automatically",
      "Admin pages show \"Deleted account\" for customers who deleted their account",
    ],
    fixed: [
      "Logging out now fully removes the login cookie from the browser",
    ],
  },
  {
    version: "0.21.1",
    date: "2026-12-12",
    title: "Order pages that stay fast as the shop grows",
    summary: "Behind the scenes: the database can now find a customer's orders, addresses and reviews directly instead of reading through every order, and the shop's servers manage their database connections more carefully.",
    changed: [
      "My orders, checkout, the payment page and product pages for signed-in customers stay quick however many orders the shop has taken (in a test with 100,000 orders, looking up a customer's orders went from about 70 ms to under 1 ms)",
      "The admin's order list, order pages, customer totals and dashboard counts also stay quick as orders build up",
      "Database connections that are no longer needed are closed promptly, so busy periods are less likely to run out of them",
    ],
  },
  {
    version: "0.21.0",
    date: "2026-12-12",
    title: "Faster pages that stay up when it's busy",
    summary: "The shop now keeps a ready copy of its catalog, so busy days such as a sale put far less load on the database.",
    changed: [
      "The home page, product lists, product pages and community photos load from a ready copy of the catalog instead of asking the database on every visit",
      "Changes you make in the admin (prices, photos, products shown or hidden, categories, stock) and new or hidden reviews show in the shop straight away",
      "Stock on a product page is always current. On product cards in lists, \"Out of stock\" and star ratings can take up to a minute to catch up after an order or review; checkout always checks real stock, so nothing can be oversold",
    ],
    fixed: [
      "Photos from reviews of hidden products no longer appear on the home page or the community page",
    ],
  },
  {
    version: "0.20.1",
    date: "2026-12-12",
    title: "Find out when the shop is down",
    summary: "Behind the scenes: the shop now has a check that an outside service can run every few minutes. It alerts the owner if the shop or its database stops answering.",
    added: [
      "A health check the outside service calls: it says \"ok\" when the shop and its database are working, and \"down\" when they aren't. It shows no other details",
    ],
  },
  {
    version: "0.20.0",
    date: "2026-12-12",
    title: "A test copy of the shop, kept apart from the real one",
    summary: "thebagstudio-mvp.vercel.app is now officially the staging copy: changes land there first and are checked before they go to the real store, which will run separately with its own database.",
    added: [
      "A thin amber bar on every page of the staging and preview copies (\"Staging: test payments only, orders aren't real\"), so nobody mistakes them for the real store. The real store won't show it",
      "Changes can be tried on their own preview copy, with its own copy of the data, before they reach staging",
    ],
    changed: [
      "Search engines are asked not to list the staging and preview copies; only the real store will appear in search results",
      "Staging and previews refuse to start with live Razorpay keys, so real money can only ever be taken by the real store",
    ],
  },
  {
    version: "0.19.1",
    date: "2026-12-12",
    title: "Every update is checked in full before it goes live",
    summary: "Behind the scenes: before any change reaches the shop, the whole set of automatic checks now has to pass, including a test purchase on a phone-sized screen.",
    changed: [
      "An update can only go live after the automatic checks pass: logging in, buying, paying and shipping on a phone-sized screen, stock never oversold, payments never counted twice, and database changes complete",
      "Security fixes for the shop's building blocks are proposed automatically as soon as they're published, and updated parts are bundled into one weekly review",
    ],
  },
  {
    version: "0.19.0",
    date: "2026-12-12",
    title: "Shop moved to the newest supported version of its framework",
    summary: "The shop now runs on Next.js 16, which keeps getting security fixes after January 2027 (the version we used stops then). Nothing changes in how the shop or the admin works.",
    changed: [
      "The shop runs on Next.js 16 and React 19.3. Security fixes for the previous version end on 31 January 2027; this one is supported well beyond that",
      "Pages load about 30 kB more code on the first visit (around a fifth more), the cost of the new version's faster page-to-page navigation",
    ],
    fixed: [
      "The cause of buttons that could stay on \"Saving…\" after a save is now fixed inside the framework, not only worked around. This also covers shop pages such as the cart and your account, where it could still happen now and then",
    ],
  },
  {
    version: "0.18.0",
    date: "2026-12-12",
    title: "Admin saves finish properly, and automatic checks",
    summary: "A fix for admin buttons that stayed on \"Saving…\", found by the new automatic checks that now test buying, paying and shipping before every change.",
    fixed: [
      "In the admin, buttons such as Save & ship, Save note and Save tracking could stay on \"Saving…\" on the live site even though the change was saved, until the page was reloaded. They now finish and show \"Saved.\"",
    ],
    added: [
      "Automatic checks of the whole buying journey on a phone-sized screen: log in, add to cart, checkout with PIN code autofill, pay, and the shop shipping the order. Also checked automatically: stock can't be oversold when several people buy the last items at once, a payment is never counted twice, wrong amounts are refunded, and unpaid orders give their stock back",
      "The What's new page shows a loading placeholder while it opens",
    ],
  },
  {
    version: "0.17.0",
    date: "2026-12-12",
    title: "Know about problems before customers tell you",
    summary: "The shop can now report its own errors and warn the owner about payment problems, so issues get noticed and fixed quickly. It switches on once the monitoring settings are added.",
    added: [
      "Error tracking: when a page breaks for a customer or an admin, the details are recorded (with phone numbers hidden and no addresses, emails or login codes), so it can be found and fixed without asking the customer what they did",
      "Alerts to the owner's phone (Telegram, Slack or similar) when something needs a person: a payment that doesn't match its order, a payment refunded automatically, a refund that didn't go through, a refused payment notification from Razorpay, problems found by the daily payment check, login texts failing, or the daily limit of login codes being reached. At most one message per kind of problem every 30 minutes",
      "A friendly \"Something went wrong\" page with Try again and Home buttons, instead of a blank error. It shows a reference number that matches the shop's records",
      "Admins & security lists \"Errors aren't tracked\" and \"Nobody is told about payment problems\" until monitoring is set up",
    ],
    changed: [
      "Login codes are no longer written to the live site's records",
    ],
  },
  {
    version: "0.16.1",
    date: "2026-12-12",
    title: "India time everywhere",
    summary: "Every date and time in the shop now follows India time, also on the live site.",
    fixed: [
      "On the live site, a customer's order page and order list could show the wrong time or day (for example an order placed just after midnight showed as the evening before). They now show India time, like the admin",
      "The year in the footer changes at midnight India time on New Year's Eve, not five and a half hours later",
    ],
  },
  {
    version: "0.16.0",
    date: "2026-12-11",
    title: "Protection against misuse",
    summary: "Limits that stop scripts and bad actors from tying up stock, flooding reviews or scraping the shop. Real customers won't notice them.",
    added: [
      "A customer can have at most 3 unpaid orders at a time, and place up to 10 orders an hour. This stops anyone holding back stock with orders they never pay for",
      "Up to 20 reviews a day per customer",
      "Search and the PIN code lookup at checkout have per-connection limits. If reached, the shop keeps working: search shows all products with a note, and the customer types their city",
      "Up to 20 customer or order downloads an hour per admin",
    ],
  },
  {
    version: "0.15.0",
    date: "2026-12-11",
    title: "Safer photo uploads",
    summary: "Every photo uploaded to the shop, by the team or by customers in reviews, is now checked and cleaned before it is saved.",
    changed: [
      "Location and camera details hidden inside photos (where a picture was taken, the phone model) are removed from every upload, so customers' review photos never reveal where they live",
      "Photos are checked to be real JPG, PNG or WebP pictures, whatever the file is called, and saved in a fresh, compact format. Very large photos are made smaller automatically",
      "A customer can add photos to up to 5 reviews a day",
    ],
    removed: ["GIF images can no longer be uploaded (use JPG, PNG or WebP)"],
    fixed: [
      "Opening the admin on the live site could end in \"Application error\" right after entering the authenticator code. It now opens the dashboard straight away",
      "A harmless browser warning about the security policy no longer appears on every page",
    ],
  },
  {
    version: "0.14.0",
    date: "2026-12-11",
    title: "Browser security protections",
    summary: "The site now tells browsers exactly what it is allowed to load, which protects customers if someone ever manages to slip harmful code into a page.",
    added: [
      "Security headers on every page: always use a secure connection, can't be shown inside another website (stops click-trap pages), no camera, microphone or location access",
      "A content security policy: only the store's own code, Razorpay and Cloudflare's bot check may run. It starts in watch mode (problems are logged, nothing is blocked) and is switched on once the logs are clean",
      "\"Ready for real customers?\" now also lists the security policy until it is switched on",
    ],
    fixed: [
      "The admin dashboard could fail to open with \"Application error\" on the test site, and refunds finished at Razorpay weren't recorded there. A database update from version 0.8.2 had never been applied; it is now",
    ],
  },
  {
    version: "0.13.1",
    date: "2026-12-10",
    title: "Safety checks on every action",
    summary: "Every button and form in the shop and the admin was checked to make sure it only accepts sensible values from the right person.",
    changed: [
      "Up to 10 of one product per order (the cart refuses more)",
      "Product, category, address, review and note fields now have sensible length limits; prices up to ₹10,00,000 and stock up to 1,00,000",
    ],
    fixed: [
      "The admin's Featured / New / Active switches could, with a crafted request, change other product details such as the price. They now only change those switches",
      "A tampered cart cookie or request with a broken quantity is ignored instead of reaching checkout",
    ],
  },
  {
    version: "0.13.0",
    date: "2026-12-10",
    title: "Launch safety lock",
    summary: "Demo shortcuts (codes on screen, the admin PIN, test payments) can't be left on by accident once the store goes live.",
    added: [
      "\"Ready for real customers?\" on Admins & security (owners): a list of the demo and test settings still on, such as on-screen login codes, test payments or no SMS",
      "A launch lock: once the store is switched to launch mode, it refuses to start if any demo setting is still on, and the demo shortcuts stop working even if one slips through",
    ],
  },
  {
    version: "0.12.0",
    date: "2026-12-10",
    title: "Protection against login-code abuse",
    summary: "Every login code is a paid text message. Bots that request codes for thousands of numbers to run up the bill are now stopped, while real customers log in as before.",
    added: [
      "A quiet bot check (Cloudflare Turnstile) on the login page. Most people never see it; a few may be asked to tick a box. Switched on once the shop's Cloudflare keys are added",
      "Limits per internet connection: 10 login codes an hour and 30 a day from one address, 60 an hour from one network",
      "A daily limit on login texts for the whole store (300 by default). When reached, customers see \"try again later today\", admins can still log in, and the dashboard shows a red notice",
      "Limits on how many codes can be tried from one connection",
    ],
  },
  {
    version: "0.11.0",
    date: "2026-12-10",
    title: "Activity log",
    summary: "The owner can now see everything done in the admin: who changed what, when, and from where.",
    added: [
      "\"Activity log\" in the admin (owners only): every product, price, stock, category, order, review and refund change, with who made it and when. Edits show exactly what changed, e.g. price ₹2,499 → ₹2,299",
      "CSV downloads are logged with how many customers or orders they contained, since they contain personal details",
      "Admin sign-ins, wrong authenticator codes, backup code use and admin changes are logged too. \"Needs attention\" shows exports, wrong codes, refunds, deletions and admin changes",
      "Filter by area, admin and date, or search",
    ],
  },
  {
    version: "0.10.0",
    date: "2026-12-10",
    title: "Two-step login for the admin",
    summary: "The admin panel now needs a code from an authenticator app as well as your phone, and the owner decides who is an admin. The first time you open the admin after this update, you set up the app (about a minute).",
    added: [
      "Two-step login for the admin: after the phone code, enter the 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator or similar). Set up once by scanning a QR code",
      "10 backup codes for when your phone isn't with you, shown once when you set up. You can make new ones any time",
      "\"Admins & security\" page: the owner adds admins by phone number, makes them owner, removes them, or resets a lost authenticator",
      "Refunds, cancelling a paid order, deleting products or reviews, CSV exports and admin changes ask for the code again if you haven't entered it in the last 5 minutes",
    ],
    changed: [
      "Admin access ends after an hour without use, and after 12 hours at most; enter the app code to carry on (you stay logged in to the shop)",
      "Removing someone's admin access ends it straight away on all their devices",
      "Being on the admin phone list no longer makes someone an admin; it only sets up the first owner",
    ],
    fixed: [
      "A refund that couldn't be made now says why, instead of closing without a message",
    ],
  },
  {
    version: "0.9.0",
    date: "2026-12-10",
    title: "Safer logins, and log out of every device",
    summary: "Logins are now kept by the store, so any device can be signed out at once. Everyone, including the shop's admins, needs to log in again once after this update.",
    added: [
      "\"Signed-in devices\" on the account page: which phones and computers are logged in, and when each was last used",
      "\"Log out of all devices\", for a lost phone or a shared computer",
    ],
    changed: [
      "You stay logged in for 30 days after your last visit (up to 6 months), instead of 30 days after logging in",
      "When someone is made an admin, their earlier logins end, so the new access starts from a fresh login",
    ],
  },
  {
    version: "0.8.3",
    date: "2026-12-10",
    title: "Daily payment check",
    summary: "Every morning the store compares Razorpay's payments with its own orders. A payment the store missed is recorded automatically; anything that doesn't add up is listed for you to look at.",
    added: [
      "A daily check of the last two days of Razorpay payments. If a customer paid but the store never heard (for example, a lost connection), the order is confirmed automatically",
      "A new \"Payment issues\" page in the admin: payments for unknown orders, payments that weren't captured, and amounts that don't match, each with a \"Mark resolved\" note. A red count shows in the menu and on the dashboard",
      "A \"Check now\" button to run the check any time, and a list of recent checks",
      "Refunds that stayed \"processing\" are checked with Razorpay and updated",
    ],
  },
  {
    version: "0.8.2",
    date: "2026-12-10",
    title: "Refunds",
    summary: "Refund a customer from the order page: all of it or part of it, straight back to how they paid. Cancelling a paid order now refunds it automatically.",
    added: [
      "A \"Refund…\" button under each payment on the order page: choose the amount (full or part) and a reason. Online payments go back through Razorpay; for cash on delivery it records that you paid the customer back",
      "Cancelling a paid order refunds the online payment straight away",
      "Payments the shop can't accept (wrong amount, paid twice, sold out, already cancelled) are refunded automatically",
      "Each refund shows whether it's processing, refunded, or failed. A failed one can be retried with one click",
      "A red \"refunds need a look\" notice on the dashboard when a refund failed, wasn't sent, or is cash to pay back",
      "Customers see their refunds on the order page, with when to expect the money",
    ],
  },
  {
    version: "0.8.1",
    date: "2026-12-10",
    title: "Payments confirmed even if the customer closes the page",
    summary: "Razorpay now tells the store directly when a payment succeeds or fails, so an order is confirmed even if the customer closes the app or loses signal right after paying.",
    added: [
      "Orders are confirmed by Razorpay's own message to the store, not only when the customer comes back to the site",
      "A failed payment is noted in the order history with the bank's reason, even if the customer left the page",
      "A payment for the wrong amount is never accepted: it's recorded and marked for a refund",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-12-10",
    title: "Razorpay payments (test mode)",
    summary: "The payment page can now take payments through Razorpay: UPI, cards, net banking, wallets and pay later, in Razorpay's own secure window. It's switched on in test mode, so no real money moves yet.",
    added: [
      "Razorpay checkout on the payment page: customers choose \"Pay online\" or \"Cash on delivery\". Their name and phone number are filled in for them",
      "If a payment fails, the customer can try again straight away in the same window, and the bank's reason shows in the order history",
      "A \"Razorpay test mode\" notice on the payment page while test keys are in use",
    ],
  },
  {
    version: "0.7.7",
    date: "2026-12-10",
    title: "No more duplicate orders",
    summary: "Tapping \"Continue to payment\" twice, or a slow connection sending it twice, now always makes just one order.",
    fixed: [
      "A double tap, a second browser tab or a slow connection could place the same order twice. Now the repeat goes to the order that was already placed",
    ],
    changed: [
      "If a customer goes back to an old checkout page after that order was cancelled or expired, they're told so, and tapping the button again places a new order",
    ],
  },
  {
    version: "0.7.6",
    date: "2026-12-10",
    title: "Payments are verified with the payment gateway",
    summary: "Groundwork for Razorpay: an order is only marked paid when the payment gateway confirms the payment.",
    changed: [
      "An online payment now only confirms an order after the payment gateway's signed confirmation is checked. The amount and payment method recorded come from the gateway, not from the customer's browser",
      "If a payment fails, the reason shown in the order history comes from the payment gateway",
    ],
    fixed: [
      "It was possible, in principle, for someone to mark their own order as paid without paying, using the test payment page. That's no longer possible",
    ],
  },
  {
    version: "0.7.5",
    date: "2026-12-10",
    title: "A record of every payment and refund",
    summary: "Every rupee that comes in or goes back now has its own record, shown on the order page.",
    added: [
      "The Payment box on each admin order page now lists every payment and refund for that order, with the amount, how it was paid, when, and its status (Received, To collect on delivery, Refund to send)",
      "When you cancel an order that was paid online, a refund to send is recorded automatically, and the order history says how much to refund",
      "Payments that can't be accepted (wrong amount, a second payment for the same order, or a payment for a cancelled or sold-out order) are still recorded, with a refund to send",
    ],
    changed: [
      "Cash on delivery is recorded as \"to collect\" when the order is confirmed and as received when you mark it Delivered. If you cancel it before delivery, it's marked as not collected",
      "Orders that were already paid before this update have their payment added to the record",
    ],
  },
  {
    version: "0.7.4",
    date: "2026-12-10",
    title: "One safe path for every payment",
    summary: "Every way an order gets paid (online, cash on delivery, or confirmed by the shop) now goes through the same checks.",
    changed: [
      "When you mark an unpaid order as Confirmed in the admin (one order or several at once), you're asked how it was paid, for example \"Bank transfer, UTR 4123…\". Your note is saved in the order history",
    ],
    added: [
      "If a payment arrives for the wrong amount, the order is not confirmed and the order history says so",
      "If a customer pays twice for the same order, or pays after the item sold out, the order history says \"Refund it\" so you can follow up",
    ],
    fixed: [
      "The same payment being reported twice (for example by a slow connection) can no longer confirm an order twice",
    ],
  },
  {
    version: "0.7.3",
    date: "2026-12-10",
    title: "Items are held while customers pay",
    summary: "Stock is now set aside the moment an order is placed, so two customers can't pay for the last piece.",
    added: [
      "When a customer places an order, its items are held for them for 15 minutes while they pay. The order page shows until when",
      "New order status \"Expired\": if an order isn't paid within 15 minutes, its items go back on sale automatically. Expired orders have their own filter in the admin orders list",
      "Customers can tap \"Try again\" on an expired order. If the items are still in stock, they're held again and the customer goes straight back to payment",
    ],
    changed: [
      "Stock now goes down when an order is placed, not when it's paid. It comes back when the order is cancelled or expires",
      "Cancelling an unpaid order now puts its items back on sale straight away",
    ],
    fixed: [
      "A customer could pay for an item that someone else had just bought, and then see an \"out of stock\" error after paying",
    ],
  },
  {
    version: "0.7.2",
    date: "2026-12-10",
    title: "Safer order status changes",
    summary: "Groundwork for real online payments: an order can now only move between statuses in ways that make sense.",
    changed: [
      "In the admin order page, the status menu now only lists the statuses the order can move to next (for example, a shipped order offers Delivered, Cancelled, or back to Confirmed)",
      "An unpaid order has to be marked Confirmed before it can be marked Shipped or Delivered, so its stock is always taken first",
    ],
    fixed: [
      "If two people (or two browser tabs) changed the same order at the same moment, both changes could go through. Now the second one is stopped with \"This order was just updated by someone else\" and nothing is changed twice, including stock",
      "A payment result arriving late can no longer move an order that has already been shipped or cancelled",
    ],
  },
  {
    version: "0.7.1",
    date: "2026-12-10",
    title: "Faster-feeling taps on phones",
    fixed: [
      "Tapping Home, Shop, Community, Cart or You in the bottom bar now responds straight away. The tab lights up and an outline of the page appears at once, instead of nothing happening until the page had loaded (most noticeable when logged in)",
    ],
    changed: [
      "Shop, product, cart, account, orders and community pages show a light placeholder while they load, so every tap on a link gives instant feedback",
    ],
  },
  {
    version: "0.7.0",
    date: "2026-12-10",
    title: "New brand look: TBS yellow and charcoal",
    summary: "The shop and admin panel now use the official TBS logo, its yellow and charcoal colours, and new fonts.",
    changed: [
      "New official TBS logo (\"THE BAG STUDIO\" over \"TBS\" in yellow) in the shop header and the admin panel",
      "New colours taken from the logo: charcoal header and dark areas, and bright TBS yellow for the main buttons (like Shop bags, Buy now and Add product)",
      "New fonts: Montserrat for headings and Poppins for everything else",
      "The browser tab icon and the home-screen app icon now show the yellow TBS mark on charcoal",
      "The bags photo on the home page banner now sits on a charcoal background to match",
      "Star ratings use a warm amber so they stay easy to see on white",
    ],
  },
  {
    version: "0.6.1",
    date: "2026-12-09",
    title: "Compact search on phones, clearer report lists",
    removed: [
      "The row of three boxes under the home page banner (free shipping, easy returns, secure checkout). The same promises still appear on product pages and at checkout",
    ],
    changed: [
      "The category buttons under the header are a little smaller and lighter (standard size for filter buttons), so they take less space at the top of the page. They're still just as easy to tap",
      "On phones, the search box in the header is now a small magnifier icon next to the logo. Tap it and a search row slides open under the logo, ready to type; tap the ✕ (or the magnifier again) to close it. The top of every page is shorter, so shoppers see more products",
      "On the Sales reports page, Best-selling products, Sales by category, Payment methods and Top cities are now numbered lists showing each item's share of sales, the same as on the dashboard, instead of rows of bars",
    ],
  },
  {
    version: "0.6.0",
    date: "2026-12-09",
    title: "New dropdowns and date picker",
    summary: "Every dropdown and date box in the shop and admin panel now uses one custom design instead of the phone's or browser's built-in one.",
    added: [
      "A new date picker for choosing dates: quick choices (Today, Yesterday, Last 7 days, Last 30 days, This month, Last month, Last 90 days) next to a calendar. Click a start date and an end date to pick any range, and the days in between are shaded as you go. Future dates can't be picked when filtering orders",
      "Long lists like cities, states and categories have a search box at the top of the dropdown, so you can type a few letters instead of scrolling",
    ],
    changed: [
      "All dropdowns look the same everywhere: the admin filters, rows per page, order status, product category, parent category, the shop's Sort menu and the State field at checkout. They work with the keyboard too (arrow keys, Enter, Esc)",
      "On the Orders page, the date filter is now a single button that shows the chosen range (for example \"2 – 5 Dec 2026\") with a cross to clear it, instead of a dropdown plus two date boxes",
    ],
  },
  {
    version: "0.5.2",
    date: "2026-12-09",
    title: "Easier-to-read admin dashboard",
    changed: [
      "The admin dashboard uses colour to mean something instead of being all dark blue. Charts are a lighter blue, the best day on the revenue chart is shown in gold with its date and amount underneath, and delivered orders are green",
      "The three cards at the top now show how urgent they are: gold for orders to pack, amber for payments to follow up, red for out-of-stock products. When there's nothing to do they show a green tick",
      "The Sales reports page uses the same blue bars and best-day highlight",
      "Best sellers and Sales by category on the dashboard are now numbered top-5 lists (number 1 is marked in gold) showing each item's share of sales, instead of rows of bars. Payment methods shows each method's share the same way",
      "Up and down changes on the summary numbers sit in small green or red labels, so they're easier to spot",
      "In the order pipeline, \"Awaiting payment\" and \"Payment failed\" have a small amber or red dot",
    ],
  },
  {
    version: "0.5.1",
    date: "2026-12-09",
    title: "Reviews only from real buyers, and a cleaner checkout",
    added: [
      "Type your PIN code at checkout and the city and state fill in by themselves (from India Post's PIN code directory). A city you typed yourself is never overwritten, and if a PIN isn't found you can still fill both in by hand",
    ],
    changed: [
      "Redesigned the delivery details page at checkout. The form is split into Contact and Delivery address sections, and the mobile number has a +91 prefix. On a computer, PIN code, city and state sit on one row",
      "On a computer, the order summary and the Continue to payment button stay beside the form while you scroll. On phones, the summary folds away at the top and a pay bar with the total stays at the bottom of the screen",
      "Checkout now shows how much more to add for free delivery, and reminds shoppers about secure payment, cash on delivery and 7-day returns",
      "Only customers who have bought a product (order confirmed, shipped or delivered) can write a review for it. Everyone else sees a note saying reviews open after purchase, so every review on the shop comes from a real order",
    ],
    fixed: [
      "The \"Submit review\" button no longer looks greyed out or splits onto two lines on phones. If you forget to pick stars, it now tells you to pick a rating",
    ],
  },
  {
    version: "0.5.0",
    date: "2026-12-09",
    title: "New admin panel: sidebar, tables, filters and charts",
    summary: "The admin panel is now its own workspace with a sidebar, sortable tables with filters on every list, actions for many rows at once, and charts on the dashboard.",
    added: [
      "Admin sidebar with Dashboard, Reports, Orders, Customers, Products, Categories and Reviews. Badges show orders to ship and out-of-stock products. On phones it opens from a menu button",
      "Dashboard charts: revenue or orders per day, an order pipeline (placed → paid → shipped → delivered, plus awaiting payment, failed and cancelled), best sellers, sales by category and payment methods",
      "Dashboard period switch (7, 30 or 90 days), with each figure compared to the period before",
      "Orders, products, customers and reviews are now tables: click a column heading to sort, and choose 25, 50 or 100 rows per page",
      "Order filters: status tabs with counts (including \"In progress\"), search, payment method, and date presets (today, 7 days, 30 days, this month) or a custom range",
      "Tick several orders to print all their packing slips at once, export them, or mark them confirmed, shipped, delivered or cancelled in one go",
      "Product filters: in store, hidden, low stock, out of stock, category and featured. Sort by price, stock, units sold or rating",
      "Show or hide a product and feature it on the home page with one tap in the products table; tick several to do it in bulk",
      "Customer filters: buyers, repeat buyers, no orders yet, and city. Summary cards for repeat buyers and average spend, and a customer CSV export",
      "Reviews table with rating and photo filters, plus hide, show or delete for many reviews at once",
      "Categories table with an edit panel alongside",
      "Log out button in the admin panel",
      "Redesigned add/edit product page that uses the full screen width. Details, photos and shop filters are on the left. On the right: a live preview of the product as shoppers will see it (photo, price, discount badge, stock message), visibility and featured switches, price and stock with the discount worked out for you, and a sales summary (units sold, revenue, orders, rating)",
      "Click a product photo to see it enlarged in a viewer: arrows or the ← → keys move between photos, Esc or a click outside closes it, and you can remove a photo from there",
      "Save and Cancel stay at the top of the product page while you scroll, with an \"Unsaved changes\" note when you've edited something",
    ],
    changed: [
      "Headings across the store and admin use Inter, the same clean font as the rest of the text, instead of the wide Montserrat font, for a more professional look",
      "The shop's header, category buttons, footer and bottom menu no longer appear inside the admin panel",
      "Packing slips have a tick box for each item and show the amount to collect for cash-on-delivery orders",
      "Order page redesigned to use the full screen: status, Call, WhatsApp and Invoice sit in a bar that stays at the top, a progress tracker shows when the order was placed, paid, shipped and delivered, and the customer, address, payment and history sit side by side with the items",
      "Customer page redesigned: their spending month by month, every order in a table, what they buy most, what's in their cart right now (with a WhatsApp reminder button) and their reviews, all on one screen",
      "Product page redesigned: a bigger photo, a clearer price box with how much you save, delivery, returns and cash on delivery shown at a glance, and product details as neat tiles",
      "Product reviews are easier to read: a rating summary, quick filters by stars or photos, reviews shown as cards (two side by side on a computer), and a \"Show all\" button instead of one long list",
      "\"You may also like\" always shows a full row of suggestions, adding popular products when the category is small",
    ],
    fixed: [
      "The dashboard and reports no longer show huge, meaningless changes (like +2000%) when the earlier period had almost no sales",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-12-09",
    title: "Admin: full order management and sales reports",
    summary: "The admin panel now covers the whole day-to-day job of running the shop: packing and shipping orders, tracking numbers, invoices, sales reports, customers and stock.",
    added: [
      "Order page for every order: items, customer, delivery address, payment, and a history of everything that happened to it",
      "Courier and tracking number on each order, with a \"Save & ship\" button that also marks the order as shipped",
      "Customers see the courier and tracking number on their order page once it ships",
      "Printable invoice / packing slip for each order (print it or save it as a PDF)",
      "Private notes on orders that only admins can see",
      "Call and WhatsApp buttons for the customer on the order page",
      "Sales reports: revenue, paid orders, average order value, items sold, new customers and cancellations for today, 7 days, 30 days, this month, 90 days or 12 months, with the change from the period before",
      "Daily revenue chart, plus best-selling products, sales by category, payment methods and top cities",
      "Customers page: every customer with their total spend and number of orders, sortable by newest, top spenders or most orders, and a page per customer with their orders, address and reviews",
      "Search orders by order number, customer name or phone, and filter by date",
      "Download the orders you're looking at as a spreadsheet (CSV, opens in Excel or Google Sheets)",
      "Stock can be changed right from the products list and the dashboard: type the number and press Enter",
      "Product list filters: low stock, out of stock, hidden and featured",
    ],
    changed: [
      "Dashboard shows sales for today, the last 7 days, this month and all time, plus a to-do list: orders to pack and ship, orders awaiting payment and out-of-stock products",
      "Order status buttons show how many orders are in each status",
      "Orders list shows 25 orders per page instead of only the latest 100",
      "Admin menu now has Orders, Reports, Products, Customers, Categories and Reviews",
      "Marking an unpaid order as Confirmed (for example after a bank transfer) now takes the items out of stock",
    ],
    fixed: [
      "A paid order could be moved back to \"Awaiting payment\" by mistake. Now it can only be cancelled, which returns its stock",
      "A cancelled order could be reopened without taking its stock back. Cancelled orders now stay cancelled",
    ],
  },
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
