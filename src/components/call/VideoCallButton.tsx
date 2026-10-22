import { Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ShopStatus } from "@/lib/shop-presence";
import { useVideoCall, type CallBook } from "./VideoCallProvider";

export function ShopStatusPill({ status, className }: { status: ShopStatus; className?: string }) {
  const label = status === "online" ? "Online" : status === "offline" ? "Offline" : "Checking…";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        status === "online" ? "bg-success-soft text-success" : "bg-secondary text-muted-foreground",
        className,
      )}
    >
      <span className="relative flex h-2 w-2">
        {status === "online" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", status === "online" ? "bg-success" : "bg-muted-foreground/60")} />
      </span>
      Shopkeeper {label}
    </span>
  );
}

export function VideoCallButton({ book, className }: { book?: CallBook; className?: string }) {
  const { shopStatus, openVideoCall } = useVideoCall();
  return (
    <div className={cn("rounded-2xl border border-brand/30 bg-brand-soft p-4", className)}>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary">
          <Video className="h-5 w-5 text-primary-foreground" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-primary">Live Video Inspection</p>
            <ShopStatusPill status={shopStatus} />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {shopStatus === "offline"
              ? "Schedule a call or ask on WhatsApp — we'll show you the book live."
              : "See the pages and print quality on a live video call before you buy."}
          </p>
        </div>
      </div>
      <Button variant="brand" size="lg" className="mt-3 w-full" onClick={() => openVideoCall(book)}>
        <Video /> Talk to Shopkeeper (Video Call)
      </Button>
    </div>
  );
}
