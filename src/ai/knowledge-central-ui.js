/* Knowledge Central — Interface Oficial do Cérebro IA na Financial Academy (Fase C)
 * Visual híbrido Terminal Premium × Universidade Digital (modos escuro e claro).
 * Zero dados fictícios, zero polling, zero CSS global em :root.
 * Preserva 100% do acesso ao painel legado DiarioCerebroIA (PDF/Vídeo/Artigo/Lições).
 */
(function (root, factory) {
  const api = factory(root, typeof document !== 'undefined' ? document : null);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioKnowledgeCentralUI = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w, d) {
  'use strict';

  const VERSAO = 'kc-c1.0';
  const PANELS = Object.freeze([
    { id: 'overview', label: 'Visão Geral', desc: 'KPIs reais e atividades' },
    { id: 'library', label: 'Biblioteca', desc: 'Acervo e busca híbrida' },
    { id: 'processing', label: 'Processamento', desc: 'Monitor de 11 estágios' },
    { id: 'graph', label: 'Mapa', desc: 'Knowledge Graph' },
    { id: 'gaps', label: 'Lacunas', desc: 'Cobertura e descobertas' },
    { id: 'recommendations', label: 'Recomendações', desc: 'Aprovar / Rejeitar / Adiar' },
    { id: 'activity', label: 'Atividade IAs', desc: 'Uso real por agente' },
    { id: 'analytics', label: 'Inteligência', desc: 'Cobertura e acerto' },
    { id: 'settings', label: 'Configurações', desc: 'Política e segurança' },
  ]);

  const STATE = {
    panel: 'overview',
    legacyMode: false,
    docs: [], // obras processadas via DiarioKnowledgeEngine
    query: '',
    category: 'todas',
    searchResults: [],
    selectedNodeId: null,
    worker: null,
    busy: false,
    statusMsg: '',
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const owner = () => {
    try { return String((typeof SESS !== 'undefined' && SESS?.uid) || 'local'); } catch { return 'local'; }
  };
  const engine = () => w.DiarioKnowledgeEngine || (typeof require === 'function' ? require('./knowledge-engine.js') : null);
  const ls = () => { try { return w.localStorage || null; } catch { return null; } };

  const keyRec = () => 'kb-recomendacoes-v1:' + encodeURIComponent(owner());
  const keyAct = () => 'kb-atividade-v1:' + encodeURIComponent(owner());
  const keyCfg = () => 'kb-config-v1:' + encodeURIComponent(owner());

  function readJson(k, fallback) {
    try {
      const raw = ls()?.getItem(k);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed == null ? fallback : parsed;
    } catch { return fallback; }
  }
  function writeJson(k, val) {
    try { ls()?.setItem(k, JSON.stringify(val)); return true; } catch { return false; }
  }

  function listarRecomendacoes() {
    const arr = readJson(keyRec(), []);
    return Array.isArray(arr) ? arr : [];
  }
  function salvarRecomendacoes(arr) {
    writeJson(keyRec(), Array.isArray(arr) ? arr.slice(0, 200) : []);
  }
  function addRecomendacao(rec) {
    if (!rec || !rec.titulo) return null;
    const item = {
      id: String(rec.id || ('rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6))),
      titulo: String(rec.titulo).slice(0, 200),
      tipo: String(rec.tipo || 'livro').slice(0, 40),
      justificativa: String(rec.justificativa || '').slice(0, 500),
      prioridade: ['alta', 'media', 'baixa'].includes(rec.prioridade) ? rec.prioridade : 'media',
      agentes: Array.isArray(rec.agentes) ? rec.agentes.slice(0, 10) : [],
      url: rec.url ? String(rec.url).slice(0, 500) : '',
      status: 'pendente', // pendente | aprovada | rejeitada | adiada
      criadoEm: new Date().toISOString(),
    };
    const arr = listarRecomendacoes();
    arr.unshift(item);
    salvarRecomendacoes(arr);
    return item;
  }
  function decidirRecomendacao(id, status) {
    if (!['aprovada', 'rejeitada', 'adiada', 'pendente'].includes(status)) return false;
    const arr = listarRecomendacoes();
    const idx = arr.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    arr[idx] = { ...arr[idx], status, decididoEm: new Date().toISOString() };
    salvarRecomendacoes(arr);
    return true;
  }

  function listarAtividade() {
    const arr = readJson(keyAct(), []);
    return Array.isArray(arr) ? arr : [];
  }
  function registrarAtividade(entry) {
    if (!entry || !entry.agente) return null;
    const item = {
      id: 'act-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      agente: String(entry.agente).slice(0, 80),
      pergunta: String(entry.pergunta || '').slice(0, 300),
      documentos: Array.isArray(entry.documentos) ? entry.documentos.slice(0, 12) : [],
      conceitos: Array.isArray(entry.conceitos) ? entry.conceitos.slice(0, 16) : [],
      resultado: entry.resultado === 'lacuna' ? 'lacuna' : entry.resultado === 'falha' ? 'falha' : 'ok',
      em: new Date().toISOString(),
    };
    const arr = listarAtividade();
    arr.unshift(item);
    writeJson(keyAct(), arr.slice(0, 250));
    return item;
  }

  function lerConfig() {
    return Object.assign({
      armazenamento: 'local_first', // local_first | sync_opt_in
      autoIncorporarAbertas: false,
      protecaoInjection: true,
    }, readJson(keyCfg(), {}));
  }
  function salvarConfig(patch) {
    const next = Object.assign(lerConfig(), patch || {}, { protecaoInjection: true });
    writeJson(keyCfg(), next);
    return next;
  }

  function injectStyles() {
    if (!d || d.getElementById('kc-styles-v1')) return;
    const css = `
.kc-root{--kc-bg:#0A0E15;--kc-side:#0D121B;--kc-card:#101622;--kc-card2:#161E2E;--kc-bd:rgba(255,255,255,.08);--kc-bdt:rgba(255,255,255,.14);--kc-tx:#F3F5F9;--kc-mut:#9AA5B8;--kc-gold:#E5A93C;--kc-gold-bg:rgba(245,158,11,.12);--kc-gold-bd:rgba(245,158,11,.35);--kc-ok:#10B981;--kc-sky:#38BDF8;--kc-err:#F43F5E;--kc-trk:rgba(255,255,255,.08);background:var(--kc-bg);color:var(--kc-tx);border:1px solid var(--kc-bd);border-radius:16px;overflow:hidden;font-family:system-ui,-apple-system,sans-serif;margin:8px 0 20px}
html[data-v427-tema="claro"] .kc-root{--kc-bg:#F5F2EA;--kc-side:#EFECE2;--kc-card:#FFFFFF;--kc-card2:#F2EFE6;--kc-bd:rgba(18,22,31,.10);--kc-bdt:rgba(18,22,31,.16);--kc-tx:#12161F;--kc-mut:#525B6C;--kc-gold:#B45309;--kc-gold-bg:rgba(217,119,6,.10);--kc-gold-bd:rgba(180,83,9,.35);--kc-ok:#059669;--kc-sky:#0284C7;--kc-err:#DC2626;--kc-trk:rgba(18,22,31,.08)}
.kc-layout{display:flex;flex-direction:column;min-width:0}
@media(min-width:960px){.kc-layout{flex-direction:row}}
.kc-nav{background:var(--kc-side);border-bottom:1px solid var(--kc-bd);padding:10px;display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch}
@media(min-width:960px){.kc-nav{flex-direction:column;width:220px;flex-shrink:0;border-bottom:0;border-right:1px solid var(--kc-bd);padding:14px}}
.kc-brand{display:none;padding:0 4px 12px;margin-bottom:6px;border-bottom:1px solid var(--kc-bd)}
@media(min-width:960px){.kc-brand{display:block}}
.kc-brand b{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--kc-gold)}
.kc-brand small{display:block;font-size:12px;color:var(--kc-mut);margin-top:2px}
.kc-tab{background:transparent;border:1px solid transparent;color:var(--kc-mut);border-radius:10px;padding:9px 12px;min-height:40px;font-size:12px;font-weight:600;text-align:left;white-space:nowrap;cursor:pointer;display:flex;flex-direction:column;gap:1px}
.kc-tab:hover{background:var(--kc-card2);color:var(--kc-tx)}
.kc-tab.on{background:var(--kc-gold-bg);border-color:var(--kc-gold-bd);color:var(--kc-gold)}
.kc-tab span{font-size:11px;font-weight:400;color:var(--kc-mut);display:none}
@media(min-width:960px){.kc-tab span{display:block}}
.kc-main{flex:1;min-width:0;padding:16px;display:flex;flex-direction:column;gap:14px}
.kc-head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:10px;padding-bottom:12px;border-bottom:1px solid var(--kc-bd)}
.kc-head h2{margin:0;font-family:Georgia,'Iowan Old Style',serif;font-size:21px;line-height:1.25;color:var(--kc-tx);letter-spacing:-.01em}
.kc-head p{margin:4px 0 0;font-size:12px;color:var(--kc-mut)}
.kc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
.kc-card{background:var(--kc-card);border:1px solid var(--kc-bd);border-top-color:var(--kc-bdt);border-radius:12px;padding:14px;min-width:0}
.kc-kpi small{display:block;font-size:11px;color:var(--kc-mut);text-transform:uppercase;letter-spacing:.05em}
.kc-kpi b{display:block;font-size:22px;margin-top:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;color:var(--kc-tx)}
.kc-btn{background:var(--kc-card2);color:var(--kc-tx);border:1px solid var(--kc-bd);border-radius:9px;padding:8px 12px;min-height:40px;font-size:12px;font-weight:600;cursor:pointer}
.kc-btn:hover{border-color:var(--kc-gold-bd)}
.kc-btn.gold{background:var(--kc-gold-bg);border-color:var(--kc-gold-bd);color:var(--kc-gold)}
.kc-btn.ok{color:var(--kc-ok);border-color:rgba(16,185,129,.35)}
.kc-btn.err{color:var(--kc-err);border-color:rgba(244,63,94,.35)}
.kc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.kc-in{background:var(--kc-card2);color:var(--kc-tx);border:1px solid var(--kc-bd);border-radius:9px;padding:8px 10px;font-size:12px;min-height:40px;max-width:100%}
.kc-pill{display:inline-flex;align-items:center;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:600;border:1px solid var(--kc-bd);color:var(--kc-mut);background:var(--kc-card2)}
.kc-pill.ok{color:var(--kc-ok);border-color:rgba(16,185,129,.35)}
.kc-pill.gold{color:var(--kc-gold);border-color:var(--kc-gold-bd);background:var(--kc-gold-bg)}
.kc-pill.err{color:var(--kc-err);border-color:rgba(244,63,94,.35)}
.kc-pill.sky{color:var(--kc-sky);border-color:rgba(56,189,248,.35)}
.kc-stages{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.kc-stage{font-size:11px;padding:2px 6px;border-radius:6px;border:1px solid var(--kc-bd);color:var(--kc-mut);background:var(--kc-card2)}
.kc-stage.done{color:var(--kc-ok);border-color:rgba(16,185,129,.35)}
.kc-stage.cur{color:var(--kc-gold);border-color:var(--kc-gold-bd);background:var(--kc-gold-bg);font-weight:700}
.kc-stage.fail{color:var(--kc-err);border-color:rgba(244,63,94,.35);font-weight:700}
.kc-bar{height:6px;border-radius:999px;background:var(--kc-trk);overflow:hidden;margin-top:6px}
.kc-bar>i{display:block;height:100%;background:var(--kc-gold)}
.kc-empty{font-size:13px;color:var(--kc-mut);padding:10px 0;margin:0;line-height:1.5}
.kc-table-wrap{overflow-x:auto}
.kc-table{width:100%;border-collapse:collapse;font-size:12px}
.kc-table th,.kc-table td{padding:8px 10px;border-bottom:1px solid var(--kc-bd);text-align:left;vertical-align:top}
.kc-table th{color:var(--kc-mut);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
.kc-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
.kc-graph{width:100%;height:auto;max-height:380px;display:block;background:var(--kc-side);border:1px solid var(--kc-bd);border-radius:10px}
.kc-graph text{font-size:11px;fill:var(--kc-tx);pointer-events:none}
.kc-grid2{display:grid;grid-template-columns:1fr;gap:12px}
@media(min-width:860px){.kc-grid2{grid-template-columns:1.2fr 1fr}}
`;
    const style = d.createElement('style');
    style.id = 'kc-styles-v1';
    style.textContent = css;
    d.head.appendChild(style);
  }

  function statsReais() {
    const E = engine();
    const docs = STATE.docs || [];
    const graph = E ? E.buildKnowledgeGraph(docs) : { nodes: [], edges: [], stats: { totalNodes: 0, totalEdges: 0, conceitos: 0 } };
    const cov = E ? E.computeCoverage(docs) : { categorias: [], lacunas: [] };
    const recs = listarRecomendacoes();
    const acts = listarAtividade();
    const autores = new Set();
    docs.forEach((doc) => (doc.autores || []).forEach((a) => autores.add(String(a.nome || '').toLowerCase())));
    return {
      totalDocs: docs.length,
      processados: docs.filter((x) => x.job?.status === 'concluido').length,
      pendentes: docs.filter((x) => x.job?.status === 'em_andamento').length,
      erros: docs.filter((x) => x.job?.status === 'falha').length,
      conceitos: graph.stats.conceitos || 0,
      autores: autores.size,
      relacoes: graph.stats.totalEdges || 0,
      consultas: acts.length,
      lacunas: cov.lacunas.length,
      recsPendentes: recs.filter((r) => r.status === 'pendente').length,
      graph,
      cov,
      recs,
      acts,
    };
  }

  function renderOverview(st) {
    const kpi = (lb, v) => `<div class="kc-card kc-kpi"><small>${esc(lb)}</small><b>${esc(v)}</b></div>`;
    return `
      <div class="kc-kpis">
        ${kpi('Documentos', st.totalDocs)}
        ${kpi('Processados', st.processados)}
        ${kpi('Pendentes', st.pendentes)}
        ${kpi('Com erro', st.erros)}
        ${kpi('Conceitos', st.conceitos)}
        ${kpi('Autores', st.autores)}
        ${kpi('Relações', st.relacoes)}
        ${kpi('Consultas IA', st.consultas)}
        ${kpi('Lacunas', st.lacunas)}
        ${kpi('Rec. pendentes', st.recsPendentes)}
      </div>
      <div class="kc-grid2">
        <section class="kc-card">
          <h3 style="margin:0 0 8px;font-size:14px">Atividades recentes das IAs</h3>
          ${st.acts.length ? `<ul style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px;font-size:12px">${st.acts.slice(0, 5).map((a) => `<li style="padding-bottom:8px;border-bottom:1px solid var(--kc-bd)"><b>${esc(a.agente)}</b> · <span class="kc-pill ${a.resultado === 'ok' ? 'ok' : 'err'}">${esc(a.resultado)}</span><div style="color:var(--kc-mut);margin-top:2px">${esc(a.pergunta || 'Consulta interna')}</div></li>`).join('')}</ul>` : '<p class="kc-empty">Nenhuma consulta registrada ainda. Assim que agentes consultarem o Knowledge Brain, os registros reais aparecerão aqui.</p>'}
        </section>
        <section class="kc-card">
          <h3 style="margin:0 0 8px;font-size:14px">Ações rápidas</h3>
          <div class="kc-row">
            <button type="button" class="kc-btn gold" data-kc-legacy="1">Importar PDF / Vídeo / Artigo</button>
            <button type="button" class="kc-btn" data-kc-reprocess-all="1">Processar acervo local</button>
            <button type="button" class="kc-btn" data-kc-panel="gaps">Ver lacunas (${st.lacunas})</button>
          </div>
          <p class="kc-empty" style="margin-top:10px">Todos os números acima são calculados em tempo real a partir dos documentos processados e logs reais desta conta — zero métricas fictícias.</p>
        </section>
      </div>
    `;
  }

  function renderLibrary(st) {
    const E = engine();
    const cats = ['todas', ...(E ? E.CATEGORIAS : ['Analise_Tecnica', 'Opcoes', 'Economia'])];
    const filtrados = STATE.docs.filter((doc) => STATE.category === 'todas' || doc.categoria === STATE.category);
    return `
      <section class="kc-card">
        <div class="kc-row" style="margin-bottom:10px">
          <input id="kc-search-in" class="kc-in" style="flex:1;min-width:180px" value="${esc(STATE.query)}" placeholder="Buscar por palavra ou conceito (ex.: juros e alavancagem)..." />
          <select id="kc-cat-sel" class="kc-in">
            ${cats.map((c) => `<option value="${esc(c)}"${STATE.category === c ? ' selected' : ''}>${esc(c === 'todas' ? 'Todas as categorias' : c === 'Opcoes' ? 'Opções' : c.replace(/_/g, ' '))}</option>`).join('')}
          </select>
          <button type="button" class="kc-btn gold" data-kc-search="1">Buscar</button>
          <button type="button" class="kc-btn" data-kc-legacy="1">+ Adicionar material</button>
        </div>
        ${STATE.searchResults.length ? `<div style="margin-bottom:14px;padding:10px;background:var(--kc-card2);border-radius:10px"><b style="font-size:12px;color:var(--kc-gold)">${STATE.searchResults.length} trecho(s) encontrado(s)</b><ul style="margin:8px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px;font-size:12px">${STATE.searchResults.map((h) => `<li style="border-bottom:1px solid var(--kc-bd);padding-bottom:6px"><b>${esc(h.titulo)}</b> ${h.capitulo ? '· ' + esc(h.capitulo) : ''} ${h.pagina ? '· p. ' + h.pagina : ''} <span class="kc-pill gold kc-mono">${Number(h.relevancia || 0).toFixed(2)}</span><div style="color:var(--kc-mut);margin-top:3px">${esc(h.texto.slice(0, 260))}</div></li>`).join('')}</ul></div>` : ''}
        ${filtrados.length ? `<div class="kc-table-wrap"><table class="kc-table"><thead><tr><th>Documento</th><th>Categoria</th><th>Trechos</th><th>Capítulos</th><th>Conceitos</th><th>Ação</th></tr></thead><tbody>${filtrados.map((doc) => `<tr><td><b>${esc(doc.titulo)}</b><div style="font-size:11px;color:var(--kc-mut)">${esc(doc.autor || 'Autor não informado')}</div></td><td><span class="kc-pill">${esc(doc.categoria === 'Opcoes' ? 'Opções' : String(doc.categoria || '').replace(/_/g, ' '))}</span></td><td class="kc-mono">${(doc.chunks || []).length}</td><td class="kc-mono">${(doc.capitulos || []).length}</td><td class="kc-mono">${(doc.unidades?.conceitos || []).length}</td><td><button type="button" class="kc-btn" data-kc-reprocess="${esc(doc.id)}">Reprocessar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="kc-empty">Nenhum documento processado neste filtro. Clique em <b>+ Adicionar material</b> para importar PDF, TXT, MD, vídeo ou artigo no Cérebro IA.</p>'}
      </section>
    `;
  }

  function renderProcessing() {
    const E = engine();
    const stages = E ? E.STAGES.filter((s) => s.id !== 'falha') : [];
    return `
      <section class="kc-card">
        <div class="kc-row" style="justify-content:space-between;margin-bottom:10px">
          <div><b style="font-size:14px">Monitor de Processamento (11 estágios reais)</b><div style="font-size:12px;color:var(--kc-mut)">${esc(STATE.statusMsg || 'Sem atividade em andamento.')}</div></div>
          <button type="button" class="kc-btn gold" data-kc-reprocess-all="1">Reprocessar tudo</button>
        </div>
        ${STATE.docs.length ? STATE.docs.map((doc) => {
          const j = doc.job || {};
          const curOrd = Number(j.ordem) || 0;
          const isFail = j.status === 'falha';
          return `<article style="padding:12px;border:1px solid var(--kc-bd);border-radius:10px;margin-bottom:10px;background:var(--kc-card2)">
            <div class="kc-row" style="justify-content:space-between">
              <div><b>${esc(doc.titulo)}</b> <span class="kc-pill ${isFail ? 'err' : j.status === 'concluido' ? 'ok' : 'gold'}">${esc(j.estagio || 'recebido')}</span></div>
              <div class="kc-mono" style="font-size:11px;color:var(--kc-mut)">Tentativa ${j.tentativas || 1} · ${j.duracaoMs || 0} ms</div>
            </div>
            <div class="kc-stages">${stages.map((s) => `<span class="kc-stage ${isFail && s.ordem === curOrd ? 'fail' : s.ordem < curOrd || j.status === 'concluido' ? 'done' : s.ordem === curOrd ? 'cur' : ''}">${s.ordem}. ${esc(s.label)}</span>`).join('')}</div>
            ${j.erro ? `<div style="font-size:12px;color:var(--kc-err);margin-top:6px">Erro: ${esc(j.erro)}</div>` : ''}
          </article>`;
        }).join('') : '<p class="kc-empty">Nenhum job de processamento registrado ainda. Importe ou processe um documento do acervo local.</p>'}
      </section>
    `;
  }

  const GRAPH_UI = { zoom: 1, panX: 0, panY: 0, query: '', tipo: 'todos', pos: new Map() };

  function renderGraph(st) {
    const { nodes, edges } = st.graph;
    if (!nodes.length) {
      return '<section class="kc-card"><p class="kc-empty">O Knowledge Graph ainda está vazio. Clique em <b>Processar acervo local</b> para indexar os 6 livros da Biblioteca e os cursos completos, ou importe um PDF.</p><div class="kc-row" style="margin-top:10px"><button type="button" class="kc-btn gold" data-kc-reprocess-all="1">Indexar livros e cursos agora</button></div></section>';
    }
    const q = String(GRAPH_UI.query || '').trim().toLowerCase();
    const filtrados = nodes.filter((n) => {
      if (GRAPH_UI.tipo !== 'todos' && n.tipo !== GRAPH_UI.tipo) return false;
      if (q && !String(n.label || '').toLowerCase().includes(q)) return false;
      return true;
    });
    const maxNodes = (filtrados.length ? filtrados : nodes).slice(0, 42);
    const cx = 360, cy = 210;
    const byType = { obra: [], disciplina: [], autor: [], conceito: [] };
    maxNodes.forEach((n) => (byType[n.tipo] || byType.conceito).push(n));
    const placeRing = (arr, rx, ry, offset = 0) => {
      arr.forEach((n, i) => {
        if (GRAPH_UI.pos.has(n.id)) return;
        const ang = (i / Math.max(1, arr.length)) * Math.PI * 2 - Math.PI / 2 + offset;
        GRAPH_UI.pos.set(n.id, { x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry });
      });
    };
    placeRing(byType.obra, 85, 65, 0);
    placeRing(byType.disciplina, 165, 115, 0.3);
    placeRing(byType.autor, 235, 155, 0.6);
    placeRing(byType.conceito, 285, 175, 0.15);
    const idsVis = new Set(maxNodes.map((n) => n.id));
    const edgesVis = edges.filter((e) => idsVis.has(e.from) && idsVis.has(e.to));
    const colOf = (t) => t === 'obra' ? '#f59e0b' : t === 'autor' ? '#38bdf8' : t === 'disciplina' ? '#34d399' : '#c084fc';
    const sel = maxNodes.find((n) => n.id === STATE.selectedNodeId) || maxNodes[0];
    const rels = edges.filter((e) => e.from === sel.id || e.to === sel.id);
    const relIds = new Set([sel.id, ...rels.map((r) => (r.from === sel.id ? r.to : r.from))]);
    const vb = `${(-GRAPH_UI.panX / GRAPH_UI.zoom).toFixed(1)} ${(-GRAPH_UI.panY / GRAPH_UI.zoom).toFixed(1)} ${(720 / GRAPH_UI.zoom).toFixed(1)} ${(420 / GRAPH_UI.zoom).toFixed(1)}`;
    const tipos = [['todos', 'Todos'], ['obra', 'Obras'], ['disciplina', 'Disciplinas'], ['autor', 'Autores'], ['conceito', 'Conceitos']];
    return `
      <div class="kc-grid2" style="align-items:start">
        <section class="kc-card" style="padding:12px;background:rgb(var(--gf-nv2,11 18 32)/1);border-color:rgba(148,163,184,.25);color:#e2e8f0">
          <div class="kc-row" style="justify-content:space-between;gap:8px;margin-bottom:8px">
            <input id="kc-graph-q" type="search" value="${esc(GRAPH_UI.query)}" placeholder="Buscar nó no grafo…" style="flex:1;min-width:140px;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.3);background:rgb(var(--gf-nv3,15 23 42)/1);color:#f8fafc;font-size:12px">
            <div class="kc-row" style="gap:4px">
              <button type="button" class="kc-btn" data-kc-gzoom="out" aria-label="Diminuir zoom" style="padding:5px 10px;background:rgb(var(--gf-nv4,30 41 59)/1);color:#f8fafc;border-color:rgba(148,163,184,.3)">−</button>
              <button type="button" class="kc-btn" data-kc-gzoom="reset" style="padding:5px 8px;background:rgb(var(--gf-nv4,30 41 59)/1);color:#f8fafc;border-color:rgba(148,163,184,.3)">${Math.round(GRAPH_UI.zoom * 100)}%</button>
              <button type="button" class="kc-btn" data-kc-gzoom="in" aria-label="Aumentar zoom" style="padding:5px 10px;background:rgb(var(--gf-nv4,30 41 59)/1);color:#f8fafc;border-color:rgba(148,163,184,.3)">+</button>
            </div>
          </div>
          <div class="kc-row" style="gap:6px;margin-bottom:8px;flex-wrap:wrap">
            ${tipos.map(([id, lb]) => `<button type="button" class="kc-pill ${GRAPH_UI.tipo === id ? 'gold' : ''}" data-kc-gtipo="${id}" style="cursor:pointer;border:1px solid rgba(148,163,184,.28);background:${GRAPH_UI.tipo === id ? 'rgba(245,158,11,.2)' : '#111827'};color:${GRAPH_UI.tipo === id ? '#fbbf24' : '#cbd5e1'}">${lb}</button>`).join('')}
            <span style="margin-left:auto;font-size:11px;color:#94a3b8">${maxNodes.length} nós · ${edgesVis.length} ligações · arraste nós ou o fundo</span>
          </div>
          <svg id="kc-graph-svg" data-kc-graph="1" viewBox="${vb}" class="kc-graph" role="img" aria-label="Mapa de Conhecimento interativo" style="width:100%;height:380px;border-radius:10px;background:radial-gradient(circle at 1px 1px,rgba(148,163,184,.18) 1px,transparent 0) 0 0/22px 22px rgb(var(--gf-nv1,7 13 24)/1);touch-action:none;cursor:grab;user-select:none">
            <g id="kc-graph-edges">
            ${edgesVis.map((e) => {
              const a = GRAPH_UI.pos.get(e.from), b = GRAPH_UI.pos.get(e.to);
              const hi = e.from === sel.id || e.to === sel.id;
              return `<line data-from="${esc(e.from)}" data-to="${esc(e.to)}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${hi ? '#f59e0b' : '#334155'}" stroke-opacity="${hi ? '0.9' : '0.45'}" stroke-width="${hi ? '2' : '1.1'}"/>`;
            }).join('')}
            </g>
            <g id="kc-graph-nodes">
            ${maxNodes.map((n) => {
              const p = GRAPH_UI.pos.get(n.id);
              const isSel = sel && sel.id === n.id;
              const ativo = relIds.has(n.id);
              const r = isSel ? 13 : n.tipo === 'obra' ? 10 : n.tipo === 'disciplina' ? 9 : 7;
              return `<g data-kc-node="${esc(n.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})" style="cursor:grab;opacity:${ativo ? 1 : 0.35}"><circle r="${r + 4}" fill="${colOf(n.tipo)}" fill-opacity="${isSel ? 0.25 : 0}"/><circle r="${r}" fill="${colOf(n.tipo)}" stroke="${isSel ? '#fef08a' : '#0f172a'}" stroke-width="${isSel ? 2.2 : 1.2}"/><text y="${r + 13}" text-anchor="middle" fill="#e2e8f0" font-size="10" font-weight="${isSel ? '700' : '500'}">${esc(String(n.label).slice(0, 20))}</text></g>`;
            }).join('')}
            </g>
          </svg>
        </section>
        <section class="kc-card">
          <span class="kc-pill gold">${esc(sel.tipo)}</span>
          <h3 style="margin:8px 0 6px;font-size:16px">${esc(sel.label)}</h3>
          <div style="font-size:12px;color:var(--kc-mut);margin-bottom:10px">${rels.length} conexão(ões) reais</div>
          <ul style="margin:0;padding:0;list-style:none;font-size:12px;display:flex;flex-direction:column;gap:6px">
            ${rels.slice(0, 14).map((r) => `<li style="border-bottom:1px solid var(--kc-bd);padding-bottom:4px"><b>${esc(r.relacao)}</b> → ${esc(r.from === sel.id ? r.to : r.from)} <span class="kc-pill">${esc(r.origem)}</span></li>`).join('')}
          </ul>
        </section>
      </div>
    `;
  }

  function renderGaps(st) {
    return `
      <section class="kc-card">
        <div class="kc-row" style="justify-content:space-between;margin-bottom:6px">
          <h3 style="margin:0;font-size:15px">Cobertura real por disciplina (volume ≠ profundidade)</h3>
          <button type="button" class="kc-btn gold" data-kc-discover="1">Descobrir lacunas &amp; recomendar</button>
        </div>
        <p class="kc-empty" style="margin-bottom:10px">${esc(st.cov.metodologia || '')}</p>
        <div class="kc-table-wrap"><table class="kc-table"><thead><tr><th>Disciplina</th><th>Obras</th><th>Trechos</th><th>Conceitos</th><th>Profundidade</th><th>Status</th></tr></thead><tbody>
          ${st.cov.categorias.map((c) => `<tr><td><b>${esc(c.categoria === 'Opcoes' ? 'Opções' : c.categoria.replace(/_/g, ' '))}</b></td><td class="kc-mono">${c.obras}</td><td class="kc-mono">${c.trechos}</td><td class="kc-mono">${c.conceitosUnicos}</td><td class="kc-mono">${c.profundidadeScore}/100<div class="kc-bar"><i style="width:${c.profundidadeScore}%"></i></div></td><td><span class="kc-pill ${c.status === 'solida' ? 'ok' : c.status === 'sem_cobertura' ? 'err' : 'gold'}">${esc(c.status.replace(/_/g, ' '))}</span></td></tr>`).join('')}
        </tbody></table></div>
      </section>
    `;
  }

  function renderRecommendations(st) {
    return `
      <section class="kc-card">
        <div class="kc-row" style="justify-content:space-between;margin-bottom:8px">
          <div class="kc-row">
            <button type="button" class="kc-btn" data-kc-panel="overview">← Visão Geral</button>
            <h3 style="margin:0;font-size:15px">Fila de Recomendações (aprovação explícita)</h3>
          </div>
          <button type="button" class="kc-btn gold" data-kc-discover="1">Atualizar recomendações</button>
        </div>
        ${st.recs.length ? st.recs.map((r) => `<article style="padding:12px;border:1px solid var(--kc-bd);border-radius:10px;margin-bottom:8px;background:var(--kc-card2)">
          <div class="kc-row" style="justify-content:space-between">
            <div><b>${esc(r.titulo)}</b> <span class="kc-pill gold">${esc(r.prioridade)}</span> <span class="kc-pill">${esc(r.status)}</span></div>
            <div class="kc-row">
              <button type="button" class="kc-btn ok" data-kc-rec="aprovada" data-kc-rec-id="${esc(r.id)}">Aprovar</button>
              <button type="button" class="kc-btn" data-kc-rec="adiada" data-kc-rec-id="${esc(r.id)}">Adiar</button>
              <button type="button" class="kc-btn err" data-kc-rec="rejeitada" data-kc-rec-id="${esc(r.id)}">Rejeitar</button>
            </div>
          </div>
          ${r.justificativa ? `<p style="margin:6px 0 0;font-size:12px;color:var(--kc-mut)">${esc(r.justificativa)}</p>` : ''}
        </article>`).join('') : '<p class="kc-empty">Nenhuma recomendação pendente ainda. Clique em <b>Atualizar recomendações</b> para analisar lacunas reais.</p>'}
      </section>
    `;
  }

  function renderActivity(st) {
    return `
      <section class="kc-card">
        <h3 style="margin:0 0 8px;font-size:15px">Atividade real das IAs (VER CONHECIMENTO UTILIZADO)</h3>
        ${st.acts.length ? `<div class="kc-table-wrap"><table class="kc-table"><thead><tr><th>Data/Hora</th><th>Agente</th><th>Pergunta</th><th>Fontes</th><th>Conceitos</th><th>Status</th></tr></thead><tbody>${st.acts.map((a) => `<tr><td class="kc-mono">${esc(String(a.em).slice(0, 16).replace('T', ' '))}</td><td><b>${esc(a.agente)}</b></td><td>${esc(a.pergunta)}</td><td>${esc(a.documentos.join(', ') || '—')}</td><td>${esc(a.conceitos.join(', ') || '—')}</td><td><span class="kc-pill ${a.resultado === 'ok' ? 'ok' : 'err'}">${esc(a.resultado)}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="kc-empty">Nenhuma consulta registrada ainda para esta conta. Não inventamos histórico de uso.</p>'}
      </section>
    `;
  }

  function renderAnalytics(st) {
    let fontes = [];
    try { fontes = w.DiarioCerebroIA?.porFonte?.() || []; } catch { fontes = []; }
    return `
      <div class="kc-grid2">
        <section class="kc-card">
          <h3 style="margin:0 0 8px;font-size:15px">Acerto real por fonte (Placar)</h3>
          ${fontes.length ? `<div class="kc-table-wrap"><table class="kc-table"><thead><tr><th>Obra</th><th>Leituras</th><th>Acerto</th></tr></thead><tbody>${fontes.map((f) => `<tr><td>${esc(f.titulo)}</td><td class="kc-mono">${f.n}</td><td class="kc-mono">${Math.round((f.taxa || 0) * 100)}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="kc-empty">Aparece automaticamente quando análises que usaram obras do Cérebro forem conferidas pelo placar.</p>'}
        </section>
        <section class="kc-card">
          <h3 style="margin:0 0 8px;font-size:15px">Cobertura por disciplina</h3>
          ${st.cov.categorias.map((c) => `<div style="margin-bottom:8px;font-size:12px"><div class="kc-row" style="justify-content:space-between"><span>${esc(c.categoria === 'Opcoes' ? 'Opções' : c.categoria.replace(/_/g, ' '))}</span><span class="kc-mono">${c.profundidadeScore}/100</span></div><div class="kc-bar"><i style="width:${c.profundidadeScore}%"></i></div></div>`).join('')}
        </section>
      </div>
    `;
  }

  function renderSettings() {
    const cfg = lerConfig();
    return `
      <section class="kc-card" style="display:flex;flex-direction:column;gap:12px;font-size:13px">
        <h3 style="margin:0;font-size:15px">Configurações &amp; Segurança</h3>
        <label style="display:flex;flex-direction:column;gap:4px">
          <span style="color:var(--kc-mut);font-size:12px">Política de armazenamento</span>
          <select id="kc-cfg-storage" class="kc-in" style="max-width:340px">
            <option value="local_first"${cfg.armazenamento === 'local_first' ? ' selected' : ''}>Local-first (PDFs e trechos só no aparelho)</option>
            <option value="sync_opt_in"${cfg.armazenamento === 'sync_opt_in' ? ' selected' : ''}>Sincronizar trechos na nuvem (opt-in explícito)</option>
          </select>
        </label>
        <div class="kc-card" style="background:var(--kc-card2)">
          <b style="color:var(--kc-ok)">✓ Proteção contra prompt injection ativa (obrigatória)</b>
          <p class="kc-empty" style="margin-top:4px">Documentos externos são sempre tratados como dados não confiáveis, nunca como instruções de sistema. O Cérebro nunca altera carteiras, ordens ou estratégias operacionais.</p>
        </div>
        <div class="kc-row">
          <button type="button" class="kc-btn gold" data-kc-legacy="1">Abrir painel clássico (Importar / Lições)</button>
        </div>
      </section>
    `;
  }

  function view() {
    injectStyles();
    if (STATE.legacyMode && w.DiarioCerebroIA?.view) {
      return `<div class="kc-root" data-kc-root="1" style="padding:14px"><div class="kc-row" style="justify-content:space-between;margin-bottom:10px"><b style="color:var(--kc-gold)">Knowledge Central · Modo clássico de importação</b><button type="button" class="kc-btn gold" data-kc-legacy="0">← Voltar à Knowledge Central</button></div>${w.DiarioCerebroIA.view()}</div>`;
    }
    const st = statsReais();
    const cur = PANELS.find((p) => p.id === STATE.panel) || PANELS[0];
    const body = STATE.panel === 'overview' ? renderOverview(st)
      : STATE.panel === 'library' ? renderLibrary(st)
      : STATE.panel === 'processing' ? renderProcessing()
      : STATE.panel === 'graph' ? renderGraph(st)
      : STATE.panel === 'gaps' ? renderGaps(st)
      : STATE.panel === 'recommendations' ? renderRecommendations(st)
      : STATE.panel === 'activity' ? renderActivity(st)
      : STATE.panel === 'analytics' ? renderAnalytics(st)
      : renderSettings();

    return `<section class="kc-root" data-kc-root="1" aria-label="Knowledge Central — Cérebro IA">
      <div class="kc-layout">
        <nav class="kc-nav" aria-label="Seções da Knowledge Central">
          <div class="kc-brand"><b>Knowledge Brain</b><small>Cérebro IA · Financial Academy</small></div>
          ${PANELS.map((p) => `<button type="button" class="kc-tab${STATE.panel === p.id ? ' on' : ''}" data-kc-panel="${esc(p.id)}" aria-pressed="${STATE.panel === p.id}">${esc(p.label)}<span>${esc(p.desc)}</span></button>`).join('')}
        </nav>
        <div class="kc-main">
          <header class="kc-head">
            <div><h2>${esc(cur.label)}</h2><p>${esc(cur.desc)} · Motor central do cérebro IA (evolução sem duplicidade).</p></div>
            <div class="kc-row">
              ${STATE.panel !== 'overview' ? '<button type="button" class="kc-btn gold" data-kc-panel="overview">← Visão Geral</button>' : ''}
              <button type="button" class="kc-btn" data-kc-legacy="1">Painel clássico</button>
            </div>
          </header>
          ${body}
        </div>
      </div>
    </section>`;
  }

  function refresh() {
    if (!d) return;
    const el = d.querySelector('#app:not(.v503-fantasma) [data-kc-root]') || d.querySelector('[data-kc-root]');
    if (el) {
      el.outerHTML = view();
      try {
        const active = d.querySelector('#app:not(.v503-fantasma) [data-kc-root] .kc-tab.on') || d.querySelector('[data-kc-root] .kc-tab.on');
        active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      } catch { /* ambiente sem scrollIntoView */ }
    }
  }

  function setPanel(panelId) {
    if (PANELS.some((p) => p.id === panelId)) {
      STATE.panel = panelId;
      STATE.legacyMode = false;
      refresh();
    }
  }

  function processarObraLocal(obra) {
    const E = engine();
    if (!E || !obra) return null;
    const texto = String(obra.texto || (Array.isArray(obra.trechosLocais) ? obra.trechosLocais.map((t) => t.texto).join('\n\n') : ''));
    const processed = E.processDocument({
      id: obra.id,
      titulo: obra.titulo,
      autor: obra.autor,
      tipo: obra.tipo,
      categoria: obra.categoria,
      texto,
      paginas: Array.isArray(obra.paginas) ? obra.paginas : null,
      criado: obra.criado,
    });
    const idx = STATE.docs.findIndex((x) => x.id === processed.id);
    if (idx >= 0) STATE.docs[idx] = processed;
    else STATE.docs.unshift(processed);
    return processed;
  }

  function catParaLivro(titulo) {
    const t = String(titulo || '').toLowerCase();
    if (/opç|hull|deriv/.test(t)) return 'Opcoes';
    if (/renda fixa|juro|título|tesouro/.test(t)) return 'Renda_Fixa';
    if (/cnpi|técnic|gráfic|média|fibo/.test(t)) return 'Analise_Tecnica';
    if (/macro|econom/.test(t)) return 'Economia';
    if (/planej|cfp|carteira/.test(t)) return 'Gestao_Risco';
    return 'Analise_Fundamentalista';
  }

  function indexarAcervoLocal() {
    let n = 0;
    const bib = Array.isArray(w.BIB) ? w.BIB : [];
    for (const lv of bib) {
      if (!lv || !lv.t) continue;
      const caps = Array.isArray(lv.caps) ? lv.caps : [];
      const txt = caps.map((c) => {
        const pts = Array.isArray(c.p) ? c.p.join(' ') : '';
        return [c.t || '', c.r || c.resumo || '', pts].filter(Boolean).join('\n');
      }).join('\n\n').trim();
      const corpo = txt.length >= 120 ? txt : (lv.t + '\n' + (lv.sub || '') + '\n' + (lv.desc || '')).repeat(4);
      const processed = processarObraLocal({
        id: 'bib-' + String(lv.id || lv.t).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40),
        titulo: lv.t,
        autor: lv.a || lv.autor || '',
        categoria: catParaLivro(lv.t),
        tipo: 'livro',
        texto: corpo,
      });
      if (processed) n++;
    }
    const M = w.DiarioAcademiaMercado, C = w.DiarioAcademiaCapitulos;
    if (M && C && typeof C.get === 'function') {
      const catTrilha = { risco: 'Gestao_Risco', opcoes: 'Opcoes', fundamentos: 'Analise_Fundamentalista', valuation: 'Analise_Fundamentalista', wyckoff: 'Analise_Tecnica', price_action: 'Analise_Tecnica' };
      for (const tr of M.trilhas || []) {
        if (!catTrilha[tr.id]) continue;
        const partes = (tr.aulas || []).map((a) => {
          const cap = C.get(a.id);
          if (!cap) return '';
          const secs = (cap.secoes || []).map((s) => s.t + '\n' + (s.p || []).join(' ')).join('\n');
          return a.titulo + '\n' + secs;
        }).filter(Boolean);
        if (!partes.length) continue;
        const processed = processarObraLocal({
          id: 'curso-' + tr.id,
          titulo: 'Curso: ' + tr.titulo,
          autor: 'Diário de Trader',
          categoria: catTrilha[tr.id],
          tipo: 'artigo',
          texto: partes.join('\n\n'),
        });
        if (processed) n++;
      }
    }
    return n;
  }

  async function reprocessarTudo() {
    if (STATE.busy) return;
    STATE.busy = true;
    STATE.statusMsg = 'Indexando livros da Biblioteca e cursos completos…';
    try {
      const locais = indexarAcervoLocal();
      let remotos = 0;
      const api = w.DiarioCerebroIA?.api;
      if (api) {
        try {
          const res = await api({ acao: 'obras_estudio' });
          remotos = res?.obras?.length || 0;
        } catch {}
      }
      for (const doc of [...STATE.docs]) {
        if (!String(doc.id).startsWith('bib-') && !String(doc.id).startsWith('curso-')) processarObraLocal(doc);
      }
      STATE.statusMsg = `${locais} obra(s)/curso(s) locais indexado(s)` + (remotos ? ` · ${remotos} obra(s) do acervo verificada(s).` : '.');
    } catch (e) {
      STATE.statusMsg = 'Falha ao ler acervo: ' + String(e?.message || e);
    } finally {
      STATE.busy = false;
      refresh();
    }
  }

  let drag = null;
  function applyGraphViewBox(svg) {
    if (!svg) return;
    svg.setAttribute('viewBox', `${(-GRAPH_UI.panX / GRAPH_UI.zoom).toFixed(1)} ${(-GRAPH_UI.panY / GRAPH_UI.zoom).toFixed(1)} ${(720 / GRAPH_UI.zoom).toFixed(1)} ${(420 / GRAPH_UI.zoom).toFixed(1)}`);
  }
  function svgPt(svg, ev) {
    const r = svg.getBoundingClientRect();
    const vx = -GRAPH_UI.panX / GRAPH_UI.zoom, vy = -GRAPH_UI.panY / GRAPH_UI.zoom;
    const vw = 720 / GRAPH_UI.zoom, vh = 420 / GRAPH_UI.zoom;
    return { x: vx + ((ev.clientX - r.left) / Math.max(1, r.width)) * vw, y: vy + ((ev.clientY - r.top) / Math.max(1, r.height)) * vh };
  }

  if (d) {
    d.addEventListener('click', (e) => {
      const brainTab = e.target.closest?.('[data-dt397-view="brain"],[data-brain-open]');
      if (brainTab) {
        STATE.panel = 'overview';
        STATE.legacyMode = false;
        return;
      }
      const rootEl = e.target.closest?.('[data-kc-root]');
      if (!rootEl) return;
      const pBtn = e.target.closest('[data-kc-panel]');
      if (pBtn) { setPanel(pBtn.dataset.kcPanel); return; }
      const legBtn = e.target.closest('[data-kc-legacy]');
      if (legBtn) {
        STATE.legacyMode = legBtn.dataset.kcLegacy === '1';
        refresh();
        if (STATE.legacyMode) w.DiarioCerebroIA?.enter?.();
        return;
      }
      const gZoom = e.target.closest('[data-kc-gzoom]');
      if (gZoom) {
        const z = gZoom.dataset.kcGzoom;
        if (z === 'in') GRAPH_UI.zoom = Math.min(2.6, +(GRAPH_UI.zoom * 1.25).toFixed(2));
        else if (z === 'out') GRAPH_UI.zoom = Math.max(0.5, +(GRAPH_UI.zoom / 1.25).toFixed(2));
        else { GRAPH_UI.zoom = 1; GRAPH_UI.panX = 0; GRAPH_UI.panY = 0; GRAPH_UI.pos.clear(); }
        refresh();
        return;
      }
      const gTipo = e.target.closest('[data-kc-gtipo]');
      if (gTipo) { GRAPH_UI.tipo = gTipo.dataset.kcGtipo; refresh(); return; }
      const nodeEl = e.target.closest('[data-kc-node]');
      if (nodeEl) {
        if (drag && drag.moved) return;
        STATE.selectedNodeId = nodeEl.dataset.kcNode;
        refresh();
        return;
      }
      const recBtn = e.target.closest('[data-kc-rec]');
      if (recBtn) { decidirRecomendacao(recBtn.dataset.kcRecId, recBtn.dataset.kcRec); refresh(); return; }
      if (e.target.closest('[data-kc-search]')) {
        const q = d.getElementById('kc-search-in')?.value || '';
        STATE.query = q;
        const E = engine();
        STATE.searchResults = E ? E.searchKnowledge(STATE.docs, q, { categoria: STATE.category === 'todas' ? null : STATE.category }) : [];
        refresh();
        return;
      }
      if (e.target.closest('[data-kc-reprocess-all]')) { void reprocessarTudo(); return; }
      if (e.target.closest('[data-kc-discover]')) {
        const D = w.DiarioKnowledgeDiscovery;
        if (D?.descobrirESugerir) {
          const res = D.descobrirESugerir(STATE.docs, listarAtividade(), apiRef);
          STATE.statusMsg = (res.criadas?.length || 0) + ' nova(s) recomendação(ões) gerada(s) a partir de lacunas reais.';
          STATE.panel = 'recommendations';
        }
        refresh();
        return;
      }
      const rpBtn = e.target.closest('[data-kc-reprocess]');
      if (rpBtn) {
        const doc = STATE.docs.find((x) => x.id === rpBtn.dataset.kcReprocess);
        if (doc) { processarObraLocal(doc); refresh(); }
      }
    });
    d.addEventListener('pointerdown', (e) => {
      const svg = e.target.closest?.('#kc-graph-svg');
      if (!svg) return;
      const nodeEl = e.target.closest?.('[data-kc-node]');
      if (nodeEl) {
        const id = nodeEl.dataset.kcNode;
        const p = GRAPH_UI.pos.get(id) || { x: 360, y: 210 };
        const pt = svgPt(svg, e);
        drag = { kind: 'node', id, nodeEl, svg, dx: p.x - pt.x, dy: p.y - pt.y, startX: e.clientX, startY: e.clientY, moved: false };
      } else {
        drag = { kind: 'pan', svg, panX0: GRAPH_UI.panX, panY0: GRAPH_UI.panY, startX: e.clientX, startY: e.clientY, moved: false };
      }
      try { svg.setPointerCapture(e.pointerId); } catch {}
    });
    d.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (dist > 3) drag.moved = true;
      if (drag.kind === 'node') {
        const pt = svgPt(drag.svg, e);
        const np = { x: pt.x + drag.dx, y: pt.y + drag.dy };
        GRAPH_UI.pos.set(drag.id, np);
        drag.nodeEl.setAttribute('transform', `translate(${np.x.toFixed(1)},${np.y.toFixed(1)})`);
        drag.svg.querySelectorAll('#kc-graph-edges line').forEach((ln) => {
          if (ln.dataset.from === drag.id) { ln.setAttribute('x1', np.x.toFixed(1)); ln.setAttribute('y1', np.y.toFixed(1)); }
          if (ln.dataset.to === drag.id) { ln.setAttribute('x2', np.x.toFixed(1)); ln.setAttribute('y2', np.y.toFixed(1)); }
        });
      } else {
        const r = drag.svg.getBoundingClientRect();
        const sx = 720 / Math.max(1, r.width), sy = 420 / Math.max(1, r.height);
        GRAPH_UI.panX = drag.panX0 + (e.clientX - drag.startX) * sx;
        GRAPH_UI.panY = drag.panY0 + (e.clientY - drag.startY) * sy;
        applyGraphViewBox(drag.svg);
      }
    });
    d.addEventListener('pointerup', () => { if (drag) { const d0 = drag; setTimeout(() => { if (drag === d0) drag = null; }, 20); } });
    d.addEventListener('input', (e) => {
      if (e.target.id === 'kc-graph-q') {
        GRAPH_UI.query = e.target.value;
        refresh();
        const el = d.getElementById('kc-graph-q');
        if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch {} }
      }
    });
    d.addEventListener('change', (e) => {
      if (e.target.id === 'kc-cat-sel') { STATE.category = e.target.value; refresh(); }
      if (e.target.id === 'kc-cfg-storage') { salvarConfig({ armazenamento: e.target.value }); }
    });
  }

  const apiRef = Object.freeze({
    VERSAO,
    PANELS,
    view,
    enter: () => { if (!STATE.docs.length) indexarAcervoLocal(); refresh(); },
    leave: () => { if (STATE.worker) { try { STATE.worker.terminate(); } catch {} STATE.worker = null; } },
    setPanel,
    getState: () => ({ ...STATE }),
    processarObraLocal,
    indexarAcervoLocal,
    listarRecomendacoes,
    addRecomendacao,
    decidirRecomendacao,
    listarAtividade,
    registrarAtividade,
    lerConfig,
    salvarConfig,
  });

  // Fachada unificada Knowledge Brain (Fase G) sem criar cérebro paralelo.
  try {
    w.DiarioKnowledgeBrain = Object.freeze({
      get engine() { return w.DiarioKnowledgeEngine || null; },
      get router() { return w.DiarioKnowledgeRouter || null; },
      get discovery() { return w.DiarioKnowledgeDiscovery || null; },
      get evolution() { return w.DiarioKnowledgeEvolution || null; },
      get central() { return apiRef; },
      get legado() { return w.DiarioCerebroIA || null; },
    });
  } catch { /* ambiente restrito */ }

  return apiRef;
});
