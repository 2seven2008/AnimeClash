import { Rarity } from '@anime-rank/shared';

/**
 * Catálogo inicial: PROPOSTA de valores segundo docs/BALANCEAMENTO.md, para revisão.
 * Ordem dos números: [Força, Velocidade, Resistência, Inteligência, Habilidade].
 * A raridade segue o patamar de poder na escala multi-obra (não a popularidade).
 * Sem imagens: cadastre apenas arte licenciada via painel de admin (imageUrl + imageLicense).
 */
export type Stats = [number, number, number, number, number];
export interface CatalogEntry { name: string; rarity: Rarity; stats: Stats }

export const CATALOG: Record<string, CatalogEntry[]> = {
  'Dragon Ball': [
    { name: 'Goku', rarity: 'mitico', stats: [97, 96, 92, 55, 92] },
    { name: 'Vegeta', rarity: 'lendario', stats: [95, 94, 90, 70, 88] },
    { name: 'Gohan', rarity: 'lendario', stats: [90, 88, 85, 82, 84] },
    { name: 'Freeza', rarity: 'lendario', stats: [93, 93, 90, 78, 86] },
    { name: 'Piccolo', rarity: 'epico', stats: [78, 80, 82, 84, 82] },
    { name: 'Beerus', rarity: 'secreto', stats: [99, 98, 96, 78, 97] },
    { name: 'Kuririn', rarity: 'incomum', stats: [55, 60, 48, 62, 58] },
    { name: 'Yamcha', rarity: 'comum', stats: [40, 46, 38, 40, 40] },
    { name: 'Bulma', rarity: 'comum', stats: [5, 8, 8, 90, 40] },
    { name: 'Mr. Satan', rarity: 'comum', stats: [30, 28, 30, 30, 15] },
  ],
  Naruto: [
    { name: 'Naruto Uzumaki', rarity: 'lendario', stats: [88, 86, 90, 55, 92] },
    { name: 'Sasuke Uchiha', rarity: 'lendario', stats: [84, 90, 78, 82, 92] },
    { name: 'Madara Uchiha', rarity: 'mitico', stats: [92, 88, 92, 85, 97] },
    { name: 'Itachi Uchiha', rarity: 'epico', stats: [60, 78, 48, 95, 93] },
    { name: 'Kakashi Hatake', rarity: 'epico', stats: [62, 74, 58, 88, 82] },
    { name: 'Rock Lee', rarity: 'raro', stats: [72, 82, 65, 40, 45] },
    { name: 'Sakura Haruno', rarity: 'raro', stats: [82, 60, 70, 72, 68] },
    { name: 'Shikamaru Nara', rarity: 'raro', stats: [30, 45, 38, 96, 62] },
    { name: 'Hinata Hyuga', rarity: 'incomum', stats: [45, 58, 45, 60, 60] },
    { name: 'Konohamaru Sarutobi', rarity: 'comum', stats: [30, 38, 30, 38, 42] },
  ],
  'One Piece': [
    { name: 'Monkey D. Luffy', rarity: 'lendario', stats: [92, 85, 92, 45, 88] },
    { name: 'Roronoa Zoro', rarity: 'epico', stats: [90, 82, 90, 40, 86] },
    { name: 'Sanji', rarity: 'epico', stats: [82, 88, 78, 62, 70] },
    { name: 'Barba Branca', rarity: 'mitico', stats: [98, 72, 95, 70, 90] },
    { name: 'Shanks', rarity: 'mitico', stats: [92, 88, 88, 80, 92] },
    { name: 'Nico Robin', rarity: 'raro', stats: [40, 40, 38, 88, 72] },
    { name: 'Tony Tony Chopper', rarity: 'incomum', stats: [48, 40, 52, 72, 55] },
    { name: 'Nami', rarity: 'comum', stats: [15, 40, 25, 82, 45] },
    { name: 'Usopp', rarity: 'comum', stats: [18, 35, 40, 66, 58] },
  ],
  'Jujutsu Kaisen': [
    { name: 'Satoru Gojo', rarity: 'secreto', stats: [80, 92, 90, 90, 99] },
    { name: 'Ryomen Sukuna', rarity: 'secreto', stats: [88, 90, 92, 88, 98] },
    { name: 'Yuji Itadori', rarity: 'epico', stats: [82, 80, 80, 42, 65] },
    { name: 'Maki Zenin', rarity: 'epico', stats: [85, 85, 72, 58, 70] },
    { name: 'Megumi Fushiguro', rarity: 'raro', stats: [48, 62, 52, 78, 78] },
    { name: 'Kento Nanami', rarity: 'raro', stats: [70, 62, 62, 82, 65] },
    { name: 'Nobara Kugisaki', rarity: 'incomum', stats: [38, 48, 48, 62, 62] },
  ],
  'Shingeki no Kyojin': [
    { name: 'Eren Yeager', rarity: 'lendario', stats: [92, 55, 85, 72, 90] },
    { name: 'Levi Ackerman', rarity: 'epico', stats: [78, 90, 62, 82, 82] },
    { name: 'Mikasa Ackerman', rarity: 'raro', stats: [70, 82, 60, 64, 72] },
    { name: 'Reiner Braun', rarity: 'raro', stats: [85, 52, 88, 55, 70] },
    { name: 'Erwin Smith', rarity: 'raro', stats: [35, 48, 45, 96, 52] },
    { name: 'Armin Arlert', rarity: 'incomum', stats: [20, 30, 30, 92, 65] },
    { name: 'Sasha Blouse', rarity: 'comum', stats: [30, 48, 35, 32, 52] },
    { name: 'Connie Springer', rarity: 'comum', stats: [30, 45, 35, 30, 35] },
  ],
  'Boku no Hero Academia': [
    { name: 'All Might', rarity: 'lendario', stats: [96, 90, 80, 68, 80] },
    { name: 'All For One', rarity: 'mitico', stats: [85, 75, 82, 90, 96] },
    { name: 'Izuku Midoriya', rarity: 'epico', stats: [88, 85, 72, 82, 86] },
    { name: 'Katsuki Bakugo', rarity: 'epico', stats: [80, 80, 68, 80, 82] },
    { name: 'Shoto Todoroki', rarity: 'raro', stats: [70, 70, 65, 74, 85] },
    { name: 'Eijiro Kirishima', rarity: 'incomum', stats: [62, 48, 82, 40, 50] },
    { name: 'Ochaco Uraraka', rarity: 'incomum', stats: [35, 48, 40, 58, 55] },
    { name: 'Minoru Mineta', rarity: 'comum', stats: [15, 30, 30, 45, 40] },
  ],
  'Kimetsu no Yaiba': [
    { name: 'Yoriichi Tsugikuni', rarity: 'mitico', stats: [88, 94, 72, 70, 98] },
    { name: 'Muzan Kibutsuji', rarity: 'lendario', stats: [82, 90, 96, 78, 88] },
    { name: 'Kyojuro Rengoku', rarity: 'epico', stats: [82, 82, 75, 64, 80] },
    { name: 'Tanjiro Kamado', rarity: 'raro', stats: [68, 76, 68, 62, 74] },
    { name: 'Zenitsu Agatsuma', rarity: 'raro', stats: [52, 92, 45, 40, 72] },
    { name: 'Inosuke Hashibira', rarity: 'incomum', stats: [64, 74, 72, 25, 58] },
    { name: 'Nezuko Kamado', rarity: 'incomum', stats: [72, 72, 80, 30, 64] },
  ],
  'Hunter x Hunter': [
    { name: 'Meruem', rarity: 'secreto', stats: [96, 96, 93, 96, 94] },
    { name: 'Hisoka', rarity: 'epico', stats: [70, 78, 70, 85, 86] },
    { name: 'Killua Zoldyck', rarity: 'epico', stats: [62, 88, 66, 80, 80] },
    { name: 'Kurapika', rarity: 'epico', stats: [58, 66, 60, 88, 86] },
    { name: 'Gon Freecss', rarity: 'raro', stats: [76, 72, 74, 38, 70] },
    { name: 'Leorio Paradinight', rarity: 'comum', stats: [40, 40, 45, 62, 40] },
  ],
  'Fullmetal Alchemist': [
    { name: 'Roy Mustang', rarity: 'epico', stats: [40, 58, 50, 86, 88] },
    { name: 'Edward Elric', rarity: 'raro', stats: [52, 60, 58, 84, 82] },
    { name: 'Alphonse Elric', rarity: 'raro', stats: [64, 55, 80, 72, 72] },
    { name: 'Alex Louis Armstrong', rarity: 'incomum', stats: [80, 45, 72, 52, 66] },
    { name: 'Riza Hawkeye', rarity: 'incomum', stats: [30, 45, 38, 76, 64] },
  ],
  'One Punch Man': [
    { name: 'Saitama', rarity: 'secreto', stats: [100, 98, 100, 40, 30] },
    { name: 'Garou', rarity: 'lendario', stats: [88, 88, 85, 70, 86] },
    { name: 'Genos', rarity: 'raro', stats: [72, 80, 58, 64, 72] },
    { name: 'Mumen Rider', rarity: 'comum', stats: [12, 18, 30, 40, 10] },
  ],
  'Death Note': [
    { name: 'Light Yagami', rarity: 'raro', stats: [8, 12, 10, 96, 60] },
    { name: 'L', rarity: 'raro', stats: [25, 30, 15, 98, 40] },
  ],
  Bleach: [
    { name: 'Sosuke Aizen', rarity: 'mitico', stats: [86, 88, 90, 98, 97] },
    { name: 'Ichigo Kurosaki', rarity: 'lendario', stats: [88, 90, 85, 48, 88] },
    { name: 'Kenpachi Zaraki', rarity: 'lendario', stats: [94, 80, 90, 25, 62] },
    { name: 'Byakuya Kuchiki', rarity: 'epico', stats: [76, 85, 72, 78, 84] },
    { name: 'Rukia Kuchiki', rarity: 'incomum', stats: [50, 62, 48, 64, 70] },
  ],
  'Chainsaw Man': [
    { name: 'Makima', rarity: 'lendario', stats: [80, 70, 95, 92, 94] },
    { name: 'Denji', rarity: 'raro', stats: [66, 62, 85, 25, 64] },
    { name: 'Power', rarity: 'incomum', stats: [60, 58, 62, 15, 60] },
    { name: 'Kobeni Higashiyama', rarity: 'comum', stats: [45, 82, 40, 30, 40] },
  ],
  'Spy x Family': [
    { name: 'Yor Forger', rarity: 'raro', stats: [78, 82, 62, 40, 74] },
    { name: 'Loid Forger', rarity: 'raro', stats: [52, 62, 48, 92, 72] },
    { name: 'Anya Forger', rarity: 'comum', stats: [4, 10, 8, 30, 62] },
  ],
  "JoJo's Bizarre Adventure": [
    { name: 'DIO', rarity: 'lendario', stats: [84, 88, 85, 80, 94] },
    { name: 'Jotaro Kujo', rarity: 'epico', stats: [82, 85, 72, 72, 88] },
  ],
};
