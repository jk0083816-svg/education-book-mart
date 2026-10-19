import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Minus, Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { formatINR } from "@/lib/format";
import { BookFormDialog } from "./BookFormDialog";

type BookRow = Tables<"books">;
type CategoryRow = Tables<"categories">;

export function BooksManager({ books, categories }: { books: BookRow[]; categories: CategoryRow[] }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<BookRow | null>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const catName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    return s ? books.filter((b) => `${b.title} ${b.author}`.toLowerCase().includes(s)) : books;
  }, [books, q]);

  const refresh = () => qc.invalidateQueries();

  async function patch(id: string, values: Partial<BookRow>, msg?: string) {
    const { error } = await supabase.from("books").update(values).eq("id", id);
    if (error) toast.error(error.message);
    else {
      if (msg) toast.success(msg);
      refresh();
    }
  }

  async function del(b: BookRow) {
    if (!window.confirm(`Delete "${b.title}"? This cannot be undone.`)) return;
    const { error } = await supabase.from("books").delete().eq("id", b.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Book deleted");
      refresh();
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your books" className="h-10 pl-9" />
        </div>
        <Button variant="brand" onClick={() => { setEditing(null); setOpen(true); }}>
          <Plus /> Add book
        </Button>
      </div>

      <div className="mt-5 space-y-3">
        {filtered.map((b) => (
          <div key={b.id} className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-4">
              {b.image_url ? (
                <img src={b.image_url} alt="" className="h-20 w-15 shrink-0 rounded-md object-cover shadow-card" />
              ) : (
                <div className="h-20 w-15 shrink-0 rounded-md bg-gradient-navy" />
              )}
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <span className="truncate">{b.title}</span>
                  {b.featured && <Star className="h-4 w-4 shrink-0 fill-brand text-brand" />}
                </p>
                <p className="truncate text-sm text-muted-foreground">{b.author} · {catName(b.category_slug)}</p>
                {b.stock <= 0 ? (
                  <span className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">Out of stock</span>
                ) : b.stock <= 5 ? (
                  <span className="mt-1 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand">Low stock</span>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-4">
              <label className="space-y-1">
                <span className="block text-xs font-medium text-muted-foreground">Price (₹)</span>
                <Input
                  key={`p-${b.id}-${b.price}`}
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={b.price}
                  className="h-10 w-28"
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (e.target.value !== "" && v >= 0 && v !== Number(b.price)) patch(b.id, { price: v }, `Price updated to ${formatINR(v)}`);
                  }}
                />
              </label>
              <div className="space-y-1">
                <span className="block text-xs font-medium text-muted-foreground">Stock</span>
                <div className="flex h-10 items-center rounded-md border">
                  <button className="flex h-full w-9 items-center justify-center hover:text-brand disabled:opacity-40" disabled={b.stock <= 0} onClick={() => patch(b.id, { stock: b.stock - 1 })} aria-label="Decrease stock">
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    key={`s-${b.id}-${b.stock}`}
                    type="number"
                    min={0}
                    defaultValue={b.stock}
                    className="h-full w-14 bg-transparent text-center text-sm font-semibold outline-none"
                    onBlur={(e) => {
                      const v = Math.floor(Number(e.target.value));
                      if (e.target.value !== "" && v >= 0 && v !== b.stock) patch(b.id, { stock: v }, "Stock updated");
                    }}
                  />
                  <button className="flex h-full w-9 items-center justify-center hover:text-brand" onClick={() => patch(b.id, { stock: b.stock + 1 })} aria-label="Increase stock">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex gap-1">
                <Button variant="outline" size="icon" onClick={() => { setEditing(b); setOpen(true); }} aria-label="Edit book">
                  <Pencil />
                </Button>
                <Button variant="outline" size="icon" onClick={() => del(b)} aria-label="Delete book" className="hover:text-destructive">
                  <Trash2 />
                </Button>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">No books yet. Add your first book.</p>
        )}
      </div>

      <BookFormDialog open={open} onOpenChange={setOpen} book={editing} categories={categories} onSaved={refresh} />
    </div>
  );
}
