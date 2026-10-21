import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Phone, MessageCircle, ShieldCheck, Truck, RotateCcw, Banknote } from "lucide-react";
import { storeBasicsQuery } from "@/lib/store.functions";
import { Logo } from "./SiteHeader";

export function SiteFooter() {
  const { data } = useQuery(storeBasicsQuery());
  const settings = data?.settings;

  return (
    <footer className="mt-20 bg-navy-deep text-primary-foreground">
      <div className="pattern-dots">
        <div className="border-b border-primary-foreground/10">
          <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-6 lg:grid-cols-4">
            {[
              { icon: ShieldCheck, label: "100% Genuine Books" },
              { icon: Truck, label: "Fast Delivery" },
              { icon: RotateCcw, label: "Easy Returns" },
              { icon: Banknote, label: "Cash on Delivery Available" },
            ].map((b) => (
              <li key={b.label} className="flex items-center gap-3 text-sm font-semibold">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-brand">
                  <b.icon className="h-5 w-5 text-brand-foreground" />
                </span>
                {b.label}
              </li>
            ))}
          </ul>
        </div>
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo light />
            <p className="mt-4 max-w-sm text-sm text-primary-foreground/70">
              Your trusted neighbourhood bookstore for school textbooks, exam guides, college books and
              stories for every age.
            </p>
          </div>
          <div>
            <h3 className="font-sans text-sm font-bold uppercase tracking-wider text-brand">Shop</h3>
            <ul className="mt-4 space-y-2 text-sm text-primary-foreground/80">
              <li><Link to="/books" className="hover:text-brand">All books</Link></li>
              <li><Link to="/categories" className="hover:text-brand">Categories</Link></li>
              <li><Link to="/cart" className="hover:text-brand">Your cart</Link></li>
              <li><Link to="/admin" className="hover:text-brand">Store admin</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="font-sans text-sm font-bold uppercase tracking-wider text-brand">Contact</h3>
            <ul className="mt-4 space-y-3 text-sm text-primary-foreground/80">
              {settings?.phone && (
                <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-brand" />{settings.phone}</li>
              )}
              {settings?.whatsapp_number && (
                <li className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-brand" />
                  <a href={`https://wa.me/${settings.whatsapp_number.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="hover:text-brand">
                    Chat on WhatsApp
                  </a>
                </li>
              )}
              {settings?.address && (
                <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-brand" />{settings.address}</li>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-primary-foreground/10">
          <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-primary-foreground/60">
            © {new Date().getFullYear()} Education Book Mart. Cash on Delivery & WhatsApp ordering.
          </p>
        </div>
      </div>
    </footer>
  );
}
