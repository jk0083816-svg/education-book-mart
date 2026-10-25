import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BookOpen, ClipboardList, ExternalLink, Loader2, LogOut, Settings, ShieldAlert, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BooksManager } from "@/components/admin/BooksManager";
import { CallsList, ShopCallDesk, ShopStatusToggle } from "@/components/admin/CallsManager";
import { OrdersManager } from "@/components/admin/OrdersManager";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { Logo } from "@/components/store/SiteHeader";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Store Admin — Education Book Mart" },
      { name: "description", content: "Manage books, images, prices, stock and orders." },
      { property: "og:title", content: "Store Admin — Education Book Mart" },
      { property: "og:description", content: "Admin panel for Education Book Mart." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const roleQ = useQuery({
    queryKey: ["admin", "role", user.id],
    queryFn: async () => {
      const { data } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      return Boolean(data);
    },
  });
  const isAdmin = roleQ.data === true;

  const dataQ = useQuery({
    queryKey: ["admin", "data"],
    enabled: isAdmin,
    queryFn: async () => {
      const [books, categories, orders, settings] = await Promise.all([
        supabase.from("books").select("*").order("created_at", { ascending: false }),
        supabase.from("categories").select("*").order("sort_order"),
        supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("store_settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      return {
        books: books.data ?? [],
        categories: categories.data ?? [],
        orders: orders.data ?? [],
        settings: settings.data,
      };
    },
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const header = (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Logo />
        <span className="ml-2 hidden rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground sm:inline">Admin</span>
        <div className="ml-auto flex items-center gap-2">
          {isAdmin && <ShopStatusToggle />}
          <Button asChild variant="ghost" size="sm"><Link to="/"><ExternalLink /> <span className="hidden sm:inline">View store</span></Link></Button>
          <Button variant="outline" size="sm" onClick={signOut}><LogOut /> <span className="hidden sm:inline">Sign out</span></Button>
        </div>
      </div>
    </header>
  );

  if (roleQ.isLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-brand" /></div>;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-secondary">
        {header}
        <div className="mx-auto max-w-md px-4 py-24 text-center">
          <ShieldAlert className="mx-auto h-14 w-14 text-brand" />
          <h1 className="mt-4 text-2xl font-bold text-primary">No admin access</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You're signed in as {user.email}, but this account isn't a store admin.
          </p>
        </div>
      </div>
    );
  }

  const d = dataQ.data;
  const lowStock = d?.books.filter((b) => b.stock <= 5).length ?? 0;
  const pending = d?.orders.filter((o) => o.status === "pending").length ?? 0;

  return (
    <div className="min-h-screen bg-secondary">
      {header}
      <div className="mx-auto max-w-7xl px-4 py-8">
        <h1 className="text-3xl font-bold text-primary">Store dashboard</h1>
        <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Stat icon={BookOpen} label="Books in catalogue" value={d?.books.length ?? "–"} />
          <Stat icon={AlertTriangle} label="Low or out of stock" value={d ? lowStock : "–"} tone="brand" />
          <Stat icon={ClipboardList} label="Pending orders" value={d ? pending : "–"} />
        </div>

        <ShopCallDesk />

        {!d ? (
          <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-brand" /></div>
        ) : (
          <Tabs defaultValue="books" className="mt-8">
            <TabsList className="h-11 max-w-full justify-start overflow-x-auto bg-card">
              <TabsTrigger value="books" className="h-9 px-4"><BookOpen className="mr-1.5 h-4 w-4" />Books</TabsTrigger>
              <TabsTrigger value="orders" className="h-9 px-4"><ClipboardList className="mr-1.5 h-4 w-4" />Orders{pending > 0 && <span className="ml-1.5 rounded-full bg-brand px-1.5 text-[10px] font-bold text-brand-foreground">{pending}</span>}</TabsTrigger>
              <TabsTrigger value="calls" className="h-9 px-4"><Video className="mr-1.5 h-4 w-4" />Video calls</TabsTrigger>
              <TabsTrigger value="settings" className="h-9 px-4"><Settings className="mr-1.5 h-4 w-4" />Settings</TabsTrigger>
            </TabsList>
            <TabsContent value="books" className="mt-5"><BooksManager books={d.books} categories={d.categories} /></TabsContent>
            <TabsContent value="orders" className="mt-5"><OrdersManager orders={d.orders} /></TabsContent>
            <TabsContent value="calls" className="mt-5"><CallsList /></TabsContent>
            <TabsContent value="settings" className="mt-5"><SettingsForm settings={d.settings} /></TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone }: { icon: typeof BookOpen; label: string; value: number | string; tone?: "brand" }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-card p-5 shadow-card">
      <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${tone === "brand" ? "bg-brand-soft" : "bg-primary-soft"}`}>
        <Icon className={`h-6 w-6 ${tone === "brand" ? "text-brand" : "text-primary"}`} />
      </span>
      <div>
        <p className="text-2xl font-extrabold text-primary">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
