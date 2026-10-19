import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2, MessageCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { storeBasicsQuery } from "@/lib/store.functions";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Cash on Delivery | Education Book Mart" },
      { name: "description", content: "Enter your delivery details and place a Cash on Delivery order." },
      { property: "og:title", content: "Checkout — Education Book Mart" },
      { property: "og:description", content: "Place your Cash on Delivery order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CheckoutPage,
});

type Placed = { order_number: number; total: number; name: string };

function CheckoutPage() {
  const { items, total, clear } = useCart();
  const { data: basics } = useQuery(storeBasicsQuery());
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState<Placed | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "");
    setSubmitting(true);
    const { data, error } = await supabase.rpc("place_order", {
      _name: name,
      _phone: String(f.get("phone") ?? ""),
      _address: String(f.get("address") ?? ""),
      _city: String(f.get("city") ?? ""),
      _pincode: String(f.get("pincode") ?? ""),
      _notes: String(f.get("notes") ?? ""),
      _items: items.map((i) => ({ book_id: i.id, quantity: i.quantity })),
    });
    setSubmitting(false);
    if (error) {
      toast.error("Could not place order", { description: error.message });
      return;
    }
    const result = data as { order_number: number; total: number };
    setPlaced({ order_number: result.order_number, total: Number(result.total), name });
    clear();
  }

  if (placed) {
    const wa = basics?.settings.whatsapp_number;
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <CheckCircle2 className="mx-auto h-16 w-16 text-success" />
        <h1 className="mt-5 text-3xl font-bold text-primary">Thank you, {placed.name.split(" ")[0]}!</h1>
        <p className="mt-2 text-muted-foreground">
          Your order <span className="font-bold text-foreground">#{placed.order_number}</span> has been placed.
          Please keep <span className="font-bold text-foreground">{formatINR(placed.total)}</span> ready in cash at delivery.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">We'll call you to confirm your delivery.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          {wa && (
            <Button asChild variant="whatsapp" size="lg">
              <a href={buildWhatsAppLink(wa, `Hello! I just placed order #${placed.order_number} on your website.`)} target="_blank" rel="noreferrer">
                <MessageCircle /> Message us
              </a>
            </Button>
          )}
          <Button asChild variant="brand" size="lg"><Link to="/books">Continue shopping</Link></Button>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-3xl font-bold text-primary">Your cart is empty</h1>
        <Button asChild variant="brand" size="lg" className="mt-6"><Link to="/books">Browse books</Link></Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-4xl font-bold text-primary">Checkout</h1>
      <p className="mt-1 text-muted-foreground">Cash on Delivery — pay when your books arrive.</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <form onSubmit={submit} className="space-y-5 rounded-2xl bg-card p-6 shadow-card sm:p-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" name="name" required minLength={2} maxLength={100} autoComplete="name" />
            <Field label="Mobile number" name="phone" required type="tel" pattern="[0-9+ ]{10,15}" placeholder="10-digit mobile" autoComplete="tel" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="address">Delivery address</Label>
            <Textarea id="address" name="address" required minLength={5} maxLength={500} rows={3} placeholder="House no., street, area, landmark" autoComplete="street-address" />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="City" name="city" maxLength={100} autoComplete="address-level2" />
            <Field label="PIN code" name="pincode" maxLength={10} inputMode="numeric" autoComplete="postal-code" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea id="notes" name="notes" maxLength={500} rows={2} placeholder="Any instructions for delivery" />
          </div>
          <div className="flex items-center gap-3 rounded-xl border-2 border-brand bg-brand-soft p-4">
            <span className="h-4 w-4 rounded-full border-4 border-brand bg-card" />
            <div>
              <p className="font-semibold text-primary">Cash on Delivery</p>
              <p className="text-xs text-muted-foreground">Pay in cash to our delivery person</p>
            </div>
          </div>
          <Button type="submit" variant="brand" size="lg" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="animate-spin" />}
            Place order · {formatINR(total)}
          </Button>
        </form>

        <aside className="h-fit rounded-2xl bg-card p-6 shadow-card">
          <h2 className="font-sans text-lg font-bold text-primary">Your books</h2>
          <ul className="mt-4 divide-y text-sm">
            {items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 py-3">
                <span>{i.title} <span className="text-muted-foreground">× {i.quantity}</span></span>
                <span className="shrink-0 font-medium">{formatINR(i.price * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex justify-between border-t pt-4">
            <span className="font-semibold">Total</span>
            <span className="text-xl font-extrabold text-primary">{formatINR(total)}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Field({ label, name, ...props }: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} className="h-11" {...props} />
    </div>
  );
}
