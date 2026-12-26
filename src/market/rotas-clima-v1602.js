/* v1602 — Mapa Global de Rotas do Agro, Portos, Zonas de Tensão & Clima (estilo Zigo)
 * - Totalmente gratuito, zero chave paga, zero Supabase.
 * - Mapa base Leaflet (lazy-load CDN) com fallback SVG interativo escuro caso offline/bloqueado.
 * - Dados ao vivo reais (com cache local e timeout):
 *   • NASA EONET v3 (eventos climáticos e incêndios ativos)
 *   • USGS M2.5+ (terremotos nas últimas 24h)
 *   • Open-Meteo (temperatura mín/máx, chuva mm e umidade do solo superfície/raiz nas 6 praças BR + Corn Belt EUA)
 *   • NASA GIBS (satélite real opcional — desligado por padrão para poupar banda no celular)
 * - Camadas estratégicas: 9 Portos Brasil, 8 Portos Globais, 5 Zonas de Tensão (Ormuz, Suez, Panamá, Mar Negro, Malaca),
 *   4 Rotas Marítimas, Painel ENSO (NOAA/CPC) e referência de Line-up Portuário (Santos/Paranaguá).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioRotasClima = api;
})(typeof window !== 'undefined' ? window : globalThis, function (w) {
  'use strict';

  const VERSAO = 'v1602';

  const PORTOS_BR = Object.freeze([
    { id: 'santos', nome: 'Santos (SP)', lat: -23.96, lon: -46.30, carga: 'Soja, Milho, Açúcar, Café, Farelo', nota: 'Maior porto da América Latina; principal saída do Centro-Oeste.' },
    { id: 'paranagua', nome: 'Paranaguá (PR)', lat: -25.51, lon: -48.51, carga: 'Soja, Farelo, Milho, Açúcar, Pellets', nota: 'Corredor de exportação APPA; referência de prêmio FOB.' },
    { id: 'barcarena', nome: 'Barcarena (PA)', lat: -1.51, lon: -48.62, carga: 'Soja, Milho (Arco Norte)', nota: 'Saída estratégica via BR-163 / rio Tapajós.' },
    { id: 'itaqui', nome: 'Itaqui (MA)', lat: -2.57, lon: -44.36, carga: 'Soja, Milho, Minério', nota: 'Escoamento do MATOPIBA pela Ferrovia Norte-Sul.' },
    { id: 'riogrande', nome: 'Rio Grande (RS)', lat: -32.04, lon: -52.10, carga: 'Soja, Trigo, Farelo', nota: 'Principal porto graneleiro do extremo sul.' },
    { id: 'vitoria', nome: 'Vitória / Tubarão (ES)', lat: -20.29, lon: -40.25, carga: 'Minério de Ferro, Café, Celulose', nota: 'Terminal Vale / EFVM.' },
    { id: 'itajai', nome: 'Itajaí (SC)', lat: -26.90, lon: -48.66, carga: 'Carnes / Frigoríficos, Contêineres', nota: 'Polo exportador de proteína animal.' },
    { id: 'ilheus', nome: 'Ilhéus (BA)', lat: -14.79, lon: -39.04, carga: 'Cacau, Soja (Oeste BA)', nota: 'Porto regional da Bahia.' },
    { id: 'fortaleza', nome: 'Mucuripe / Fortaleza (CE)', lat: -3.71, lon: -38.48, carga: 'Trigo (import.), Combustíveis', nota: 'Hub nordestino de granéis.' }
  ]);

  const PORTOS_GLOBAIS = Object.freeze([
    { id: 'xangai', nome: 'Xangai (CN)', lat: 31.23, lon: 121.47, carga: 'Maior importador global de grãos/minério' },
    { id: 'qingdao', nome: 'Qingdao (CN)', lat: 36.07, lon: 120.38, carga: 'Polo de minério de ferro e soja' },
    { id: 'rotterdam', nome: 'Roterdã (NL)', lat: 51.92, lon: 4.48, carga: 'Principal hub europeu de energia e grãos' },
    { id: 'singapura', nome: 'Cingapura (SG)', lat: 1.26, lon: 103.82, carga: 'Hub de combustíveis e Estreito de Malaca' },
    { id: 'nola', nome: 'Nova Orleans / Golfo (EUA)', lat: 29.95, lon: -90.07, carga: 'Exportação milho/soja EUA (rio Mississippi)' },
    { id: 'houston', nome: 'Houston (EUA)', lat: 29.74, lon: -95.27, carga: 'Refino, WTI, diesel e petroquímica' },
    { id: 'rosario', nome: 'Rosário (AR)', lat: -32.95, lon: -60.65, carga: 'Maior polo mundial de farelo e óleo de soja' },
    { id: 'panama_p', nome: 'Balboa / Panamá', lat: 8.95, lon: -79.56, carga: 'Acesso Pacífico–Atlântico para graneleiros' }
  ]);

  const ZONAS_TENSAO = Object.freeze([
    { id: 'ormuz', nome: 'Estreito de Ormuz', lat: 26.56, lon: 56.25, nivel: 'ALTO', impacto: '~20% do petróleo marítimo mundial. Risco eleva prêmio do Brent imediatamente.' },
    { id: 'suez', nome: 'Canal de Suez / Mar Vermelho', lat: 27.91, lon: 33.99, nivel: 'ALTO', impacto: 'Desvios pelo Cabo da Boa Esperança elevam frete e atrasam entregas de cru e diesel.' },
    { id: 'panama', nome: 'Canal do Panamá', lat: 9.08, lon: -79.68, nivel: 'MÉDIO', impacto: 'Restrições hídricas limitam calado de graneleiros EUA → Ásia.' },
    { id: 'mar_negro', nome: 'Mar Negro', lat: 43.41, lon: 34.29, nivel: 'ALTO', impacto: 'Corredor crítico de trigo, milho, óleo de girassol e petróleo russo/ucraniano.' },
    { id: 'malaca', nome: 'Estreito de Malaca', lat: 2.50, lon: 101.20, nivel: 'MÉDIO', impacto: 'Principal gargalo energético entre Oriente Médio e China/Japão.' }
  ]);

  const ROTAS_MARITIMAS = Object.freeze([
    { id: 'br_cn_cabo', nome: 'Brasil → China (Cabo da Boa Esperança)', cor: '#22c55e', pts: [[-23.96, -46.30], [-34.5, -15.0], [-35.2, 18.5], [-20.0, 62.0], [1.26, 103.82], [22.0, 114.5], [31.23, 121.47]] },
    { id: 'br_eu', nome: 'Brasil → Europa (Roterdã)', cor: '#38bdf8', pts: [[-23.96, -46.30], [-8.0, -32.0], [18.0, -22.0], [38.0, -10.0], [51.92, 4.48]] },
    { id: 'us_asia', nome: 'Golfo EUA → Ásia (Panamá)', cor: '#f59e0b', pts: [[29.95, -90.07], [20.0, -83.0], [9.08, -79.68], [15.0, -110.0], [22.0, -160.0], [31.23, 121.47]] },
    { id: 'me_asia', nome: 'Ormuz → China (Energia)', cor: '#ef4444', pts: [[26.56, 56.25], [14.0, 68.0], [6.0, 80.0], [1.26, 103.82], [31.23, 121.47]] }
  ]);

  const PRACAS_CLIMA = Object.freeze([
    { id: 'sorriso', nome: 'Sorriso (MT)', pais: 'BR', lat: -12.54, lon: -55.72, cultura: 'Soja / Milho 2ª' },
    { id: 'rioverde', nome: 'Rio Verde (GO)', pais: 'BR', lat: -17.79, lon: -50.92, cultura: 'Soja / Milho' },
    { id: 'ribas', nome: 'Ribas do Rio Pardo (MS)', pais: 'BR', lat: -20.44, lon: -53.76, cultura: 'Pecuária / Grãos' },
    { id: 'passofundo', nome: 'Passo Fundo (RS)', pais: 'BR', lat: -28.26, lon: -52.40, cultura: 'Soja / Trigo' },
    { id: 'patosdeminas', nome: 'Patos de Minas (MG)', pais: 'BR', lat: -18.58, lon: -46.52, cultura: 'Café / Milho' },
    { id: 'vconquista', nome: 'Vitória da Conquista (BA)', pais: 'BR', lat: -14.86, lon: -40.84, cultura: 'Café / Pecuária' },
    { id: 'ames', nome: 'Ames, Iowa (EUA)', pais: 'US', lat: 42.03, lon: -93.63, cultura: 'Corn Belt (Milho/Soja)' }
  ]);

  const ST = {
    sub: 'mapa', // 'mapa' | 'clima' | 'portos'
    camadas: {
      rotas: true,
      tensao: true,
      portosBr: true,
      portosGl: true,
      eonet: true,
      usgs: true,
      satelite: false
    },
    eonet: [],
    usgs: [],
    clima: [],
    carregando: false,
    atualizadoEm: '',
    erro: '',
    focoMsg: '',
    _map: null,
    _layerGroup: null,
    _satLayer: null
  };

  const E = x => String(x ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const num = v => (v !== null && v !== undefined && Number.isFinite(Number(v))) ? Number(v) : null;
  const fmt = (v, n = 1) => num(v) === null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n });

  function getCached(key, ttlMs) {
    try {
      const raw = w.localStorage?.getItem('rc1602_' + key);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (Date.now() - obj.ts > ttlMs) return null;
      return obj.data;
    } catch (_) { return null; }
  }
  function setCached(key, data) {
    try { w.localStorage?.setItem('rc1602_' + key, JSON.stringify({ ts: Date.now(), data })); } catch (_) {}
  }

  /* ---------- Coleta real gratuita (NASA EONET, USGS, Open-Meteo) ---------- */
  async function carregarDadosVivos(forcar = false) {
    if (ST.carregando) return;
    ST.carregando = true;
    ST.erro = '';
    const TTL = 20 * 60 * 1000;

    try {
      const jobs = [];

      // 1. NASA EONET (eventos climáticos e incêndios ativos)
      const cEonet = !forcar && getCached('eonet', TTL);
      if (cEonet) ST.eonet = cEonet;
      else jobs.push((async () => {
        const r = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=40', { signal: AbortSignal.timeout(9000) });
        if (!r.ok) return;
        const j = await r.json();
        const evs = (Array.isArray(j?.events) ? j.events : []).map(ev => {
          const g = Array.isArray(ev.geometry) ? ev.geometry[ev.geometry.length - 1] : null;
          const coords = g?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2) return null;
          return {
            id: String(ev.id || ''),
            titulo: String(ev.title || 'Evento').slice(0, 80),
            cat: String(ev.categories?.[0]?.title || 'Clima'),
            lat: Number(coords[1]),
            lon: Number(coords[0]),
            data: String(g?.date || '').slice(0, 10)
          };
        }).filter(x => x && Number.isFinite(x.lat) && Number.isFinite(x.lon));
        ST.eonet = evs;
        setCached('eonet', evs);
      })().catch(() => {}));

      // 2. USGS Earthquakes M2.5+ (últimas 24h)
      const cUsgs = !forcar && getCached('usgs', TTL);
      if (cUsgs) ST.usgs = cUsgs;
      else jobs.push((async () => {
        const r = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', { signal: AbortSignal.timeout(9000) });
        if (!r.ok) return;
        const j = await r.json();
        const quakes = (Array.isArray(j?.features) ? j.features : []).slice(0, 45).map(f => {
          const c = f?.geometry?.coordinates;
          if (!Array.isArray(c) || c.length < 2) return null;
          return {
            id: String(f.id || ''),
            mag: num(f.properties?.mag),
            lugar: String(f.properties?.place || 'Sismo').slice(0, 70),
            lat: Number(c[1]),
            lon: Number(c[0])
          };
        }).filter(x => x && Number.isFinite(x.lat) && Number.isFinite(x.lon));
        ST.usgs = quakes;
        setCached('usgs', quakes);
      })().catch(() => {}));

      // 3. Open-Meteo (6 praças BR + Corn Belt EUA)
      const cClima = !forcar && getCached('clima', 45 * 60 * 1000);
      if (cClima) ST.clima = cClima;
      else jobs.push((async () => {
        const lats = PRACAS_CLIMA.map(p => p.lat).join(',');
        const lons = PRACAS_CLIMA.map(p => p.lon).join(',');
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&current=soil_moisture_0_to_1cm,soil_moisture_9_to_27cm&timezone=auto&forecast_days=1`;
        const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
        if (!r.ok) return;
        const j = await r.json();
        const arr = Array.isArray(j) ? j : [j];
        const rows = PRACAS_CLIMA.map((p, i) => {
          const d = arr[i] || {};
          return {
            ...p,
            tMin: num(d.daily?.temperature_2m_min?.[0]),
            tMax: num(d.daily?.temperature_2m_max?.[0]),
            chuvaMm: num(d.daily?.precipitation_sum?.[0]),
            soloSup: num(d.current?.soil_moisture_0_to_1cm),
            soloRaiz: num(d.current?.soil_moisture_9_to_27cm)
          };
        });
        ST.clima = rows;
        setCached('clima', rows);
      })().catch(() => {}));

      await Promise.allSettled(jobs);
      ST.atualizadoEm = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    } catch (err) {
      ST.erro = String(err?.message || 'Erro ao atualizar dados ao vivo');
    } finally {
      ST.carregando = false;
    }
  }

  /* ---------- Lazy-load Leaflet (zero peso no bundle principal, com fallback CDN) ---------- */
  let _leafletP = null;
  const LEAFLET_CDNS = [
    {
      css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
      js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    },
    {
      css: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
      js: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'
    }
  ];

  function loadLeafletFrom(cdn) {
    return new Promise((resolve) => {
      if (typeof document === 'undefined') return resolve(null);
      if (w.L && typeof w.L.map === 'function') return resolve(w.L);
      let lk = document.getElementById('rc1602-leaflet-css');
      if (!lk) {
        lk = document.createElement('link');
        lk.id = 'rc1602-leaflet-css';
        lk.rel = 'stylesheet';
        document.head.appendChild(lk);
      }
      lk.href = cdn.css;

      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done(null), 7000);
      const sc = document.createElement('script');
      sc.src = cdn.js;
      sc.async = true;
      sc.onload = () => done(w.L && typeof w.L.map === 'function' ? w.L : null);
      sc.onerror = () => done(null);
      document.head.appendChild(sc);
    });
  }

  function ensureLeaflet() {
    if (w.L && typeof w.L.map === 'function') return Promise.resolve(w.L);
    if (_leafletP) return _leafletP;
    _leafletP = (async () => {
      for (const cdn of LEAFLET_CDNS) {
        const L = await loadLeafletFrom(cdn);
        if (L) return L;
      }
      _leafletP = null;
      return null;
    })();
    return _leafletP;
  }

  function ensureCss() {
    if (typeof document === 'undefined' || document.getElementById('rc1602-css')) return;
    const st = document.createElement('style');
    st.id = 'rc1602-css';
    st.textContent = `
.rc16{color:#e8edf5;font-family:inherit;width:100%}
.rc16-sub{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px}
.rc16-sub button{border:1px solid var(--tm-d,#223045);background:var(--tm-b,#121b28);color:#94a3b8;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer}
.rc16-sub button.on{border-color:#f59e0b;color:#fbbf24;background:rgba(245,158,11,.14)}
.rc16-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:8px}
.rc16-kpi{background:var(--tm-b,#121b28);border:1px solid var(--tm-d,#223045);border-radius:10px;padding:7px 6px;text-align:center}
.rc16-kpi span{display:block;font-size:10px;color:#94a3b8;text-transform:uppercase;letter-spacing:.03em}
.rc16-kpi b{display:block;font-size:15px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums}
.rc16-kpi.warn b{color:#fbbf24}.rc16-kpi.ok b{color:#4ade80}.rc16-kpi.dn b{color:#f87171}
.rc16-map-grid{display:grid;grid-template-columns:1fr;gap:8px}
@media(min-width:1024px){.rc16-map-grid{grid-template-columns:minmax(0,1fr) 230px;align-items:start}}
.rc16-canvas{position:relative;height:420px;width:100%;border-radius:12px;overflow:hidden;border:1px solid var(--tm-d,#223045);background:var(--tm-a,#070d16)}
@media(min-width:1024px){.rc16-canvas{height:520px}}
.rc16-layers{background:var(--tm-b,#121b28);border:1px solid var(--tm-d,#223045);border-radius:12px;padding:10px}
.rc16-layers h4{margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#fbbf24}
.rc16-layers label{display:flex;align-items:center;gap:7px;font-size:12px;padding:4px 0;cursor:pointer;color:#cbd5e1}
.rc16-layers input{accent-color:#f59e0b}
.rc16-leg{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;font-size:11px;color:#94a3b8}
.rc16-leg i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}
.rc16-tbl{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
.rc16-tbl th,.rc16-tbl td{padding:7px 6px;border-bottom:1px solid var(--tm-c,#1f2b3d);text-align:left}
.rc16-tbl th{font-size:10px;text-transform:uppercase;color:#94a3b8}
.rc16-cards{display:grid;grid-template-columns:1fr;gap:8px}
@media(min-width:768px){.rc16-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
.rc16-card{background:var(--tm-b,#121b28);border:1px solid var(--tm-d,#223045);border-radius:12px;padding:11px}
.rc16-card h4{margin:0 0 6px;font-size:13px;color:#fbbf24}
.rc16 .leaflet-container{background:var(--tm-a,#070d16);font-family:inherit}
.rc16 .leaflet-popup-content-wrapper,.rc16 .leaflet-popup-tip{background:var(--tm-b,#121b28);color:#e8edf5;border:1px solid var(--tm-d,#223045)}
.rc16 .leaflet-control-attribution{background:rgba(7,13,22,.78)!important;color:#94a3b8!important;font-size:9px!important}
.rc16 .leaflet-control-attribution a{color:#cbd5e1!important}
`;
    document.head.appendChild(st);
  }

  function renderFallbackSvg() {
    const px = lon => ((lon + 180) / 360) * 1000;
    const py = lat => ((90 - lat) / 180) * 460;
    const grid = [
      ...[-60, -30, 0, 30, 60].map(lat => `<line x1="0" y1="${py(lat).toFixed(1)}" x2="1000" y2="${py(lat).toFixed(1)}" stroke="#162234" stroke-width="${lat === 0 ? '1' : '0.6'}" stroke-dasharray="${lat === 0 ? '4 4' : ''}"/>`),
      ...[-120, -60, 0, 60, 120].map(lon => `<line x1="${px(lon).toFixed(1)}" y1="0" x2="${px(lon).toFixed(1)}" y2="460" stroke="#162234" stroke-width="0.6"/>`)
    ].join('');
    // Silhuetas simplificadas de continentes para o fallback escuro nunca ficar "no vazio"
    const land = [
      'M65,58 L195,55 L268,95 L258,158 L205,192 L170,185 L142,148 L92,126 Z', // América do Norte
      'M268,205 L335,212 L386,265 L358,342 L316,402 L292,385 L286,305 L255,252 Z', // América do Sul
      'M452,72 L572,62 L615,112 L582,145 L515,152 L458,136 Z', // Europa
      'M455,165 L555,162 L612,218 L585,318 L535,365 L498,325 L478,248 L442,215 Z', // África
      'M582,68 L835,72 L875,135 L830,210 L752,228 L695,218 L645,192 L588,162 Z', // Ásia
      'M788,286 L888,288 L905,342 L855,365 L792,345 Z' // Oceania
    ].map(d => `<path d="${d}" fill="#111c2c" stroke="#1e2f47" stroke-width="1"/>`).join('');

    const LABEL_POS = {
      suez: { dx: -12, dy: 4, anchor: 'end', label: 'Suez / Mar Vermelho' },
      ormuz: { dx: 12, dy: 14, anchor: 'start', label: 'Estreito de Ormuz' },
      mar_negro: { dx: 12, dy: -4, anchor: 'start', label: 'Mar Negro' },
      panama: { dx: 12, dy: 4, anchor: 'start', label: 'Canal do Panamá' },
      malaca: { dx: 12, dy: 4, anchor: 'start', label: 'Estreito de Malaca' }
    };
    const lines = ST.camadas.rotas ? ROTAS_MARITIMAS.map(r =>
      `<polyline fill="none" stroke="${r.cor}" stroke-width="2" stroke-dasharray="6 5" stroke-opacity="0.85" points="${r.pts.map(p => `${px(p[1]).toFixed(1)},${py(p[0]).toFixed(1)}`).join(' ')}"/>`
    ).join('') : '';
    const tensao = ST.camadas.tensao ? ZONAS_TENSAO.map(z => {
      const lp = LABEL_POS[z.id] || { dx: 12, dy: 4, anchor: 'start', label: z.nome };
      const cx = px(z.lon), cy = py(z.lat);
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="9" fill="rgba(239,68,68,0.28)" stroke="#ef4444" stroke-width="2"/><text x="${(cx + lp.dx).toFixed(1)}" y="${(cy + lp.dy).toFixed(1)}" text-anchor="${lp.anchor}" fill="#fca5a5" font-size="10.5" font-weight="700" stroke="#070d16" stroke-width="3" paint-order="stroke">${E(lp.label)}</text>`;
    }).join('') : '';
    const br = ST.camadas.portosBr ? PORTOS_BR.map(p =>
      `<circle cx="${px(p.lon).toFixed(1)}" cy="${py(p.lat).toFixed(1)}" r="4.5" fill="#22c55e" stroke="#0c121b" stroke-width="1.5"/>`
    ).join('') : '';
    const gl = ST.camadas.portosGl ? PORTOS_GLOBAIS.map(p =>
      `<circle cx="${px(p.lon).toFixed(1)}" cy="${py(p.lat).toFixed(1)}" r="4" fill="#f59e0b" stroke="#0c121b" stroke-width="1.5"/>`
    ).join('') : '';
    const eo = ST.camadas.eonet ? ST.eonet.slice(0, 30).map(e =>
      `<circle cx="${px(e.lon).toFixed(1)}" cy="${py(e.lat).toFixed(1)}" r="3.8" fill="#38bdf8" stroke="#0c121b" stroke-width="1"/>`
    ).join('') : '';
    const us = ST.camadas.usgs ? ST.usgs.slice(0, 30).map(q =>
      `<circle cx="${px(q.lon).toFixed(1)}" cy="${py(q.lat).toFixed(1)}" r="3.5" fill="#a855f7" stroke="#0c121b" stroke-width="1"/>`
    ).join('') : '';
    return `<svg viewBox="0 0 1000 460" style="width:100%;height:100%;background:rgb(var(--gf-nv1,7 13 22)/1)">
      <rect width="1000" height="460" fill="#070d16"/>
      ${grid}${land}${lines}${gl}${br}${eo}${us}${tensao}
      <text x="14" y="22" fill="#94a3b8" font-size="11">Carregando mapa interativo Leaflet…</text>
    </svg>`;
  }

  function renderHtml() {
    ensureCss();
    const nav = `<div class="rc16-sub">
      <button type="button" class="${ST.sub === 'mapa' ? 'on' : ''}" data-rc-sub="mapa">🗺️ Rotas &amp; Clima</button>
      <button type="button" class="${ST.sub === 'clima' ? 'on' : ''}" data-rc-sub="clima">🌦️ Clima &amp; Safra</button>
      <button type="button" class="${ST.sub === 'portos' ? 'on' : ''}" data-rc-sub="portos">🚢 Portos &amp; Basis</button>
      <button type="button" style="margin-left:auto" data-rc-refresh="1">${ST.carregando ? 'Atualizando…' : '↻ Atualizar'}</button>
    </div>`;

    const kpis = `<div class="rc16-kpis">
      <div class="rc16-kpi dn"><span>Tensão</span><b>${ZONAS_TENSAO.length}</b></div>
      <div class="rc16-kpi ok"><span>Portos BR</span><b>${PORTOS_BR.length}</b></div>
      <div class="rc16-kpi warn"><span>Eventos EONET</span><b data-rc-kpi="eonet">${ST.eonet.length || '—'}</b></div>
      <div class="rc16-kpi"><span>Sismos M2.5+</span><b data-rc-kpi="usgs">${ST.usgs.length || '—'}</b></div>
    </div>`;

    if (ST.sub === 'clima') {
      const rows = ST.clima.length ? ST.clima : PRACAS_CLIMA.map(p => ({ ...p, tMin: null, tMax: null, chuvaMm: null, soloSup: null, soloRaiz: null }));
      return `<section class="rc16" data-rc-root="1">${nav}${kpis}
        <div class="rc16-cards" style="margin-bottom:10px">
          <div class="rc16-card">
            <h4>🌊 Ciclo ENSO (NOAA / CPC)</h4>
            <p style="margin:0;font-size:12px;color:#cbd5e1;line-height:1.45">Monitoramento do índice ONI (El Niño / La Niña / Neutro). La Niña tende a elevar risco de estiagem no Sul do Brasil e Argentina; El Niño favorece chuvas no Sul e exige atenção na colheita.</p>
            <p style="margin:6px 0 0;font-size:11px;color:#94a3b8"><a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml" target="_blank" rel="noopener" style="color:var(--gf-amb-tx,#fbbf24)">Abrir boletim oficial NOAA/CPC ↗</a></p>
          </div>
          <div class="rc16-card">
            <h4>🌾 Janela &amp; Fontes Oficiais de Safra</h4>
            <p style="margin:0;font-size:12px;color:#cbd5e1;line-height:1.45">Dados diários ao vivo via <b>Open-Meteo</b> (zero chave). Cruzar com <b>CONAB</b> (mensal BR) e <b>USDA WASDE / Crop Progress</b> (EUA).</p>
            <p style="margin:6px 0 0;font-size:11px;color:#94a3b8">Atualizado: ${E(ST.atualizadoEm || 'carregando…')}</p>
          </div>
        </div>
        <div class="rc16-card" style="overflow-x:auto">
          <h4>Clima &amp; Umidade do Solo nas Praças Produtoras (Ao Vivo · Open-Meteo)</h4>
          <table class="rc16-tbl">
            <thead><tr><th>Praça</th><th>Cultura</th><th>Mín</th><th>Máx</th><th>Chuva</th><th>Solo Sup.</th><th>Solo Raiz</th></tr></thead>
            <tbody>
              ${rows.map(r => `<tr>
                <td><b>${E(r.nome)}</b></td>
                <td>${E(r.cultura)}</td>
                <td>${r.tMin !== null ? fmt(r.tMin, 1) + '°C' : '—'}</td>
                <td>${r.tMax !== null ? fmt(r.tMax, 1) + '°C' : '—'}</td>
                <td>${r.chuvaMm !== null ? fmt(r.chuvaMm, 1) + ' mm' : '—'}</td>
                <td>${r.soloSup !== null ? fmt(r.soloSup * 100, 0) + '%' : '—'}</td>
                <td>${r.soloRaiz !== null ? fmt(r.soloRaiz * 100, 0) + '%' : '—'}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
    }

    if (ST.sub === 'portos') {
      return `<section class="rc16" data-rc-root="1">${nav}${kpis}
        <div class="rc16-cards">
          <div class="rc16-card">
            <h4>🚢 Line-up Portuário Brasil (Exportação)</h4>
            <p style="margin:0 0 8px;font-size:12px;color:#cbd5e1">Acompanhe navios atracados, fila e tonelagem diária nos terminais de soja, milho, farelo e açúcar:</p>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              <a href="https://www.portosdoparana.pr.gov.br/Pagina/Line-Up" target="_blank" rel="noopener" style="color:var(--gf-amb-tx,#fbbf24);font-size:12px;border:1px solid rgb(var(--gf-nvb,34 48 69)/1);padding:5px 9px;border-radius:8px;text-decoration:none">Paranaguá (APPA) ↗</a>
              <a href="https://www.portodesantos.com.br/" target="_blank" rel="noopener" style="color:var(--gf-amb-tx,#fbbf24);font-size:12px;border:1px solid rgb(var(--gf-nvb,34 48 69)/1);padding:5px 9px;border-radius:8px;text-decoration:none">Santos (SPA) ↗</a>
            </div>
          </div>
          <div class="rc16-card">
            <h4>⚓ Principais Corredores BR</h4>
            <p style="margin:0;font-size:12px;color:#cbd5e1;line-height:1.45"><b>Centro-Oeste → Sudeste/Sul:</b> Santos (SP) e Paranaguá (PR).<br><b>Arco Norte / MATOPIBA:</b> Barcarena (PA) e Itaqui (MA).<br><b>Extremo Sul:</b> Rio Grande (RS).</p>
          </div>
        </div>
        <div class="rc16-card" style="margin-top:8px;overflow-x:auto">
          <h4>Portos Brasileiros Monitorados (${PORTOS_BR.length})</h4>
          <table class="rc16-tbl">
            <thead><tr><th>Porto</th><th>Principais Cargas</th><th>Nota Logística</th></tr></thead>
            <tbody>
              ${PORTOS_BR.map(p => `<tr><td><b>${E(p.nome)}</b></td><td>${E(p.carga)}</td><td>${E(p.nota)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>`;
    }

    // Sub: mapa (Rotas & Clima)
    return `<section class="rc16" data-rc-root="1">${nav}${kpis}
      <div class="rc16-map-grid">
        <div>
          <div class="rc16-canvas" id="rc1602-map">${renderFallbackSvg()}</div>
          <div class="rc16-leg">
            <span><i style="background:#ef4444"></i>Zona de Tensão</span>
            <span><i style="background:#22c55e"></i>Portos Brasil</span>
            <span><i style="background:#f59e0b"></i>Portos Globais</span>
            <span><i style="background:#38bdf8"></i>Eventos NASA EONET</span>
            <span><i style="background:#a855f7"></i>Terremotos USGS M2.5+</span>
          </div>
        </div>
        <aside class="rc16-layers">
          <h4>🗂️ Camadas</h4>
          <label><input type="checkbox" data-rc-layer="rotas"${ST.camadas.rotas ? ' checked' : ''}> 🗺️ Rotas Estratégicas</label>
          <label><input type="checkbox" data-rc-layer="tensao"${ST.camadas.tensao ? ' checked' : ''}> ⚠️ Zonas de Tensão</label>
          <label><input type="checkbox" data-rc-layer="portosBr"${ST.camadas.portosBr ? ' checked' : ''}> ⚓ Portos Brasil (${PORTOS_BR.length})</label>
          <label><input type="checkbox" data-rc-layer="portosGl"${ST.camadas.portosGl ? ' checked' : ''}> ⚓ Portos Globais (${PORTOS_GLOBAIS.length})</label>
          <label><input type="checkbox" data-rc-layer="eonet"${ST.camadas.eonet ? ' checked' : ''}> 🌀 Eventos Clima (NASA)</label>
          <label><input type="checkbox" data-rc-layer="usgs"${ST.camadas.usgs ? ' checked' : ''}> ⚡ Terremotos M2.5+</label>
          <label style="border-top:1px solid rgb(var(--gf-nvb,34 48 69)/1);margin-top:6px;padding-top:6px"><input type="checkbox" data-rc-layer="satelite"${ST.camadas.satelite ? ' checked' : ''}> 🛰️ Satélite NASA (beta)</label>
          <button type="button" data-rc-center="1" style="margin-top:8px;width:100%;padding:6px;border-radius:8px;border:1px solid rgb(var(--gf-nvb,34 48 69)/1);background:rgb(var(--gf-nv2,14 22 34)/1);color:var(--gf-amb-tx,#fbbf24);font-weight:700;font-size:11px;cursor:pointer">⌖ Centralizar</button>
          <p style="margin:8px 0 0;font-size:10px;color:#94a3b8">Atualizado: <span data-rc-updated="1">${E(ST.atualizadoEm || 'carregando…')}</span>. AIS/voos pagos fora do escopo (custo zero).</p>
        </aside>
      </div>
    </section>`;
  }

  function paintLeafletLayers() {
    const L = w.L;
    if (!L || !ST._map || !ST._layerGroup) return;
    ST._layerGroup.clearLayers();

    if (ST.camadas.satelite) {
      if (!ST._satLayer) {
        const d = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        ST._satLayer = L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${d}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, { opacity: 0.45, maxZoom: 9 });
      }
      if (!ST._map.hasLayer(ST._satLayer)) ST._satLayer.addTo(ST._map);
    } else if (ST._satLayer && ST._map.hasLayer(ST._satLayer)) {
      ST._map.removeLayer(ST._satLayer);
    }

    if (ST.camadas.rotas) {
      for (const r of ROTAS_MARITIMAS) {
        L.polyline(r.pts, { color: r.cor, weight: 2.2, dashArray: '6 5', opacity: 0.85 }).bindPopup(`<b>${E(r.nome)}</b>`).addTo(ST._layerGroup);
      }
    }
    if (ST.camadas.tensao) {
      for (const z of ZONAS_TENSAO) {
        L.circleMarker([z.lat, z.lon], { radius: 10, color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.35, weight: 2 })
          .bindPopup(`<b>⚠️ ${E(z.nome)}</b><br>Nível: ${E(z.nivel)}<br>${E(z.impacto)}`).addTo(ST._layerGroup);
      }
    }
    if (ST.camadas.portosBr) {
      for (const p of PORTOS_BR) {
        L.circleMarker([p.lat, p.lon], { radius: 6, color: '#0c121b', fillColor: '#22c55e', fillOpacity: 0.95, weight: 1.5 })
          .bindPopup(`<b>⚓ ${E(p.nome)}</b><br>${E(p.carga)}<br><small>${E(p.nota)}</small>`).addTo(ST._layerGroup);
      }
    }
    if (ST.camadas.portosGl) {
      for (const p of PORTOS_GLOBAIS) {
        L.circleMarker([p.lat, p.lon], { radius: 5.5, color: '#0c121b', fillColor: '#f59e0b', fillOpacity: 0.95, weight: 1.5 })
          .bindPopup(`<b>⚓ ${E(p.nome)}</b><br>${E(p.carga)}`).addTo(ST._layerGroup);
      }
    }
    if (ST.camadas.eonet) {
      for (const ev of ST.eonet) {
        L.circleMarker([ev.lat, ev.lon], { radius: 5, color: '#0c121b', fillColor: '#38bdf8', fillOpacity: 0.9, weight: 1 })
          .bindPopup(`<b>🌀 ${E(ev.titulo)}</b><br>${E(ev.cat)} · ${E(ev.data)}`).addTo(ST._layerGroup);
      }
    }
    if (ST.camadas.usgs) {
      for (const q of ST.usgs) {
        L.circleMarker([q.lat, q.lon], { radius: Math.max(4, (q.mag || 3) * 1.4), color: '#0c121b', fillColor: '#a855f7', fillOpacity: 0.78, weight: 1 })
          .bindPopup(`<b>⚡ M${fmt(q.mag, 1)}</b> · ${E(q.lugar)}`).addTo(ST._layerGroup);
      }
    }
  }

  async function mountLeaflet() {
    if (ST.sub !== 'mapa' || typeof document === 'undefined') return;
    const el = document.getElementById('rc1602-map');
    if (!el) return;
    const L = await ensureLeaflet();
    if (!L) return;
    if (ST._map) { try { ST._map.remove(); } catch (_) {} ST._map = null; ST._satLayer = null; }
    el.innerHTML = '';
    const map = L.map(el, { zoomControl: true, worldCopyJump: true }).setView([10, -25], 2);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri',
      maxZoom: 14
    }).addTo(map);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 14,
      opacity: 0.72
    }).addTo(map);
    ST._map = map;
    ST._layerGroup = L.layerGroup().addTo(map);
    paintLeafletLayers();
    setTimeout(() => { try { map.invalidateSize(); } catch (_) {} }, 150);
    setTimeout(() => { try { map.invalidateSize(); } catch (_) {} }, 600);
  }

  function syncKpisDom(container) {
    if (!container) return;
    const eo = container.querySelector('[data-rc-kpi="eonet"]');
    if (eo) eo.textContent = ST.eonet.length ? String(ST.eonet.length) : '—';
    const us = container.querySelector('[data-rc-kpi="usgs"]');
    if (us) us.textContent = ST.usgs.length ? String(ST.usgs.length) : '—';
    const up = container.querySelector('[data-rc-updated="1"]');
    if (up && ST.atualizadoEm) up.textContent = ST.atualizadoEm;
  }

  function mount(container) {
    if (!container) return;
    const render = () => {
      container.innerHTML = renderHtml();
      if (ST.sub === 'mapa') void mountLeaflet();
    };
    render();
    if (!ST.atualizadoEm) {
      void carregarDadosVivos(false).then(() => {
        if (document.body.contains(container)) {
          if (ST.sub === 'mapa' && ST._map) {
            paintLeafletLayers();
            syncKpisDom(container);
          } else {
            render();
          }
        }
      });
    }
    if (!container._rcBound) {
      container._rcBound = true;
      container.addEventListener('click', ev => {
        const sub = ev.target.closest?.('[data-rc-sub]');
        if (sub) { ST.sub = sub.dataset.rcSub; render(); return; }
        if (ev.target.closest?.('[data-rc-refresh]')) {
          void carregarDadosVivos(true).then(() => render());
          return;
        }
        if (ev.target.closest?.('[data-rc-center]') && ST._map) {
          ST._map.setView([10, -25], 2);
        }
      });
      container.addEventListener('change', ev => {
        const cb = ev.target.closest?.('[data-rc-layer]');
        if (!cb) return;
        ST.camadas[cb.dataset.rcLayer] = !!cb.checked;
        if (ST._map) paintLeafletLayers();
        else render();
      });
    }
  }

  return Object.freeze({
    VERSAO,
    PORTOS_BR,
    PORTOS_GLOBAIS,
    ZONAS_TENSAO,
    ROTAS_MARITIMAS,
    PRACAS_CLIMA,
    state: ST,
    carregarDadosVivos,
    renderHtml,
    mount
  });
});
