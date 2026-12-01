import type { Metadata, Viewport } from 'next';
import { Boot } from '@/components/Boot';
import { ThemeGate } from '@/components/ThemeGate';
import './globals.css';

export const metadata: Metadata = {
  title: 'Anime Clash — aloque personagens de anime e rankeie com seus amigos',
  description: 'Receba personagens de anime ao acaso e decida em qual dos cinco atributos cada um entra. Os números só aparecem no fim.',
};
export const viewport: Viewport = { themeColor: '#09090B', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Boot />
        <ThemeGate>{children}</ThemeGate>
      </body>
    </html>
  );
}
