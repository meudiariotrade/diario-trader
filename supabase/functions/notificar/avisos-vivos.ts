// v1728 — Avisos que tinham ficado só no ciclo pesado (desligado para poupar a nuvem) e pararam de sair:
// stop e alvo, trades de olho, opções, alertas combinados, scanner, ponte do Profit parada, resumo do dia, relatórios,
// balanços e o lembrete de inglês. Roda dentro do ciclo leve de 5 minutos, com as inscrições que ele já leu:
//  - nenhuma consulta de dados no Supabase (só a reserva do aviso que vai sair);
//  - preço: Profit do próprio usuário e, sem ele, o candle público de 5 min; sem preço real, não avisa;
//  - cada fonte é lida no máximo uma vez por rodada, e só se alguém precisar dela agora;
//  - teto de ativos por rodada (o plano grátis aceita 50 chamadas por execução).
import { ativoPublico, pxProfit, ultimoPx, type CandlesPub, type CotProfit } from './alertas-preco.ts';

/** O ciclo passa de 5 em 5 min: a janela de 10 cobre qualquer minuto escolhido e uma rodada perdida. A chave impede repetir. */
export const JANELA = 10;
export const naHora = (agora: number, alvo: number) => agora - alvo >= 0 && agora - alvo < JANELA;
const MAX_PRECO = 12, MAX_DIARIO = 10, MAX_SCAN = 20;
const fx = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 4 : 2 });

/** Resposta de /v1/diario (formato do Yahoo) → velas [t, abertura, máxima, mínima, fechamento, volume]. */
export function velasDiarias(j: any): number[][] {
  const r = j?.chart?.result?.[0], ts: number[] = r?.timestamp || [], q = r?.indicators?.quote?.[0] || {}, out: number[][] = [];
  ts.forEach((t, i) => { const v = [q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i]]; if (v.every((x) => typeof x === 'number' && x > 0)) out.push([t, v[0], v[1], v[2], v[3], q.volume?.[i] || 0]); });
  return out;
}
const diaDe = (t: number) => new Date(t * 1000 - 3 * 36e5).toISOString().slice(0, 10);

/** v1846: análises salvas da Áurea, só os níveis (src/shared/analises-salvas-v1846.js, paraAviso). */
export function limpaAna(x: unknown) {
  const n = (v: unknown) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : null), D = /^\d{4}-\d{2}-\d{2}$/;
  return (Array.isArray(x) ? x : []).slice(0, 10).map((a: any) => ({ id: String(a?.id || '').slice(0, 40), a: String(a?.a || '').toUpperCase().slice(0, 8), em: String(a?.em || ''), dia: String(a?.dia || ''), px: n(a?.px), lado: a?.lado === 'baixa' ? 'baixa' : 'alta', g: n(a?.g), s: n(a?.s), al: (Array.isArray(a?.al) ? a.al : []).map(n).filter((v: number | null) => v != null).slice(0, 3), ok: Math.max(0, Math.min(3, +a?.ok || 0)), acionado: a?.acionado === true }))
    .filter((a) => a.id && /^[A-Z0-9.]{1,8}$/.test(a.a) && D.test(a.em) && D.test(a.dia) && a.px && a.g && a.s);
}

type Deps = {
  subs: any[]; dia: string; agora: number; semana: string; pregao: boolean; agoraMs?: number;
  prefs: (sub: any) => any;
  enviar: (sub: any, chave: string, title: string, body: string, go: string, r?: string) => Promise<boolean>;
  cotacoes: (uids: string[]) => Promise<CotProfit[]>;
  candles: (ativo: string) => Promise<CandlesPub>;
  diario: (simbolo: string, range: string) => Promise<any>;
  grade: (uids: string[]) => Promise<any[]>;
  balancos: () => Promise<any>;
  agenda: () => Promise<any>;
  avioes?: () => Promise<any>;
  stops?: (uids: string[]) => Promise<any[]>;
  f: Record<string, any>; // funções puras do index.ts
};

