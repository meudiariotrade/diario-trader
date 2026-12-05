// v1274 — Alertas de preço com o app fechado (Cotações, Terminal, Jornal, Carteira e Vigia da ficha).
// Roda no Cloudflare (diario-radar) junto do ciclo leve de 5 minutos, que já lê as inscrições de push:
// nenhuma consulta nova ao Supabase. Preço, nesta ordem:
//   1) cotação do Profit do próprio usuário (ponte na Cloudflare; WIN/WDO/IND/DOL só por aqui);
//   2) candle de 5 min público do Worker diario-trader (/v1/candles, cache de borda de 2 min).
// Nunca usa preço aproximado (Ibovespa no lugar do WIN, dólar à vista no lugar do WDO): sem preço real, não avisa.
// CFD (USTEC, ouro) é conferido pelo futuro de referência somado à diferença `b` medida no aparelho quando o
// alerta foi criado; o aviso diz isso.

export type AlertaPx = { id: string; s: string; c: string; op: '>' | '<'; v: number; b?: number };
export type CotProfit = { ticker: string; ult: number; updated_at: string; user_id?: string };
export type CandlesPub = { proxy?: boolean; candles?: number[][] } | null;

const RAIZ_FUT = /^(WIN|WDO|IND|DOL)$/;
/** Raiz do futuro da B3 que só tem preço real pelo Profit. */
export function raizFut(c: string): string {
  const t = String(c || '').toUpperCase();
  if (RAIZ_FUT.test(t)) return t;
  const m = /^(WIN|WDO|IND|DOL)(?:[FGHJKMNQUVXZ]\d{2}|FUT|\$N?|1!)$/.exec(t);
  return m ? m[1] : '';
}

/** Cotação do Profit para o alerta: ticker igual ou, para futuro, o contrato mais recente da mesma raiz. */
export function pxProfit(rows: CotProfit[], a: AlertaPx, agoraMs: number, maxIdadeMs = 10 * 60_000): number | null {
  const raiz = raizFut(a.c), c = String(a.c || '').toUpperCase();
  let melhor: CotProfit | null = null;
  for (const r of rows || []) {
    const t = String(r?.ticker || '').toUpperCase(), em = Date.parse(r?.updated_at || '');
    if (!(+r.ult > 0) || !isFinite(em) || agoraMs - em > maxIdadeMs) continue;
    const ok = raiz ? raizFut(t) === raiz : t === c;
    if (ok && (!melhor || em > Date.parse(melhor.updated_at))) melhor = r;
  }
  return melhor ? +melhor.ult : null;
}

/** Ativo para o /v1/candles; null para futuro da B3 (lá só existe aproximação). */
export function ativoPublico(a: AlertaPx): string | null {
  if (raizFut(a.c)) return null;
  const t = String(a.s || '').toUpperCase().replace(/^[A-Z_]+:/, '');
  return /^[A-Z0-9.!^=-]{1,20}$/.test(t) ? t : null;
}

/** Último fechamento de 5 min, só se for preço real (não aproximação) e recente. */
export function ultimoPx(body: CandlesPub, agoraS: number, maxIdadeS = 30 * 60): number | null {
  if (!body || body.proxy) return null;
  const L = Array.isArray(body.candles) ? body.candles : [], u = L[L.length - 1];
  if (!u || !(+u[4] > 0) || !(agoraS - +u[0] <= maxIdadeS + 300)) return null;
  return +u[4];
}

/** Preço comparável ao nível do alerta (CFD: referência + diferença medida na criação). */
export const pxNivel = (a: AlertaPx, px: number) => px + (isFinite(+(a.b as number)) ? +(a.b as number) : 0);
export const acionou = (a: AlertaPx, px: number) => px > 0 && (a.op === '>' ? pxNivel(a, px) >= a.v : pxNivel(a, px) <= a.v);

type Deps = {
  alertas: (sub: any) => AlertaPx[];
  cotacoes: (uids: string[]) => Promise<CotProfit[]>;
  candles: (ativo: string) => Promise<CandlesPub>;
  enviar: (sub: any, a: AlertaPx, px: number, fonte: string) => Promise<boolean>;
  agoraMs?: number;
};

/** Confere os alertas de todas as inscrições; até 20 ativos públicos por ciclo. */
export async function conferirAlertas(subs: any[], d: Deps) {
  const agoraMs = d.agoraMs ?? Date.now();
  const lista = (subs || []).filter((s) => s && s.user_id).map((s) => ({ s, al: d.alertas(s) })).filter((x) => x.al.length);
  if (!lista.length) return { alertas: 0, enviados: 0, semPreco: 0 };
  let cot: CotProfit[] = [];
  try { cot = await d.cotacoes([...new Set(lista.map((x) => String(x.s.user_id)))]); } catch { cot = []; }
  const pub = new Map<string, Promise<number | null>>();
  const precoPub = (ativo: string) => {
    if (!pub.has(ativo)) {
      if (pub.size >= 20) return Promise.resolve(null);
      pub.set(ativo, d.candles(ativo).then((b) => ultimoPx(b, agoraMs / 1000)).catch(() => null));
    }
    return pub.get(ativo)!;
  };
  let enviados = 0, semPreco = 0, total = 0;
  for (const { s, al } of lista) {
    const meus = cot.filter((r) => !r.user_id || r.user_id === s.user_id);
    for (const a of al) {
      total++;
      let px = pxProfit(meus, a, agoraMs), fonte = 'Profit';
      if (px == null) { const at = ativoPublico(a); px = at ? await precoPub(at) : null; fonte = a.b ? 'futuro de referência' : 'cotação pública'; }
      if (px == null) { semPreco++; continue; }
      if (acionou(a, px) && await d.enviar(s, a, px, fonte)) enviados++;
    }
  }
  return { alertas: total, enviados, semPreco };
}
