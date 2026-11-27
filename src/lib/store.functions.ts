import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { publicDb } from "./store.server";

export type Book = {
  id: string;
  title: string;
  author: string;
  category_slug: string;
  description: string;
  price: number;
  mrp: number | null;
  stock: number;
  image_url: string | null;
  featured: boolean;
};

export type Category = { slug: string; name: string; description: string; sort_order: number };
export type StoreSettings = { whatsapp_number: string; phone: string; address: string };

const BOOK_COLUMNS =
  "id, title, author, category_slug, description, price, mrp, stock, image_url, featured";

function toBook(row: Book): Book {
  return { ...row, price: Number(row.price), mrp: row.mrp == null ? null : Number(row.mrp) };
}

function sanitizeSearch(q: string): string {
  return q.replace(/[%,()*\\]/g, " ").trim().slice(0, 80);
}

export async function readWithFallback<T>(reader: () => Promise<T>, fallback: T, message: string): Promise<T> {
  try {
    return await reader();
  } catch (error) {
    console.error(message, error);
    return fallback;
  }
}

export const getStoreBasics = createServerFn({ method: "GET" }).handler(async () => {
  const db = publicDb();
  let categories: Category[] = [];
  try {
    const { data, error } = await db
      .from("categories")
      .select("slug, name, description, sort_order")
      .order("sort_order");
    if (error) throw error;
    categories = (data ?? []) as Category[];
  } catch (error) {
    console.error("Could not load categories", error);
  }

  const { data: settings } = await db
    .from("store_settings")
    .select("whatsapp_number, phone, address")
    .eq("id", 1)
    .maybeSingle();
  return {
    categories,
    settings: (settings ?? { whatsapp_number: "", phone: "", address: "" }) as StoreSettings,
  };
});

export const getHomeBooks = createServerFn({ method: "GET" }).handler(async () => {
  const db = publicDb();
  return readWithFallback(async () => {
    const [featured, latest] = await Promise.all([
      db.from("books").select(BOOK_COLUMNS).eq("featured", true).order("created_at", { ascending: false }).limit(8),
      db.from("books").select(BOOK_COLUMNS).order("created_at", { ascending: false }).limit(8),
    ]);
    if (featured.error) throw featured.error;
    if (latest.error) throw latest.error;
    return {
      featured: (featured.data ?? []).map(toBook),
      latest: (latest.data ?? []).map(toBook),
    };
  }, { featured: [] as Book[], latest: [] as Book[] }, "Could not load home books");
});

const catalogInput = z.object({
  q: z.string().max(200).optional(),
  category: z.string().max(80).optional(),
});

export const getCatalog = createServerFn({ method: "GET" })
  .validator((data) => catalogInput.parse(data))
  .handler(async ({ data }) => {
    const db = publicDb();
    return readWithFallback(async () => {
      let query = db.from("books").select(BOOK_COLUMNS).order("title");
      if (data.category) query = query.eq("category_slug", data.category);
      const q = data.q ? sanitizeSearch(data.q) : "";
      if (q) query = query.or(`title.ilike.%${q}%,author.ilike.%${q}%,description.ilike.%${q}%`);
      const { data: rows, error } = await query.limit(200);
      if (error) throw error;
      return (rows ?? []).map(toBook);
    }, [] as Book[], "Could not load books");
  });

export const getBook = createServerFn({ method: "GET" })
  .validator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const db = publicDb();
    return readWithFallback(async () => {
      const { data: row, error } = await db.from("books").select(BOOK_COLUMNS).eq("id", data.id).maybeSingle();
      if (error) throw error;
      if (!row) return { book: null, related: [] as Book[] };
      const book = toBook(row);
      const related = await readWithFallback(async () => {
        const { data: rows, error: relatedError } = await db
          .from("books")
          .select(BOOK_COLUMNS)
          .eq("category_slug", book.category_slug)
          .neq("id", book.id)
          .limit(4);
        if (relatedError) throw relatedError;
        return (rows ?? []).map(toBook);
      }, [] as Book[], "Could not load related books");
      return { book, related };
    }, { book: null, related: [] as Book[] }, "Could not load book");
  });

export const storeBasicsQuery = () =>
  queryOptions({ queryKey: ["store-basics"], queryFn: () => getStoreBasics(), staleTime: 60_000 });

export const homeBooksQuery = () =>
  queryOptions({ queryKey: ["home-books"], queryFn: () => getHomeBooks() });

export const catalogQuery = (q?: string, category?: string) =>
  queryOptions({
    queryKey: ["catalog", q ?? "", category ?? ""],
    queryFn: () => getCatalog({ data: { q, category } }),
  });

export const bookQuery = (id: string) =>
  queryOptions({ queryKey: ["book", id], queryFn: () => getBook({ data: { id } }) });
