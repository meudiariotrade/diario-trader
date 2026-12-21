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
    ['fin.analise-fundamentalista', 'Análise fundamentalista', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.valuation', 'Valuation & Preço Justo', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.analise-tecnica', 'Análise técnica', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.price-action', 'Price Action & Contexto', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.wyckoff', 'Wyckoff & Estrutura', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.livermore', 'Livermore', 'planejada'],
    ['fin.elliott', 'Elliott', 'planejada'],
    ['fin.acoes-brasil', 'Investimentos em ações brasileiras', 'parcial', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.internacional', 'Investimentos internacionais', 'planejada'],
    ['fin.fiis', 'FIIs', 'planejada'],
    ['fin.opcoes-derivativos', 'Opções e derivativos', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
    ['fin.gestao-risco', 'Gestão de risco', 'ativa', vista('estd', 'DiarioAcademiaMercado', 'diario-academia-v1140')],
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
    ['lab.cnpi-simulado', 'Simulados CNPI-T', 'ativa', vista('cnpi', 'CN_BANCO_DATA', 'S.cnpi')],
    ['lab.treino-mercado', 'Treino de mercado', 'ativa', vista('treino', null, null)],
    ['lab.replay', 'Replay de mercado', 'ativa', vista('rpy', null, null)],
    ['lab.economia', 'Laboratório econômico', 'ativa', vista('eco', 'EconomiaLab', 'diario-laboratorio-universitario-v1')],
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
  // v1664: nomes vindos de registros antigos podem trazer um id interno (ex.: "Mentor PDF · fa7e96e8-..."); mostra só o nome.
  function limparNome(n) {
    return String(n || '').replace(/[·\-–:]?\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{4,}\S*/gi, '').replace(/\s{2,}/g, ' ').replace(/[\s·\-–:]+$/, '').trim();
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
    else if (ultFoco) continuar = { nome: limparNome(ultFoco.n) || 'Estudos', vista: 'est', dia: ultFoco.d };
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

  /* ---------- estilos ----------
     Identidade do Diário: âmbar único de ação, sem neon e sem vidro. As cores vêm de variáveis,
     então o mesmo desenho vale no modo escuro e no modo claro (html[data-v427-tema=claro]). */
  const P = 'html:root body #app#app#app .dt397-studies.dt-est-interno';
  const PC = 'html:root[data-v427-tema=claro] body #app#app#app .dt397-studies.dt-est-interno';
  const CSS = `
${P},.fa-acad{--fa-bg:#0A0E15;--fa-side:#0D121B;--fa-card:#101622;--fa-card2:#161E2E;--fa-bd:rgba(255,255,255,.08);--fa-bdt:rgba(255,255,255,.14);--fa-tx:#F3F5F9;--fa-tx2:#CBD5E1;--fa-mut:#9AA5B8;--fa-acc:#E5A93C;--fa-acctx:#FDE68A;--fa-accbg:rgba(245,158,11,.12);--fa-accbd:rgba(245,158,11,.35);--fa-trk:rgba(255,255,255,.08);--fa-ok:#10B981;--fa-sky:#38BDF8;--fa-hero:linear-gradient(135deg,#1D1810 0%,#101622 60%,#0D121B 100%);--fa-sombra:0 10px 26px rgba(0,0,0,.28)}
${PC},html[data-v427-tema=claro] .fa-acad{--fa-bg:#F5F2EA;--fa-side:#EFECE2;--fa-card:#FFFFFF;--fa-card2:#F2EFE6;--fa-bd:rgba(18,22,31,.10);--fa-bdt:rgba(18,22,31,.16);--fa-tx:#12161F;--fa-tx2:#2D3545;--fa-mut:#525B6C;--fa-acc:#B45309;--fa-acctx:#92400E;--fa-accbg:rgba(217,119,6,.10);--fa-accbd:rgba(180,83,9,.32);--fa-trk:rgba(18,22,31,.08);--fa-ok:#059669;--fa-sky:#0284C7;--fa-hero:linear-gradient(135deg,#FFF6E3 0%,#FFFDF8 58%,#FFFFFF 100%);--fa-sombra:0 6px 20px rgba(18,22,31,.06)}
.fa-acad{display:grid;gap:14px;margin:0 0 16px;grid-column:1/-1;min-width:0;overflow-anchor:none;color:var(--fa-tx)}
.fa-acad *{box-sizing:border-box}
.fa-acad .fa-card{background:var(--fa-card);border:1px solid var(--fa-bd);border-top-color:var(--fa-bdt);border-radius:16px;padding:18px;min-width:0;box-shadow:var(--fa-sombra)}
.fa-acad h2{margin:0 0 12px;font-size:16px;line-height:1.3;color:var(--fa-tx);font-weight:700}
.fa-acad h3{margin:0;font-size:15px;line-height:1.3;color:var(--fa-tx);font-weight:700}
.fa-acad .fa-mut{color:var(--fa-mut);font-size:13px;line-height:1.45;margin:0}
.fa-acad .fa-ico{display:inline-flex;align-items:center;justify-content:center;flex:none;width:40px;height:40px;border-radius:12px;background:var(--fa-accbg);color:var(--fa-acctx)}
.fa-acad .fa-ico svg{width:20px;height:20px}
.fa-acad button{font:inherit;cursor:pointer;touch-action:manipulation}
.fa-acad :focus-visible{outline:2px solid var(--fa-acc);outline-offset:2px}
.fa-acad .fa-primario{min-height:44px;padding:0 20px;border-radius:12px;border:0;background:linear-gradient(180deg,#FBBF24,#F59E0B);color:#1B1204;font-size:15px;font-weight:700;white-space:nowrap}
.fa-acad .fa-sec{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--fa-bd);background:var(--fa-card2);color:var(--fa-tx);font-size:14px;font-weight:600;white-space:nowrap}
/* topo: saudação, ofensiva e anel da semana */
.fa-acad .fa-hero{background:var(--fa-hero);display:flex;align-items:center;justify-content:space-between;gap:16px;padding:22px}
.fa-acad .fa-hero>div:first-child{flex:1;min-width:0}
.fa-acad .fa-hero small{display:block;font-size:13px;color:var(--fa-mut);margin-bottom:4px}
.fa-acad .fa-hero h2{font-size:22px;margin:0 0 6px;letter-spacing:-.01em}
.fa-acad .fa-pilula{display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:5px 10px;border-radius:999px;background:var(--fa-accbg);color:var(--fa-acctx);font-size:13px;font-weight:700}
.fa-acad .fa-pilula svg{width:16px;height:16px}
.fa-acad .fa-anel{position:relative;flex:none;width:96px;height:96px}
.fa-acad .fa-anel svg{width:96px;height:96px;transform:rotate(-90deg)}
.fa-acad .fa-anel circle{fill:none;stroke-width:9}
.fa-acad .fa-anel .t{stroke:var(--fa-trk)}
.fa-acad .fa-anel .v{stroke:#F59E0B;stroke-linecap:round}
.fa-acad .fa-anel div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.fa-acad .fa-anel b{font-size:20px;line-height:1;color:var(--fa-tx);font-variant-numeric:tabular-nums}
.fa-acad .fa-anel span{font-size:11px;color:var(--fa-mut);margin-top:3px}
/* números do topo */
.fa-acad .fa-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.fa-acad .fa-kpi{display:flex;align-items:center;gap:12px;background:var(--fa-card);border:1px solid var(--fa-bd);border-top-color:var(--fa-bdt);border-radius:16px;padding:14px;min-width:0;box-shadow:var(--fa-sombra)}
.fa-acad .fa-kpi>div{min-width:0}
.fa-acad .fa-kpi b{display:block;font-size:22px;line-height:1.15;color:var(--fa-tx);font-variant-numeric:tabular-nums}
.fa-acad .fa-kpi>div>span{display:block;font-size:12px;color:var(--fa-mut);margin-top:3px;line-height:1.35}
/* continuar */
.fa-acad .fa-cont{display:flex;flex-wrap:wrap;align-items:center;gap:14px}
.fa-acad .fa-capa{flex:none;width:72px;height:72px;border-radius:14px;display:flex;align-items:center;justify-content:center;color:#FFFFFF;background:var(--fa-cv,linear-gradient(135deg,#B45309,#78350F))}
.fa-acad .fa-capa svg{width:30px;height:30px}
.fa-acad .fa-cont-txt{flex:1 1 160px;min-width:0}
.fa-acad .fa-cont-txt strong{display:block;font-size:18px;color:var(--fa-tx);margin-bottom:4px}
/* gráfico da semana */
.fa-acad .fa-barras{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;align-items:end;height:150px;margin:6px 0 0;padding:0;list-style:none}
.fa-acad .fa-barras li{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%;min-width:0}
.fa-acad .fa-barras i{display:block;width:100%;max-width:34px;border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#FBBF24,#D97706);min-height:3px}
.fa-acad .fa-barras i.zero{background:var(--fa-trk)}
.fa-acad .fa-barras b{font-size:12px;color:var(--fa-tx2);font-variant-numeric:tabular-nums}
.fa-acad .fa-barras span{font-size:11px;color:var(--fa-mut)}
/* próximos passos */
.fa-acad .fa-passos{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.fa-acad .fa-passo{display:flex;align-items:center;gap:12px;padding:10px;border-radius:12px;background:var(--fa-card2);border:1px solid var(--fa-bd);min-width:0}
.fa-acad .fa-passo .fa-ico{width:36px;height:36px;border-radius:10px}
.fa-acad .fa-passo .fa-ico svg{width:18px;height:18px}
.fa-acad .fa-passo>div{flex:1;min-width:0}
.fa-acad .fa-passo strong{display:block;font-size:14px;color:var(--fa-tx);line-height:1.3}
.fa-acad .fa-passo .fa-mut{font-size:12px}
/* academias como cartões de curso */
.fa-acad .fa-acads{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
.fa-acad .fa-acad-item{background:var(--fa-card2);border:1px solid var(--fa-bd);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px;min-width:0}
.fa-acad .fa-acad-item .fa-capa{width:100%;height:76px;justify-content:flex-start;padding:0 16px}
.fa-acad .fa-acad-item strong{font-size:16px;color:var(--fa-tx)}
.fa-acad .fa-prog{display:flex;align-items:center;gap:10px}
.fa-acad .fa-prog>span{flex:1;height:8px;border-radius:999px;background:var(--fa-trk);overflow:hidden}
.fa-acad .fa-prog>span>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#F59E0B,#FBBF24)}
.fa-acad .fa-prog small{font-size:12px;color:var(--fa-mut);white-space:nowrap;font-variant-numeric:tabular-nums}
.fa-acad details>summary{min-height:40px;display:flex;align-items:center;gap:6px;cursor:pointer;color:var(--fa-acctx);font-weight:600;font-size:14px;list-style:none}
.fa-acad details>summary::-webkit-details-marker{display:none}
.fa-acad details>summary::before{content:"";display:inline-block;flex:none;width:7px;height:7px;margin:0 4px 0 2px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(-45deg);transition:transform .15s}
.fa-acad details[open]>summary::before{transform:rotate(45deg)}
.fa-acad .fa-lista{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:8px 0 0;padding:0;list-style:none}
.fa-acad .fa-disc{display:flex;align-items:center;gap:10px;justify-content:space-between;background:var(--fa-card);border:1px solid var(--fa-bd);border-radius:10px;padding:8px 10px;min-height:52px;min-width:0}
.fa-acad .fa-disc div{min-width:0}
.fa-acad .fa-disc strong{display:block;font-size:14px;color:var(--fa-tx);line-height:1.3;font-weight:600}
.fa-acad .fa-tag{display:inline-block;margin-top:3px;font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid var(--fa-bd);color:var(--fa-tx2)}
.fa-acad .fa-tag.ativa{border-color:currentColor;color:var(--fa-ok)}
.fa-acad .fa-tag.parcial{border-color:currentColor;color:var(--fa-acctx)}
.fa-acad [data-cv=idiomas]{--fa-cv:linear-gradient(135deg,#1E3A8A,#334155)}
.fa-acad [data-cv=fin]{--fa-cv:linear-gradient(135deg,#B45309,#713F12)}
.fa-acad [data-cv=geral]{--fa-cv:linear-gradient(135deg,#0F766E,#134E4A)}
.fa-acad [data-cv=lab]{--fa-cv:linear-gradient(135deg,#5B21B6,#3B0764)}
@media (max-width:520px){.fa-acad .fa-hero{padding:18px}.fa-acad .fa-hero h2{font-size:19px}.fa-acad .fa-anel,.fa-acad .fa-anel svg{width:80px;height:80px}}
@media (min-width:700px){.fa-acad .fa-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}.fa-acad .fa-acads{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1100px){.fa-acad{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);align-items:start}.fa-acad>.fa-larga{grid-column:1/-1}.fa-acad>.fa-lado{grid-column:2;grid-row:span 2;align-self:stretch}.fa-acad .fa-acads{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* Regras gerais de botões do app (#app button, .card button) encolhiam alguns controles no celular: área de toque garantida. */
#app .fa-acad .fa-sec,#app .fa-acad .fa-primario,#app .fa-acad details>summary{min-height:44px!important;box-sizing:border-box!important;padding-top:0!important;padding-bottom:0!important}
#app .fa-acad .fa-sec,#app .fa-acad .fa-primario{display:inline-flex!important;align-items:center!important;justify-content:center!important;line-height:1.2!important}
/* Regras gerais do app (títulos de painel, svg e botões do tema claro) passavam por cima do painel: reforço só dentro dele. */
#app#app .fa-acad h2{font-size:16px!important;line-height:1.3!important;letter-spacing:0!important;text-transform:none!important;color:var(--fa-tx)!important;font-weight:700!important;margin:0 0 12px!important}
#app#app .fa-acad .fa-hero h2{font-size:22px!important;margin:0 0 6px!important}
#app#app .fa-acad .fa-hero small{font-size:14px!important;color:var(--fa-mut)!important;font-weight:600!important}
#app#app .fa-acad .fa-ico svg,#app#app .fa-acad .fa-capa svg,#app#app .fa-acad .fa-pilula svg{position:static!important;margin:0!important;display:block!important}
html:root body #app#app#app .fa-acad .fa-primario{background:linear-gradient(180deg,#FBBF24,#F59E0B)!important;color:#1B1204!important;border:0!important;border-radius:12px!important;font-weight:700!important;box-shadow:none!important}
html:root body #app#app#app .fa-acad .fa-sec{background:var(--fa-card2)!important;color:var(--fa-tx)!important;border:1px solid var(--fa-bd)!important;border-radius:10px!important}
@media (max-width:520px){#app#app .fa-acad .fa-hero h2{font-size:19px!important}}
/* Visual de todas as telas da aba (Financial Academy): só aparência; nenhum id, rota ou dado muda. */
${P} .dt397-panel{border-radius:16px!important;background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-top-color:var(--fa-bdt)!important;box-shadow:var(--fa-sombra)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${P} nav.dt397-category .dt397-chip{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx2)!important;border-radius:12px!important}
${P} nav.dt397-category .dt397-chip.on{background:var(--fa-accbg)!important;border-color:var(--fa-acc)!important;color:var(--fa-acctx)!important}
${P} .v596-sub>button{color:var(--fa-mut)!important}
${P} .v596-sub>button.on{background:var(--fa-accbg)!important;border-color:var(--fa-acc)!important;color:var(--fa-acctx)!important}
/* Títulos das telas internas: frase normal, sem letras espaçadas. */
${P} .dt397-native-mount h1,${P} .dt397-native-mount>h2,${P} .dt397-native-mount>header>h2,${P} .dt397-panel-head h2{text-transform:none!important;letter-spacing:-.01em!important;color:var(--fa-tx)!important;font-weight:800!important}
${P} .dt397-native-mount h1,${P} .dt397-native-mount>header>h2{font-size:24px!important;line-height:1.25!important;margin:0 0 14px!important;font-family:inherit!important}
/* Inglês (trilha): mesmas cores e cartões do painel; tamanhos, posições e ações continuam os de antes. */
${P} .duotop{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(64px,1fr))!important;gap:8px!important;background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important}
${P} .duotop>span{display:flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;min-height:48px!important;background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-radius:14px!important;color:var(--fa-tx2)!important;box-shadow:var(--fa-sombra)!important}
${P} .duotop>span b{color:var(--fa-tx)!important;font-size:17px!important;font-variant-numeric:tabular-nums}
${P} .duometa,${P} .duoun-h{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-top-color:var(--fa-bdt)!important;border-radius:16px!important;box-shadow:var(--fa-sombra)!important;color:var(--fa-tx)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${P} .duometa-t b,${P} .duoun-h b{color:var(--fa-tx)!important}
${P} .duometa-t span,${P} .duoun-h span:not(.duoun-bt),${P} .duoun-h small{color:var(--fa-mut)!important}
${P} .duoun-h small{letter-spacing:.06em!important;font-weight:700!important}
${P} .enbar{background:var(--fa-trk)!important;border-radius:999px!important;overflow:hidden}
${P} .enbar>i{background:linear-gradient(90deg,#F59E0B,#FBBF24)!important;border-radius:999px!important}
${P} .duosem span{background:var(--fa-card2)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx)!important;border-radius:12px!important}
${P} .duosem small{color:var(--fa-mut)!important}
${P} .duosem b{color:var(--fa-tx2)!important}
${P} .duosem span.ok{background:var(--fa-accbg)!important;border-color:var(--fa-acc)!important}
${P} .duosem span.ok b{color:var(--fa-acctx)!important}
${P} .duosem span.hj{outline:2px solid var(--fa-acc)!important;outline-offset:-2px!important}
${P} .duoatalhos .btn,${P} .duoun-bt .btn{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx)!important;border-radius:12px!important;box-shadow:var(--fa-sombra)!important}
${P} .duono{border-radius:50%!important;box-shadow:0 4px 0 rgba(0,0,0,.18)!important}
${P} .duono.trancado{background:var(--fa-trk)!important;color:var(--fa-mut)!important;border:1px solid var(--fa-bd)!important}
${P} .duono.aberto{background:var(--fa-card)!important;color:var(--fa-acctx)!important;border:2px solid var(--fa-acc)!important}
${P} .duono.feito{background:var(--fa-accbg)!important;color:var(--fa-acctx)!important;border:2px solid var(--fa-acc)!important}
${P} .duono.atual{background:linear-gradient(180deg,#FBBF24,#F59E0B)!important;color:#1B1204!important;border:0!important;box-shadow:0 4px 0 #B45309!important}
${P} .duobal{background:var(--fa-card)!important;color:var(--fa-acctx)!important;border:1px solid var(--fa-acc)!important;border-radius:999px!important;font-weight:800!important;letter-spacing:.02em!important}
/* Superfícies do app dentro da aba usam a paleta da Financial Academy (cartões, bordas, textos e campos). */
${P}{--card:var(--fa-card);--card2:var(--fa-card2);--bd:var(--fa-bd);--bd2:var(--fa-bd);--tx:var(--fa-tx);--mut:var(--fa-mut);--field:var(--fa-card2);--fbd:var(--fa-bd)}
/* Aulas: abas, resumo do espaço de aprendizado, busca e filtros. */
${P} .tp-aulas-nav{display:grid!important;grid-template-columns:1fr 1fr!important;gap:4px!important;padding:4px!important;background:var(--fa-card2)!important;border:1px solid var(--fa-bd)!important;border-radius:14px!important}
${P} .tp-aulas-nav>button{min-height:44px!important;border-radius:10px!important;background:transparent!important;border:0!important;color:var(--fa-tx2)!important;font:700 14px/1.2 system-ui,sans-serif!important;letter-spacing:0!important;box-shadow:none!important}
${P} .tp-aulas-nav>button.on{background:var(--fa-accbg)!important;color:var(--fa-acctx)!important;box-shadow:inset 0 -2px 0 var(--fa-acc)!important}
${P} .au-dashboard{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-top-color:var(--fa-bdt)!important;border-radius:16px!important;box-shadow:var(--fa-sombra)!important;color:var(--fa-tx)!important}
${P} .au-dash-label{color:var(--fa-mut)!important;letter-spacing:.06em!important;font-weight:700!important}
${P} .au-dashboard h2{color:var(--fa-tx)!important;text-transform:none!important;letter-spacing:-.01em!important;font-size:20px!important}
${P} .au-dash-stats b{color:var(--fa-tx)!important}
${P} .au-dash-stats span{color:var(--fa-mut)!important}
${P} .dt975-pbar{background:var(--fa-trk)!important;border-radius:999px!important;overflow:hidden}
${P} .dt975-pbar>i{background:linear-gradient(90deg,#F59E0B,#FBBF24)!important;border-radius:999px!important}
${P} .dt976-est-tip{background:var(--fa-accbg)!important;border:1px solid transparent!important;border-radius:12px!important;color:var(--fa-tx)!important}
${P} .dt976-est-tip b{color:var(--fa-acctx)!important}
${P} #au-search{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-radius:12px!important;color:var(--fa-tx)!important;box-shadow:var(--fa-sombra)!important}
${P} #au-search::placeholder{color:var(--fa-mut)!important}
${P} #au-search:focus-visible{outline:2px solid var(--fa-acc)!important;outline-offset:1px!important}
${P} .au-study-filters{background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important}
${P} .au-study-filters .btn{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx2)!important;border-radius:999px!important;box-shadow:none!important;font-weight:700!important}
${P} .au-study-filters .btn.on{background:var(--fa-accbg)!important;border-color:var(--fa-acc)!important;color:var(--fa-acctx)!important}
/* Botões e abas selecionados em qualquer tela da aba: mesmo destaque âmbar suave, nos dois modos. */
${P} :is(.seg,[role=group],[role=tablist],.eco-nav,.de-secoes)>button:is(.on,[aria-pressed=true],[aria-selected=true]):not(.dt397-chip),${P} button.btn:is(.on,[aria-pressed=true]):not(.dt397-chip){background:var(--fa-accbg)!important;border-color:var(--fa-acc)!important;color:var(--fa-acctx)!important;box-shadow:none!important}
/* Biblioteca: filtros Tudo, CNPI-T e Faculdade numa linha só. */
${P} .dt397-filtros{grid-column:1/-1!important;display:flex!important;flex-direction:row!important;flex-wrap:wrap!important;align-items:center!important;gap:8px!important}
${P} .dt397-filtros>.dt397-chip{width:auto!important;flex:0 0 auto!important;min-height:40px!important;padding:0 16px!important;border-radius:999px!important;background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx2)!important}
${P} .dt397-filtros>.dt397-chip.on{background:var(--fa-accbg)!important;border-color:var(--fa-acc)!important;color:var(--fa-acctx)!important}
/* CNPI-T: botões de simulado e treino com o texto inteiro (duas linhas quando precisa). */
${P} button.btn:is([data-cnm=sim],[data-cnm=rap],[data-cnm=rev],[data-cnm=erros]){display:block!important;height:auto!important;min-height:44px!important;white-space:normal!important;line-height:1.25!important;padding:8px 10px!important;text-align:center!important}
${P} button.btn[data-cnm=sim] small{display:block!important;font-weight:600!important;opacity:.85}
/* Laboratório de Economia: as 14 ferramentas em etiquetas que quebram linha, sem espremer o texto. */
${P} .eco-nav{display:flex!important;flex-wrap:wrap!important;gap:6px!important;overflow:visible!important;grid-template-columns:none!important}
${P} .eco-nav>button{flex:0 0 auto!important;width:auto!important;max-width:100%!important;min-width:0!important;min-height:40px!important;padding:0 12px!important;white-space:nowrap!important;writing-mode:horizontal-tb!important;word-break:normal!important;border-radius:999px!important;background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx2)!important;font-size:13px!important}
/* v1662: Terminal Premium × Universidade Digital em todas as sub-abas (Hoje, Aulas, Biblioteca, Estúdio, Economia, Lab, Treino, Replay). */
${P} .dt397-native-mount h1,${P} .dt397-native-mount>header>h2,${P} .eco-head h2,.fa-acad .fa-hero h2{font-family:Georgia,'Iowan Old Style','Times New Roman',serif!important;letter-spacing:-.02em!important}
.fa-acad .fa-kpi b,.fa-acad .fa-anel b,.fa-acad .fa-barras b,${P} .duotop>span b,${P} .eco-kpi b,${P} .ca-kpi b{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace!important;font-variant-numeric:tabular-nums!important}
${P} .dt1323-trilha,${P} .dt982-est-hero,${P} .v598-rec,${P} .ca-card,${P} .ca-kpi,${P} .ca-tema,${P} .eco-card,${P} .eco-kpi,${P} .eco-head,${P} .tritem{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-top-color:var(--fa-bdt)!important;border-radius:14px!important;box-shadow:var(--fa-sombra)!important;color:var(--fa-tx)!important}
${P} .v598-rec{border-color:var(--fa-accbd)!important;background:var(--fa-hero)!important}
${P} .dt1119-eq-btn{background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-radius:12px!important;color:var(--fa-tx)!important;box-shadow:var(--fa-sombra)!important}
${P} .dt1119-eq-btn.on,${P} .dt1119-eq-btn:hover{border-color:var(--fa-accbd)!important;background:var(--fa-accbg)!important}
${P} .dt1323-tr-k,${P} .dt975-kicker,${P} .eco-head small,${P} .ca-head small{color:var(--fa-acc)!important;letter-spacing:.08em!important;font-weight:700!important}
${P} .dt1323-tr-btn.on,${P} .dt975-btn-gold{background:linear-gradient(180deg,#FBBF24,#F59E0B)!important;color:#1B1204!important;border:0!important;border-radius:10px!important;font-weight:700!important}
/* v1664: tudo só no layout novo. Blocos antigos que repetiam o que o painel e o menu já mostram ficam fora da tela
   (o código e os dados continuam lá; nada é apagado). */
${P}[data-vista=est] :is(.dt1323-trilhas,.dt1119-est-quick,.dt982-est-hero,.v596-continuar,.dt397-suggestions){display:none!important}
${P}[data-vista=est] #dt393-workspace .kv{display:none!important}
${P}[data-vista=est] .e2fc{display:none!important}
/* v1667: Prática sem repetir as sub-abas. O Replay de pregão já tem a própria sub-aba, então sai da lista do Treino;
   no Laboratório o "← Hoje" fica no topo, acima do bloco Estudos ↔ Mercado real. */
${P}[data-vista=treino] .tritem[data-treino="rpy"]{display:none!important}
${P}[data-vista=eco] .dt397-native-mount{display:flex!important;flex-direction:column!important}
${P}[data-vista=eco] .dt397-native-mount>*{min-width:0}
${P}[data-vista=eco] .dt397-native-mount>header.fa-cab{order:-1}
/* v1667: capa da aula legível no modo claro (fundo escuro antigo com texto escuro). */
${PC} .pa-capa{background:var(--fa-hero)!important;border-color:var(--fa-accbd)!important;color:var(--fa-tx)!important}
${PC} .pa-capa h2{color:var(--fa-tx)!important}
${PC} .pa-capa small{color:var(--fa-acctx)!important}
${PC} .pa-capa p{color:var(--fa-tx2)!important}
${PC} .pa-capa-icon{background:var(--fa-accbg)!important}
${P}[data-vista=est] :is(.dt1323-est-hub,.estchips,button.btn[data-estv=reg][style*="width:100%"]){display:none!important}
/* Hoje: dois botões discretos no topo (Modo foco e Registrar estudo). */
.fa-acad .fa-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.fa-acad .fa-acoes svg{width:16px;height:16px;flex:none}
#app .fa-acad .fa-acoes>button{min-height:44px!important;padding:0 14px!important;border-radius:12px!important;background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx)!important;font:700 14px/1 system-ui,sans-serif!important;display:inline-flex!important;align-items:center!important;gap:6px!important}
/* Biblioteca: botão discreto Criar material ao lado dos filtros. */
${P} .fa-criar{margin-left:auto;min-height:40px!important;padding:0 14px!important;border-radius:999px!important;background:transparent!important;border:1px dashed var(--fa-acc)!important;color:var(--fa-acctx)!important;font:700 13px/1 system-ui,sans-serif!important}
/* Aulas: Economia do Zero como curso. */
${P} .fa-curso{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:0 0 14px;padding:16px;border-radius:16px;background:var(--fa-card);border:1px solid var(--fa-bd);box-shadow:var(--fa-sombra)}
${P} .fa-curso>div{flex:1 1 200px;min-width:0}
${P} .fa-curso small{display:block;color:var(--fa-acc);font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:11px}
${P} .fa-curso b{display:block;font-size:17px;color:var(--fa-tx);margin:2px 0 4px}
${P} .fa-curso p{margin:0;color:var(--fa-mut);font-size:13px;line-height:1.45}
${P} .fa-curso-btn{min-height:44px!important;padding:0 18px!important;border-radius:12px!important;border:0!important;background:linear-gradient(180deg,#FBBF24,#F59E0B)!important;color:#1B1204!important;font:700 14px/1 system-ui,sans-serif!important}
${P} [data-brain-open]{display:none!important}
${P}:not([data-vista=liv]) .e2atalho{display:none!important}
${P}:not([data-vista=est])>.dt982-tour-foot{display:none!important}
${P}>.dt982-tour-foot{height:auto!important;max-height:none!important;overflow:visible!important}
${P}:is([data-vista=estd],[data-vista=eco],[data-vista=treino]) .dt397-native-mount>header>h2{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important}
/* Cabeçalho de cada tela: botão para voltar ao Hoje sempre visível. */
${P} .dt397-native-mount>header.fa-cab{display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:12px!important;flex-wrap:wrap!important;margin:0 0 14px!important}
${P} .dt397-native-mount>header.fa-cab>h2{margin:0!important;min-width:0;overflow-wrap:anywhere}
${P} .fa-voltar{order:-1;flex:none;min-height:44px!important;height:44px!important;box-sizing:border-box!important;line-height:1!important;transform:none!important;zoom:1!important;padding:0 14px!important;border-radius:12px!important;background:var(--fa-card2)!important;border:1px solid var(--fa-bd)!important;color:var(--fa-tx)!important;font:700 14px/1 system-ui,sans-serif!important;cursor:pointer}
${P}:is([data-vista=estd],[data-vista=eco],[data-vista=treino]) .fa-voltar{order:0}
/* Busca única do Hoje no visual novo. */
${P} .dt1323-est-hub{background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important}
${P} .dt1323-uni-search{width:100%!important;min-height:48px!important;background:var(--fa-card)!important;border:1px solid var(--fa-bd)!important;border-radius:14px!important;color:var(--fa-tx)!important;padding:0 16px!important;font-size:15px!important}
${P} .dt1323-uni-search::placeholder{color:var(--fa-mut)!important}
/* Nada de texto saindo das caixas: quebra de linha em botões e títulos longos. */
${P} :is(.de-secoes,.kc-row,.e2row,.dt982-est-acts){flex-wrap:wrap!important;overflow:visible!important}
${P} .kc-btn{white-space:normal!important;max-width:100%!important;text-align:center}
${P} button.btn[data-cnm=fracos]{display:block!important;height:auto!important;min-height:44px!important;white-space:normal!important;line-height:1.3!important;padding:10px 12px!important;text-align:center!important}
${P} .dt397-native-mount :is(h1,h2,h3,b,strong,summary,p,small,span,label){overflow-wrap:anywhere}
/* Celular: as 6 seções numa linha só, e o conteúdo com margem interna. */
@media (max-width:1099px){
 ${P}>.dt401-category-shell nav.dt397-category{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:4px!important;overflow:visible!important}
 ${P}>.dt401-category-shell nav.dt397-category .dt397-chip{min-width:0!important;width:100%!important;min-height:52px!important;padding:6px 2px!important;flex-direction:column!important;justify-content:center!important;gap:3px!important;font:700 11px/1.1 system-ui,sans-serif!important;letter-spacing:-.01em!important;white-space:normal!important;text-align:center!important}
 ${P}>.dt401-category-shell nav.dt397-category .dt397-chip>span{display:block;max-width:100%;overflow-wrap:normal;word-break:normal}
 ${P} .dt397-native-mount{padding:14px 12px!important}
}
@media (max-width:480px){
 body:has(#app .dt397-studies.dt-est-interno) .dt393-title{font-size:clamp(15px,4.6vw,20px)!important;white-space:nowrap!important}
}
/* PC (>= 1100 px): seções numa coluna à esquerda, como plataforma de cursos; conteúdo à direita, na largura toda. */
@media (min-width:1100px){
 ${P}{display:grid!important;grid-template-columns:228px minmax(0,1fr)!important;column-gap:22px!important;row-gap:0!important;max-width:none!important;margin-inline:0!important;align-items:start!important}
 ${P}>*{grid-column:2!important;min-width:0;margin-bottom:12px}
 ${P}>.dt401-category-shell{grid-column:1!important;grid-row:1 / span 30!important;display:block!important;position:sticky!important;top:12px;margin:0!important;align-self:start;width:auto!important}
 ${P}>.dt401-category-shell nav.dt397-category{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:4px!important;padding:16px 12px!important;background:var(--fa-side)!important;border:1px solid var(--fa-bd)!important;border-top-color:var(--fa-bdt)!important;border-radius:16px!important;grid-template-columns:none!important;overflow:visible!important;width:100%!important;box-shadow:var(--fa-sombra)!important}
 ${P}>.dt401-category-shell nav.dt397-category::before{content:"Financial Academy";display:block;order:-2;font-family:Georgia,'Iowan Old Style',serif;font-size:16px;font-weight:700;color:var(--fa-tx);padding:2px 10px 2px;letter-spacing:-.01em}
 ${P}>.dt401-category-shell nav.dt397-category::after{content:"TERMINAL × UNIVERSIDADE";display:block;order:-1;font-size:11px;font-weight:700;letter-spacing:.12em;color:var(--fa-acc);padding:0 10px 10px;margin-bottom:4px;border-bottom:1px solid var(--fa-bd)}
 ${P}>.dt401-category-shell nav.dt397-category .dt397-chip{display:flex!important;flex:none!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:12px!important;width:100%!important;max-width:none!important;min-height:44px!important;padding:0 12px!important;border-radius:10px!important;background:transparent!important;border:1px solid transparent!important;color:var(--fa-tx2)!important;font:600 14px/1.2 system-ui,sans-serif!important;letter-spacing:0!important;text-align:left!important}
 ${P}>.dt401-category-shell nav.dt397-category .dt397-chip svg{width:18px!important;height:18px!important;flex:none!important}
 ${P}>.dt401-category-shell nav.dt397-category .dt397-chip.on{background:var(--fa-accbg)!important;border-color:var(--fa-accbd)!important;box-shadow:inset 3px 0 0 var(--fa-acc)!important;color:var(--fa-acctx)!important}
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
  // Ícones de traço simples, só decorativos (o texto ao lado diz o que é).
  const ICO = {
    chama: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.8 1.3 2.8 2.5 3C11 9 12 6.5 12 3z"/>',
    relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    revisar: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
    livro: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    idiomas: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5S14.5 18 12 20.5C9.5 18 8.5 15 8.5 12S9.5 6 12 3.5z"/>',
    fin: '<path d="M4 19h16"/><path d="M5 15l4-4 3 3 6-7"/><path d="M14 7h4v4"/>',
    geral: '<path d="M3 9l9-5 9 5-9 5-9-5z"/><path d="M7 11.5V16c3 2 7 2 10 0v-4.5"/>',
    lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
    aula: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>',
    treino: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  };
  const ico = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICO[n] || ICO.livro}</svg>`;
  function btnDisciplina(d) {
    const v = d.provedor && d.provedor.vista;
    if (!v || d.status === 'planejada') return '';
    return `<button type="button" class="fa-sec" data-dt397-view="${esc(v)}" aria-label="${esc('Abrir: ' + d.nome)}">Abrir</button>`;
  }
  function anel(feitos, total) {
    const c = 2 * Math.PI * 40, p = total ? Math.min(1, feitos / total) : 0;
    return `<div class="fa-anel"><svg viewBox="0 0 96 96" aria-hidden="true" focusable="false"><circle class="t" cx="48" cy="48" r="40"/><circle class="v" cx="48" cy="48" r="40" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}"/></svg><div><b>${num(feitos)}/${num(total)}</b><span>dias</span></div></div>`;
  }
  function passos(r) {
    const out = [];
    if (r.revIngles > 0) out.push(['revisar', `Revisar ${num(r.revIngles)} ${r.revIngles === 1 ? 'palavra' : 'palavras'} de Inglês`, 'As revisões de hoje fixam o que você já viu.', 'ing', 'Revisar Inglês']);
    if (r.revEstudos > 0) out.push(['livro', `${num(r.revEstudos)} ${r.revEstudos === 1 ? 'revisão' : 'revisões'} de estudo para hoje`, 'Estão na lista logo abaixo deste painel.', '', '']);
    out.push(['aula', 'Assistir uma aula', 'Aulas e mentor por tema.', 'aul', 'Ir para Aulas']);
    out.push(['livro', 'Ler na Biblioteca', 'Livros, resumos e CNPI-T.', 'liv', 'Ir para Biblioteca']);
    out.push(['treino', 'Treinar o que estudou', 'Exercícios e desempenho.', 'desemp', 'Ir para Treino']);
    return out.slice(0, 4).map(([i, t, s, v, rot]) => `<li class="fa-passo"><span class="fa-ico">${ico(i)}</span><div><strong>${esc(t)}</strong><p class="fa-mut">${esc(s)}</p></div>${v ? `<button type="button" class="fa-sec" data-dt397-view="${esc(v)}" aria-label="${esc(rot)}">Abrir</button>` : ''}</li>`).join('');
  }
  function painelHtml() {
    estilos();
    let r;
    try { r = resumo(); } catch { return ''; }
    const max = Math.max(1, ...r.semana.map((x) => x.min));
    const diasSemana = r.semana.filter((x) => x.min > 0).length;
    const barras = r.semana.map((x) => {
      const alt = x.min ? Math.max(4, Math.round((x.min / max) * 100)) : 2;
      return `<li aria-label="${esc(nomeDia(x.d) + ' ' + dataCurta(x.d) + ': ' + x.min + ' minutos')}"><b>${num(x.min)}</b><i class="${x.min ? '' : 'zero'}" style="height:${alt}%"></i><span>${esc(nomeDia(x.d))}</span></li>`;
    }).join('');
    const cv = (c) => (c && c.vista === 'ing' ? 'idiomas' : 'fin');
    const cont = r.continuar
      ? `<div class="fa-cont"><span class="fa-capa" data-cv="${cv(r.continuar)}">${ico(cv(r.continuar))}</span><div class="fa-cont-txt"><strong>${esc(r.continuar.nome)}</strong><p class="fa-mut">Último estudo em ${esc(dataCurta(r.continuar.dia))}.</p></div><button type="button" class="fa-primario" data-dt397-view="${esc(r.continuar.vista)}">Continuar</button></div>`
      : `<div class="fa-cont"><span class="fa-capa" data-cv="idiomas">${ico('idiomas')}</span><div class="fa-cont-txt"><strong>Inglês</strong><p class="fa-mut">Nenhum estudo registrado ainda. O Inglês é um bom começo.</p></div><button type="button" class="fa-primario" data-dt397-view="ing">Começar</button></div>`;
    // Se a tela for refeita (dados novos), as academias que estavam abertas continuam abertas.
    const abertos = new Set();
    try { doc.querySelectorAll('.fa-acad details[data-fa-acad][open]').forEach((d) => abertos.add(d.getAttribute('data-fa-acad'))); } catch {}
    const acads = A.listarAcademias().map((a) => {
      const ds = A.listarDisciplinas(a.id), at = ds.filter((d) => d.status === 'ativa').length, pa = ds.filter((d) => d.status === 'parcial').length;
      const pct = ds.length ? Math.round((at / ds.length) * 100) : 0;
      const itens = ds.map((d) => `<li class="fa-disc"><div><strong>${esc(d.nome)}</strong><span class="fa-tag ${esc(d.status)}">${esc(STATUS_TXT[d.status] || d.status)}</span></div>${btnDisciplina(d)}</li>`).join('');
      if (!ds.length) return `<article class="fa-acad-item"><span class="fa-capa" data-cv="${esc(a.id)}">${ico(a.id)}</span><strong>${esc(a.nome)}</strong><p class="fa-mut">${esc(a.resumo)}</p><p class="fa-mut">Em breve.</p></article>`;
      return `<article class="fa-acad-item"><span class="fa-capa" data-cv="${esc(a.id)}">${ico(a.id)}</span><strong>${esc(a.nome)}</strong><p class="fa-mut">${esc(a.resumo)}</p><div class="fa-prog"><span aria-hidden="true"><i style="width:${pct}%"></i></span><small>${num(at)} de ${num(ds.length)} prontas</small></div>${pa ? `<p class="fa-mut">${num(pa)} em construção</p>` : ''}<details data-fa-acad="${esc(a.id)}"${abertos.has(a.id) ? ' open' : ''}><summary>Ver disciplinas</summary><ul class="fa-lista">${itens}</ul></details></article>`;
    }).join('');
    const kpi = (i, v, t) => `<div class="fa-kpi"><span class="fa-ico">${ico(i)}</span><div><b>${v}</b><span>${t}</span></div></div>`;
    return `<section class="fa-acad" aria-label="Painel da Financial Academy">
<section class="fa-card fa-hero fa-larga" aria-labelledby="fa-h-resumo"><div><small>${esc(saudacao())}</small><h2 id="fa-h-resumo">Seu estudo na Financial Academy</h2><p class="fa-mut">${num(r.minSemana)} minutos nos últimos 7 dias, em ${num(diasSemana)} ${diasSemana === 1 ? 'dia' : 'dias'}.</p><span class="fa-pilula">${ico('chama')}${num(r.sequencia)} ${r.sequencia === 1 ? 'dia seguido' : 'dias seguidos'}</span><div class="fa-acoes"><button type="button" data-dt397-view="foco">${ico('relogio')}Modo foco</button><button type="button" data-estv="reg">+ Registrar estudo</button></div></div>${anel(diasSemana, 7)}</section>
<div class="fa-kpis fa-larga">
${kpi('chama', num(r.sequencia), r.sequencia === 1 ? 'dia seguido de estudo' : 'dias seguidos de estudo')}
${kpi('relogio', num(r.minSemana), 'minutos nos últimos 7 dias')}
${kpi('revisar', num(r.revisoes), `revisões para hoje (Inglês ${num(r.revIngles)}, estudos ${num(r.revEstudos)})`)}
${kpi('livro', `${num(r.ativas)} de ${num(r.total)}`, 'disciplinas já com conteúdo')}
</div>
<section class="fa-card" aria-labelledby="fa-h-cont"><h2 id="fa-h-cont">Continuar de onde parou</h2>${cont}</section>
<section class="fa-card fa-lado" aria-labelledby="fa-h-passos"><h2 id="fa-h-passos">Próximos passos</h2><ul class="fa-passos">${passos(r)}</ul></section>
<section class="fa-card" aria-labelledby="fa-h-sem"><h2 id="fa-h-sem">Minutos de estudo por dia</h2><ul class="fa-barras">${barras}</ul></section>
<section class="fa-card fa-larga" aria-labelledby="fa-h-acad"><h2 id="fa-h-acad">Academias</h2><div class="fa-acads">${acads}</div></section>
</section>`;
  }
  // Contrato de tela do núcleo (DiarioAcademia.validarTela): a tela da Academia é o painel desta aba.
  const TELA = { titulo: 'Financial Academy', montar(raiz) { raiz.innerHTML = painelHtml(); return () => { raiz.innerHTML = ''; }; } };
  if (!A.validarTela(TELA)) return;

  w.DiarioAcademiaTela = Object.freeze({ painelHtml, resumo, tela: TELA, NOME: 'Financial Academy', VERSAO: 1667 });
  estilos(); // o visual da aba vale em todas as telas de Estudos, não só no painel
  // O pacote carrega depois das camadas: se a aba já está aberta, refaz a tela uma vez para o painel aparecer.
  try { if (doc && typeof tab !== 'undefined' && tab === 'estudos' && typeof render === 'function') w.requestAnimationFrame(() => render()); } catch {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
