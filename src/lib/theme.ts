import type { StoreSettings } from '@/types/db';

const hexToRgb = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

/** Aplica as cores escolhidas no painel como CSS Variables. */
export function applyTheme(s: Pick<StoreSettings, 'color_primary' | 'color_secondary' | 'color_button' | 'color_background'>) {
  const root = document.documentElement;
  const set = (name: string, hex: string) => {
    const rgb = hexToRgb(hex);
    if (rgb) root.style.setProperty(name, rgb);
  };
  set('--c-primary', s.color_primary);
  set('--c-secondary', s.color_secondary);
  set('--c-button', s.color_button);
  set('--c-bg', s.color_background);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.color_primary);
}

/** Texto preto ou branco conforme o fundo (contraste). */
export function readableOn(hex: string): '#121212' | '#FFFFFF' {
  const rgb = hexToRgb(hex)?.split(' ').map(Number) ?? [0, 0, 0];
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.4 ? '#121212' : '#FFFFFF';
}
