import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Banknote, MessageCircle, Minus, Plus, ShoppingCart, Truck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BookCard, BookCover } from "@/components/store/BookCard";
import { VideoCallButton } from "@/components/call/VideoCallButton";
import { useCart } from "@/lib/cart";
import { discountPercent, formatINR } from "@/lib/format";
import { bookQuery, storeBasicsQuery } from "@/lib/store.functions";
import { buildWhatsAppLink, buildWhatsAppOrderMessage } from "@/lib/whatsapp";

export const Route = createFileRoute("/books/$bookId")({
  loader: async ({ context, params }) => {
    const [data] = await Promise.all([
      context.queryClient.ensureQueryData(bookQuery(params.bookId)),
      context.queryClient.ensureQueryData(storeBasicsQuery()),
    ]);
    if (!data.book) throw notFound();
    return { title: data.book.title, author: data.book.author, description: data.book.description };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} — Education Book Mart` : "Book — Education Book Mart";
    const description = loaderData?.description?.slice(0, 155) || "Buy this book with Cash on Delivery.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  notFoundComponent: () => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold text-primary">Book not found</h1>
      <p className="mt-2 text-muted-foreground">This book may have been removed.</p>
      <Link to="/books" className="mt-6 inline-block font-semibold text-brand">Browse all books →</Link>
    </div>
  ),
  component: BookPage,
});

function BookPage() {
  const { bookId } = Route.useParams();
  const { data } = useSuspenseQuery(bookQuery(bookId));
  const { data: basics } = useSuspenseQuery(storeBasicsQuery());
  const { add } = useCart();
  const [qty, setQty] = useState(1);
  const book = data.book!;
  const category = basics.categories.find((c) => c.slug === book.category_slug);
  const off = discountPercent(book.price, book.mrp);
  const outOfStock = book.stock <= 0;

  const waLink = basics.settings.whatsapp_number
    ? buildWhatsAppLink(
        basics.settings.whatsapp_number,
        buildWhatsAppOrderMessage([{ title: book.title, price: book.price, quantity: qty }]),
      )
    : null;

  function addToCart() {
    add({ id: book.id, title: book.title, author: book.author, price: book.price, image_url: book.image_url, stock: book.stock }, qty);
    toast.success("Added to cart", { description: `${qty} × ${book.title}` });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <Link to="/books" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-brand">
        <ArrowLeft className="h-4 w-4" /> Back to books
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="rounded-3xl bg-secondary p-6 sm:p-10">
          <BookCover book={book} className="mx-auto max-w-xs" />
        </div>

        <div className="animate-rise">
          {category && (
            <Link to="/books" search={{ category: category.slug }} className="text-xs font-bold uppercase tracking-[0.2em] text-brand">
              {category.name}
            </Link>
          )}
          <h1 className="mt-2 text-3xl font-bold leading-tight text-primary sm:text-4xl">{book.title}</h1>
          <p className="mt-2 text-muted-foreground">by <span className="font-medium text-foreground">{book.author}</span></p>

          <div className="mt-6 flex flex-wrap items-baseline gap-3">
            <span className="text-4xl font-extrabold text-primary">{formatINR(book.price)}</span>
            {off > 0 && book.mrp && (
              <>
                <span className="text-lg text-muted-foreground line-through">{formatINR(book.mrp)}</span>
                <span className="rounded-full bg-brand px-2.5 py-0.5 text-sm font-bold text-brand-foreground">Save {off}%</span>
              </>
            )}
          </div>

          <p className={`mt-3 text-sm font-semibold ${outOfStock ? "text-destructive" : "text-success"}`}>
            {outOfStock ? "Out of stock" : book.stock <= 5 ? `Only ${book.stock} left — order soon` : "In stock"}
          </p>

          {book.description && <p className="mt-6 max-w-2xl leading-relaxed text-foreground/80">{book.description}</p>}

          {!outOfStock && (
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex h-12 items-center rounded-lg border bg-card">
                <button className="flex h-full w-12 items-center justify-center hover:text-brand" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-semibold">{qty}</span>
                <button className="flex h-full w-12 items-center justify-center hover:text-brand" onClick={() => setQty((q) => Math.min(book.stock, q + 1))} aria-label="Increase quantity">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <Button variant="brand" size="lg" className="flex-1 sm:flex-none" onClick={addToCart}>
                <ShoppingCart /> Add to cart
              </Button>
              {waLink && (
                <Button asChild variant="whatsapp" size="lg" className="flex-1 sm:flex-none">
                  <a href={waLink} target="_blank" rel="noreferrer"><MessageCircle /> Order on WhatsApp</a>
                </Button>
              )}
            </div>
          )}

          <VideoCallButton
            className="mt-6 max-w-2xl"
            book={{ id: book.id, title: book.title, author: book.author, price: book.price, image_url: book.image_url, stock: book.stock }}
          />

          <div className="mt-8 grid max-w-2xl gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
              <Banknote className="h-6 w-6 text-brand" />
              <div><p className="text-sm font-semibold">Cash on Delivery</p><p className="text-xs text-muted-foreground">Pay when it arrives</p></div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
              <Truck className="h-6 w-6 text-brand" />
              <div><p className="text-sm font-semibold">Doorstep delivery</p><p className="text-xs text-muted-foreground">We confirm by phone</p></div>
            </div>
          </div>
        </div>
      </div>

      {data.related.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-bold text-primary">More in {category?.name ?? "this category"}</h2>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {data.related.map((b) => <BookCard key={b.id} book={b} />)}
          </div>
        </section>
      )}
    </div>
  );
}
