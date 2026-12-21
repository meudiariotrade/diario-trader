/* v1658 — Financial Academy · núcleo (Academy Core). Fase 2: fronteiras técnicas.
 * v1659 (Fase 3): carregado pelo app no pacote financial-academy-v1659.js, junto do catálogo e da tela própria.
 * Regras:
 *  - Não substitui os módulos de Estudos: cada disciplina aponta para o módulo que já existe (provedor).
 *  - Ids estáveis com namespace ("fin", "fin.valuation"); depois de publicados, nunca mudam.
 *  - Uma academia nova entra só com registro; nenhuma outra é alterada (registro congelado por academia).
 *  - Dados do aluno ficam por dono (owner) e por academia; nada aqui fala com Supabase.
 *  - Sem dependência de globais do Diário: a ponte (academia-ponte.js) é injetada, o que permite extrair
 *    a Academia para um produto independente no futuro.
 */
(function (w) {
  'use strict';
  const VERSAO_CONTRATO = 1;
  const ID = /^[a-z][a-z0-9-]{1,23}$/;
  const ID_DISC = /^[a-z][a-z0-9-]{1,23}\.[a-z0-9][a-z0-9-]{1,39}$/;
  const STATUS = Object.freeze(['ativa', 'parcial', 'planejada']);
  const academias = new Map(), disciplinas = new Map();
  const erro = (m) => { throw new Error('Academia: ' + m); };
  const congela = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && !Object.isFrozen(v) && congela(v)); return Object.freeze(o); };

  function registrarAcademia(def) {
    if (!def || !ID.test(def.id || '')) erro('id de academia inválido: ' + (def && def.id));
    if (academias.has(def.id)) erro('academia já registrada: ' + def.id);
    if (!def.nome) erro('academia sem nome: ' + def.id);
    const a = congela({ id: def.id, nome: String(def.nome), resumo: String(def.resumo || ''), ordem: +def.ordem || 0, icone: String(def.icone || '') });
    academias.set(a.id, a);
    return a;
  }
  /** provedor = onde o conteúdo vive HOJE (módulo existente). Só descreve; não chama nada. */
  function registrarDisciplina(def) {
    if (!def || !ID_DISC.test(def.id || '')) erro('id de disciplina inválido: ' + (def && def.id));
    const academia = def.id.split('.')[0];
    if (!academias.has(academia)) erro('academia inexistente para ' + def.id);
    if (disciplinas.has(def.id)) erro('disciplina já registrada: ' + def.id);
    if (!STATUS.includes(def.status)) erro('status inválido em ' + def.id);
    const p = def.provedor || null;
    if (def.status !== 'planejada' && !p) erro('disciplina ativa sem provedor: ' + def.id);
    const d = congela({ id: def.id, academia, nome: String(def.nome || ''), status: def.status, ordem: +def.ordem || 0,
      provedor: p ? { tipo: String(p.tipo), vista: p.vista ? String(p.vista) : null, modulo: p.modulo ? String(p.modulo) : null, progresso: p.progresso ? String(p.progresso) : null } : null });
    disciplinas.set(d.id, d);
    return d;
  }
  const porOrdem = (a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id);
  const listarAcademias = () => [...academias.values()].sort(porOrdem);
  const listarDisciplinas = (academia) => [...disciplinas.values()].filter((d) => !academia || d.academia === academia).sort(porOrdem);
  const disciplina = (id) => disciplinas.get(id) || null;
  /** Chave de armazenamento local por dono e academia (IndexedDB/localStorage). Sem dono, não há chave. */
  function chave(owner, academia, nome) {
    const o = String(owner || '').trim();
    if (!o) erro('dono obrigatório para guardar dados do aluno');
    if (!academias.has(academia)) erro('academia inexistente: ' + academia);
    if (!/^[a-z0-9-]{1,40}$/.test(nome || '')) erro('nome de chave inválido: ' + nome);
    return 'academia:v' + VERSAO_CONTRATO + ':' + o + ':' + academia + ':' + nome;
  }
  /** Contrato de tela própria (Fase 3): montar(raiz, contexto) devolve uma função que desmonta tudo
   *  (timers, ouvintes, requisições). A Academia abre por cima do Diário e volta por ação explícita. */
  function validarTela(t) {
    return !!t && typeof t.montar === 'function' && typeof t.titulo === 'string' && t.titulo.length > 0;
  }
  const api = Object.freeze({ VERSAO_CONTRATO, STATUS, registrarAcademia, registrarDisciplina, listarAcademias, listarDisciplinas, disciplina, chave, validarTela });
  if (typeof module === 'object' && module.exports) module.exports = api;
  w.DiarioAcademia = api;
})(typeof window !== 'undefined' ? window : globalThis);
/* v1658 — Financial Academy · catálogo inicial. Só registra o que JÁ existe em Estudos (provedores) e as
 * disciplinas previstas (status "planejada", sem conteúdo). Não move dados, não muda ids existentes.
 * provedor.vista = valor de ESV da aba Estudos que abre o módulo atual; provedor.progresso = onde o
 * progresso do aluno já está salvo hoje (continua lá; a Academia só lê).
 */
