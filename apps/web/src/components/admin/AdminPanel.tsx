'use client';
import { ATTRIBUTES, AttributeValues, DEFAULT_EFFECTS, EFFECT_LIMITS, EffectsConfig, DEFAULT_THEME, RANKS, RarityFrame, THEME_LIMITS, ThemeConfig, RARITIES, Rarity, RarityEffect } from '@anime-rank/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminCharacter, AdminConfig, adminApi, ApiError, CharacterInput, CharacterStatus } from '@/lib/api';
import { ATTR_LABEL, errorMessage, RARITY_LABEL } from '@/lib/labels';
import { frameStyle } from '@/lib/theme';
import { useGame } from '@/stores/game';
import { EffectsPreview } from './EffectsPreview';

type Tab = 'effects' | 'theme' | 'game' | 'characters';
const STATUS_LABEL: Record<CharacterStatus, string> = { draft: 'Rascunho', review: 'Em revisão', approved: 'Aprovado' };
const STATUS_COLOR: Record<CharacterStatus, string> = { draft: 'bg-white/15 text-ink', review: 'bg-rarity-lendario text-table', approved: 'bg-rarity-incomum text-table' };

const errText = (e: unknown) => (e instanceof ApiError ? e.detail ?? errorMessage(e.code) : errorMessage('UNKNOWN'));


// ---------------------------------------------------------------------------------------------
// Pequenos campos reutilizáveis
// ---------------------------------------------------------------------------------------------
function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl bg-white/5 p-3">
      <span><span className="block font-bold">{label}</span>{hint && <span className="block text-xs text-ink/60">{hint}</span>}</span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-marker' : 'bg-white/20'} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-marker`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </label>
  );
}

function Range({ label, hint, value, min, max, step = 1, unit, onChange }: { label: string; hint?: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-2 rounded-xl bg-white/5 p-3">
      <span className="flex items-baseline justify-between gap-3"><span className="font-bold">{label}</span><span className="font-black tabular-nums text-marker">{value}{unit}</span></span>
      {hint && <span className="-mt-1 text-xs text-ink/60">{hint}</span>}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-[var(--accent)]" />
    </label>
  );
}

function Notice({ ok, children }: { ok?: boolean; children: React.ReactNode }) {
  return <p role="status" className={`text-sm font-bold ${ok ? 'text-rarity-incomum' : 'text-danger'}`}>{children}</p>;
}

