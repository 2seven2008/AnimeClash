import type { Metadata, Viewport } from 'next';
import { Boot } from '@/components/Boot';
import { ThemeGate } from '@/components/ThemeGate';
import { colorModeScript } from '@/lib/colorMode';
import './globals.css';

export const metadata: Metadata = {
  title: 'Anime Clash — aloque personagens de anime e rankeie com seus amigos',
  description: 'Receba personagens de anime ao acaso e decida em qual dos cinco atributos cada um entra. Os números só aparecem no fim.',
};
export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#121216' }, { color: '#F2EDE3' }],
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // a classe "dark" é posta pelo script antes da hidratação
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: colorModeScript }} />
      </head>
      <body>
        <Boot />
        <ThemeGate>{children}</ThemeGate>
      </body>
    </html>
  );
}
