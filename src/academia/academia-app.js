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
/* v1660 — Financial Academy dentro da aba Estudos (correção pedida pelo Luciano em 21/12/2026: nada de aba ou tela nova).
 * - A aba Estudos passa a se chamar Financial Academy (só o nome exibido; a rota, os ids e os dados continuam "estudos").
 * - O painel da Academia é o topo da tela inicial da aba (Hoje), montado no próprio render de Estudos (painelHtml).
 * - As disciplinas abrem as telas que já existem (mesmo roteador data-dt397-view): nada é copiado e nenhum id muda.
 * - Só lê o estado (S.ax): não grava nada, não chama rede, não cria timer nem ouvinte.
 */
(function (w, doc) {
  'use strict';
  if (!w || w.DiarioAcademiaTela) return;
  const A = w.DiarioAcademia;
  if (!A) return;

  const STATUS_TXT = { ativa: 'Ativa', parcial: 'Em construção', planejada: 'Planejada' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Math.round(+n || 0).toLocaleString('pt-BR');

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

  /* ---------- estilos (identidade do Diário: âmbar único de ação, sem vidro em cartões roláveis) ---------- */
  const CSS = `
.fa-acad{display:grid;gap:12px;margin:0 0 14px;grid-column:1/-1;min-width:0;overflow-anchor:none}
.fa-acad *{box-sizing:border-box}
.fa-acad .fa-card{background:rgba(20,24,36,.86);border:1px solid rgba(255,255,255,.08);border-top-color:rgba(255,255,255,.14);border-radius:16px;padding:16px;min-width:0}
.fa-acad h2{margin:0 0 10px;font-size:16px;line-height:1.3;color:#E2E8F0}
.fa-acad .fa-mut{color:#94A3B8;font-size:13px;line-height:1.45;margin:0}
.fa-acad .fa-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.fa-acad .fa-kpi{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:12px;min-width:0}
.fa-acad .fa-kpi b{display:block;font-size:24px;line-height:1.15;color:#FFFFFF;font-variant-numeric:tabular-nums}
.fa-acad .fa-kpi span{display:block;font-size:12px;color:#94A3B8;margin-top:4px}
.fa-acad button{font:inherit;cursor:pointer;touch-action:manipulation}
.fa-acad :focus-visible{outline:2px solid #FBBF24;outline-offset:2px}
.fa-acad .fa-primario{min-height:44px;padding:0 18px;border-radius:10px;border:0;background:linear-gradient(180deg,#FBBF24,#F59E0B);color:#1B1204;font-size:15px;font-weight:700;box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}
.fa-acad .fa-sec{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#E2E8F0;font-size:14px;font-weight:600}
.fa-acad .fa-cont{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.fa-acad .fa-cont strong{display:block;font-size:18px;color:#FFFFFF;margin-bottom:4px}
.fa-acad .fa-barras{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;align-items:end;height:150px;margin:6px 0 0;padding:0;list-style:none}
.fa-acad .fa-barras li{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%;min-width:0}
.fa-acad .fa-barras i{display:block;width:100%;max-width:36px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,rgba(251,191,36,.85),rgba(245,158,11,.45));min-height:2px}
.fa-acad .fa-barras i.zero{background:rgba(255,255,255,.08)}
.fa-acad .fa-barras b{font-size:12px;color:#E2E8F0;font-variant-numeric:tabular-nums}
.fa-acad .fa-barras span{font-size:11px;color:#94A3B8}
.fa-acad .fa-acads{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.fa-acad .fa-acad-item{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px;min-width:0}
.fa-acad .fa-acad-item strong{font-size:16px;color:#FFFFFF}
.fa-acad details>summary{min-height:40px;display:flex;align-items:center;gap:6px;cursor:pointer;color:#FDE68A;font-weight:600;font-size:14px;list-style:none}
.fa-acad details>summary::-webkit-details-marker{display:none}
.fa-acad details>summary::before{content:"›";display:inline-block;transition:transform .15s}
.fa-acad details[open]>summary::before{transform:rotate(90deg)}
.fa-acad .fa-lista{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:8px 0 0;padding:0;list-style:none}
.fa-acad .fa-disc{display:flex;align-items:center;gap:10px;justify-content:space-between;background:rgba(0,0,0,.18);border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:8px 10px;min-height:52px;min-width:0}
.fa-acad .fa-disc div{min-width:0}
.fa-acad .fa-disc strong{display:block;font-size:14px;color:#E2E8F0;line-height:1.3;font-weight:600}
.fa-acad .fa-tag{display:inline-block;margin-top:3px;font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.12);color:#CBD5E1}
.fa-acad .fa-tag.ativa{border-color:rgba(16,185,129,.45);color:#6EE7B7}
.fa-acad .fa-tag.parcial{border-color:rgba(251,191,36,.4);color:#FDE68A}
@media (min-width:700px){.fa-acad .fa-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}.fa-acad .fa-acads{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1100px){.fa-acad{grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch}.fa-acad>.fa-larga{grid-column:1/-1}.fa-acad .fa-acads{grid-template-columns:repeat(4,minmax(0,1fr))}}
/* Regras gerais de botões do app (#app button, .card button) encolhiam alguns controles no celular: área de toque garantida. */
#app .fa-acad .fa-sec,#app .fa-acad .fa-primario,#app .fa-acad details>summary{min-height:44px!important;box-sizing:border-box!important;padding-top:0!important;padding-bottom:0!important}
#app .fa-acad .fa-sec,#app .fa-acad .fa-primario{display:inline-flex!important;align-items:center!important;justify-content:center!important;line-height:1.2!important}
/* Base do novo visual da aba (Financial Academy): só aparência, nenhum id, rota ou dado muda.
   PC (>= 1100 px): navegação das seções numa coluna à esquerda, como plataforma de cursos; conteúdo à direita, na largura toda. */
html:root body #app .dt397-studies.dt-est-interno .dt397-panel{border-radius:16px!important;background:rgba(20,24,36,.86)!important;border:1px solid rgba(255,255,255,.08)!important;border-top-color:rgba(255,255,255,.14)!important}
html:root body #app .dt397-studies.dt-est-interno nav.dt397-category .dt397-chip.on{background:rgba(245,158,11,.16)!important;border-color:rgba(251,191,36,.5)!important;color:#FDE68A!important}
html:root body #app .dt397-studies.dt-est-interno .v596-sub>button.on{background:rgba(245,158,11,.16)!important;border-color:rgba(251,191,36,.5)!important;color:#FDE68A!important}
@media (min-width:1100px){
 html:root body #app .dt397-studies.dt-est-interno{display:grid!important;grid-template-columns:232px minmax(0,1fr)!important;column-gap:20px!important;row-gap:0!important;max-width:none!important;margin-inline:0!important;align-items:start!important}
 html:root body #app .dt397-studies.dt-est-interno>*{grid-column:2!important;min-width:0;margin-bottom:12px}
 html:root body #app .dt397-studies.dt-est-interno>.dt401-category-shell{grid-column:1!important;grid-row:1 / span 30!important;display:block!important;position:sticky!important;top:12px;margin:0!important;align-self:start}
 html:root body #app .dt397-studies.dt-est-interno>.dt401-category-shell nav.dt397-category{display:flex!important;flex-direction:column!important;gap:4px!important;padding:12px 10px!important;background:rgba(20,24,36,.86)!important;border:1px solid rgba(255,255,255,.08)!important;border-top-color:rgba(255,255,255,.14)!important;border-radius:16px!important;grid-template-columns:none!important}
 html:root body #app .dt397-studies.dt-est-interno>.dt401-category-shell nav.dt397-category::before{content:"Financial Academy";display:block;font-size:15px;font-weight:800;color:#FFFFFF;padding:4px 10px 10px;margin-bottom:4px;border-bottom:1px solid rgba(255,255,255,.08)}
 html:root body #app .dt397-studies.dt-est-interno>.dt401-category-shell nav.dt397-category .dt397-chip{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:10px!important;width:100%!important;min-height:44px!important;padding:0 12px!important;border-radius:10px!important;background:transparent!important;border:1px solid transparent!important;color:#CBD5E1!important;font-size:14px!important;font-weight:600!important;text-align:left!important}
 html:root body #app .dt397-studies.dt-est-interno>.dt401-category-shell nav.dt397-category .dt397-chip.on{background:rgba(245,158,11,.14)!important;border-color:rgba(251,191,36,.35)!important;color:#FDE68A!important}
}
@media (prefers-reduced-motion:reduce){.fa-acad *{transition:none!important;animation:none!important}}
`;
  function estilos() {
    if (!doc || doc.getElementById('fa-css')) return;
    const st = doc.createElement('style');
    st.id = 'fa-css';
    st.textContent = CSS;
    doc.head.append(st);
  }

  /* ---------- painel ---------- */
  const DIA_SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const nomeDia = (d) => DIA_SEM[new Date(d + 'T12:00:00Z').getUTCDay()];
  const dataCurta = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
  function saudacao() {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }
  function btnDisciplina(d) {
    const v = d.provedor && d.provedor.vista;
    if (!v || d.status === 'planejada') return '';
    return `<button type="button" class="fa-sec" data-dt397-view="${esc(v)}" aria-label="${esc('Abrir: ' + d.nome)}">Abrir</button>`;
  }
  function painelHtml() {
    estilos();
    let r;
    try { r = resumo(); } catch { return ''; }
    const max = Math.max(1, ...r.semana.map((x) => x.min));
    const barras = r.semana.map((x) => {
      const alt = x.min ? Math.max(4, Math.round((x.min / max) * 100)) : 2;
      return `<li aria-label="${esc(nomeDia(x.d) + ' ' + dataCurta(x.d) + ': ' + x.min + ' minutos')}"><b>${num(x.min)}</b><i class="${x.min ? '' : 'zero'}" style="height:${alt}%"></i><span>${esc(nomeDia(x.d))}</span></li>`;
    }).join('');
    const cont = r.continuar
      ? `<div class="fa-cont"><div><strong>${esc(r.continuar.nome)}</strong><p class="fa-mut">Último estudo em ${esc(dataCurta(r.continuar.dia))}.</p></div><button type="button" class="fa-primario" data-dt397-view="${esc(r.continuar.vista)}">Continuar</button></div>`
      : `<div class="fa-cont"><div><strong>Inglês</strong><p class="fa-mut">Nenhum estudo registrado ainda. O Inglês é um bom começo.</p></div><button type="button" class="fa-primario" data-dt397-view="ing">Começar</button></div>`;
    const acads = A.listarAcademias().map((a) => {
      const ds = A.listarDisciplinas(a.id), at = ds.filter((d) => d.status === 'ativa').length, pa = ds.filter((d) => d.status === 'parcial').length;
      const itens = ds.map((d) => `<li class="fa-disc"><div><strong>${esc(d.nome)}</strong><span class="fa-tag ${esc(d.status)}">${esc(STATUS_TXT[d.status] || d.status)}</span></div>${btnDisciplina(d)}</li>`).join('');
      return `<div class="fa-acad-item"><strong>${esc(a.nome)}</strong><p class="fa-mut">${esc(a.resumo)}</p><p class="fa-mut">${num(ds.length)} disciplinas · ${num(at)} ativas · ${num(pa)} em construção</p><details data-fa-acad="${esc(a.id)}"><summary>Ver disciplinas</summary><ul class="fa-lista">${itens}</ul></details></div>`;
    }).join('');
    return `<section class="fa-acad" aria-label="Painel da Financial Academy">
<section class="fa-card fa-larga" aria-labelledby="fa-h-resumo"><h2 id="fa-h-resumo">${esc(saudacao())}. Seu estudo até hoje</h2><div class="fa-kpis">
<div class="fa-kpi"><b>${num(r.sequencia)}</b><span>${r.sequencia === 1 ? 'dia seguido de estudo' : 'dias seguidos de estudo'}</span></div>
<div class="fa-kpi"><b>${num(r.minSemana)}</b><span>minutos nos últimos 7 dias</span></div>
<div class="fa-kpi"><b>${num(r.revisoes)}</b><span>revisões para hoje (Inglês ${num(r.revIngles)}, estudos ${num(r.revEstudos)})</span></div>
<div class="fa-kpi"><b>${num(r.ativas)} de ${num(r.total)}</b><span>disciplinas já com conteúdo</span></div>
</div></section>
<section class="fa-card" aria-labelledby="fa-h-cont"><h2 id="fa-h-cont">Continuar de onde parou</h2>${cont}</section>
<section class="fa-card" aria-labelledby="fa-h-sem"><h2 id="fa-h-sem">Minutos de estudo por dia</h2><ul class="fa-barras">${barras}</ul></section>
<section class="fa-card fa-larga" aria-labelledby="fa-h-acad"><h2 id="fa-h-acad">Academias</h2><div class="fa-acads">${acads}</div></section>
</section>`;
  }
  // Contrato de tela do núcleo (DiarioAcademia.validarTela): a tela da Academia é o painel desta aba.
  const TELA = { titulo: 'Financial Academy', montar(raiz) { raiz.innerHTML = painelHtml(); return () => { raiz.innerHTML = ''; }; } };
  if (!A.validarTela(TELA)) return;

  w.DiarioAcademiaTela = Object.freeze({ painelHtml, resumo, tela: TELA, NOME: 'Financial Academy', VERSAO: 1660 });
  estilos(); // o visual da aba vale em todas as telas de Estudos, não só no painel
  // O pacote carrega depois das camadas: se a aba já está aberta, refaz a tela uma vez para o painel aparecer.
  try { if (doc && typeof tab !== 'undefined' && tab === 'estudos' && typeof render === 'function') w.requestAnimationFrame(() => render()); } catch {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
