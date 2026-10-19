import { Link } from "@tanstack/react-router";
import { ShoppingCart, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
import { discountPercent, formatINR } from "@/lib/format";
import type { Book } from "@/lib/store.functions";

export function BookCover({ book, className = "" }: { book: Pick<Book, "title" | "image_url">; className?: string }) {
  if (!book.image_url) {
    return (
      <div className={`book-cover flex items-center justify-center bg-gradient-navy p-4 text-center ${className}`}>
        <span className="font-display text-lg text-primary-foreground">{book.title}</span>
      </div>
    );
  }
  return (
    <img
      src={book.image_url}
      alt={`Cover of ${book.title}`}
      loading="lazy"
      width={768}
      height={1024}
      className={`book-cover w-full ${className}`}
    />
  );
}

export function BookCard({ book }: { book: Book }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const off = discountPercent(book.price, book.mrp);
  const outOfStock = book.stock <= 0;

  function handleAdd() {
    add({
      id: book.id,
      title: book.title,
      author: book.author,
      price: book.price,
      image_url: book.image_url,
      stock: book.stock,
    });
    setAdded(true);
    toast.success("Added to cart", { description: book.title });
    setTimeout(() => setAdded(false), 1400);
  }

  return (
    <div className="group flex flex-col rounded-2xl bg-card p-3 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift sm:p-4">
      <Link to="/books/$bookId" params={{ bookId: book.id }} className="relative block">
        <BookCover book={book} className="transition duration-300 group-hover:scale-[1.02]" />
        {off > 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-brand-foreground">
            {off}% OFF
          </span>
        )}
        {outOfStock && (
          <span className="absolute inset-x-2 bottom-2 rounded-md bg-navy-deep/85 py-1 text-center text-xs font-semibold text-primary-foreground">
            Out of stock
          </span>
        )}
      </Link>
      <div className="mt-3 flex flex-1 flex-col">
        <Link
          to="/books/$bookId"
          params={{ bookId: book.id }}
          className="line-clamp-2 text-sm font-semibold leading-snug text-foreground hover:text-brand sm:text-base"
        >
          {book.title}
        </Link>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground sm:text-sm">{book.author}</p>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-lg font-bold text-primary">{formatINR(book.price)}</span>
          {off > 0 && book.mrp && (
            <span className="text-xs text-muted-foreground line-through">{formatINR(book.mrp)}</span>
          )}
        </div>
        <Button
          variant={outOfStock ? "secondary" : "brand"}
          size="sm"
          className="mt-3 h-9 w-full"
          disabled={outOfStock}
          onClick={handleAdd}
        >
          {added ? <Check /> : <ShoppingCart />}
          {outOfStock ? "Unavailable" : added ? "Added" : "Add to cart"}
        </Button>
      </div>
    </div>
  );
}
