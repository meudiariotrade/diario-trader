/* v1790 — Cor de cada ativo (pedido do dono: abriu a PETR4, a tela fica verde).
 * É a cor da marca da empresa, um dado do ativo, não do tema: por isso fica aqui e não em --gf-*.
 * Sem cor conhecida, a cor sai do código (sempre a mesma para o mesmo ativo), de uma paleta sem âmbar nem
 * azul-marinho (§1). A tela usa a cor só como fundo fraco e borda; o texto continua --gf-tx (contraste §11). */
(function (root, factory) {
  const api = factory(root); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.DiarioCorAtivo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  /* Raiz do código (4 letras na B3, ticker inteiro nos EUA) → cor da marca. */
  const MARCA = {
    PETR: '#008542', VALE: '#007E7A', ITUB: '#EC7000', ITSA: '#EC7000', BBDC: '#CC092F', BRAP: '#CC092F', BBAS: '#F2C500', BBSE: '#F2C500', SANB: '#EC0000',
    BPAC: '#2B4C9B', ABEV: '#2453A6', WEGE: '#00579D', MGLU: '#0086FF', LREN: '#D91B2A', RENT: '#00A859', CMIG: '#00914C', SBSP: '#0072BC', EMBR: '#1F5FAD',
    JBSS: '#D6001C', GGBR: '#1D5FA8', GOAU: '#1D5FA8', CSNA: '#0055A4', CMIN: '#0055A4', USIM: '#0072BC', KLBN: '#3AA935', NTCO: '#F47920', VIVT: '#660099',
    TIMS: '#1659B8', GOLL: '#FF5A00', CXSE: '#0070AF', CRFB: '#0E5AA7', RAIZ: '#7B2D8E', STNE: '#00A868', PAGS: '#E5B800', ROXO: '#820AD1', INBR: '#FF7A00',
    B3SA: '#0090D0', SUZB: '#00A0AF', PRIO: '#E5452B', RADL: '#D2232A', ELET: '#00A04A', AXIA: '#00A04A', EQTL: '#0096D6', CPLE: '#008D4C', TOTS: '#00A3E0',
    ASAI: '#E1251B', AZUL: '#1A5DAD', HAPV: '#F36F21', RDOR: '#00A3AD', MRVE: '#00843D', CYRE: '#5E3A8C', UGPA: '#E8B400', VBBR: '#009A44', CSAN: '#792A8E',
    BRKM: '#0072BC', MULT: '#C8102E', IGTI: '#E4002B', ALOS: '#6D2077', SMTO: '#4C8C2B', SLCE: '#2E8B3A', ENEV: '#00A39A', EGIE: '#00A0DF', TAEE: '#0067B1',
    CPFE: '#00A859', SAPR: '#0084C9', FLRY: '#8DC63F', COGN: '#E2231A', YDUQ: '#5A2D82', CCRO: '#0072BC', MOTV: '#0072BC', RAIL: '#E2231A', POMO: '#E30613',
    AAPL: '#8E8E93', MSFT: '#00A4EF', NVDA: '#76B900', GOOGL: '#4285F4', GOOG: '#4285F4', AMZN: '#FF9900', META: '#0866FF', TSLA: '#E31937', NFLX: '#E50914',
    AVGO: '#CC092F', TSM: '#C8102E', KO: '#F40009', PEP: '#2E6DB4', MCD: '#E5B800', DIS: '#113CCF', INTC: '#0071C5', AMD: '#ED1C24', ORCL: '#F80000',
    IBM: '#0F62FE', V: '#2B54C3', MA: '#EB001B', WMT: '#0071CE', XOM: '#ED1B2D', CVX: '#0054A4', BABA: '#FF6A00', SBUX: '#00704A', PYPL: '#0070E0',
    ADBE: '#FA0F00', CRM: '#00A1E0', BA: '#1D5FAD', GE: '#3B73B9', T: '#00A8E0', VZ: '#CD040B', PFE: '#0093D0', JNJ: '#D51900', MRK: '#00857C', COST: '#E31837',
    HD: '#F96302', LLY: '#D52B1E', BAC: '#E31837', WFC: '#D71E28', C: '#056DAE', JPM: '#6D8CC9', NKE: '#E5E5E5', MELI: '#E5D400', PBR: '#008542',
    BTC: '#F7931A', ETH: '#627EEA', SOL: '#9945FF', XRP: '#2A9DF4', NU: '#820AD1',
  };
  /* Paleta de reserva: verde, azul claro, roxo, vermelho, rosa, ciano, oliva, violeta. Sem âmbar e sem azul-marinho. */
  const RESERVA = ['#2E9E5B', '#2F80ED', '#8E44AD', '#D64545', '#C2417A', '#1AA3A3', '#6E8B3D', '#6C5CE7'];
  const raiz = (tk) => { const t = String(tk || '').toUpperCase().replace(/^[A-Z_]+:/, '').replace(/\.SA$/, ''); return /^[A-Z]{4}\d{1,2}F?$/.test(t) ? t.slice(0, 4) : t.replace(/[-/.=^!].*$/, '').replace(/USDT?$/, ''); };
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  /** Cor do ativo: { cor, marca } — marca diz se é a cor da empresa ou a de reserva. */
  function de(tk) {
    const r = raiz(tk); if (!r) return { cor: RESERVA[0], marca: false };
    const m = MARCA[r]; if (m) return { cor: m, marca: true };
    return { cor: RESERVA[hash(r) % RESERVA.length], marca: false };
  }
  /** Atributo style com as variáveis da cor (fundo fraco e borda), para quem desenha a tela. */
  const estilo = (tk) => '--ca:' + de(tk).cor;
  return Object.freeze({ de, estilo, raiz, MARCA, RESERVA, versao: 1790 });
});
