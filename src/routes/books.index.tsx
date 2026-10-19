import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SearchX, X } from "lucide-react";
import { z } from "zod";
import { BookCard } from "@/components/store/BookCard";
import { catalogQuery, storeBasicsQuery } from "@/lib/store.functions";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  category: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/books/")({
  validateSearch: (s) => searchSchema.parse(s),
  loaderDeps: ({ search }) => ({ q: search.q, category: search.category }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(catalogQuery(deps.q, deps.category)),
      context.queryClient.ensureQueryData(storeBasicsQuery()),
    ]),
  head: () => ({
    meta: [
      { title: "All Books — Education Book Mart" },
      { name: "description", content: "Browse and search textbooks, exam guides, engineering, medical, children's books and novels with prices." },
      { property: "og:title", content: "All Books — Education Book Mart" },
      { property: "og:description", content: "Search our full catalogue of books with prices and Cash on Delivery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CatalogPage,
});

function CatalogPage() {
  const { q, category } = Route.useSearch();
  const navigate = useNavigate({ from: "/books/" });
  const { data: books } = useSuspenseQuery(catalogQuery(q, category));
  const { data: basics } = useSuspenseQuery(storeBasicsQuery());
  const activeCat = basics.categories.find((c) => c.slug === category);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <div className="rounded-3xl bg-gradient-navy px-6 py-8 sm:px-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">Catalogue</p>
        <h1 className="mt-2 text-3xl font-bold text-primary-foreground sm:text-4xl">
          {activeCat ? activeCat.name : q ? `Results for “${q}”` : "All books"}
        </h1>
        <p className="mt-2 text-sm text-primary-foreground/70">
          {books.length} {books.length === 1 ? "book" : "books"} found
        </p>
      </div>

      <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-2">
        <FilterChip active={!category} onClick={() => navigate({ search: (s) => ({ ...s, category: undefined }) })}>
          All
        </FilterChip>
        {basics.categories.map((c) => (
          <FilterChip
            key={c.slug}
            active={category === c.slug}
            onClick={() => navigate({ search: (s) => ({ ...s, category: c.slug }) })}
          >
            {c.name}
          </FilterChip>
        ))}
      </div>

      {q && (
        <button
          onClick={() => navigate({ search: (s) => ({ ...s, q: undefined }) })}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-primary"
        >
          Search: {q} <X className="h-3.5 w-3.5" />
        </button>
      )}

      {books.length === 0 ? (
        <div className="mt-12 flex flex-col items-center rounded-3xl border border-dashed p-12 text-center">
          <SearchX className="h-12 w-12 text-muted-foreground" />
          <h2 className="mt-4 text-xl font-bold text-primary">No books found</h2>
          <p className="mt-1 text-sm text-muted-foreground">Try a different word or browse all books.</p>
          <Link to="/books" className="mt-5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">
            Show all books
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {books.map((b) => (
            <BookCard key={b.id} book={b} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-brand hover:text-brand"
      }`}
    >
      {children}
    </button>
  );
}
