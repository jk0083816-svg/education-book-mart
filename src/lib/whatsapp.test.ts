import { describe, expect, it } from "vitest";
import { buildWhatsAppLink, buildWhatsAppOrderMessage, cartTotal, cleanWhatsAppNumber } from "./whatsapp";

describe("WhatsApp ordering", () => {
  const lines = [
    { title: "Mathematics for Class 10", price: 425, quantity: 2 },
    { title: "River of Dawn", price: 349, quantity: 1 },
  ];

  it("totals the cart from price × quantity", () => {
    expect(cartTotal(lines)).toBe(1199);
  });

  it("states Cash on Delivery in the order message", () => {
    expect(buildWhatsAppOrderMessage(lines)).toContain("Payment: Cash on Delivery");
  });

  it("strips + and spaces from the shop number for wa.me", () => {
    expect(cleanWhatsAppNumber("+91 98765 43210")).toBe("919876543210");
    expect(buildWhatsAppLink("+91 98765 43210", "hi")).toBe("https://wa.me/919876543210?text=hi");
  });
});
