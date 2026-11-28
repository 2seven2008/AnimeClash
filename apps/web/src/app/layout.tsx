import type { Metadata, Viewport } from 'next';
import { Boot } from '@/components/Boot';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kakuzuke — aloque personagens de anime e rankeie com seus amigos',
  description: 'Receba personagens de anime ao acaso e decida em qual dos cinco atributos cada um entra. Os números só aparecem no fim.',
};
export const viewport: Viewport = { themeColor: '#E6E3F7', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Boot />
        {children}
      </body>
    </html>
  );
}
