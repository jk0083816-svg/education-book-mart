import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type BookRow = Tables<"books">;
type CategoryRow = Tables<"categories">;

const TEN_YEARS = 60 * 60 * 24 * 365 * 10;

export async function uploadBookImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > 5 * 1024 * 1024) throw new Error("Image must be under 5 MB");
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("book-images").upload(path, file, { contentType: file.type });
  if (error) throw error;
  const { data, error: signError } = await supabase.storage.from("book-images").createSignedUrl(path, TEN_YEARS);
  if (signError || !data) throw signError ?? new Error("Could not create image link");
  return data.signedUrl;
}

export function BookFormDialog({
  open,
  onOpenChange,
  book,
  categories,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  book: BookRow | null;
  categories: CategoryRow[];
  onSaved: () => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [featured, setFeatured] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setImageUrl(book?.image_url ?? null);
      setFeatured(book?.featured ?? false);
    }
  }, [open, book]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      setImageUrl(await uploadBookImage(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
    setUploading(false);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const mrpRaw = String(f.get("mrp") ?? "").trim();
    const payload = {
      title: String(f.get("title")).trim(),
      author: String(f.get("author") ?? "").trim(),
      category_slug: String(f.get("category_slug")),
      description: String(f.get("description") ?? "").trim(),
      price: Number(f.get("price")),
      mrp: mrpRaw ? Number(mrpRaw) : null,
      stock: Math.max(0, Math.floor(Number(f.get("stock")))),
      image_url: imageUrl,
      featured,
    };
    setSaving(true);
    const { error } = book
      ? await supabase.from("books").update(payload).eq("id", book.id)
      : await supabase.from("books").insert(payload);
    setSaving(false);
    if (error) {
      toast.error("Could not save book", { description: error.message });
      return;
    }
    toast.success(book ? "Book updated" : "Book added");
    onSaved();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-primary">{book ? "Edit book" : "Add a new book"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-6 sm:grid-cols-[160px_1fr]">
          <div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-secondary text-muted-foreground transition hover:border-brand hover:text-brand"
            >
              {imageUrl ? (
                <img src={imageUrl} alt="Book cover" className="h-full w-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-2 p-3 text-center text-xs font-medium">
                  <ImagePlus className="h-7 w-7" /> Upload cover
                </span>
              )}
              {uploading && (
                <span className="absolute inset-0 flex items-center justify-center bg-card/80">
                  <Loader2 className="h-6 w-6 animate-spin text-brand" />
                </span>
              )}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            {imageUrl && (
              <button type="button" className="mt-2 w-full text-xs text-muted-foreground hover:text-destructive" onClick={() => setImageUrl(null)}>
                Remove image
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" required maxLength={200} defaultValue={book?.title} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="author">Author</Label>
                <Input id="author" name="author" maxLength={150} defaultValue={book?.author} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="category_slug">Category</Label>
                <select
                  id="category_slug"
                  name="category_slug"
                  required
                  defaultValue={book?.category_slug ?? categories[0]?.slug}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="price">Price (₹)</Label>
                <Input id="price" name="price" type="number" min={0} step="0.01" required defaultValue={book?.price ?? ""} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mrp">MRP (₹)</Label>
                <Input id="mrp" name="mrp" type="number" min={0} step="0.01" defaultValue={book?.mrp ?? ""} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="stock">Stock</Label>
                <Input id="stock" name="stock" type="number" min={0} step={1} required defaultValue={book?.stock ?? 10} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={book?.description} />
            </div>
            <label className="flex items-center justify-between rounded-lg border p-3">
              <span>
                <span className="block text-sm font-medium">Featured on homepage</span>
                <span className="block text-xs text-muted-foreground">Show in the bestsellers section</span>
              </span>
              <Switch checked={featured} onCheckedChange={setFeatured} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" variant="brand" disabled={saving || uploading}>
                {saving && <Loader2 className="animate-spin" />}
                {book ? "Save changes" : "Add book"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
