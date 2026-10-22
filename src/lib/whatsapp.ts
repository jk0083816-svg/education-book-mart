import { formatINR } from "./format";

export type WhatsAppLine = { title: string; price: number; quantity: number };

export function cartTotal(lines: WhatsAppLine[]): number {
  return lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
}

/** Digits only, as wa.me expects (country code included, no "+"). */
export function cleanWhatsAppNumber(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function buildWhatsAppOrderMessage(lines: WhatsAppLine[]): string {
  const rows = lines.map(
    (l, i) => `${i + 1}. ${l.title} × ${l.quantity} = ${formatINR(l.price * l.quantity)}`,
  );
  return [
    "Hello Education Book Mart! I would like to order:",
    "",
    ...rows,
    "",
    `Total: ${formatINR(cartTotal(lines))}`,
    "Payment: Cash on Delivery",
    "",
    "Name:",
    "Address:",
  ].join("\n");
}

export function buildWhatsAppLink(number: string, message: string): string {
  return `https://wa.me/${cleanWhatsAppNumber(number)}?text=${encodeURIComponent(message)}`;
}

/** Message a buyer sends when the shop is offline and they want a WhatsApp video call. */
export function buildVideoCallRequestMessage(bookTitle?: string | null): string {
  const about = bookTitle ? `"${bookTitle}"` : "some books";
  return [
    "Hello Education Book Mart!",
    `I would like a WhatsApp video call to see ${about} before buying.`,
    "Please call me when you are free.",
    "",
    "Name:",
  ].join("\n");
}
