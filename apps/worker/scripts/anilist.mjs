/**
 * Lógica pura da busca de imagens na AniList (API GraphQL pública e gratuita). Sem rede aqui: `gql` é injetado,
 * para testar sem depender da API. Usado só pelo script de admin `fetch-images.mjs`; o jogo nunca chama a AniList.
 */

/** Nomes do catálogo que estão em português ou abreviados e na AniList têm outro nome. */
export const NAME_ALIASES = {
  'Barba Branca': 'Edward Newgate',
  Freeza: 'Frieza',
  L: 'L Lawliet',
  DIO: 'Dio Brando',
  'Mr. Satan': 'Mister Satan',
  'Levi Ackerman': 'Levi',
  // A AniList escreve vogais longas em romaji ("ou", "uu").
  'Hinata Hyuga': 'Hinata Hyuuga',
  'Kyojuro Rengoku': 'Kyoujurou Rengoku',
  'Ryomen Sukuna': 'Ryoumen Sukuna',
  'Sosuke Aizen': 'Sousuke Aizen',
  'Tanjiro Kamado': 'Tanjirou Kamado',
  'Yuji Itadori': 'Yuuji Itadori',
};

/** Uma consulta por personagem: 5 resultados mais favoritados, cada um com imagem e obras. */
export const SEARCH_QUERY = `query ($q: String) {
  Page(perPage: 5) {
    characters(search: $q, sort: FAVOURITES_DESC) {
      id
      image { large }
      media(perPage: 10) { nodes { title { romaji english } } }
    }
  }
}`;

const tokens = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** A obra do catálogo bate com algum título da lista do personagem? ("Dragon Ball" casa com "Dragon Ball Z"). */
export function animeMatches(ourAnime, titles) {
  const ours = tokens(ourAnime);
  return titles.filter(Boolean).some((t) => { const theirs = tokens(t); return theirs.includes(ours) || ours.includes(theirs); });
}

/**
 * Escolhe o personagem: o mais favoritado cujas obras incluem a obra do catálogo.
 * Sem confirmação da obra, fica o 1º resultado marcado como "conferir". Sem resultado com imagem: null.
 */
export async function resolveCharacter({ name, anime }, gql) {
  const found = (await gql(SEARCH_QUERY, { q: NAME_ALIASES[name] ?? name }))?.data?.Page?.characters ?? [];
  const withImage = found.filter((c) => c?.image?.large);
  if (!withImage.length) return null;
  const titlesOf = (c) => (c.media?.nodes ?? []).flatMap((m) => [m?.title?.romaji, m?.title?.english]);
  const match = withImage.find((c) => animeMatches(anime, titlesOf(c)));
  const pick = match ?? withImage[0];
  return { id: pick.id, imageUrl: pick.image.large, confirmed: !!match };
}
