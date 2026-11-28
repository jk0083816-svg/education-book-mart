import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth/AuthPage";

export const Route = createFileRoute("/auth/edge")({
  head: () => ({
    meta: [
      { title: "Complete Sign In — Education Book Mart" },
      { name: "description", content: "Complete your sign-in to Education Book Mart." },
      { property: "og:title", content: "Complete Sign In — Education Book Mart" },
      { property: "og:description", content: "Sign in to manage Education Book Mart." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});