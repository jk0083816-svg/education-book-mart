import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export function SettingsForm({ settings }: { settings: Tables<"store_settings"> | null }) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const whatsapp = String(f.get("whatsapp_number") ?? "").replace(/\D/g, "");
    setSaving(true);
    const { error } = await supabase
      .from("store_settings")
      .update({
        whatsapp_number: whatsapp,
        phone: String(f.get("phone") ?? "").trim(),
        address: String(f.get("address") ?? "").trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Store details saved");
      qc.invalidateQueries();
    }
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-5 rounded-2xl border bg-card p-6">
      <div className="space-y-1.5">
        <Label htmlFor="whatsapp_number">WhatsApp number for orders</Label>
        <Input id="whatsapp_number" name="whatsapp_number" defaultValue={settings?.whatsapp_number} placeholder="91XXXXXXXXXX" required />
        <p className="text-xs text-muted-foreground">Include the country code without “+”, e.g. 919876543210.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="phone">Phone shown on website</Label>
        <Input id="phone" name="phone" defaultValue={settings?.phone} maxLength={30} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="address">Shop address</Label>
        <Textarea id="address" name="address" defaultValue={settings?.address} rows={3} maxLength={300} />
      </div>
      <Button type="submit" variant="brand" disabled={saving}>
        {saving && <Loader2 className="animate-spin" />} Save details
      </Button>
    </form>
  );
}
