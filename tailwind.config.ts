import type { Config } from 'tailwindcss';

// As cores vêm de CSS Variables, alteradas pelo painel em /admin/aparencia.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: 'rgb(var(--c-primary) / <alpha-value>)',
        accent: 'rgb(var(--c-secondary) / <alpha-value>)',
        btn: 'rgb(var(--c-button) / <alpha-value>)',
        surface: 'rgb(var(--c-bg) / <alpha-value>)',
        ink: '#121212',
        ok: '#18794E'
      },
      fontFamily: {
        display: ['"Lilita One"', 'system-ui', 'sans-serif'],
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif']
      },
      boxShadow: { card: '0 2px 10px rgba(18,18,18,0.08)' }
    }
  },
  plugins: []
} satisfies Config;
