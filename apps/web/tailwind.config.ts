import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        table: '#E6E3F7', // mesa de papel lavanda
        ink: '#1B1747', // tinta índigo (texto e contornos)
        panel: '#F7F5FF',
        marker: '#FFD84D', // marca-texto: única cor de ação primária
        danger: '#D9344A',
        rarity: { comum: '#8B93A7', incomum: '#2FB574', raro: '#2F80ED', epico: '#9B51E0', lendario: '#F2A33A', mitico: '#E5384F' },
      },
      fontFamily: {
        display: ['"Dela Gothic One"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['"Zen Kaku Gothic New"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: { panel: '4px 4px 0 0 #1B1747', 'panel-sm': '2px 2px 0 0 #1B1747', 'panel-lg': '7px 7px 0 0 #1B1747' },
    },
  },
  plugins: [],
} satisfies Config;
