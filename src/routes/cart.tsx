import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Banknote, MessageCircle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookCover } from "@/components/store/BookCard";
import { VideoCallButton } from "@/components/call/VideoCallButton";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { storeBasicsQuery } from "@/lib/store.functions";
import { buildWhatsAppLink, buildWhatsAppOrderMessage } from "@/lib/whatsapp";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "Your Cart — Education Book Mart" },
      { name: "description", content: "Review your books and order with Cash on Delivery or on WhatsApp." },
      { property: "og:title", content: "Your Cart — Education Book Mart" },
      { property: "og:description", content: "Review your books and place your order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { items, total, count, setQuantity, remove } = useCart();
  const { data: basics } = useQuery(storeBasicsQuery());
  const wa = basics?.settings.whatsapp_number;

  if (items.length === 0) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft">
          <ShoppingBag className="h-10 w-10 text-brand" />
        </span>
        <h1 className="mt-6 text-3xl font-bold text-primary">Your cart is empty</h1>
        <p className="mt-2 text-muted-foreground">Find the books you need and add them here.</p>
        <Button asChild variant="brand" size="lg" className="mt-6">
          <Link to="/books">Browse books</Link>
        </Button>
      </div>
    );
  }

  const waLink = wa
    ? buildWhatsAppLink(wa, buildWhatsAppOrderMessage(items.map((i) => ({ title: i.title, price: i.price, quantity: i.quantity }))))
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-4xl font-bold text-primary">Your cart</h1>
      <p className="mt-1 text-muted-foreground">{count} {count === 1 ? "item" : "items"}</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <ul className="space-y-3">
          {items.map((i) => (
            <li key={i.id} className="flex gap-4 rounded-2xl bg-card p-4 shadow-card">
              <Link to="/books/$bookId" params={{ bookId: i.id }} className="w-20 shrink-0 sm:w-24">
                <BookCover book={i} />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link to="/books/$bookId" params={{ bookId: i.id }} className="font-semibold text-foreground hover:text-brand">
                      {i.title}
                    </Link>
                    <p className="text-sm text-muted-foreground">{i.author}</p>
                  </div>
                  <button onClick={() => remove(i.id)} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-destructive" aria-label={`Remove ${i.title}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                  <div className="flex h-10 items-center rounded-lg border">
                    <button className="flex h-full w-10 items-center justify-center hover:text-brand" onClick={() => setQuantity(i.id, i.quantity - 1)} aria-label="Decrease">
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold">{i.quantity}</span>
                    <button className="flex h-full w-10 items-center justify-center hover:text-brand disabled:opacity-40" disabled={i.quantity >= i.stock} onClick={() => setQuantity(i.id, i.quantity + 1)} aria-label="Increase">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-primary">{formatINR(i.price * i.quantity)}</p>
                    {i.quantity > 1 && <p className="text-xs text-muted-foreground">{formatINR(i.price)} each</p>}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="h-fit rounded-2xl bg-card p-6 shadow-lift lg:sticky lg:top-36">
          <h2 className="font-sans text-lg font-bold text-primary">Order summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="font-medium">{formatINR(total)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Payment</dt><dd className="font-medium">Cash on Delivery</dd></div>
          </dl>
          <div className="mt-4 flex justify-between border-t pt-4">
            <span className="font-semibold">Total</span>
            <span className="text-2xl font-extrabold text-primary">{formatINR(total)}</span>
          </div>
          <Button asChild variant="brand" size="lg" className="mt-6 w-full">
            <Link to="/checkout"><Banknote /> Checkout · Cash on Delivery</Link>
          </Button>
          {waLink && (
            <Button asChild variant="whatsapp" size="lg" className="mt-3 w-full">
              <a href={waLink} target="_blank" rel="noreferrer"><MessageCircle /> Order on WhatsApp</a>
            </Button>
          )}
          <p className="mt-4 text-center text-xs text-muted-foreground">
            No online payment needed. Pay in cash when your books arrive.
          </p>
          <VideoCallButton className="mt-5" />

        </aside>
      </div>
    </div>
  );
}
