import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isShopOnline, SHOP_PRESENCE_CHANNEL } from "./video-call-rules";

export type ShopStatus = "checking" | "online" | "offline";

/** Buyers listen (without announcing themselves) to see whether the shopkeeper is online. */
export function useShopPresence(enabled: boolean): ShopStatus {
  const [status, setStatus] = useState<ShopStatus>("checking");

  useEffect(() => {
    if (!enabled) return;
    const channel = supabase.channel(SHOP_PRESENCE_CHANNEL);
    const sync = () => setStatus(isShopOnline(channel.presenceState()) ? "online" : "offline");
    let fallback: ReturnType<typeof setTimeout> | null = null;
    channel
      .on("presence", { event: "sync" }, sync)
      .on("presence", { event: "join" }, sync)
      .on("presence", { event: "leave" }, sync)
      .subscribe((s) => {
        if (s === "SUBSCRIBED") fallback = setTimeout(sync, 2000);
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") setStatus("offline");
      });
    return () => {
      if (fallback) clearTimeout(fallback);
      void supabase.removeChannel(channel);
    };
  }, [enabled]);

  return status;
}

/** The shopkeeper's admin panel announces "online" while `active` is true. */
export function useAnnounceShopOnline(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const channel = supabase.channel(SHOP_PRESENCE_CHANNEL, { config: { presence: { key: "shop" } } });
    channel.subscribe(async (s) => {
      if (s === "SUBSCRIBED") await channel.track({ role: "shop", since: new Date().toISOString() });
    });
    return () => {
      void channel.untrack();
      void supabase.removeChannel(channel);
    };
  }, [active]);
}
