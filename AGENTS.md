<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules

- Public catalogue reads go through `src/lib/store.functions.ts` server functions with the publishable-key client (`store.server.ts`) so pages SSR with data; RLS allows anon SELECT on books/categories/store_settings.
- Orders are placed only through the `place_order` SECURITY DEFINER SQL function: it takes prices from the database and decrements stock atomically, so the browser can never set totals.
- Admin writes (books, orders, settings, image uploads) use the browser client under RLS gated by `has_role(auth.uid(), 'admin')`; roles live only in `user_roles`.
- The first account ever created is auto-granted admin by a trigger on `auth.users`; later admins must be added to `user_roles` manually.
- Book images live in the private `book-images` bucket (workspace blocks public buckets); uploads store a 10-year signed URL in `books.image_url`. Seed covers are static files in `public/images/books/`.
- Cart is client-only (localStorage, `src/lib/cart.tsx`); WhatsApp messages are built by pure helpers in `src/lib/whatsapp.ts` (tested).
- The store header/footer render in `__root.tsx` and are hidden on `/admin` and `/auth`.
- Auth callback aliases render a shared sign-in screen through TanStack file routes; hosted route handling makes framework-specific redirect files unnecessary.
