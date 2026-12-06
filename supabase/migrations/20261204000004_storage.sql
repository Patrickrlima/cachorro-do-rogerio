-- =====================================================================
-- Supabase Storage: bucket público "media" para fotos do cardápio,
-- logotipo e banners. Só administradores enviam ou apagam arquivos.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/x-icon', 'image/svg+xml'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "media: leitura pública" on storage.objects
  for select using (bucket_id = 'media');
create policy "media: admin envia" on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
create policy "media: admin altera" on storage.objects
  for update to authenticated using (bucket_id = 'media' and public.is_admin());
create policy "media: admin apaga" on storage.objects
  for delete to authenticated using (bucket_id = 'media' and public.is_admin());
