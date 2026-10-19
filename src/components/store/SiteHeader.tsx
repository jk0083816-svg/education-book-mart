import { Link, useNavigate } from "@tanstack/react-router";
import { BookOpen, Menu, Search, ShoppingCart, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useCart } from "@/lib/cart";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-brand shadow-brand">
        <BookOpen className="h-5 w-5 text-brand-foreground" />
      </span>
      <span className="leading-none">
        <span className={`block font-display text-lg font-bold ${light ? "text-primary-foreground" : "text-primary"}`}>
          Education
        </span>
        <span className="block text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Book Mart</span>
      </span>
    </Link>
  );
}

function SearchBox({ onDone }: { onDone?: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    navigate({ to: "/books", search: { q: q.trim() || undefined } });
    onDone?.();
  }
  return (
    <form onSubmit={submit} className="relative w-full" role="search">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search books, authors, subjects…"
        aria-label="Search books"
        className="h-11 w-full rounded-full border border-input bg-secondary pl-10 pr-24 text-sm outline-none transition focus:border-brand focus:bg-card focus:ring-2 focus:ring-ring/30"
      />
      <button
        type="submit"
        className="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
      >
        Search
      </button>
    </form>
  );
}

const NAV = [
  { to: "/", label: "Home" },
  { to: "/books", label: "All Books" },
  { to: "/categories", label: "Categories" },
] as const;

export function SiteHeader() {
  const { count } = useCart();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur">
      <div className="bg-navy-deep text-primary-foreground">
        <p className="mx-auto max-w-7xl px-4 py-1.5 text-center text-xs font-medium sm:text-sm">
          📚 Cash on Delivery available · Order easily on WhatsApp
        </p>
      </div>
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <Logo />
        <nav className="ml-6 hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/" }}
              className="rounded-full px-4 py-2 text-sm font-medium text-foreground/80 transition hover:bg-secondary hover:text-primary"
              activeProps={{ className: "bg-primary-soft text-primary" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden max-w-md flex-1 md:block">
          <SearchBox />
        </div>
        <Link
          to="/cart"
          className="relative ml-auto flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 md:ml-0"
          aria-label={`Cart, ${count} items`}
        >
          <ShoppingCart className="h-5 w-5" />
          <span className="hidden sm:inline">Cart</span>
          {count > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-brand-foreground ring-2 ring-card">
              {count}
            </span>
          )}
        </Link>
        <button
          className="flex h-11 w-11 items-center justify-center rounded-full border lg:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <SearchBox />
      </div>
      {open && (
        <nav className="border-t bg-card px-4 py-3 lg:hidden">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              onClick={() => setOpen(false)}
              activeOptions={{ exact: n.to === "/" }}
              className="block rounded-lg px-3 py-3 text-base font-medium hover:bg-secondary"
              activeProps={{ className: "text-brand" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
