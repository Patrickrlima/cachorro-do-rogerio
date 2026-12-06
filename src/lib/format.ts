export const onlyDigits = (s: string) => s.replace(/\D/g, '');

/** Máscara de telefone brasileiro enquanto digita. */
export function maskPhone(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export const isValidPhone = (value: string) => /^\d{10,11}$/.test(onlyDigits(value));

/** "51999610658" → "5551999610658" (formato do WhatsApp) */
export function toWhatsAppNumber(value: string | null | undefined): string {
  const d = onlyDigits(value ?? '');
  if (!d) return '';
  return d.startsWith('55') && d.length >= 12 ? d : `55${d}`;
}

export const orderNumber = (n: number) => `#${String(n).padStart(4, '0')}`;

const dt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const tm = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const formatDateTime = (iso: string) => dt.format(new Date(iso));
export const formatTime = (iso: string) => tm.format(new Date(iso));

/** Remove caracteres de controle e tags simples de textos digitados. */
export const sanitizeText = (s: string, max = 300) =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F<>]/g, '').trim().slice(0, max);

export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
}

export function timeAgo(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return formatDateTime(iso);
}
