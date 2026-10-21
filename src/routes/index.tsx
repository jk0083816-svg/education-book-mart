import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, Banknote, MessageCircle, RotateCcw, ShieldCheck, Star, Truck } from "lucide-react";
import heroImg from "@/assets/hero-bookstore.jpg";
import { Button } from "@/components/ui/button";
import { BookCard } from "@/components/store/BookCard";
import { categoryIcon } from "@/components/store/category-icons";
import { homeBooksQuery, storeBasicsQuery } from "@/lib/store.functions";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Education Book Mart — Textbooks, Exam Guides & Story Books" },
      {
        name: "description",
        content:
          "Shop school textbooks, competitive exam guides, engineering, medical and children's books. Cash on Delivery and easy WhatsApp ordering.",
      },
      { property: "og:title", content: "Education Book Mart — Books for every learner" },
      {
        property: "og:description",
        content: "Textbooks, exam guides and story books with Cash on Delivery and WhatsApp ordering.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(homeBooksQuery()),
      context.queryClient.ensureQueryData(storeBasicsQuery()),
    ]),
  component: HomePage,
});

function HomePage() {
  const { data: books } = useSuspenseQuery(homeBooksQuery());
  const { data: basics } = useSuspenseQuery(storeBasicsQuery());
  const wa = basics.settings.whatsapp_number.replace(/\D/g, "");

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <img
          src={heroImg}
          alt="Shelves full of books at Education Book Mart"
          width={1600}
          height={1008}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-hero-overlay" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:py-28 lg:py-36">
          <div className="max-w-2xl animate-rise">
            <span className="inline-flex -rotate-2 items-center gap-2 rounded-full bg-gradient-brand px-5 py-2 text-sm font-extrabold uppercase tracking-wider text-brand-foreground shadow-brand sm:text-base">
              🔥 Up to 20% OFF
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-[1.05] text-primary-foreground sm:text-5xl lg:text-7xl">
              Read more. Learn more. <span className="text-brand">Pay less.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base text-primary-foreground/80 sm:text-lg">
              School textbooks, exam guides, college references and story books — at honest prices.
              Pay cash when your books arrive.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="brand" size="lg" className="h-14 px-10 text-lg font-bold">
                <Link to="/books">
                  Shop Now <ArrowRight />
                </Link>
              </Button>
              {wa && (
                <Button asChild variant="heroOutline" size="lg" className="h-14 px-8 text-base">
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                    <MessageCircle /> Order on WhatsApp
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="relative z-10 mx-auto -mt-10 max-w-7xl px-4">
        <div className="grid gap-3 rounded-2xl bg-card p-4 shadow-lift sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
          {[
            { icon: ShieldCheck, title: "100% Genuine Books", text: "Original editions only" },
            { icon: Truck, title: "Fast Delivery", text: "Quick to your doorstep" },
            { icon: RotateCcw, title: "Easy Returns", text: "Hassle-free returns" },
            { icon: Banknote, title: "Cash on Delivery Available", text: "Pay when books arrive" },
          ].map((f) => (
            <div key={f.title} className="flex items-center gap-4 rounded-xl p-2">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-soft">
                <f.icon className="h-6 w-6 text-brand" />
              </span>
              <div>
                <p className="font-semibold text-primary">{f.title}</p>
                <p className="text-sm text-muted-foreground">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 pt-16">
        <SectionTitle eyebrow="Shop by category" title="Find the right book faster" link={{ to: "/categories", label: "All categories" }} />
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {basics.categories.map((c) => {
            const Icon = categoryIcon(c.slug);
            return (
              <Link
                key={c.slug}
                to="/books"
                search={{ category: c.slug }}
                className="group flex flex-col items-center rounded-2xl border bg-card p-5 text-center transition hover:-translate-y-1 hover:border-brand hover:shadow-card"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft transition group-hover:bg-gradient-brand">
                  <Icon className="h-7 w-7 text-primary transition group-hover:text-brand-foreground" />
                </span>
                <span className="mt-3 text-sm font-semibold text-foreground">{c.name}</span>
                <span className="mt-1 text-xs text-muted-foreground">{c.description}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured */}
      {books.featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-16">
          <SectionTitle eyebrow="Bestsellers" title="Featured books" link={{ to: "/books", label: "View all" }} />
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {books.featured.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}

      {/* WhatsApp CTA */}
      <section className="mx-auto max-w-7xl px-4 pt-16">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-navy px-6 py-10 sm:px-12 sm:py-14">
          <div className="pattern-dots absolute inset-0 opacity-60" />
          <div className="relative flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h2 className="text-3xl font-bold text-primary-foreground sm:text-4xl">
                Have a book list from school?
              </h2>
              <p className="mt-3 text-primary-foreground/75">
                Send us a photo of your list on WhatsApp. We'll confirm availability and prices, and
                deliver with Cash on Delivery.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              {wa && (
                <Button asChild variant="whatsapp" size="lg">
                  <a href={`https://wa.me/${wa}?text=${encodeURIComponent("Hello Education Book Mart! I have a book list to order.")}`} target="_blank" rel="noreferrer">
                    <MessageCircle /> Send your list
                  </a>
                </Button>
              )}
              <Button asChild variant="brand" size="lg">
                <Link to="/books"><Truck /> Shop online</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* New arrivals */}
      {books.latest.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-16">
          <SectionTitle eyebrow="Just in" title="New arrivals" link={{ to: "/books", label: "View all" }} />
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {books.latest.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}

      {/* Reviews */}
      <section className="mx-auto max-w-7xl px-4 pt-16">
        <SectionTitle eyebrow="Testimonials" title="What Our Readers Say" />
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {REVIEWS.map((r) => (
            <figure key={r.name} className="flex flex-col rounded-2xl border bg-card p-6 shadow-card transition hover:-translate-y-1 hover:border-brand">
              <div className="flex gap-1" aria-label={`${r.stars} out of 5 stars`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={`h-5 w-5 ${i < r.stars ? "fill-brand text-brand" : "text-muted-foreground/30"}`} />
                ))}
              </div>
              <blockquote className="mt-4 flex-1 text-foreground/85">“{r.text}”</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-navy font-bold text-primary-foreground">
                  {r.name.charAt(0)}
                </span>
                <span>
                  <span className="block font-semibold text-primary">{r.name}</span>
                  <span className="block text-xs text-muted-foreground">{r.place}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}

const REVIEWS = [
  { name: "Priya Mehta", place: "Parent, Kolkata", stars: 5, text: "Ordered my son's full Class 10 book set on WhatsApp and it arrived the very next day. Brand-new books, neatly packed — and I paid cash at the door!" },
  { name: "Rahul Das", place: "NEET aspirant", stars: 5, text: "Super fast delivery and genuine original editions. The print and paper quality is excellent, much better than what I got elsewhere." },
  { name: "Sneha Roy", place: "Engineering student", stars: 5, text: "Great prices and quick delivery. Every book came in perfect condition. Education Book Mart is now my go-to bookstore." },
];

function SectionTitle({
  eyebrow,
  title,
  link,
}: {
  eyebrow: string;
  title: string;
  link?: { to: "/books" | "/categories"; label: string };
}) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-bold text-primary sm:text-4xl">{title}</h2>
      </div>
      {link && (
        <Link to={link.to} className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:text-brand sm:flex">
          {link.label} <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
