import type { Config } from 'tailwindcss';

/**
 * Tema escuro "arena": fundo preto com wallpaper em traço, texto claro, amarelo do VS como cor de ação.
 * `ink` = cor do texto/contorno (clara); `table` = fundo; `panel`/`panel2` = superfícies.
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
        table: '#09090B',
        ink: '#F4F4F6',
        panel: '#141418',
        panel2: '#1F1F25',
        slot: '#D9D9DE', // caixinha "?" dos atributos
        marker: 'rgb(var(--accent-rgb) / <alpha-value>)', // cor de destaque (tema do admin; padrão amarelo #ffd60a)
        danger: '#FF4D5E',
        rarity: { comum: '#9AA1B2', incomum: '#2FD17F', raro: '#3D8BFF', epico: '#B266FF', lendario: '#FFB020', mitico: '#FF3D5A' },
      },
      fontFamily: {
        display: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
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
