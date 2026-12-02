import type { Config } from 'tailwindcss';

/**
 * Tema mangá: papel com retícula e traço grosso; no modo escuro (html.dark) as cores se invertem.
 * `ink` = cor do traço/texto; `table` = papel (fundo); `panel`/`panel2` = superfícies.
 */
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        // celular deitado: pouca altura, muita largura
        short: { raw: '(orientation: landscape) and (max-height: 540px)' },
      },
      keyframes: {
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        wiggle: { '0%,100%': { transform: 'rotate(-3deg)' }, '50%': { transform: 'rotate(3deg)' } },
      },
      animation: { floaty: 'floaty 3.2s ease-in-out infinite', wiggle: 'wiggle 2.6s ease-in-out infinite' },
      colors: {
        // apontam para as variáveis do tema (claro/escuro) em globals.css
        table: 'rgb(var(--paper-rgb) / <alpha-value>)',
        ink: 'rgb(var(--line-rgb) / <alpha-value>)',
        panel: 'rgb(var(--sheet-rgb) / <alpha-value>)',
        panel2: 'rgb(var(--sheet2-rgb) / <alpha-value>)',
        slot: '#D9D9DE', // caixinha "?" dos atributos
        marker: 'rgb(var(--accent-rgb) / <alpha-value>)', // cor de destaque (tema do admin; padrão amarelo #ffd60a)
        danger: '#E2231A',
        rarity: { comum: '#9AA1B2', incomum: '#2FD17F', raro: '#3D8BFF', epico: '#B266FF', lendario: '#FFB020', mitico: '#FF3D5A' },
      },
      fontFamily: {
        display: ['Bangers', 'Impact', 'ui-sans-serif', 'sans-serif'],
        body: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        logo: ['"Dela Gothic One"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        panel: '0 10px 30px rgba(0,0,0,.55)',
        'panel-sm': '0 4px 14px rgba(0,0,0,.5)',
        'panel-lg': '0 18px 50px rgba(0,0,0,.65)',
      },
    },
  },
  plugins: [],
} satisfies Config;
