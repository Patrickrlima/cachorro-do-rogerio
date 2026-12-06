import { supabase } from './supabase';

/**
 * Comprime e converte a imagem para WebP no próprio navegador antes do upload.
 * Fotos de celular de 4 MB viram ~100–200 KB.
 */
export async function compressImage(file: File, maxSize = 1200, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Envie um arquivo de imagem.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível processar a imagem.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', quality));
  if (!blob) throw new Error('Não foi possível converter a imagem.');
  return blob;
}

/** Envia para o bucket público "media" e devolve a URL pública. */
export async function uploadImage(file: File, folder: string, maxSize = 1200): Promise<string> {
  const blob = await compressImage(file, maxSize);
  const name = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
  const { error } = await supabase.storage.from('media').upload(name, blob, {
    contentType: 'image/webp',
    cacheControl: '31536000',
    upsert: false
  });
  if (error) throw error;
  return supabase.storage.from('media').getPublicUrl(name).data.publicUrl;
}
