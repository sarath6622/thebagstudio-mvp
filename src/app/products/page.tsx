import type { Metadata } from "next";
import Link from "next/link";
import { parseFilters, type SearchParams } from "@/lib/catalog";
import { browseProducts, getStoreCategories } from "@/lib/storefront";
import { ProductCard } from "@/components/ProductCard";
import { FilterPanel } from "@/components/filters/FilterPanel";
import { MobileFilterBar } from "@/components/filters/MobileFilterBar";
import { ActiveFilters } from "@/components/filters/ActiveFilters";
import { SortSelect } from "@/components/filters/SortSelect";
import { SearchLog } from "@/components/SearchLog";
import { hitLimit, requestIp } from "@/lib/limits";
import { getAffinity, historyOwner } from "@/lib/history";

export const metadata: Metadata = { title: "Shop" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  // Searches are limited per connection (D-069); past the limit the page shows the catalog without the search.
  const q = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  const searchLimited = !!q?.trim() && !(await hitLimit("search", await requestIp())).ok;
  const f = parseFilters(searchLimited ? { ...sp, q: undefined } : sp);
  // Browsing is cached, searches aren't (D-078).
  // A search sorted by best match is nudged towards what this shopper looks at (D-081).
  const affinity = f.q && f.sort === "relevance" ? await getAffinity(await historyOwner()) : null;
  const [{ search, products, total, facets, pages }, categories] = await Promise.all([browseProducts(f, affinity), getStoreCategories()]);
  const current = categories.flatMap((c) => [c, ...c.children]).find((c) => c.slug === f.category);
  const shownQuery = search?.corrected ?? f.q;
  const heading = f.q ? `Results for “${shownQuery}”` : current?.name ?? "All products";
  const hasFilters = ["category", "minPrice", "maxPrice", "rating", "color", "material", "capacity", "brand", "inStock"].some((k) => sp[k]);

  const panel = <FilterPanel facets={facets} categories={categories} />;

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 md:py-8">
      {f.q && <SearchLog q={f.q} exact={f.exact} />}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold">{heading}</h1>
          {searchLimited && (
            <p className="text-sm text-gold-ink mt-1" role="status">Lots of searches from your connection just now. Try your search again in a minute; here&apos;s everything meanwhile.</p>
          )}
          <p className="text-sm text-muted mt-0.5">
            {total} {total === 1 ? "item" : "items"}
          </p>
          {search?.corrected && (
            <p className="text-sm mt-1">
              Showing results for <b>{search.corrected}</b>. Search instead for{" "}
              <Link className="text-brand underline underline-offset-2" href={`/products?${new URLSearchParams({ q: f.q, exact: "1" })}`}>
                {f.q}
              </Link>
            </p>
          )}
          {search?.relaxed && total > 0 && (
            <p className="text-sm mt-1 text-muted">No product matches every word, so these match some of them.</p>
          )}
        </div>
        <div className="hidden md:block">
          <SortSelect />
        </div>
      </div>

      <MobileFilterBar total={total}>{panel}</MobileFilterBar>
      <ActiveFilters />

      <div className="mt-4 md:mt-6 flex gap-8">
        <aside className="hidden md:block w-60 shrink-0">{panel}</aside>
        <div className="flex-1 min-w-0">
          {products.length === 0 ? (
            f.q && !hasFilters ? (
              <div className="card p-8 md:p-10 text-center">
                <p className="font-medium">No results for “{f.q}”.</p>
                <p className="text-sm text-muted mt-1">Check the spelling, or try a more general word like “backpack” or “bottle”.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {categories.map((c) => (
                    <Link key={c.id} href={`/products?category=${c.slug}`} className="btn-outline h-10">Browse {c.name}</Link>
                  ))}
                </div>
              </div>
            ) : (
              <div className="card p-10 text-center">
                <p className="font-medium">No products match these filters.</p>
                <Link href={f.q ? `/products?${new URLSearchParams({ q: f.q })}` : "/products"} className="btn-outline mt-4">Clear all filters</Link>
              </div>
            )
          ) : (
            <div data-search-results className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-6 md:gap-x-5">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
          {pages > 1 && <Pagination page={f.page} pages={pages} sp={sp} />}
        </div>
      </div>
    </div>
  );
}

function Pagination({ page, pages, sp }: { page: number; pages: number; sp: SearchParams }) {
  const href = (n: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") params.set(k, v);
    params.set("page", String(n));
    return `/products?${params}`;
  };
  return (
    <nav className="mt-10 flex items-center justify-center gap-2">
      {page > 1 && <Link className="btn-outline h-10" href={href(page - 1)}>Previous</Link>}
      <span className="text-sm text-muted px-2">Page {page} of {pages}</span>
      {page < pages && <Link className="btn-outline h-10" href={href(page + 1)}>Next</Link>}
    </nav>
  );
}
