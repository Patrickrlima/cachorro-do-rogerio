import type { BusinessHour, SpecialHour, StoreSettings } from '@/types/db';

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

interface LocalNow {
  date: string; // AAAA-MM-DD
  minutes: number; // minutos desde 00:00
  weekday: number; // 0 = domingo
}

/** Data/hora local da loja (fuso configurado), independente do fuso do celular do cliente. */
export function localNow(timezone: string, at: Date = new Date()): LocalNow {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23'
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
    weekday: wd
  };
}

const toMin = (t: string | null) => {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const prevDate = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Mesma regra da função store_is_open() do banco. */
export function isStoreOpen(
  settings: Pick<StoreSettings, 'manual_status' | 'timezone'>,
  hours: BusinessHour[],
  special: SpecialHour[],
  at: Date = new Date()
): boolean {
  if (settings.manual_status === 'open') return true;
  if (settings.manual_status === 'closed') return false;
  const now = localNow(settings.timezone, at);

  const sp = special.find((s) => s.date === now.date);
  if (sp) {
    if (sp.is_closed) return false;
    const o = toMin(sp.opens_at);
    const c = toMin(sp.closes_at);
    if (c > o) return now.minutes >= o && now.minutes < c;
    if (now.minutes >= o) return true;
  } else {
    const today = hours.filter((h) => h.weekday === now.weekday);
    for (const h of today) {
      const o = toMin(h.opens_at);
      const c = toMin(h.closes_at);
      if (c > o ? now.minutes >= o && now.minutes < c : now.minutes >= o) return true;
    }
  }

  const prevSp = special.find((s) => s.date === prevDate(now.date));
  if (prevSp) {
    return !prevSp.is_closed && toMin(prevSp.closes_at) <= toMin(prevSp.opens_at) && now.minutes < toMin(prevSp.closes_at);
  }
  const yesterday = (now.weekday + 6) % 7;
  return hours.some(
    (h) => h.weekday === yesterday && toMin(h.closes_at) <= toMin(h.opens_at) && now.minutes < toMin(h.closes_at)
  );
}

const hhmm = (t: string | null) => {
  if (!t) return '';
  const [h, m] = t.split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
};

/** Texto do horário de hoje: "18h às 23h", "Fechado hoje" ou null se não há horários. */
export function todayHoursLabel(
  settings: Pick<StoreSettings, 'timezone'>,
  hours: BusinessHour[],
  special: SpecialHour[],
  at: Date = new Date()
): string | null {
  const now = localNow(settings.timezone, at);
  const sp = special.find((s) => s.date === now.date);
  if (sp) return sp.is_closed ? `Fechado hoje${sp.note ? ` (${sp.note})` : ''}` : `${hhmm(sp.opens_at)} às ${hhmm(sp.closes_at)}`;
  const today = hours.filter((h) => h.weekday === now.weekday).sort((a, b) => a.opens_at.localeCompare(b.opens_at));
  if (!hours.length) return null;
  if (!today.length) return 'Fechado hoje';
  return today.map((h) => `${hhmm(h.opens_at)} às ${hhmm(h.closes_at)}`).join(' e ');
}

export const formatHour = hhmm;
