import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CallTestLab } from "@/components/call/CallTestLab";

type Search = { mode?: "video" | "voice" };

export const Route = createFileRoute("/call-test")({
  validateSearch: (s: Record<string, unknown>): Search => (s["mode"] === "voice" ? { mode: "voice" } : {}),
  head: () => ({
    meta: [
      { title: "Test a Video or Voice Call — Education Book Mart" },
      { name: "description", content: "Check your camera, microphone and speaker with a test video or voice call before talking to the shopkeeper." },
      { property: "og:title", content: "Test a Video or Voice Call — Education Book Mart" },
      { property: "og:description", content: "Try a test video or voice call on one screen before calling Education Book Mart." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CallTestPage,
});

function CallTestPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  return <CallTestLab mode={mode ?? "video"} onClose={() => navigate({ to: "/" })} />;
}