export async function avisosVivos(d: Deps) {
  const { dia, agora, f } = d, agoraMs = d.agoraMs ?? Date.now(), util = !['Sat', 'Sun'].includes(d.semana);
  const L = (d.subs || []).filter((s) => s && s.user_id).map((s) => ({ s, p: d.prefs(s) }));
  let enviados = 0;
  const manda = async (...a: Parameters<Deps['enviar']>) => { if (await d.enviar(...a)) enviados++; };
  if (!L.length) return { enviados };
  const uids = [...new Set(L.map((x) => String(x.s.user_id)))];
  const uma = <T>(fn: () => Promise<T>, vazio: T) => { let p: Promise<T> | null = null; return () => (p ??= fn().catch(() => vazio)); };
  const cot = uma(() => d.cotacoes(uids), [] as CotProfit[]), nivel = (agora % 15) < 5;

  // ---------- preço: Profit → candle público de 5 min ----------
  const pub = new Map<string, Promise<number | null>>();
  const preco = async (uid: string, ativo: string): Promise<{ px: number; fonte: string } | null> => {
    const c = String(ativo || '').toUpperCase(), a = { id: '', s: 'BMFBOVESPA:' + c, c, op: '>' as const, v: 1 };
    const px = pxProfit((await cot()).filter((r) => !r.user_id || r.user_id === uid), a, agoraMs);
    if (px != null) return { px, fonte: 'Profit' };
    const at = ativoPublico(a); if (!at) return null;
    if (!pub.has(at)) { if (pub.size >= MAX_PRECO) return null; pub.set(at, d.candles(at).then((b) => ultimoPx(b, agoraMs / 1000)).catch(() => null)); }
    const v = await pub.get(at)!; return v == null ? null : { px: v, fonte: 'cotação pública, pode ter atraso' };
  };

  // ---------- balanços do dia (uma leitura do cache público) ----------
  const bal = uma(() => d.balancos(), null as any);
  // dado econômico forte (Brasil ou EUA) que saiu na última hora, para o alerta combinado que pede isso
  const eco = uma(async () => { const v = await d.agenda(), x = (v?.eventos || []).find((e: any) => +e.imp >= 1 && ['BR', 'US'].includes(e.p) && agoraMs - Date.parse(e.em) >= 0 && agoraMs - Date.parse(e.em) <= 45 * 6e4); return x ? `dado econômico agora há pouco: ${String(x.t).slice(0, 60)}` : null; }, null as string | null);
  // ---------- velas diárias (alertas combinados e scanner) ----------
  const velas = new Map<string, Promise<number[][]>>();
  const diario = (tk: string, range: string, teto: number) => {
    const s = /^[A-Z]{4}\d{1,2}$/.test(tk) ? tk + '.SA' : tk === 'IBOV' ? '^BVSP' : tk, k = s + range;
    if (!velas.has(k)) { if (velas.size >= teto) return Promise.resolve([] as number[][]); velas.set(k, d.diario(s, range).then(velasDiarias).catch(() => [])); }
    return velas.get(k)!;
  };

  // ---------- fiscal do stop (Exness): stop afastado, retirado ou posição sem stop. A qualquer hora: o Forex roda 24 h. ----------
  if (d.stops && L.some((x) => x.p.on.stp)) {
    const novos = (await d.stops(uids).catch(() => [])).filter((a: any) => a?.id && agoraMs - Date.parse(a.em) >= -6e4 && agoraMs - Date.parse(a.em) < 15 * 6e4);
    for (const a of novos) for (const { s, p } of L) if (p.on.stp && String(s.user_id) === String(a.user_id)) await manda(s, `stp|${a.id}`, String(a.titulo), String(a.corpo), 'trades', 'fx');
  }

  // ---------- aviões militares: alarme novo (até 15 min). De madrugada, só o forte. ----------
  if (d.avioes && L.some((x) => x.p.on.avi)) {
    const v = await d.avioes().catch(() => null), noite = agora >= 1380 || agora < 420, novos = (v?.alarmes || []).filter((a: any) => a?.id && agoraMs - +a.em >= 0 && agoraMs - +a.em < 15 * 6e4 && (!noite || a.nivel === 'forte')).slice(0, 4);
    for (const a of novos) for (const { s, p } of L) if (p.on.avi) await manda(s, `avi|${a.id}`, String(a.titulo), String(a.corpo).slice(0, 220), 'term', /^tensao-/.test(String(a.id)) ? 'tensao' : 'avioes');
  }

  for (const { s, p } of L) {
    const uid = String(s.user_id), cod = p.turno?.on ? p.turno.dias[dia] : undefined, trabalho = !!cod && (p.turno.niv[cod] || 'g') === 'r';
    if (d.pregao && agora >= 540 && agora <= 1110) {
      // stop e alvo dos trades abertos
      if (p.on.tr) for (const t of p.abertos) {
        const q = await preco(uid, t.a); if (!q) continue;
        for (const nv of f.niveisTocados(t, q.px)) {
          const alvo = nv === 'stop' ? t.st : t.al[+nv.slice(1) - 1];
          await manda(s, `tr|${t.id}|${nv}|${alvo}`, nv === 'stop' ? `🛑 ${t.a} tocou o stop` : `🎯 ${t.a} chegou no alvo ${nv.slice(1)}`,
            `Preço ${fx(q.px)} (${q.fonte}) · ${nv === 'stop' ? 'stop' : 'alvo'} ${fx(alvo)} (${t.sd === 'C' ? 'compra' : 'venda'}). Siga o seu plano.`, 'trades');
        }
      }
      // trades de olho: entrada, gatilho e setup invalidado
      if (p.on.ol) for (const o of p.olho) {
        const q = await preco(uid, o.a); if (!q) continue;
        const lado = o.sd === 'C' ? 'compra' : 'venda';
        for (const nv of f.olhoAcionou(o, q.px)) {
          const [t, b, n] = nv === 'inv' ? [`❌ ${o.a}: setup invalidado`, `Preço ${fx(q.px)} passou do stop ${fx(o.st)} antes da entrada (${lado}). Risque esse trade de olho.`, o.st]
            : nv === 'gat' ? [`⚡ ${o.a}: passou o gatilho`, `Preço ${fx(q.px)} ${o.sd === 'C' ? 'acima' : 'abaixo'} de ${fx(o.gl)}${o.glt ? ' (' + o.glt + ')' : ''}. Confira o candle e o OBV antes de entrar.`, o.gl]
              : [`👀 ${o.a} chegou na entrada`, `Preço ${fx(q.px)} · entrada ${fx(o.e)} (${lado}). Confira as suas regras antes de executar.`, o.e];
          await manda(s, `ol|${o.id}|${nv}|${n}|${dia}`, t, b, 'live');
        }
      }
      // opções abertas: vencimento em até 3 dias (10h) e vendida dentro do dinheiro na semana do vencimento
      if (p.on.opc && p.opc.length && agora >= 600 && agora <= 1020) {
        const px: Record<string, number> = {};
        for (const o of p.opc) if (o.ven && o.sub && px[o.sub] == null) { const dd = (Date.parse(o.v) - Date.parse(dia)) / 864e5; if (dd < 0 || dd > 7) continue; const q = await preco(uid, o.sub); if (q) px[o.sub] = q.px; }
        for (const a of f.opcAvisos(p.opc, dia, agora, px)) await manda(s, a.chave, a.title, a.body, 'trades');
      }
      // ponte do Profit que estava enviando e parou (dia de trabalho não conta: o PC fica desligado)
      if ((p.on.pt || p.dqp) && !trabalho && agora >= 605 && agora <= 1070) {
        const ult = Math.max(0, ...(await cot()).filter((r) => r.user_id === uid).map((r) => Date.parse(r.updated_at) || 0)), min = (agoraMs - ult) / 6e4;
        if (ult && min >= 10 && min <= 75) await manda(s, `ponte|${dia}|${Math.floor(ult / 36e5)}`, '⚠️ Ponte do Profit parada',
          `Nenhuma cotação nova há ${Math.round(min)} minutos. Confira se o PC, o Profit e a ponte estão abertos. Até voltar, o app usa a cotação pública.`, 'term', 'dq');
      }
    }
    if (util && p.on.coach && naHora(agora, 1085)) await manda(s, `coach|${dia}`, '🧭 Seu resumo do dia', 'Toque para ver como foram seus trades e checklists de hoje, comparados com o que o mercado fez.', 'dia', 'coach');
    if (d.semana === 'Fri' && p.on.rel && naHora(agora, 1140)) {
      const r = p.semres && p.semres.id === f.segunda(dia) ? p.semres : null;
      await manda(s, `rel|${dia}`, r ? r.titulo : '📋 Relatório da semana pronto', r?.corpo || 'Seus checklists e suas operações de segunda a sexta. Toque para ver.', 'home', 'relsem');
    }
    if (p.on.rel && naHora(agora, 1145) && f.primeiroUtilMes(dia)) await manda(s, `relmes|${dia}`, '📊 Fechamento do mês pronto', 'Resultado, acerto, setups e erros do mês passado, comparados com o mês anterior.', 'home', 'relmes');
    if (d.pregao && p.on.bal && naHora(agora, f.toMin(p.bal))) { const v = await bal(), t = v && v.hoje === dia && Array.isArray(v.ontem) && Array.isArray(v.hoje_lista) ? f.textoBalancos(v) : null; if (t) await manda(s, `bal|${dia}`, t.title, t.body, 'mercado', 'bal'); }
    if (p.en?.on && p.en.feito !== dia && naHora(agora, f.horaEn(f.toMin(p.en.h), cod))) await manda(s, `en|${dia}`, p.en.seq > 0 ? `🔥 Sua sequência de ${p.en.seq} dia${p.en.seq > 1 ? 's' : ''} de inglês acaba hoje` : '🇺🇸 3 minutos de inglês hoje?', 'Uma lição rápida ou o modo Ouvir. Toque para começar.', 'estudos', 'ingles');
    // alertas combinados: a cada 15 min no pregão
    if (d.pregao && nivel && agora >= 600 && agora <= 1095 && p.alc.length) {
      const dados: Record<string, any> = {}, tks = [...new Set<string>(p.alc.flatMap((a: any) => [a.tk, ...a.c.filter((c: any) => c.t === 'div').map((c: any) => c.tk2)]))].slice(0, MAX_DIARIO);
      const pedeRes = p.alc.some((a: any) => a.c.some((c: any) => c.t === 'res')), saiu = new Set<string>();
      if (pedeRes) { const v = await bal(); for (const x of v?.hoje === dia ? v.hoje_lista || [] : []) if (x.conf === 'cvm') saiu.add(x.tk); }
      for (const tk of tks) {
        const v = await diario(tk, '1y', MAX_DIARIO); if (v.length < 25) { dados[tk] = null; continue; }
        const u = v[v.length - 1], hoje = diaDe(u[0]) === dia, q = await preco(uid, tk); if (!q) { dados[tk] = null; continue; }
        const fech = hoje ? v[v.length - 2][4] : u[4];
        dados[tk] = { px: q.px, v, hoje, volHoje: hoje ? u[5] : null, frac: f.fracPregao(agora), d1: fech > 0 ? (q.px / fech - 1) * 100 : null, res: saiu.has(tk) };
      }
      const ecoTxt = p.alc.some((a: any) => a.c.some((c: any) => c.t === 'eco')) ? await eco() : null;
      for (const a of p.alc) { const r = f.avalia(a, dados[a.tk] || null, dados, ecoTxt); if (r.ok) await manda(s, `alc|${a.id}|${dia}`, `⚡ ${a.tk}: ${a.nome || 'alerta combinado'}`, r.motivos.join(' · ').slice(0, 220) + '. Não é recomendação.', 'term', 'alc'); }
    }
    // v1846: análises salvas da Áurea, uma vez por dia depois do fechamento
    if (d.pregao && p.on.ana && p.ana?.length && naHora(agora, 1115)) {
      const AC = f.acompanha || (globalThis as any).DiarioAcompanhaAnalise;
      for (const a of AC ? p.ana : []) {
        const v = await diario(a.a, '1y', MAX_SCAN); if (v.length < 2 || diaDe(v[v.length - 1][0]) !== dia) continue;
        const r = AC.acompanhar(a, v); if (!r) continue;
        if (r.evento === dia) await manda(s, `ana|${a.id}|${r.estado}|${r.n}`, `🔖 ${a.a}: ${r.alvos.length || r.final ? r.titulo.toLowerCase() : 'acionou o pivô'}`, `Análise salva na Áurea em ${a.em.slice(8, 10)}/${a.em.slice(5, 7)}. ${r.frase}`, 'home', 'ana');
        else if (AC.fezUmMes(a.em, diaDe(v[v.length - 2][0]), dia)) await manda(s, `ana|${a.id}|mes`, `🔖 ${a.a}: um mês da sua análise`, `${r.titulo}. ${r.frase}`, 'home', 'ana');
      }
    }
    // scanner: sinais da regra salva no último candle diário, depois do fechamento
    if (d.pregao && p.scan && naHora(agora, 1120)) {
      const n2 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), achou: string[] = [];
      for (const tk of p.scan.at.slice(0, MAX_SCAN)) {
        const v = await diario(tk, '2y', MAX_SCAN); if (v.length <= 60 || diaDe(v[v.length - 1][0]) !== dia) continue;
        const a = f.avaliaRegra(p.scan.regra, v); if (!a.hoje) continue;
        achou.push(`${tk} ${a.hoje.lado > 0 ? 'compra' : 'venda'} ${n2(a.hoje.e)} (stop ${n2(a.hoje.st)}, alvo ${n2(a.hoje.al)})${a.n >= 5 && a.ac != null ? ` · histórico: ${Math.round(a.ac * 100)}% de acerto em ${a.n} vezes` : ''}`);
      }
      if (achou.length) await manda(s, `scan|${dia}`, `🔎 Scanner: ${achou.length} caso(s) de ${f.NOME_SET[p.scan.regra.set]}`, achou.slice(0, 4).join(' · ').slice(0, 230), 'estudos', 'scanner');
    }
  }
  // grade de opções da ponte: volatilidade cara e preço-alvo de série (a cada 15 min)
  if (d.pregao && nivel && agora >= 615 && agora <= 1020) {
    const quer = L.filter(({ p }) => p.on.opc && (p.opa.length || Object.keys(p.ivh).length));
    if (quer.length) {
      const g = await d.grade([...new Set(quer.map((x) => String(x.s.user_id)))]).catch(() => []);
      for (const { s, p } of quer) for (const a of f.avisosGrade(g.filter((r: any) => r.user_id === s.user_id), p.ivh, p.opa, dia, agora, p.on.opciv)) await manda(s, a.chave, a.title, a.body, 'mercado', a.chave.startsWith('opciv') ? 'renda' : 'opc');
    }
  }
  return { enviados };
}
