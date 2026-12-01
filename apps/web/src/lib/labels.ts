import { Attribute, Rarity } from '@anime-rank/shared';

export const ATTR_LABEL: Record<Attribute, string> = {
  forca: 'Força', velocidade: 'Velocidade', resistencia: 'Resistência', inteligencia: 'Inteligência', habilidade: 'Habilidade',
};
export const ATTR_HINT: Record<Attribute, string> = {
  forca: 'Poder físico e capacidade destrutiva',
  velocidade: 'Movimento, combate e reação',
  resistencia: 'Aguentar dano, regenerar, sobreviver',
  inteligencia: 'Estratégia, análise e conhecimento',
  habilidade: 'Técnicas, poderes e versatilidade',
};
/** Cor do nome de cada atributo (tema do admin; padrão branco). */
export const ATTR_COLOR: Record<Attribute, string> = { forca: '#ffffff', velocidade: '#ffffff', resistencia: '#ffffff', inteligencia: '#ffffff', habilidade: '#ffffff' };
export const RARITY_LABEL: Record<Rarity, string> = {
  comum: 'Comum', incomum: 'Incomum', raro: 'Raro', epico: 'Épico', lendario: 'Lendário', mitico: 'Mítico', secreto: 'Secreto',
};

const ERRORS: Record<string, string> = {
  UNAUTHORIZED: 'Sua sessão expirou. Entre novamente.',
  USER_EXISTS: 'Já existe uma conta com esse e-mail ou apelido.',
  INVALID_PAYLOAD: 'Dados inválidos. Confira os campos e tente de novo.',
  RATE_LIMITED: 'Muitas ações seguidas. Aguarde um instante.',
  ROOM_FULL: 'A sala está cheia.',
  ROOM_NOT_FOUND: 'Não encontramos uma sala com esse código.',
  NOT_HOST: 'Só o anfitrião pode fazer isso.',
  WRONG_PHASE: 'Isso não é possível neste momento da partida.',
  NOT_ENOUGH_PLAYERS: 'Convide pelo menos mais um jogador para começar.',
  POOL_TOO_SMALL: 'Não há personagens suficientes aprovados para esta partida.',
  ALREADY_IN_ROOM: 'Você já está em uma partida. Volte para ela ou saia antes.',
  NO_ACTIVE_ROOM: 'Você não está em nenhuma sala.',
  SLOT_TAKEN: 'Esse atributo já está ocupado.',
  NO_ACTIVE_DRAW: 'Aguarde o próximo personagem.',
  DRAW_MISMATCH: 'Esse personagem não é o da sua rodada.',
  TIMEOUT: 'O servidor demorou para responder. Tente novamente.',
  OFFLINE: 'Sem conexão com o servidor.',
  ROUND_NOT_OPEN: 'Aguarde a roleta parar.',
  FORBIDDEN: 'Acesso restrito a administradores.',
  INVALID_CREDENTIALS: 'Usuário ou senha incorretos.',
  TOO_MANY_ATTEMPTS: 'Muitas tentativas erradas. Espere 15 minutos e tente de novo.',
  INVALID_CONFIG: 'Configuração inválida.',
  CHARACTER_NOT_FOUND: 'Personagem não encontrado.',
};
export const errorMessage = (code: string) => ERRORS[code] ?? 'Algo deu errado. Tente novamente.';
