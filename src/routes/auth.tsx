import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth/AuthPage";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Admin Sign In — Education Book Mart" },
      { name: "description", content: "Sign in to manage books, prices, stock and orders." },
      { property: "og:title", content: "Admin Sign In — Education Book Mart" },
      { property: "og:description", content: "Store admin sign in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});
