import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo JS puro do script de admin (sem tipos)
import { animeMatches, resolveCharacter } from '../scripts/anilist.mjs';

const char = (id: number, img: string | null, titles: string[]) => ({
  id, image: { large: img }, media: { nodes: titles.map((t) => ({ title: { romaji: t, english: null } })) },
});

/** "API" falsa: devolve os personagens dados e registra a busca feita. */
function fakeGql(characters: unknown[]) {
  const searches: string[] = [];
  const gql = async (_q: string, vars: { q: string }) => { searches.push(vars.q); return { data: { Page: { characters } } }; };
  return { searches, gql };
}

describe('escolha de imagem na AniList (script de admin)', () => {
  it('compara obras ignorando caixa, acentos e sufixos', () => {
    expect(animeMatches('Dragon Ball', ['Dragon Ball Z'])).toBe(true);
    expect(animeMatches('Shingeki no Kyojin', [null, 'Shingeki no Kyojin Season 3'])).toBe(true);
    expect(animeMatches('Naruto', ['One Piece'])).toBe(false);
  });

  it('pula o homônimo de outra obra e usa o que confirma a obra', async () => {
    const api = fakeGql([char(1, 'https://img/1.png', ['Outra Obra']), char(2, 'https://img/2.png', ['Chainsaw Man'])]);
    expect(await resolveCharacter({ name: 'Power', anime: 'Chainsaw Man' }, api.gql)).toEqual({ id: 2, imageUrl: 'https://img/2.png', confirmed: true });
  });

  it('busca pelo nome usado na AniList quando o do catálogo está em português', async () => {
    const api = fakeGql([char(7, 'https://img/7.png', ['One Piece'])]);
    await resolveCharacter({ name: 'Barba Branca', anime: 'One Piece' }, api.gql);
    expect(api.searches).toEqual(['Edward Newgate']);
  });

  it('sem confirmação da obra fica o 1º para conferir; sem resultado com imagem devolve null', async () => {
    expect(await resolveCharacter({ name: 'Ninguém', anime: 'X' }, fakeGql([]).gql)).toBeNull();
    expect(await resolveCharacter({ name: 'Fulano', anime: 'X' }, fakeGql([char(3, null, ['X'])]).gql)).toBeNull();
    const jojo = fakeGql([char(9, 'https://img/9.png', ['JoJo no Kimyou na Bouken'])]);
    expect(await resolveCharacter({ name: 'DIO', anime: "JoJo's Bizarre Adventure" }, jojo.gql)).toEqual({ id: 9, imageUrl: 'https://img/9.png', confirmed: false });
  });
});
