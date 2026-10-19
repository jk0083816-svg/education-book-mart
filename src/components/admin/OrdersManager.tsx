import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { formatINR } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/whatsapp";

type OrderRow = Tables<"orders">;
type Line = { title: string; price: number; quantity: number };

export const ORDER_STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"] as const;

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-brand-soft text-brand",
  confirmed: "bg-primary-soft text-primary",
  shipped: "bg-primary-soft text-primary",
  delivered: "bg-success-soft text-success",
  cancelled: "bg-destructive/10 text-destructive",
};

export function OrdersManager({ orders }: { orders: OrderRow[] }) {
  const qc = useQueryClient();

  async function setStatus(id: string, status: string) {
    const { error } = await supabase.from("orders").update({ status }).eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success(`Order marked ${status}`);
      qc.invalidateQueries({ queryKey: ["admin"] });
    }
  }

  if (orders.length === 0) {
    return <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">No orders yet. Cash on Delivery orders from the website will appear here.</p>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {orders.map((o) => {
        const lines = (o.items as unknown as Line[]) ?? [];
        const phoneDigits = o.phone.replace(/\D/g, "");
        const waNumber = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
        return (
          <div key={o.id} className="rounded-2xl border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-xl font-bold text-primary">#{o.order_number}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(o.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · Cash on Delivery
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${STATUS_STYLE[o.status] ?? "bg-secondary"}`}>{o.status}</span>
            </div>
            <div className="mt-4 rounded-xl bg-secondary p-3 text-sm">
              <p className="font-semibold">{o.customer_name}</p>
              <p className="text-muted-foreground">{o.address}{o.city ? `, ${o.city}` : ""}{o.pincode ? ` – ${o.pincode}` : ""}</p>
              {o.notes && <p className="mt-1 italic text-muted-foreground">“{o.notes}”</p>}
              <div className="mt-2 flex flex-wrap gap-3">
                <a href={`tel:${o.phone}`} className="inline-flex items-center gap-1 font-medium text-primary hover:text-brand"><Phone className="h-3.5 w-3.5" />{o.phone}</a>
                <a href={buildWhatsAppLink(waNumber, `Hello ${o.customer_name}, this is Education Book Mart about your order #${o.order_number}.`)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-whatsapp">
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                </a>
              </div>
            </div>
            <ul className="mt-3 divide-y text-sm">
              {lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-3 py-2">
                  <span>{l.title} <span className="text-muted-foreground">× {l.quantity}</span></span>
                  <span className="shrink-0">{formatINR(Number(l.price) * l.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t pt-3">
              <select
                value={o.status}
                onChange={(e) => setStatus(o.id, e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm capitalize"
                aria-label="Order status"
              >
                {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <span className="text-lg font-extrabold text-primary">{formatINR(Number(o.total))}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
