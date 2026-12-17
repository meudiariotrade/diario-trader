/* v1612 — Desk Flash Macro (estilo FT/Bloomberg + arquitetura multiagente TradingAgents/FinGPT)
 * - Zero API paga, zero Supabase.
 * - 1) Trava matemática/escala no código: pré-formata deltas em linguagem humana (ex.: -0,12M -> -120 mil).
 * - 2) Sanitizador pós-IA: corrige alucinação de escala tipo "0,1 mil" -> "100 mil" quando escala === 'M'.
 * - 3) Contexto ao vivo do próprio Wire (KV NEWS_CACHE) para explicar eventos simultâneos (ex.: BCE, Fed).
 * - 4) Regras negativas anti-repetição para Schwartz (Estrategista Macro) e Munger (Cético/Risco).
 */

const ESCALA_MENOR = {
  T: { fator: 1000, nome: 'bi', plural: 'bi' },
  B: { fator: 1000, nome: 'mi', plural: 'mi' },
  M: { fator: 1000, nome: 'mil', plural: 'mil' },
  K: { fator: 1, nome: 'mil', plural: 'mil' },
};

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function fmtPt(v, dec = 2) {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

/** Converte valor numérico na escala original (ex.: -0.12 em 'M') para leitura humana exata (ex.: '−120 mil'). */
export function formatarDeltaHumano(valor, escala, un = '') {
  const v = num(valor);
  if (v === null) return '';
  const sg = v > 0 ? '+' : v < 0 ? '−' : '';
  const abs = Math.abs(v);
  if (String(un || '') === '%') {
    return `${sg}${fmtPt(abs, 2)} p.p.`;
  }
  const escUp = String(escala || '').trim().toUpperCase();
  const sub = ESCALA_MENOR[escUp];
  if (sub && abs > 0 && abs < 1) {
    const conv = abs * sub.fator;
    const dec = conv >= 10 ? 0 : (Math.abs(conv - Math.round(conv)) < 0.05 ? 0 : 1);
    return `${sg}${fmtPt(conv, dec)} ${sub.nome}`;
  }
  const dec = Number.isInteger(abs) || abs >= 100 ? 0 : (abs >= 1 ? 2 : 3);
  return `${sg}${fmtPt(abs, dec)}${escUp ? escUp : ''}`;
}

/** Corrige deslizes clássicos de escala da IA quando o dado é em milhões ('M'), ex.: "0,1 mil" -> "100 mil". */
export function sanitizarEscalaIA(texto, escala) {
  const s = String(texto || '');
  if (!s) return '';
  const escUp = String(escala || '').trim().toUpperCase();
  if (escUp !== 'M') return s;
  return s.replace(/\b([+−-]?\s*0[.,]\d{1,3})\s+mil\b/gi, (_, raw) => {
    const neg = /^[−-]/.test(raw.trim());
    const pos = /^\+/.test(raw.trim());
    const limpo = raw.replace(/[+−-\s]/g, '').replace(',', '.');
    const n = Number(limpo);
    if (!Number.isFinite(n) || n <= 0 || n >= 1) return _;
    const conv = Math.round(n * 1000);
    return `${neg ? '−' : pos ? '+' : ''}${conv} mil`;
  });
}

/** Pré-calcula todos os deltas em linguagem humana para a IA nunca precisar fazer conta. */
export function montarDeltasHumanos(reg, mudanca) {
  const escala = reg?.escala || '';
  const un = reg?.un || '';
  const atual = num(reg?.atual);
  const proj = num(reg?.proj);
  const ant = num(reg?.ant);
  const antOrig = num(mudanca?.revisao?.anterior_original);

  return {
    vs_consenso: (atual !== null && proj !== null) ? formatarDeltaHumano(atual - proj, escala, un) : null,
    vs_anterior: (atual !== null && ant !== null) ? formatarDeltaHumano(atual - ant, escala, un) : null,
    revisao_anterior: (ant !== null && antOrig !== null && ant !== antOrig)
      ? `${formatarDeltaHumano(ant - antOrig, escala, un)} (de ${fmtPt(antOrig, 2)}${escala} para ${fmtPt(ant, 2)}${escala})`
      : null,
  };
}

/** Busca até 3 manchetes recentes do Wire no KV para dar contexto real sobre eventos simultâneos. */
export async function buscarContextoWire(env, pais = 'US', limite = 3) {
  if (!env?.NEWS_CACHE || typeof env.NEWS_CACHE.get !== 'function') return [];
  const chaves = ['diario:noticias:v1:0', 'diario:wire:v1:0', 'diario:mesa:v1:0'];
  const out = [];
  for (const k of chaves) {
    try {
      const j = await env.NEWS_CACHE.get(k, 'json');
      const itens = Array.isArray(j) ? j : (Array.isArray(j?.itens) ? j.itens : (Array.isArray(j?.items) ? j.items : []));
      for (const it of itens) {
        const tit = String(it?.t || it?.titulo || it?.title || '').trim();
        if (!tit || tit.length < 15) continue;
        if (out.some(x => x.titulo === tit)) continue;
        out.push({
          fonte: String(it?.fonte || it?.source || 'Wire'),
          titulo: tit.slice(0, 140),
        });
        if (out.length >= limite) return out;
      }
    } catch (_) {}
  }
  return out;
}

/** Prompt estruturado inspirado em TradingAgents/FinGPT (multiagente + restrições negativas estilo FT). */
export function regrasEstiloMesa(reg, deltas, concorrentes = [], manchetesWire = []) {
  return {
    versao: 'v1612-desk-flash',
    proibir_repetir_cabecalho: true,
    proibir_recalcular_unidades: true,
    deltas_prontos_usar_literalmente: deltas,
    papel_schwartz: [
      'Você escreve como estrategista macro de uma mesa estilo Financial Times / Bloomberg.',
      'NÃO repita a tabela de números (Atual, Previsão, Anterior) nem releia a lista de ativos.',
      'Explique em 2 a 4 frases diretas: (1) o mecanismo econômico (crédito, atividade, inflação → curva de juros → dólar/bolsa), (2) por que o mercado reagiu assim ou ficou travado (cite eventos simultâneos se houver).',
      'Use exatamente os valores de deltas_prontos_usar_literalmente — nunca converta milhões para "0,1 mil".',
    ].join(' '),
    papel_munger: [
      'Você é o gestor de risco/cético (Charlie Munger).',
      'Em 1 a 2 frases objetivas, aponte a premissa mais frágil da leitura (revisão relevante, evento concorrente na mesma janela, ou fluxo técnico) e qual ativo/sinal invalida a tese.',
    ].join(' '),
    eventos_simultaneos: concorrentes.map(c => c?.t || c?.orig || String(c)).filter(Boolean).slice(0, 4),
    contexto_wire: manchetesWire.slice(0, 3),
  };
}