(function (w) {
  'use strict';
  const A = w.DiarioAcademia || (typeof require === 'function' ? require('./academia-core.js') : null);
  if (!A || A.listarAcademias().length) return; // já registrado
  const vista = (v, modulo, progresso) => ({ tipo: 'vista-estudos', vista: v, modulo, progresso });
  [
    { id: 'idiomas', nome: 'Language Academy', resumo: 'Idiomas do dia a dia e do mercado.', ordem: 1, icone: 'idiomas' },
    { id: 'fin', nome: 'Financial Academy', resumo: 'Formação completa no mercado financeiro.', ordem: 2, icone: 'fin' },
    { id: 'geral', nome: 'General Academy', resumo: 'Economia, faculdade e outras áreas.', ordem: 3, icone: 'geral' },
    { id: 'lab', nome: 'Research Lab', resumo: 'Simuladores educacionais, separados das operações.', ordem: 4, icone: 'lab' },
  ].forEach(A.registrarAcademia);
  const D = [
    ['idiomas.ingles', 'Inglês', 'ativa', vista('ing', 'EN_DATA', 'S.ax.en')],
    // Financial Academy: as 20 disciplinas pedidas, na ordem pedida, mais CNPI-T e Commodities que já existem.
    ['fin.macroeconomia', 'Macroeconomia', 'parcial', vista('econ', 'CentralEcoConteudo', 'S.centralEstudos')],
    ['fin.analise-fundamentalista', 'Análise fundamentalista', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.valuation', 'Valuation', 'planejada'],
    ['fin.analise-tecnica', 'Análise técnica', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.price-action', 'Price Action', 'planejada'],
    ['fin.wyckoff', 'Wyckoff', 'planejada'],
    ['fin.livermore', 'Livermore', 'planejada'],
    ['fin.elliott', 'Elliott', 'planejada'],
    ['fin.acoes-brasil', 'Investimentos em ações brasileiras', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.internacional', 'Investimentos internacionais', 'planejada'],
    ['fin.fiis', 'FIIs', 'planejada'],
    ['fin.opcoes-derivativos', 'Opções e derivativos', 'parcial', vista('liv', 'EST_DATA.BIB_HULL', 'S.ax.estFc')],
    ['fin.gestao-risco', 'Gestão de risco', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.psicologia', 'Psicologia do mercado', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.estatistica', 'Estatística e probabilidade', 'planejada'],
    ['fin.quant', 'Finanças quantitativas', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.backtesting', 'Backtesting e validação de estratégias', 'planejada'],
    ['fin.cripto', 'Criptomoedas', 'planejada'],
    ['fin.renda-fixa', 'Renda fixa', 'parcial', vista('liv', 'EST_DATA.BIB_RF', 'S.ax.estFc')],
    ['fin.historia-mercados', 'História dos mercados financeiros', 'planejada'],
    ['fin.cnpi-t', 'Certificação CNPI-T', 'ativa', vista('cnpi', 'CN_BANCO_DATA', 'S.cnpi')],
    ['fin.commodities', 'Universidade de Commodities', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['geral.economia-faculdade', 'Ciências Econômicas (faculdade)', 'ativa', vista('fac', null, 'S.ax.facPlano')],
    ['geral.laboratorio-economia', 'Laboratório de Economia', 'ativa', vista('eco', 'EconomiaLab', 'diario-laboratorio-universitario-v1')],
  ];
  D.forEach(([id, nome, status, provedor], i) => A.registrarDisciplina({ id, nome, status, provedor, ordem: i + 1 }));
})(typeof window !== 'undefined' ? window : globalThis);
/* v1659 — Financial Academy · tela própria (Fase 3).
 * - Abre em tela cheia por cima do Diário, com cabeçalho e navegação próprios; "Voltar ao Diário" e Esc fecham.
 * - Entrada: item "Financial Academy" na barra lateral do PC (#org-side) e no menu ☰ (#dt394-drawer).
 * - As disciplinas abrem as telas que já existem em Estudos (mesmo roteador data-dt397-view): nada é copiado,
 *   nenhum id muda e o progresso continua onde está. Ao chegar em Estudos pela Academia aparece "Voltar à Financial Academy".
 * - Só lê o estado (S.ax): não grava nada, não chama rede, não cria timer. Fechar remove a tela e todos os ouvintes dela.
 * - Não usa código do Terminal: só a ideia de tela independente.
 */
(function (w, doc) {
  'use strict';
  if (!w || !doc || w.DiarioAcademiaTela) return;
  const A = w.DiarioAcademia;
  if (!A) return;

  const ORIGEM = 'diario-fa-origem';
  const STATUS_TXT = { ativa: 'Ativa', parcial: 'Em construção', planejada: 'Planejada' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Math.round(+n || 0).toLocaleString('pt-BR');
  const ICONE = 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6';
  const svg = (d, t = 18) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

  /* ---------- dados: leitura pura do estado do Diário ---------- */
  function hoje() {
    try { if (typeof enHoje === 'function') return enHoje(); } catch {}
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  }
  function somaDias(dia, n) {
    const d = new Date(dia + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function estado() {
    let ax = {};
    try { ax = (typeof S !== 'undefined' && S && S.ax) || {}; } catch {}
    const en = ax.en || {};
    return {
      foco: Array.isArray(ax.foco) ? ax.foco : [],
      enMin: en.min && typeof en.min === 'object' ? en.min : {},
      enR: en.r && typeof en.r === 'object' ? en.r : {},
      rev: Array.isArray(ax.estRev) ? ax.estRev : [],
    };
  }
  function minutosPorDia(e, dias, fim) {
    const out = [];
    for (let i = dias - 1; i >= 0; i--) {
      const d = somaDias(fim, -i);
      let m = +e.enMin[d] || 0;
      for (const f of e.foco) if (f && f.d === d && +f.min > 0) m += +f.min;
      out.push({ d, min: Math.round(m) });
    }
    return out;
  }
  function resumo() {
    const e = estado(), h = hoje();
    const comEstudo = new Set();
    for (const f of e.foco) if (f && f.d && f.d <= h && +f.min > 0) comEstudo.add(f.d);
    for (const [d, m] of Object.entries(e.enMin)) if (d <= h && +m > 0) comEstudo.add(d);
    let dia = comEstudo.has(h) ? h : somaDias(h, -1), seq = 0;
    while (comEstudo.has(dia)) { seq++; dia = somaDias(dia, -1); }
    const semana = minutosPorDia(e, 7, h);
    const revIngles = Object.values(e.enR).filter((x) => x && x.next && x.next <= h).length;
    const revEstudos = e.rev.filter((x) => x && !x.feita && x.d && x.d <= h).length;
    const discs = A.listarDisciplinas();
    // última atividade: o dia mais recente entre Inglês e os outros estudos registrados
    const ultEn = Object.keys(e.enMin).filter((d) => d <= h && +e.enMin[d] > 0).sort().pop() || '';
    const ultFoco = e.foco.filter((f) => f && f.d && f.d <= h && +f.min > 0).sort((a, b) => String(a.d).localeCompare(String(b.d))).pop() || null;
    let continuar = null;
    if (ultEn && (!ultFoco || ultEn >= ultFoco.d)) continuar = { nome: 'Inglês', vista: 'ing', dia: ultEn };
    else if (ultFoco) continuar = { nome: String(ultFoco.n || 'Estudos'), vista: 'est', dia: ultFoco.d };
    return {
      hoje: h,
      sequencia: seq,
      minSemana: semana.reduce((s, x) => s + x.min, 0),
      semana,
      revisoes: revIngles + revEstudos,
      revIngles,
      revEstudos,
      ativas: discs.filter((d) => d.status === 'ativa').length,
      total: discs.length,
      continuar,
    };
  }

  /* ---------- estilos (identidade do Diário: fundo #08090D, âmbar único de ação) ---------- */
  const CSS = `
html.fa-aberta,html.fa-aberta body{overflow:hidden!important}
#fa-root{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#08090D radial-gradient(1200px 600px at 10% -10%,rgba(245,158,11,.07),transparent 60%) fixed;color:#E2E8F0;font:inherit;overflow:hidden;overscroll-behavior:contain}
#fa-root *{box-sizing:border-box}
#fa-root .fa-top{flex:0 0 auto;display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top,0px)) 16px 10px;background:rgba(9,11,17,.86);border-bottom:1px solid rgba(255,255,255,.08)}
#fa-root .fa-top h1{margin:0;font-size:18px;line-height:1.25;font-weight:700;color:#FFFFFF;flex:1 1 auto;min-width:0}
#fa-root .fa-top h1 small{display:block;font-size:12px;font-weight:500;color:#94A3B8}
#fa-root button{font:inherit;cursor:pointer;touch-action:manipulation}
#fa-root .fa-voltar{flex:0 0 auto;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#E2E8F0;font-size:14px;font-weight:600;display:inline-flex;align-items:center;gap:6px}
#fa-root :focus-visible{outline:2px solid #FBBF24;outline-offset:2px}
#fa-root .fa-seg{display:flex;gap:6px;flex-wrap:wrap;padding:10px 16px 0}
#fa-root .fa-seg button{min-height:40px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#CBD5E1;font-size:14px;font-weight:600}
#fa-root .fa-seg button[aria-pressed=true]{background:rgba(245,158,11,.16);border-color:rgba(251,191,36,.5);color:#FDE68A}
#fa-root .fa-main{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overflow-anchor:none;padding:14px 16px calc(24px + env(safe-area-inset-bottom,0px))}
#fa-root .fa-wrap{width:100%;max-width:none;display:grid;gap:14px;align-content:start}
#fa-root .fa-card{background:rgba(20,24,36,.86);border:1px solid rgba(255,255,255,.08);border-top-color:rgba(255,255,255,.14);border-radius:16px;padding:16px;min-width:0}
#fa-root .fa-card h2{margin:0 0 10px;font-size:16px;line-height:1.3;color:#E2E8F0}
#fa-root .fa-mut{color:#94A3B8;font-size:13px;line-height:1.45;margin:0}
#fa-root .fa-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#fa-root .fa-kpi{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:12px;min-width:0}
#fa-root .fa-kpi b{display:block;font-size:24px;line-height:1.15;color:#FFFFFF;font-variant-numeric:tabular-nums}
#fa-root .fa-kpi span{display:block;font-size:12px;color:#94A3B8;margin-top:4px}
#fa-root .fa-primario{min-height:44px;padding:0 18px;border-radius:10px;border:0;background:linear-gradient(180deg,#FBBF24,#F59E0B);color:#1B1204;font-size:15px;font-weight:700;box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}
#fa-root .fa-sec{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#E2E8F0;font-size:14px;font-weight:600}
#fa-root .fa-cont{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
#fa-root .fa-cont strong{display:block;font-size:18px;color:#FFFFFF;margin-bottom:4px}
#fa-root .fa-barras{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;align-items:end;height:150px;margin:6px 0 0;padding:0;list-style:none}
#fa-root .fa-barras li{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%;min-width:0}
#fa-root .fa-barras i{display:block;width:100%;max-width:36px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,rgba(251,191,36,.85),rgba(245,158,11,.45));min-height:2px}
#fa-root .fa-barras i.zero{background:rgba(255,255,255,.08)}
#fa-root .fa-barras b{font-size:12px;color:#E2E8F0;font-variant-numeric:tabular-nums}
#fa-root .fa-barras span{font-size:11px;color:#94A3B8}
#fa-root .fa-acads{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
#fa-root .fa-acad{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px;min-width:0}
#fa-root .fa-acad strong{font-size:16px;color:#FFFFFF}
#fa-root .fa-acad .fa-sec{align-self:flex-start}
#fa-root .fa-lista{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:0;padding:0;list-style:none}
#fa-root .fa-disc{display:flex;align-items:center;gap:10px;justify-content:space-between;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:10px 12px;min-height:56px;min-width:0}
#fa-root .fa-disc div{min-width:0}
#fa-root .fa-disc strong{display:block;font-size:15px;color:#E2E8F0;line-height:1.3}
#fa-root .fa-tag{display:inline-block;margin-top:3px;font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.12);color:#CBD5E1}
#fa-root .fa-tag.ativa{border-color:rgba(16,185,129,.45);color:#6EE7B7}
#fa-root .fa-tag.parcial{border-color:rgba(251,191,36,.4);color:#FDE68A}
#fa-root .fa-ia{font-size:12px;color:#94A3B8}
@media (min-width:700px){#fa-root .fa-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}#fa-root .fa-acads{grid-template-columns:repeat(2,minmax(0,1fr))}#fa-root .fa-lista{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1100px){#fa-root .fa-top,#fa-root .fa-seg,#fa-root .fa-main{padding-left:32px;padding-right:32px}#fa-root .fa-painel{grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch}#fa-root .fa-painel>.fa-larga{grid-column:1/-1}#fa-root .fa-acads{grid-template-columns:repeat(4,minmax(0,1fr))}#fa-root .fa-lista{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (prefers-reduced-motion:reduce){#fa-root *{transition:none!important;animation:none!important}}
.fa-entrada-volta{display:flex;margin:0 0 10px}
.fa-entrada-volta button{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(251,191,36,.4);background:rgba(245,158,11,.1);color:#FDE68A;font-size:14px;font-weight:600;cursor:pointer}
`;
  function estilos() {
    if (doc.getElementById('fa-css')) return;
    const st = doc.createElement('style');
    st.id = 'fa-css';
    st.textContent = CSS;
    doc.head.append(st);
  }

  /* ---------- telas internas ---------- */
  const DIA_SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const nomeDia = (d) => DIA_SEM[new Date(d + 'T12:00:00Z').getUTCDay()];
  const dataCurta = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
  function saudacao() {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }
  function btnDisciplina(d, rotulo, classe) {
    const v = d.provedor && d.provedor.vista;
    if (!v) return '';
    return `<button type="button" class="${classe}" data-fa-ir="${esc(d.id)}" data-dt397-view="${esc(v)}" aria-label="${esc(rotulo + ': ' + d.nome)}">${esc(rotulo)}</button>`;
  }
  function htmlPainel(r) {
    const max = Math.max(1, ...r.semana.map((x) => x.min));
    const barras = r.semana.map((x) => {
      const alt = x.min ? Math.max(4, Math.round((x.min / max) * 100)) : 2;
      return `<li aria-label="${esc(nomeDia(x.d) + ' ' + dataCurta(x.d) + ': ' + x.min + ' minutos')}"><b>${num(x.min)}</b><i class="${x.min ? '' : 'zero'}" style="height:${alt}%"></i><span>${esc(nomeDia(x.d))}</span></li>`;
    }).join('');
    const cont = r.continuar
      ? `<div class="fa-cont"><div><strong>${esc(r.continuar.nome)}</strong><p class="fa-mut">Último estudo em ${esc(dataCurta(r.continuar.dia))}.</p></div><button type="button" class="fa-primario" data-fa-ir="continuar" data-dt397-view="${esc(r.continuar.vista)}">Continuar</button></div>`
      : `<div class="fa-cont"><div><strong>Inglês</strong><p class="fa-mut">Nenhum estudo registrado ainda. O Inglês é um bom começo.</p></div><button type="button" class="fa-primario" data-fa-ir="continuar" data-dt397-view="ing">Começar</button></div>`;
    const acads = A.listarAcademias().map((a) => {
      const ds = A.listarDisciplinas(a.id), at = ds.filter((d) => d.status === 'ativa').length, pa = ds.filter((d) => d.status === 'parcial').length;
      return `<div class="fa-acad"><strong>${esc(a.nome)}</strong><p class="fa-mut">${esc(a.resumo)}</p><p class="fa-mut">${num(ds.length)} disciplinas · ${num(at)} ativas · ${num(pa)} em construção</p><button type="button" class="fa-sec" data-fa-acad="${esc(a.id)}">Ver disciplinas</button></div>`;
    }).join('');
    return `<div class="fa-wrap fa-painel">
<section class="fa-card fa-larga" aria-labelledby="fa-h-resumo"><h2 id="fa-h-resumo">${esc(saudacao())}. Seu estudo até hoje</h2><div class="fa-kpis">
<div class="fa-kpi"><b>${num(r.sequencia)}</b><span>${r.sequencia === 1 ? 'dia seguido de estudo' : 'dias seguidos de estudo'}</span></div>
<div class="fa-kpi"><b>${num(r.minSemana)}</b><span>minutos nos últimos 7 dias</span></div>
<div class="fa-kpi"><b>${num(r.revisoes)}</b><span>revisões para hoje (Inglês ${num(r.revIngles)}, estudos ${num(r.revEstudos)})</span></div>
<div class="fa-kpi"><b>${num(r.ativas)} de ${num(r.total)}</b><span>disciplinas já com conteúdo</span></div>
</div></section>
<section class="fa-card" aria-labelledby="fa-h-cont"><h2 id="fa-h-cont">Continuar de onde parou</h2>${cont}</section>
<section class="fa-card" aria-labelledby="fa-h-sem"><h2 id="fa-h-sem">Minutos de estudo por dia</h2><ul class="fa-barras">${barras}</ul></section>
<section class="fa-card fa-larga" aria-labelledby="fa-h-acad"><h2 id="fa-h-acad">Academias</h2><div class="fa-acads">${acads}</div></section>
</div>`;
  }
  function htmlDisciplinas(filtro) {
    const acads = A.listarAcademias();
    const chips = [['', 'Todas']].concat(acads.map((a) => [a.id, a.nome]))
      .map(([id, nome]) => `<button type="button" class="fa-sec" data-fa-filtro="${esc(id)}" aria-pressed="${filtro === id}">${esc(nome)}</button>`).join('');
    const blocos = acads.filter((a) => !filtro || a.id === filtro).map((a) => {
      const itens = A.listarDisciplinas(a.id).map((d) => `<li class="fa-disc"><div><strong>${esc(d.nome)}</strong><span class="fa-tag ${esc(d.status)}">${esc(STATUS_TXT[d.status] || d.status)}</span></div>${d.status === 'planejada' ? '' : btnDisciplina(d, 'Abrir', 'fa-sec')}</li>`).join('');
      return `<section class="fa-card" aria-labelledby="fa-h-${esc(a.id)}"><h2 id="fa-h-${esc(a.id)}">${esc(a.nome)}</h2><ul class="fa-lista">${itens}</ul></section>`;
    }).join('');
    return `<div class="fa-wrap"><div class="fa-seg" role="group" aria-label="Filtrar por academia" style="padding:0">${chips}</div>${blocos}<p class="fa-mut">Disciplinas em construção abrem o conteúdo que já existe em Estudos. As planejadas ainda não têm conteúdo.</p></div>`;
  }

  /* ---------- montagem: contrato DiarioAcademia.validarTela ---------- */
  const TELA = {
    titulo: 'Financial Academy',
    montar(raiz, ctx) {
      let secao = (ctx && ctx.secao) || 'painel', filtro = (ctx && ctx.filtro) || '';
      raiz.innerHTML = `<header class="fa-top"><button type="button" class="fa-voltar" data-fa-fechar aria-label="Voltar ao Diário">${svg('M15 18l-6-6 6-6')}<span>Voltar ao Diário</span></button><h1 id="fa-titulo" tabindex="-1">Financial Academy<small>Sua formação no mercado financeiro</small></h1></header>
<div class="fa-seg" role="group" aria-label="Seções da Academia"><button type="button" data-fa-secao="painel">Painel</button><button type="button" data-fa-secao="disc">Disciplinas</button></div>
<div class="fa-main" id="fa-main"></div>`;
      const main = raiz.querySelector('#fa-main');
      const pinta = () => {
        raiz.querySelectorAll('[data-fa-secao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.faSecao === secao)));
        main.innerHTML = secao === 'disc' ? htmlDisciplinas(filtro) : htmlPainel(resumo());
        main.scrollTop = 0;
      };
      const clique = (ev) => {
        const t = ev.target.closest && ev.target.closest('button');
        if (!t || !raiz.contains(t)) return;
        if (t.hasAttribute('data-fa-fechar')) { ev.preventDefault(); ctx.fechar(); return; }
        if (t.dataset.faSecao) { secao = t.dataset.faSecao; pinta(); return; }
        if (t.dataset.faAcad != null) { secao = 'disc'; filtro = t.dataset.faAcad; pinta(); return; }
        if (t.dataset.faFiltro != null) { filtro = t.dataset.faFiltro; pinta(); return; }
      };
      // "Abrir"/"Continuar": o roteador de Estudos (data-dt397-view) ouve o documento na captura e para a propagação,
      // então a Academia marca a saída antes dele, na captura da janela, e deixa o clique seguir até o roteador.
      const ir = (ev) => {
        const t = ev.target.closest && ev.target.closest('[data-fa-ir]');
        if (t && raiz.contains(t)) ctx.irPara();
      };
      raiz.addEventListener('click', clique);
      w.addEventListener('click', ir, true);
      pinta();
      return () => { raiz.removeEventListener('click', clique); w.removeEventListener('click', ir, true); raiz.innerHTML = ''; };
    },
  };
  if (!A.validarTela(TELA)) return;

  /* ---------- abrir / fechar ---------- */
  let raiz = null, desmonta = null, quemAbriu = null;
  function teclas(ev) {
    if (!raiz) return;
    if (ev.key === 'Escape') { ev.preventDefault(); fechar(); return; }
    if (ev.key !== 'Tab') return;
    const foco = [...raiz.querySelectorAll('button:not([disabled]),[href],[tabindex]:not([tabindex="-1"])')].filter((n) => n.getClientRects().length);
    if (!foco.length) return;
    const pri = foco[0], ult = foco[foco.length - 1];
    if (ev.shiftKey && (doc.activeElement === pri || !raiz.contains(doc.activeElement))) { ev.preventDefault(); ult.focus(); }
    else if (!ev.shiftKey && doc.activeElement === ult) { ev.preventDefault(); pri.focus(); }
  }
  function abrir(opcoes) {
    if (raiz) return;
    estilos();
    fechaMenu();
    quemAbriu = doc.activeElement;
    raiz = doc.createElement('div');
    raiz.id = 'fa-root';
    raiz.setAttribute('role', 'dialog');
    raiz.setAttribute('aria-modal', 'true');
    raiz.setAttribute('aria-labelledby', 'fa-titulo');
    doc.body.append(raiz);
    doc.documentElement.classList.add('fa-aberta');
    try { w.sessionStorage.removeItem(ORIGEM); } catch {}
    desmonta = TELA.montar(raiz, Object.assign({}, opcoes, { fechar: () => fechar(), irPara: () => sair() }));
    doc.addEventListener('keydown', teclas, true);
    try { raiz.querySelector('#fa-titulo').focus({ preventScroll: true }); } catch {}
  }
  function fechar(restaurar = true) {
    if (!raiz) return;
    doc.removeEventListener('keydown', teclas, true);
    try { desmonta && desmonta(); } catch {}
    raiz.remove();
    raiz = null; desmonta = null;
    doc.documentElement.classList.remove('fa-aberta');
    const q = quemAbriu; quemAbriu = null;
    if (restaurar) {
      voltaEmEstudos();
      if (q && q.isConnected && typeof q.focus === 'function') { try { q.focus({ preventScroll: true }); } catch {} }
    }
  }
  // Abrir uma disciplina: marca a origem e fecha depois que o roteador de Estudos tratou o clique.
  function sair() {
    try { w.sessionStorage.setItem(ORIGEM, '1'); } catch {}
    w.setTimeout(() => { fechar(false); voltaEmEstudos(); }, 0);
  }
  function fechaMenu() {
    const d = doc.getElementById('dt394-drawer');
    if (d && !d.hidden) d.querySelector('[data-dt394-close]')?.click();
  }

  /* ---------- entrada no Diário e volta a partir de Estudos ---------- */
  function botaoEntrada(base) {
    const b = doc.createElement('button');
    b.type = 'button';
    if (base && base.className) b.className = base.className.replace(/\b(active|on)\b/g, '').trim();
    b.dataset.faAbrir = '1';
    b.dataset.orgRota = 'academia';
    b.title = 'Financial Academy';
    b.setAttribute('aria-label', 'Financial Academy');
    b.innerHTML = svg(ICONE) + '<span>Financial Academy</span>';
    return b;
  }
  function entradas() {
    const lado = doc.querySelector('#org-side [data-org-rota="term"]');
    if (lado && !doc.querySelector('#org-side [data-fa-abrir]')) lado.after(botaoEntrada(lado));
    const menu = doc.querySelector('#dt394-drawer [data-dt393-route="term"]');
    if (menu && !doc.querySelector('#dt394-drawer [data-fa-abrir]')) menu.after(botaoEntrada(menu));
  }
  function voltaEmEstudos() {
    let ativa = false;
    try { ativa = w.sessionStorage.getItem(ORIGEM) === '1'; } catch {}
    let t = '';
    try { t = typeof tab !== 'undefined' ? tab : ''; } catch {}
    if (ativa && t !== 'estudos') { try { w.sessionStorage.removeItem(ORIGEM); } catch {} ativa = false; }
    const app = doc.querySelector('#app:not(.v503-fantasma)');
    const ja = app && app.querySelector(':scope > .fa-entrada-volta');
    if (!ativa || !app) { if (ja) ja.remove(); return; }
    if (ja) return;
    estilos();
    const barra = doc.createElement('div');
    barra.className = 'fa-entrada-volta';
    barra.innerHTML = `<button type="button" data-fa-abrir="1">${svg('M15 18l-6-6 6-6', 16)} Voltar à Financial Academy</button>`;
    app.prepend(barra);
  }
  doc.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-fa-abrir]');
    if (!b || (raiz && raiz.contains(b))) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    abrir();
  }, true);
  const aoRender = () => { entradas(); if (!raiz) voltaEmEstudos(); };
  w.addEventListener('diario:render', aoRender);
  doc.addEventListener('click', (ev) => { if (ev.target.closest && ev.target.closest('[data-dt393-action="menu"]')) w.requestAnimationFrame(entradas); });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', aoRender, { once: true }); else aoRender();

  w.DiarioAcademiaTela = Object.freeze({ abrir, fechar: () => fechar(), aberta: () => !!raiz, resumo, VERSAO: 1659 });
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
