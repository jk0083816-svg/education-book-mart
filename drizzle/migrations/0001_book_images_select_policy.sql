create policy "Admins read book images" on storage.objects for select to authenticated
  using (bucket_id = 'book-images' and public.has_role(auth.uid(), 'admin'));