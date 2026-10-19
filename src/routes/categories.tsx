import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { categoryIcon } from "@/components/store/category-icons";
import { storeBasicsQuery } from "@/lib/store.functions";

export const Route = createFileRoute("/categories")({
  loader: ({ context }) => context.queryClient.ensureQueryData(storeBasicsQuery()),
  head: () => ({
    meta: [
      { title: "Book Categories — Education Book Mart" },
      { name: "description", content: "Shop by category: school textbooks, competitive exams, engineering, medical, children's books and literature." },
      { property: "og:title", content: "Book Categories — Education Book Mart" },
      { property: "og:description", content: "Find textbooks, exam guides and story books by category." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const { data } = useSuspenseQuery(storeBasicsQuery());
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">Browse</p>
      <h1 className="mt-2 text-4xl font-bold text-primary">Book categories</h1>
      <p className="mt-2 text-muted-foreground">Pick a category to see all books and prices.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.categories.map((c) => {
          const Icon = categoryIcon(c.slug);
          return (
            <Link
              key={c.slug}
              to="/books"
              search={{ category: c.slug }}
              className="group flex items-center gap-5 rounded-2xl border bg-card p-6 transition hover:-translate-y-1 hover:border-brand hover:shadow-lift"
            >
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-navy">
                <Icon className="h-8 w-8 text-brand" />
              </span>
              <div className="flex-1">
                <h2 className="font-sans text-lg font-bold text-primary">{c.name}</h2>
                <p className="text-sm text-muted-foreground">{c.description}</p>
              </div>
              <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-brand" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