// ---------------------------------------------------------------------------------------------
// Aba: Efeitos
// ---------------------------------------------------------------------------------------------
function EffectsTab({ config, onSaved }: { config: AdminConfig; onSaved: (c: AdminConfig) => void }) {
  const showcase = useGame((s) => s.showcase);
  const loadShowcase = useGame((s) => s.loadShowcase);
  const [fx, setFx] = useState<EffectsConfig>(config.effects);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewRarity, setPreviewRarity] = useState<Rarity>('lendario');
  const [run, setRun] = useState(0);
  useEffect(() => { loadShowcase(); }, [loadShowcase]);
  const set = <K extends keyof EffectsConfig>(k: K, v: EffectsConfig[K]) => { setFx((f) => ({ ...f, [k]: v })); setMsg(null); };
  const dirty = JSON.stringify(fx) !== JSON.stringify(config.effects);

  async function save() {
    setBusy(true); setMsg(null);
    try { const next = await adminApi.updateConfig({ effects: fx }); onSaved(next); setFx(next.effects); setMsg({ ok: true, text: 'Salvo. Vale a partir da próxima partida.' }); }
    catch (e) { setMsg({ ok: false, text: errText(e) }); }
    finally { setBusy(false); }
  }

  const L = EFFECT_LIMITS;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_1fr]">
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-black uppercase tracking-widest text-ink/60">Início da partida</h3>
        <Range label="Contagem regressiva" hint="0 desliga. Aparece só antes da 1ª rodada." value={fx.countdownSeconds} min={L.countdownSeconds[0]} max={L.countdownSeconds[1]} unit=" s" onChange={(v) => set('countdownSeconds', v)} />
        <Toggle label="Animação dos botões" hint="As caixas de atributo entram deslizando depois da contagem." checked={fx.buttonsIntro} onChange={(v) => set('buttonsIntro', v)} />

        <h3 className="mt-3 text-sm font-black uppercase tracking-widest text-ink/60">Roleta</h3>
        <Toggle label="Roleta ao trocar de personagem" hint="Bobina de caça-níquel que para no personagem sorteado." checked={fx.rouletteEnabled} onChange={(v) => set('rouletteEnabled', v)} />
        {fx.rouletteEnabled && <>
          <Range label="Duração da roleta" value={fx.rouletteMs} min={L.rouletteMs[0]} max={L.rouletteMs[1]} step={100} unit=" ms" onChange={(v) => set('rouletteMs', v)} />
          <Range label="Personagens que passam" hint="Mais itens = gira mais rápido no começo." value={fx.rouletteItems} min={L.rouletteItems[0]} max={L.rouletteItems[1]} unit="" onChange={(v) => set('rouletteItems', v)} />
        </>}

        <h3 className="mt-3 text-sm font-black uppercase tracking-widest text-ink/60">Efeito por raridade</h3>
        <Toggle label="Efeitos de raridade" hint="Desligado: nenhuma raridade tem efeito." checked={fx.containerEnabled} onChange={(v) => set('containerEnabled', v)} />
        {fx.containerEnabled && <>
          <div className="flex flex-col gap-2 rounded-xl bg-white/5 p-3">
            <span className="text-xs text-ink/60">Brilho: raios atrás da carta. Container: clarão, partículas, faixa e tempo extra.</span>
            {RARITIES.map((r) => (
              <label key={r} className={`rarity-${r} flex items-center justify-between gap-3 text-sm font-bold`}>
                <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: 'var(--rc)' }} />{RARITY_LABEL[r]}</span>
                <select className="field w-40 py-1.5" value={fx.rarityEffects[r]} onChange={(e) => set('rarityEffects', { ...fx.rarityEffects, [r]: e.target.value as RarityEffect })}>
                  <option value="none">Nenhum</option><option value="glow">Brilho</option><option value="container">Container</option>
                </select>
              </label>
            ))}
          </div>
          <Range label="Duração do container" hint="Tempo extra antes de liberar a escolha quando sai uma raridade com container." value={fx.containerMs} min={L.containerMs[0]} max={L.containerMs[1]} step={100} unit=" ms" onChange={(v) => set('containerMs', v)} />
          <Toggle label="Tremer a tela" checked={fx.screenShake} onChange={(v) => set('screenShake', v)} />
          <Toggle label="Partículas" checked={fx.particles} onChange={(v) => set('particles', v)} />
        </>}

        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={save} disabled={busy || !dirty}>{busy ? 'Salvando…' : 'Salvar efeitos'}</button>
          <button className="btn-ghost" onClick={() => { setFx(DEFAULT_EFFECTS); setMsg(null); }}>Restaurar padrão</button>
        </div>
        {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-sm font-black uppercase tracking-widest text-ink/60">Pré-visualização (não salva nada)</h3>
          <div className="flex items-center gap-2">
            <select className="field w-auto py-2" value={previewRarity} onChange={(e) => setPreviewRarity(e.target.value as Rarity)} aria-label="Raridade do teste">
              {RARITIES.map((r) => <option key={r} value={r}>{RARITY_LABEL[r]}</option>)}
            </select>
            <button className="btn-primary py-2" onClick={() => setRun((n) => n + 1)}>▶ Testar</button>
          </div>
        </div>
        {run > 0
          ? <EffectsPreview key={run} fx={fx} pool={showcase} rarity={previewRarity} runId={run} />
          : <div className="flex min-h-[26rem] items-center justify-center rounded-2xl border border-dashed border-white/15 text-center text-sm text-ink/60">Ajuste os efeitos e clique em <b className="mx-1 text-ink">Testar</b> para ver a sequência da 1ª rodada.</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Aba: Aparência (cores, nomes e textos)
// ---------------------------------------------------------------------------------------------
function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <input type="color" aria-label={label} className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-white/20 bg-transparent" value={value} onChange={(e) => onChange(e.target.value)} />;
}

function ThemeTab({ config, onSaved }: { config: AdminConfig; onSaved: (c: AdminConfig) => void }) {
  const setTheme = useGame((s) => s.setTheme);
  const [t, setT] = useState<ThemeConfig>(config.theme);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(t) !== JSON.stringify(config.theme);
  const upd = (next: ThemeConfig) => { setT(next); setMsg(null); };
  const L = THEME_LIMITS;

  async function save() {
    setBusy(true); setMsg(null);
    try { const next = await adminApi.updateConfig({ theme: t }); onSaved(next); setT(next.theme); setTheme(next.theme); setMsg({ ok: true, text: 'Salvo. Quem abrir o site agora já vê a nova aparência.' }); }
    catch (e) { setMsg({ ok: false, text: errText(e) }); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-black uppercase tracking-widest text-ink/60">Cor de destaque</h3>
        <label className="flex items-center gap-3 rounded-xl bg-white/5 p-3 font-bold">
          <Color label="Cor de destaque" value={t.accent} onChange={(v) => upd({ ...t, accent: v })} />
          Botões, VS, marcações <span className="ml-auto h-6 w-16 rounded-md" style={{ background: t.accent }} />
        </label>

        <h3 className="mt-4 text-sm font-black uppercase tracking-widest text-ink/60">Raridades</h3>
        <p className="-mt-1 text-xs text-ink/60">Moldura: Brilho usa a cor da raridade; Gradiente gira entre as cores que você escolher.</p>
        {RARITIES.map((r) => {
          const rt = t.rarities[r];
          const setR = (patch: Partial<typeof rt>) => upd({ ...t, rarities: { ...t.rarities, [r]: { ...rt, ...patch } } });
          const [gMin, gMax] = L.gradientColors;
          return (
            <div key={r} className="flex items-start gap-3 rounded-xl bg-white/5 p-3">
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex items-center gap-3">
                  <Color label={`Cor de ${rt.label}`} value={rt.color} onChange={(v) => setR({ color: v })} />
                  <input className="field py-2" required maxLength={L.label} aria-label={`Nome da raridade ${r}`} value={rt.label} onChange={(e) => setR({ label: e.target.value })} />
                  <select className="field w-36 py-2" aria-label={`Moldura de ${rt.label}`} value={rt.frame} onChange={(e) => setR({ frame: e.target.value as RarityFrame })}>
                    <option value="none">Sem moldura</option><option value="glow">Brilho</option><option value="gradient">Gradiente</option>
                  </select>
                </div>
                {rt.frame === 'gradient' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {rt.gradient.map((c, i) => (
                      <Color key={i} label={`Cor ${i + 1} do gradiente de ${rt.label}`} value={c} onChange={(v) => setR({ gradient: rt.gradient.map((x, j) => (j === i ? v : x)) })} />
                    ))}
                    <button type="button" className="btn-ghost px-2 py-1 text-xs" disabled={rt.gradient.length >= gMax} onClick={() => setR({ gradient: [...rt.gradient, rt.gradient[rt.gradient.length - 1]] })}>+ cor</button>
                    <button type="button" className="btn-ghost px-2 py-1 text-xs" disabled={rt.gradient.length <= gMin} onClick={() => setR({ gradient: rt.gradient.slice(0, -1) })}>− cor</button>
                  </div>
                )}
              </div>
              <span aria-hidden className="card-frame h-16 w-16 shrink-0 !p-1.5" style={frameStyle(rt)}>
                <span className="block h-full w-full rounded-md" style={{ background: `radial-gradient(circle at 50% 35%, ${rt.color}73 0%, #0d0d10 75%)` }} />
              </span>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-black uppercase tracking-widest text-ink/60">Atributos</h3>
        {ATTRIBUTES.map((a) => (
          <div key={a} className="flex flex-col gap-2 rounded-xl bg-white/5 p-3">
            <div className="flex items-center gap-3">
              <Color label={`Cor de ${t.attributes[a].label}`} value={t.attributes[a].color} onChange={(v) => upd({ ...t, attributes: { ...t.attributes, [a]: { ...t.attributes[a], color: v } } })} />
              <input className="field py-2 font-black uppercase" required maxLength={L.label} aria-label={`Nome do atributo ${a}`} value={t.attributes[a].label} style={{ color: t.attributes[a].color }}
                onChange={(e) => upd({ ...t, attributes: { ...t.attributes, [a]: { ...t.attributes[a], label: e.target.value } } })} />
            </div>
            <input className="field py-1.5 text-xs" maxLength={L.hint} aria-label={`Dica do atributo ${a}`} placeholder="Dica (opcional)" value={t.attributes[a].hint}
              onChange={(e) => upd({ ...t, attributes: { ...t.attributes, [a]: { ...t.attributes[a], hint: e.target.value } } })} />
          </div>
        ))}

        <h3 className="mt-4 text-sm font-black uppercase tracking-widest text-ink/60">Textos da tela inicial</h3>
        <label className="flex flex-col gap-1 text-sm font-bold">Frase<input className="field" required maxLength={L.text} value={t.texts.tagline} onChange={(e) => upd({ ...t, texts: { ...t.texts, tagline: e.target.value } })} /></label>
        <label className="flex flex-col gap-1 text-sm font-bold">Frase em destaque<input className="field" required maxLength={L.text} value={t.texts.taglineHighlight} onChange={(e) => upd({ ...t, texts: { ...t.texts, taglineHighlight: e.target.value } })} /></label>
      </section>

      <div className="flex flex-col gap-2 lg:col-span-2">
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={save} disabled={busy || !dirty}>{busy ? 'Salvando…' : 'Salvar aparência'}</button>
          <button className="btn-ghost" onClick={() => upd(DEFAULT_THEME)}>Restaurar padrão</button>
        </div>
        {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Aba: Jogo (pesos de raridade e ranks)
// ---------------------------------------------------------------------------------------------
function GameTab({ config, onSaved }: { config: AdminConfig; onSaved: (c: AdminConfig) => void }) {
  const [weights, setWeights] = useState(config.rarityWeights);
  const [ranks, setRanks] = useState(() => RANKS.map((r) => ({ rank: r, min: config.rankThresholds.find((t) => t.rank === r)?.min ?? 0 })));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const total = Object.values(weights).reduce((a, b) => a + b, 0) || 1;

  async function save() {
    setMsg(null);
    try {
      const next = await adminApi.updateConfig({ rarityWeights: weights, rankThresholds: [...ranks].sort((a, b) => b.min - a.min) });
      onSaved(next); setMsg({ ok: true, text: 'Salvo. Vale a partir da próxima partida.' });
    } catch (e) { setMsg({ ok: false, text: errText(e) }); }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section>
        <h3 className="mb-1 text-sm font-black uppercase tracking-widest text-ink/60">Chance de cada raridade</h3>
        <p className="mb-3 text-xs text-ink/60">Pesos inteiros; a porcentagem é calculada sobre a soma. 0 tira a raridade do sorteio.</p>
        <div className="flex flex-col gap-2">
          {RARITIES.map((r) => (
            <label key={r} className={`rarity-${r} flex items-center gap-3 rounded-xl bg-white/5 p-3`}>
              <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: 'var(--rc)' }} />
              <span className="w-24 font-bold">{RARITY_LABEL[r]}</span>
              <input type="number" min={0} step={1} className="field w-28 py-2" value={weights[r]} onChange={(e) => setWeights({ ...weights, [r]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
              <span className="ml-auto font-black tabular-nums text-marker">{((weights[r] / total) * 100).toFixed(1)}%</span>
            </label>
          ))}
        </div>
      </section>
      <section>
        <h3 className="mb-1 text-sm font-black uppercase tracking-widest text-ink/60">Ranks por média</h3>
        <p className="mb-3 text-xs text-ink/60">Média mínima para cada rank. O E precisa começar em 0.</p>
        <div className="flex flex-col gap-2">
          {[...ranks].reverse().map((t) => (
            <label key={t.rank} className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
              <span className="w-10 text-2xl font-black italic">{t.rank}</span>
              <span className="text-sm text-ink/60">a partir de</span>
              <input type="number" min={0} max={100} className="field w-24 py-2" value={t.min}
                onChange={(e) => setRanks(ranks.map((x) => (x.rank === t.rank ? { ...x, min: Math.min(100, Math.max(0, Math.floor(Number(e.target.value) || 0))) } : x)))} />
            </label>
          ))}
        </div>
      </section>
      <div className="flex flex-col gap-2 lg:col-span-2">
        <div><button className="btn-primary" onClick={save}>Salvar configurações do jogo</button></div>
        {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Aba: Personagens
// ---------------------------------------------------------------------------------------------
const EMPTY_ATTRS = Object.fromEntries(ATTRIBUTES.map((a) => [a, 50])) as AttributeValues;

function CharacterForm({ initial, onCancel, onSave }: { initial: AdminCharacter | null; onCancel: () => void; onSave: (c: CharacterInput, status?: CharacterStatus) => Promise<void> }) {
  const [c, setC] = useState({
    name: initial?.name ?? '', anime: initial?.anime ?? '', rarity: initial?.rarity ?? ('comum' as Rarity),
    attributes: initial?.attributes ?? EMPTY_ATTRS, description: initial?.description ?? '',
    imageUrl: initial?.imageUrl ?? '', imageLicense: initial?.imageLicense ?? '',
  });
  const [status, setStatus] = useState<CharacterStatus>(initial?.status ?? 'approved');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const payload: CharacterInput = {
      name: c.name.trim(), anime: c.anime.trim(), rarity: c.rarity, attributes: c.attributes, description: c.description,
      ...(c.imageUrl.trim() ? { imageUrl: c.imageUrl.trim() } : {}), ...(c.imageLicense.trim() ? { imageLicense: c.imageLicense.trim() } : {}),
    };
    try { await onSave(payload, status); } catch (e2) { setErr(errText(e2)); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="panel flex flex-col gap-4 p-5" aria-label={initial ? `Editar ${initial.name}` : 'Novo personagem'}>
      <h3 className="text-xl font-black">{initial ? `Editar: ${initial.name}` : 'Novo personagem'}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-bold">Nome<input className="field" required maxLength={120} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></label>
        <label className="flex flex-col gap-1 text-sm font-bold">Anime<input className="field" required maxLength={120} value={c.anime} onChange={(e) => setC({ ...c, anime: e.target.value })} /></label>
        <label className="flex flex-col gap-1 text-sm font-bold">Raridade
          <select className="field" value={c.rarity} onChange={(e) => setC({ ...c, rarity: e.target.value as Rarity })}>{RARITIES.map((r) => <option key={r} value={r}>{RARITY_LABEL[r]}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">Status
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value as CharacterStatus)}>{(['approved', 'review', 'draft'] as CharacterStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
        </label>
      </div>
      <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <legend className="mb-2 text-sm font-bold">Atributos secretos (0–100)</legend>
        {ATTRIBUTES.map((a) => (
          <label key={a} className="flex flex-col gap-1 text-xs font-bold">{ATTR_LABEL[a]}
            <input type="number" min={0} max={100} required className="field py-2" value={c.attributes[a]}
              onChange={(e) => setC({ ...c, attributes: { ...c.attributes, [a]: Math.min(100, Math.max(0, Math.floor(Number(e.target.value) || 0))) } })} />
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-bold">URL da imagem (https, opcional)<input className="field" type="url" placeholder="https://…" value={c.imageUrl} onChange={(e) => setC({ ...c, imageUrl: e.target.value })} /></label>
        <label className="flex flex-col gap-1 text-sm font-bold">Licença/origem da imagem<input className="field" maxLength={200} value={c.imageLicense} onChange={(e) => setC({ ...c, imageLicense: e.target.value })} /></label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-bold">Justificativa dos atributos (opcional)<textarea className="field min-h-20" maxLength={2000} value={c.description} onChange={(e) => setC({ ...c, description: e.target.value })} /></label>
      {initial && <p className="text-xs text-ink/60">Mudar os atributos aumenta a versão. Partidas já encerradas guardam os valores antigos.</p>}
      {err && <Notice>{err}</Notice>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar personagem'}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}

function CharactersTab() {
  const [list, setList] = useState<AdminCharacter[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<CharacterStatus | 'all'>('all');
  const [editing, setEditing] = useState<AdminCharacter | 'new' | null>(null);

  const reload = useCallback(() => { adminApi.listCharacters().then(setList).catch((e) => setErr(errText(e))); }, []);
  useEffect(() => { reload(); }, [reload]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter((c) => (statusFilter === 'all' || c.status === statusFilter) && (!s || c.name.toLowerCase().includes(s) || c.anime.toLowerCase().includes(s)));
  }, [list, q, statusFilter]);

  async function save(input: CharacterInput, status?: CharacterStatus) {
    if (editing === 'new') {
      const created = await adminApi.createCharacter(input);
      if (status && status !== created.status) await adminApi.setStatus(created._id, status);
    } else if (editing) {
      const updated = await adminApi.updateCharacter(editing._id, input);
      if (status && status !== updated.status) await adminApi.setStatus(editing._id, status);
    }
    setEditing(null); reload();
  }

  async function quickStatus(c: AdminCharacter, status: CharacterStatus) {
    try { await adminApi.setStatus(c._id, status); reload(); } catch (e) { setErr(errText(e)); }
  }

  async function remove(c: AdminCharacter) {
    if (!window.confirm(`Excluir "${c.name}" (${c.anime}) definitivamente? Isso não pode ser desfeito. Partidas antigas não são afetadas.`)) return;
    try { await adminApi.deleteCharacter(c._id); reload(); } catch (e) { setErr(errText(e)); }
  }

  if (editing) return <CharacterForm initial={editing === 'new' ? null : editing} onCancel={() => setEditing(null)} onSave={save} />;

  const counts = (list ?? []).reduce((m, c) => ({ ...m, [c.status]: (m[c.status] ?? 0) + 1 }), {} as Record<string, number>);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className="field max-w-xs py-2" placeholder="Buscar nome ou anime…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        <select className="field w-auto py-2" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as CharacterStatus | 'all')} aria-label="Filtrar status">
          <option value="all">Todos ({list?.length ?? 0})</option>
          {(['approved', 'review', 'draft'] as CharacterStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]} ({counts[s] ?? 0})</option>)}
        </select>
        <button className="btn-primary ml-auto py-2" onClick={() => setEditing('new')}>+ Novo personagem</button>
      </div>
      {err && <Notice>{err}</Notice>}
      {!list ? <p className="text-sm text-ink/60">Carregando…</p> : (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase tracking-wider text-ink/60">
              <tr><th className="p-3">Personagem</th><th className="p-3">Raridade</th><th className="p-3">Status</th>{ATTRIBUTES.map((a) => <th key={a} className="p-3 text-center">{ATTR_LABEL[a].slice(0, 3)}</th>)}<th className="p-3 text-right">Ações</th></tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c._id} className="border-t border-white/5 hover:bg-white/5">
                  <td className="p-3"><span className="block font-bold">{c.name}</span><span className="text-xs text-ink/60">{c.anime} · v{c.version}</span></td>
                  <td className={`rarity-${c.rarity} p-3 font-bold`} style={{ color: 'var(--rc)' }}>{RARITY_LABEL[c.rarity]}</td>
                  <td className="p-3"><span className={`rounded-md px-2 py-0.5 text-xs font-black ${STATUS_COLOR[c.status]}`}>{STATUS_LABEL[c.status]}</span></td>
                  {ATTRIBUTES.map((a) => <td key={a} className="p-3 text-center tabular-nums">{c.attributes[a]}</td>)}
                  <td className="p-3">
                    <span className="flex justify-end gap-1.5">
                      {c.status !== 'approved'
                        ? <button className="rounded-lg bg-rarity-incomum px-2 py-1 text-xs font-black text-table" onClick={() => quickStatus(c, 'approved')}>Aprovar</button>
                        : <button className="rounded-lg bg-white/10 px-2 py-1 text-xs font-bold" onClick={() => quickStatus(c, 'review')} title="Tira do sorteio até revisar">Pausar</button>}
                      <button className="rounded-lg bg-white/10 px-2 py-1 text-xs font-bold" onClick={() => setEditing(c)}>Editar</button>
                      <button className="rounded-lg bg-danger/80 px-2 py-1 text-xs font-bold text-white" onClick={() => remove(c)}>Excluir</button>
                    </span>
                  </td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={9} className="p-6 text-center text-ink/60">Nenhum personagem encontrado.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-ink/60">Só personagens <b>aprovados</b> entram no sorteio. Para jogar com N pessoas são necessários pelo menos N × 5 aprovados.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Painel
// ---------------------------------------------------------------------------------------------
export function AdminPanel() {
  const [tab, setTab] = useState<Tab>('effects');
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { adminApi.getConfig().then(setConfig).catch((e) => setErr(errText(e))); }, []);

  const tabs: { id: Tab; label: string }[] = [{ id: 'effects', label: 'Efeitos' }, { id: 'theme', label: 'Aparência' }, { id: 'game', label: 'Jogo' }, { id: 'characters', label: 'Personagens' }];
  return (
    <section className="panel flex flex-col gap-5 p-4 sm:p-6">
      <div role="tablist" aria-label="Seções do painel" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-sm font-black uppercase tracking-wide ${tab === t.id ? 'bg-marker text-table' : 'bg-white/10 text-ink hover:bg-white/15'}`}>{t.label}</button>
        ))}
      </div>
      {err && <Notice>{err}</Notice>}
      <div role="tabpanel">
        {tab === 'characters' ? <CharactersTab />
          : !config ? <p className="text-sm text-ink/60">Carregando configuração…</p>
          : tab === 'effects' ? <EffectsTab config={config} onSaved={setConfig} />
          : tab === 'theme' ? <ThemeTab config={config} onSaved={setConfig} />
          : <GameTab config={config} onSaved={setConfig} />}
      </div>
    </section>
  );
}
