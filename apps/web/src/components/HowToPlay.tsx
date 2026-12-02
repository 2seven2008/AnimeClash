const STEPS = [
  { n: 1, title: 'Receba um personagem', text: 'A cada rodada sai um personagem de anime aleatório. Quanto mais rara a carta, mais forte ela costuma ser.', color: 'g-blue' },
  { n: 2, title: 'Escolha o atributo', text: 'Coloque ele em Força, Velocidade, Resistência, Inteligência ou Habilidade. Cada caixa só aceita um, e não dá para voltar atrás.', color: 'g-purple' },
  { n: 3, title: 'Revele e compare', text: 'Depois de 5 rodadas os números aparecem. Quem tiver a maior média vence e ganha um rank de E a SS.', color: 'g-yellow' },
];

export function HowToPlay() {
  return (
    <ol className="flex flex-col gap-3">
      {STEPS.map((s) => (
        <li key={s.n} className="flex items-start gap-3 border-[3px] border-ink bg-panel2 p-3">
          <span className={`btn-game ${s.color} pointer-events-none h-11 w-11 shrink-0 px-0 text-xl`}>{s.n}</span>
          <span>
            <span className="block font-display text-xl uppercase">{s.title}</span>
            <span className="block text-sm text-ink/75">{s.text}</span>
          </span>
        </li>
      ))}
      <li className="border-[3px] border-ink bg-marker p-3 text-sm font-semibold text-black">
        Dica: os números são secretos até o fim. Use o que você sabe da história do personagem.
      </li>
    </ol>
  );
}
