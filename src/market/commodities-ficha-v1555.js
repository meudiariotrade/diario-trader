/* v1555 — Ficha Própria de Inteligência de Commodities (Etapa 1).
 * Independente da ficha de ações (#fa-sheet permanece intacta).
 *
 * Regras obrigatórias de integridade:
 *  1. Nunca confundir preço futuro com preço físico.
 *  2. Nunca misturar contratos de Chicago (CBOT/CME/NYMEX/COMEX), NY (ICEUS),
 *     Londres (ICEEUR), Singapura (SGX), Dalian (DCE) e B3 como equivalentes.
 *  3. Exibir data, fonte, unidade, moeda e referência de vencimento em cada cotação.
 */
;(function (w, d) {
  'use strict';
  if (!d) return;

  const RAW_URL = 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/commodities-intel.json';
  const API_TG = 'https://diario-trader.lucianosilva43567.workers.dev';

  const ALIAS_MAP = Object.freeze({
    // Energia
    'ICEEUR:BRN1!': 'brent', 'BRN1!': 'brent', 'BRN1': 'brent', 'BRENT': 'brent', 'BZ=F': 'brent',
    'NYMEX:CL1!': 'wti', 'CL1!': 'wti', 'CL1': 'wti', 'WTI': 'wti', 'CL=F': 'wti',
    'NYMEX:NG1!': 'gas_natural', 'NG1!': 'gas_natural', 'NG1': 'gas_natural', 'NG': 'gas_natural', 'GAS_NATURAL': 'gas_natural',
    // Metais & Minério
    'SGX:FEF2!': 'minerio_sgx', 'FEF2!': 'minerio_sgx', 'FEF2': 'minerio_sgx', 'FEF': 'minerio_sgx', 'TIO=F': 'minerio_sgx',
    'DCE:I1!': 'minerio_dalian', 'I1!': 'minerio_dalian', 'DCE': 'minerio_dalian', 'MINERIO_DALIAN': 'minerio_dalian',
    'TVC:GOLD': 'ouro', 'GOLD': 'ouro', 'OURO': 'ouro', 'GC1!': 'ouro', 'GC=F': 'ouro',
    'TVC:SILVER': 'prata', 'SILVER': 'prata', 'PRATA': 'prata', 'SI1!': 'prata', 'SI=F': 'prata',
    'COMEX:HG1!': 'cobre', 'HG1!': 'cobre', 'HG1': 'cobre', 'COBRE': 'cobre', 'COPPER': 'cobre', 'HG=F': 'cobre',
    // Agrícolas
    'CBOT:ZC1!': 'milho_cbot', 'ZC1!': 'milho_cbot', 'ZC1': 'milho_cbot', 'MILHO': 'milho_cbot', 'CORN': 'milho_cbot',
    'BMFBOVESPA:CCM1!': 'milho_b3', 'CCM1!': 'milho_b3', 'CCM1': 'milho_b3', 'CCMFUT': 'milho_b3',
    'CBOT:ZW1!': 'trigo_cbot', 'ZW1!': 'trigo_cbot', 'ZW1': 'trigo_cbot', 'TRIGO': 'trigo_cbot', 'WHEAT': 'trigo_cbot',
    'CBOT:ZS1!': 'soja_cbot', 'ZS1!': 'soja_cbot', 'ZS1': 'soja_cbot', 'SOJA': 'soja_cbot', 'SOY': 'soja_cbot',
    'ICEUS:KC1!': 'cafe_ny', 'KC1!': 'cafe_ny', 'KC1': 'cafe_ny', 'CAFE': 'cafe_ny', 'CAFÉ': 'cafe_ny', 'COFFEE': 'cafe_ny',
    'BMFBOVESPA:ICF1!': 'cafe_b3', 'ICF1!': 'cafe_b3', 'ICF1': 'cafe_b3', 'ICFFUT': 'cafe_b3',
    'ICEUS:SB1!': 'acucar_ny', 'SB1!': 'acucar_ny', 'SB1': 'acucar_ny', 'ACUCAR': 'acucar_ny', 'AÇÚCAR': 'acucar_ny', 'SUGAR': 'acucar_ny',
    'ICEUS:CT1!': 'algodao_ny', 'CT1!': 'algodao_ny', 'CT1': 'algodao_ny', 'ALGODAO': 'algodao_ny', 'ALGODÃO': 'algodao_ny', 'COTTON': 'algodao_ny',
    'CME:LE1!': 'boi_cme', 'LE1!': 'boi_cme', 'LE1': 'boi_cme', 'BOI': 'boi_cme', 'CATTLE': 'boi_cme',
    'BMFBOVESPA:BGI1!': 'boi_b3', 'BGI1!': 'boi_b3', 'BGI1': 'boi_b3', 'BGIFUT': 'boi_b3',
  });

  const ST = {
    dados: null,
    carregando: false,
    erro: '',
    abertoId: '',
    aba: 'geral',
    vivoOverride: null,
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nBr = (v, c = 2) => (v == null || !Number.isFinite(+v) ? '—' : (+v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
  const intBr = (v) => (v == null || !Number.isFinite(+v) ? '—' : Math.round(+v).toLocaleString('pt-BR'));
  const sinal = (v, c = 2, suf = '%') => (v == null || !Number.isFinite(+v) ? '—' : `${+v > 0 ? '+' : ''}${nBr(v, c)}${suf}`);
  const fmtDataBr = (iso) => {
    if (!iso) return '—';
    const s = String(iso).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split('-').reverse().join('/');
    if (/^\d{4}-\d{2}$/.test(s)) return `${s.slice(5, 7)}/${s.slice(0, 4)}`;
    return s;
  };

  function resolverCommodity(entrada) {
    const raw = String(entrada || '').trim().toUpperCase();
    if (!raw) return null;
    if (ALIAS_MAP[raw]) return ALIAS_MAP[raw];
    const semBolsa = raw.includes(':') ? raw.split(':').pop() : raw;
    if (ALIAS_MAP[semBolsa]) return ALIAS_MAP[semBolsa];
    const porId = (ST.dados?.commodities || []).find((c) => c.id.toUpperCase() === raw);
    return porId ? porId.id : null;
  }

  function ehCommodity(entrada) {
    return !!resolverCommodity(entrada);
  }

  async function carregarDados(forcar = false) {
    if (ST.dados && !forcar) return ST.dados;
    if (ST.carregando) return null;
    ST.carregando = true;
    ST.erro = '';
    repinta();
    try {
      let json = null;
      for (const url of [RAW_URL, 'dados-publicos/commodities-intel.json']) {
        try {
          const r = await fetch(url, { cache: 'no-store' });
          if (r.ok) { json = await r.json(); break; }
        } catch {}
      }
      if (!json || !Array.isArray(json.commodities)) throw new Error('Base de commodities indisponível no momento.');
      ST.dados = json;
      return json;
    } catch (e) {
      ST.erro = String(e?.message || 'Erro ao carregar dados de commodities.');
      return null;
    } finally {
      ST.carregando = false;
      repinta();
    }
  }

  function cotacaoEfetiva(item) {
    const ov = ST.vivoOverride && ST.vivoOverride.id === item.id ? ST.vivoOverride : null;
    if (ov && Number.isFinite(+ov.preco) && +ov.preco > 0) {
      return {
        preco: +ov.preco,
        var_pct: ov.var_pct != null && Number.isFinite(+ov.var_pct) ? +ov.var_pct : item.cotacao?.var_pct ?? null,
        data: ov.data || item.cotacao?.data || ST.dados?.atualizado_em?.slice(0, 10) || null,
        fonte: ov.fonte || 'Cotações ao vivo (Mercado)',
      };
    }
    if (item.cotacao && Number.isFinite(+item.cotacao.preco)) return item.cotacao;
    if (item.marco_20a?.preco != null) {
      return {
        preco: item.marco_20a.preco,
        var_pct: null,
        data: item.marco_20a.data_ref,
        fonte: 'Fechamento de referência (Marcos 20a)',
      };
    }
    return null;
  }

  function renderVisaoGeral(item, cot) {
    const spot = item.referencia_fisica_spot;
    const isSpot = item.tipo_mercado === 'spot_referencia';
    const irmas = (item.irmas || [])
      .map((id) => (ST.dados?.commodities || []).find((x) => x.id === id))
      .filter(Boolean);

    return `
      <div class="cmd-card cmd-regra">
        <b>Integridade da cotação (${esc(item.tipo_rotulo)})</b>
        <div class="cmd-kv-grid">
          <div class="cmd-kv"><span>Tipo de mercado</span><b>${esc(item.tipo_rotulo)}</b></div>
          <div class="cmd-kv"><span>Bolsa / Referência</span><b>${esc(item.bolsa)}</b></div>
          <div class="cmd-kv"><span>Símbolo</span><b><code>${esc(item.simbolo)}</code></b></div>
          <div class="cmd-kv"><span>Vencimento</span><b>${esc(item.vencimento_ref)}</b></div>
          <div class="cmd-kv"><span>Unidade</span><b>${esc(item.unidade)}</b></div>
          <div class="cmd-kv"><span>Moeda</span><b>${esc(item.moeda)}</b></div>
          <div class="cmd-kv"><span>Fonte</span><b>${esc(cot?.fonte || 'Sem cotação no momento')}</b></div>
          <div class="cmd-kv"><span>Data da cotação</span><b>${esc(fmtDataBr(cot?.data))}</b></div>
        </div>
      </div>

      <div class="cmd-card">
        <h4>${isSpot ? 'Cotação Spot / À vista' : 'Separação Futuro × Referência Física / Spot'}</h4>
        ${spot ? `
          <div class="cmd-kv-grid">
            <div class="cmd-kv"><span>Série física / spot</span><b>${esc(spot.nome)}</b></div>
            <div class="cmd-kv"><span>Valor</span><b>${nBr(spot.valor, 2)} ${esc(spot.unidade)}</b></div>
            <div class="cmd-kv"><span>Moeda · Frequência</span><b>${esc(spot.moeda)} · ${esc(spot.freq)}</b></div>
            <div class="cmd-kv"><span>Fonte · Data</span><b>${esc(spot.fonte)} · ${esc(fmtDataBr(spot.data))}</b></div>
          </div>
          <p class="cmd-nota">Preço físico/spot é exibido separadamente do contrato futuro (${esc(item.simbolo)}) — atenção à diferença de unidade, moeda e periodicidade.</p>
        ` : `
          <p class="cmd-nota">${isSpot
            ? 'Esta referência acompanha o mercado spot/à vista global. Para fluxo institucional em futuros, consulte a aba CFTC.'
            : 'Sem série física oficial integrada para este contrato — o preço exibido no topo é estritamente de contrato futuro (' + esc(item.bolsa_sigla) + '), nunca preço físico.'}</p>
        `}
      </div>

      ${irmas.length ? `
        <div class="cmd-card">
          <h4>Contratos em outras bolsas / ativos relacionados</h4>
          <p class="cmd-warn">Contratos de bolsas distintas (Chicago, NY, Londres, Singapura, Dalian e B3) têm unidade, moeda, padrão físico e vencimento próprios — não são equivalentes.</p>
          <div class="cmd-irmas">
            ${irmas.map((ir) => {
              const q = cotacaoEfetiva(ir);
              return `<button type="button" class="cmd-irma-btn" data-cmd-trocar="${esc(ir.id)}">
                <div><b>${esc(ir.nome)}</b><small>${esc(ir.bolsa_sigla)} · ${esc(ir.simbolo)} · ${esc(ir.unidade)} (${esc(ir.moeda)})</small></div>
                <div class="cmd-irma-px"><b>${q ? nBr(q.preco, ir.casas) : '—'}</b><small>${esc(ir.tipo_rotulo)}</small></div>
              </button>`;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="cmd-card">
        <h4>Fatores fundamentais desta classe (${esc(item.classe_rotulo)})</h4>
        <ul class="cmd-lista">${(item.drivers || []).map((drv) => `<li>${esc(drv)}</li>`).join('')}</ul>
      </div>
    `;
  }

  function renderCftc(item) {
    const c = item.cftc;
    if (!c) {
      return `
        <div class="cmd-card">
          <h4>Posicionamento Institucional (CFTC COT)</h4>
          <p class="cmd-nota">${esc(item.cftc_nota || 'Contrato fora da jurisdição da CFTC dos EUA (sem relatório Disaggregated COT).')}</p>
        </div>
      `;
    }
    const netCls = c.mm_net > 0 ? 'pos' : c.mm_net < 0 ? 'neg' : '';
    const dCls = (c.mm_net_var_sem || 0) > 0 ? 'pos' : (c.mm_net_var_sem || 0) < 0 ? 'neg' : '';
    return `
      <div class="cmd-card">
        <h4>CFTC Disaggregated COT · Managed Money (Fundos)</h4>
        <p class="cmd-meta">Contrato CFTC: <b>${esc(c.contrato_cftc)}</b> · Data oficial: <b>${esc(fmtDataBr(c.data))}</b> · Fonte: ${esc(c.fonte)}</p>
        ${item.cftc_nota ? `<p class="cmd-nota">${esc(item.cftc_nota)}</p>` : ''}
        <div class="cmd-kv-grid">
          <div class="cmd-kv"><span>Posição líquida (Net)</span><b class="${netCls}">${c.mm_net > 0 ? '+' : ''}${intBr(c.mm_net)} contratos</b></div>
          <div class="cmd-kv"><span>Variação semanal</span><b class="${dCls}">${c.mm_net_var_sem == null ? '—' : `${c.mm_net_var_sem > 0 ? '+' : ''}${intBr(c.mm_net_var_sem)}`}</b></div>
          <div class="cmd-kv"><span>Fundos comprados (Long)</span><b>${intBr(c.mm_long)}</b></div>
          <div class="cmd-kv"><span>Fundos vendidos (Short)</span><b>${intBr(c.mm_short)}</b></div>
          <div class="cmd-kv"><span>Open Interest total</span><b>${intBr(c.open_interest)}</b></div>
          <div class="cmd-kv"><span>Δ Semanal Open Interest</span><b>${c.oi_var_sem == null ? '—' : `${c.oi_var_sem > 0 ? '+' : ''}${intBr(c.oi_var_sem)}`}</b></div>
          <div class="cmd-kv"><span>Comerciais / Produtores (Net)</span><b>${c.prod_net == null ? '—' : `${c.prod_net > 0 ? '+' : ''}${intBr(c.prod_net)}`}</b></div>
          <div class="cmd-kv"><span>Swap Dealers (Net)</span><b>${c.swap_net == null ? '—' : `${c.swap_net > 0 ? '+' : ''}${intBr(c.swap_net)}`}</b></div>
        </div>
        <div class="cmd-bar-wrap">
          <div class="cmd-bar-head"><span>Percentil 52 semanas (${c.amostra_semanas} sem.)</span><b>P${c.mm_net_pct_52s}</b></div>
          <div class="cmd-bar-bg"><div class="cmd-bar-fill" style="width:${Math.max(2, Math.min(100, c.mm_net_pct_52s))}%"></div></div>
          <div class="cmd-bar-foot"><span>Mín 52s: ${intBr(c.mm_net_min_52s)}</span><span>Máx 52s: ${intBr(c.mm_net_max_52s)}</span></div>
        </div>
        <p class="cmd-leitura">${esc(c.leitura)}</p>
      </div>
    `;
  }

  function renderOfertaFontes(item) {
    const spot = item.referencia_fisica_spot;
    const fontes = item.fontes_oficiais || [];
    return `
      <div class="cmd-card">
        <h4>Série Física / Referência Oficial Integrada</h4>
        ${spot ? `
          <div class="cmd-kv-grid">
            <div class="cmd-kv"><span>Indicador</span><b>${esc(spot.nome)}</b></div>
            <div class="cmd-kv"><span>Último valor</span><b>${nBr(spot.valor, 2)} ${esc(spot.unidade)}</b></div>
            <div class="cmd-kv"><span>Variação anterior</span><b>${spot.var_anterior_pct == null ? '—' : sinal(spot.var_anterior_pct, 2)}</b></div>
            <div class="cmd-kv"><span>Fonte · Data</span><b>${esc(spot.fonte)} · ${esc(fmtDataBr(spot.data))}</b></div>
          </div>
        ` : `<p class="cmd-nota">Nenhuma série física mensal/diária integrada diretamente para este contrato no momento (dados não são estimados nem inventados).</p>`}
      </div>
      <div class="cmd-card">
        <h4>Calendário & Relatórios Oficiais de Oferta e Demanda</h4>
        <p class="cmd-nota">Consulte os relatórios primários oficiais para safras, estoques, produção e balanço físico:</p>
        <ul class="cmd-links">
          ${fontes.map((f) => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(f.nome)}</b><span>${esc(f.cadencia)} ↗</span></a></li>`).join('')}
        </ul>
      </div>
    `;
  }

  function renderSpreads(item) {
    const todos = ST.dados?.spreads || [];
    const rel = todos.filter((s) => (s.ids || []).includes(item.id));
    const lista = rel.length ? rel : todos;
    return `
      <div class="cmd-card">
        <h4>${rel.length ? 'Spreads & Razões desta commodity' : 'Spreads & Razões monitorados'}</h4>
        <p class="cmd-nota">Apenas relações matematicamente válidas (mesma unidade/base ou benchmarks explicitados).</p>
        ${lista.map((s) => `
          <div class="cmd-spread">
            <div class="cmd-spread-top"><b>${esc(s.titulo)}</b><span>${nBr(s.valor, 2)} <small>${esc(s.unidade)}</small></span></div>
            <div class="cmd-meta">Fórmula: <code>${esc(s.formula)}</code> · Moeda: ${esc(s.moeda)} · Fonte: ${esc(s.fonte)} · Data: ${esc(fmtDataBr(s.data))}</div>
            <p class="cmd-nota">${esc(s.nota)}</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderMacro(item) {
    const M = ST.dados?.painel_macro || {};
    return `
      <div class="cmd-card">
        <h4>Painel Macroeconômico para ${esc(item.classe_rotulo)}</h4>
        <p class="cmd-nota">Reuso direto da base oficial do app (sem duplicar motores). Para Fed Watch em tempo real, veja o painel de Juros em Mercado.</p>
        <div class="cmd-kv-grid">
          <div class="cmd-kv"><span>Índice do Dólar (DXY)</span><b>${M.dxy ? `${nBr(M.dxy.valor, 2)} (${sinal(M.dxy.var_pct, 2)})` : '—'}</b></div>
          <div class="cmd-kv"><span>Fonte · Data DXY</span><b>${esc(M.dxy?.fonte || '—')} · ${esc(fmtDataBr(M.dxy?.data))}</b></div>
          <div class="cmd-kv"><span>Dólar / Real (USD/BRL)</span><b>${M.usd_brl ? `R$ ${nBr(M.usd_brl.valor, 4)} (${sinal(M.usd_brl.var_pct, 2)})` : '—'}</b></div>
          <div class="cmd-kv"><span>Fonte · Data USD/BRL</span><b>${esc(M.usd_brl?.fonte || '—')} · ${esc(fmtDataBr(M.usd_brl?.data))}</b></div>
          <div class="cmd-kv"><span>US 10Y Treasury</span><b>${M.us10y ? `${nBr(M.us10y.valor, 3)}%` : '—'}</b></div>
          <div class="cmd-kv"><span>Juro Real EUA (Fisher)</span><b>${M.juro_real_eua ? `${sinal(M.juro_real_eua.valor, 2)} (CPI ${nBr(M.juro_real_eua.cpi_12m, 2)}%)` : '—'}</b></div>
          ${M.china ? `
            <div class="cmd-kv"><span>China · Juros (${esc(M.china.juros_per || '—')})</span><b>${nBr(M.china.juros, 2)}% (${esc(M.china.juros_fonte)})</b></div>
            <div class="cmd-kv"><span>China · Inflação (${esc(M.china.inflacao_per || '—')})</span><b>${nBr(M.china.inflacao, 2)}% (${esc(M.china.inflacao_fonte)})</b></div>
            <div class="cmd-kv"><span>China · PIB anual (${esc(M.china.pib_per || '—')})</span><b>${nBr(M.china.pib, 1)}% (${esc(M.china.pib_fonte)})</b></div>
          ` : ''}
        </div>
      </div>
    `;
  }


  function calcParidadeAgro(item) {
    const list = ST.dados?.commodities || [];
    const byId = (id) => list.find((x) => x.id === id) || null;
    const pxDe = (id) => { const it = byId(id); const q = it ? cotacaoEfetiva(it) : null; return q && Number.isFinite(+q.preco) ? +q.preco : null; };
    const fx = Number(ST.dados?.painel_macro?.usd_brl?.valor);
    const fxOk = Number.isFinite(fx) && fx > 0;
    const id = item.id;

    if (id === 'milho_b3' || id === 'milho_cbot') {
      const ccm = pxDe('milho_b3');
      const zc = pxDe('milho_cbot');
      const zcUsdBu = zc != null ? (zc > 25 ? zc / 100 : zc) : null;
      const zcBrlSc = (zcUsdBu != null && fxOk) ? zcUsdBu * 2.3621 * fx : null;
      const spotBrl = Number(byId('milho_b3')?.referencia_fisica_spot?.valor ?? item.referencia_fisica_spot?.valor);
      const basisB3 = (Number.isFinite(spotBrl) && ccm != null) ? spotBrl - ccm : null;
      const spreadInt = (ccm != null && zcBrlSc != null) ? ccm - zcBrlSc : null;
      return {
        titulo: 'Basis Físico × B3 (CCM) × Paridade Chicago (ZC)',
        unidade: 'R$/sc (60 kg)',
        localB3: ccm, localLbl: 'Futuro B3 (CCM1!)',
        fisico: Number.isFinite(spotBrl) ? spotBrl : null, fisicoLbl: 'Físico CEPEA / Ref.',
        intlEquiv: zcBrlSc, intlLbl: `Chicago ZC equiv. (2,3621 bu/sc × USD ${fxOk ? nBr(fx, 4) : '—'})`,
        basisB3, spreadInt,
        sazonalidade: '1ª Safra (colheita fev–abr) · Safrinha/2ª Safra (plantio jan–mar, colheita jun–ago = pico de oferta e pressão de basis) · Entressafra (out–jan = firmeza de basis).',
        vencimentos: 'B3 CCM: F (Jan), H (Mar), K (Mai), N (Jul), U (Set), X (Nov) · Lote: 450 sacas (60 kg).',
        portos: 'Santos (SP), Paranaguá (PR), Barcarena (PA), Itaqui (MA) · Paridade FOB Santos vs CBOT + Frete Diesel interior.'
      };
    }
    if (id === 'boi_b3' || id === 'boi_cme') {
      const bgi = pxDe('boi_b3');
      const le = pxDe('boi_cme');
      const leUsdLb = le != null ? (le > 10 ? le / 100 : le) : null;
      const leBrlArr = (leUsdLb != null && fxOk) ? leUsdLb * 33.0693 * fx : null;
      const spotBrl = Number(byId('boi_b3')?.referencia_fisica_spot?.valor ?? item.referencia_fisica_spot?.valor);
      const basisB3 = (Number.isFinite(spotBrl) && bgi != null) ? spotBrl - bgi : null;
      const spreadInt = (bgi != null && leBrlArr != null) ? bgi - leBrlArr : null;
      return {
        titulo: 'Basis Físico × B3 (BGI) × Paridade Chicago (LE)',
        unidade: 'R$/@ (15 kg)',
        localB3: bgi, localLbl: 'Futuro B3 (BGI1!)',
        fisico: Number.isFinite(spotBrl) ? spotBrl : null, fisicoLbl: 'Físico CEPEA Boi',
        intlEquiv: leBrlArr, intlLbl: `CME Live Cattle equiv. (33,069 lb/@ × USD ${fxOk ? nBr(fx, 4) : '—'})`,
        basisB3, spreadInt,
        sazonalidade: 'Safra de capim (jan–mai = maior oferta de pasto) · Seca/Entressafra (jun–out = entrada de confinamento e escala de abate mais curta) · Pico demanda fim de ano (nov–dez).',
        vencimentos: 'B3 BGI: vencimentos mensais (F, G, H, J, K, M, N, Q, U, V, X, Z) · Lote: 330 arrobas líquidas.',
        portos: 'Exportação de carne bovina (China/EUA/Oriente Médio) + Escala de abate frigoríficos + Preço da reposição (bezerro).'
      };
    }
    if (id === 'soja_cbot') {
      const zs = pxDe('soja_cbot');
      const zsUsdBu = zs != null ? (zs > 40 ? zs / 100 : zs) : null;
      const zsBrlSc = (zsUsdBu != null && fxOk) ? zsUsdBu * 2.2046 * fx : null;
      const spotBrl = Number(item.referencia_fisica_spot?.valor);
      return {
        titulo: 'Paridade Soja Chicago (ZS) × FOB Santos & Físico',
        unidade: 'R$/sc (60 kg)',
        localB3: null, localLbl: 'B3 SJC (ref. USD)',
        fisico: Number.isFinite(spotBrl) ? spotBrl : null, fisicoLbl: 'Físico Paranaguá / Ref.',
        intlEquiv: zsBrlSc, intlLbl: `Chicago ZS equiv. (2,2046 bu/sc × USD ${fxOk ? nBr(fx, 4) : '—'})`,
        basisB3: (Number.isFinite(spotBrl) && zsBrlSc != null) ? spotBrl - zsBrlSc : null, spreadInt: null,
        sazonalidade: 'Plantio BR (set–dez) · Colheita BR (jan–abr = pico embarque Santos/Paranaguá) · Safra EUA (plantio abr–jun, clima jul–ago, colheita set–nov).',
        vencimentos: 'CBOT ZS: F (Jan), H (Mar), K (Mai), N (Jul), Q (Ago), U (Set), X (Nov) · 5.000 bushels/contrato.',
        portos: 'FOB Santos e Paranaguá (prêmio de porto em ¢/bu sobre Chicago) + Margem de esmagamento (Crush Spread).'
      };
    }
    if (id === 'cafe_ny' || id === 'cafe_b3') {
      const icf = pxDe('cafe_b3');
      const kc = pxDe('cafe_ny');
      const kcUsdSc = kc != null ? (kc > 20 ? kc / 100 : kc) * 132.277 : null;
      return {
        titulo: 'Arbitragem Café B3 (ICF) × Nova York (KC)',
        unidade: 'US$/sc (60 kg)',
        localB3: icf, localLbl: 'Futuro B3 (ICF1!)',
        fisico: null, fisicoLbl: 'Físico Arábica CEPEA',
        intlEquiv: kcUsdSc, intlLbl: 'ICE NY KC equiv. (132,28 lb/sc)',
        basisB3: null, spreadInt: (icf != null && kcUsdSc != null) ? icf - kcUsdSc : null,
        sazonalidade: 'Colheita BR (mai–set) · Risco de geada (jun–ago) · Florada crítica Sul de MG/Cerrado (set–nov) · Ciclo bienal.',
        vencimentos: 'B3 ICF: H (Mar), K (Mai), N (Jul), U (Set), Z (Dez) · Lote: 100 sacas (60 kg) em USD.',
        portos: 'Porto de Santos (principal escoadouro mundial de arábica) + Estoques certificados ICE NY.'
      };
    }
    return null;
  }


  const SAZONAL_MAP = Object.freeze({
    milho_b3:   ['+','+','=','-','-','-','-','=','+','+','+','+'],
    milho_cbot: ['+','+','+','+','=','-','-','-','-','=','+','+'],
    boi_b3:     ['-','-','-','-','=','+','+','+','+','+','+','='],
    boi_cme:    ['+','+','+','=','-','-','=','+','+','+','=','+'],
    soja_cbot:  ['+','+','=','-','-','+','+','-','-','=','+','+'],
    cafe_ny:    ['=','=','=','=','-','+','+','=','+','+','+','='],
    cafe_b3:    ['=','=','=','=','-','+','+','=','+','+','+','='],
    brent:      ['+','+','+','+','=','+','+','=','-','-','-','='],
    wti:        ['+','+','+','+','=','+','+','=','-','-','-','='],
    ouro:       ['+','=','=','=','=','=','+','+','=','=','+','+']
  });
  const MESES_CURTOS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

  const SETOR_NEWS_CFG = (item) => {
    const id = item.id || '';
    if (id === 'brent' || id === 'wti' || id === 'gas_natural') {
      return { setor: 'Energia & Petróleo', fontesPref: 'OilPrice · Bloomberg Línea · CNBC', re: /petroleo|brent|wti|crude|oil|opep|opec|eia|diesel|gasolina|petrobras|refino|ormuz|gas natural/i };
    }
    if (id === 'milho_b3' || id === 'milho_cbot') {
      return { setor: 'Agro · Milho & Grãos', fontesPref: 'Notícias Agrícolas · G1 Agro · Canal Rural', re: /milho|corn|safrinha|safra|conab|usda|wasde|cepea|etanol|graos|agro|el nino|la nina|santos/i };
    }
    if (id === 'boi_b3' || id === 'boi_cme') {
      return { setor: 'Pecuária · Boi Gordo', fontesPref: 'Notícias Agrícolas · Canal Rural · G1 Agro', re: /boi|gado|arroba|cattle|frigorifico|carne|abate|cepea|pecuaria|bezerro|agro/i };
    }
    if (id === 'soja_cbot' || id === 'cafe_ny' || id === 'cafe_b3' || id === 'acucar_ny' || id === 'algodao_ny' || id === 'trigo_cbot') {
      return { setor: 'Agro · Softs & Grãos', fontesPref: 'Notícias Agrícolas · G1 Agro · Canal Rural', re: /soja|soy|cafe|coffee|acucar|sugar|algodao|trigo|safra|conab|usda|wasde|biodiesel|agro|clima/i };
    }
    return { setor: 'Metais & Mineração', fontesPref: 'Bloomberg Línea · InfoMoney · Investing', re: /minerio|iron|vale|ouro|gold|prata|silver|cobre|copper|china|siderurgia|aco|metal/i };
  };

  function renderSazonalidadeCard(item) {
    const arr = SAZONAL_MAP[item.id];
    if (!arr) return '';
    return `<div class="cmd-card">
      <h4>🗓️ Mapa Sazonal Histórico (Jan–Dez)</h4>
      <p class="cmd-nota">Tendência sazonal típica de oferta/demanda por mês (<b class="pos">+</b> suporte/entressafra · <b>=</b> neutro · <b class="neg">−</b> pressão de colheita/oferta).</p>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-top:8px">
        ${arr.map((s, i) => {
          const bg = s === '+' ? 'rgba(16,185,129,.18);border-color:rgba(16,185,129,.45);color:#34d399'
            : s === '-' ? 'rgba(239,68,68,.18);border-color:rgba(239,68,68,.45);color:#f87171'
            : 'rgba(148,163,184,.12);border-color:rgba(148,163,184,.3);color:#cbd5e1';
          return `<div style="border:1px solid;border-radius:6px;padding:6px 4px;text-align:center;font-size:12px;background:${bg}"><div>${MESES_CURTOS[i]}</div><b>${s === '+' ? 'Alta' : s === '-' ? 'Pressão' : 'Neutro'}</b></div>`;
        }).join('')}
      </div>
    </div>`;
  }

  function renderNoticiasSetorCard(item) {
    const cfg = SETOR_NEWS_CFG(item);
    const todas = Array.isArray(ST.noticiasCache) ? ST.noticiasCache : [];
    const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const filtradas = todas.filter((n) => cfg.re.test(norm((n.t || n.titulo || '') + ' ' + (n.fonte || '')))).slice(0, 6);
    if (!ST.noticiasCarregadas && !ST.noticiasBuscando) {
      ST.noticiasBuscando = true;
      fetch(API_TG + '/v1/noticias').then((r) => r.ok ? r.json() : null).then((j) => {
        ST.noticiasCache = Array.isArray(j?.itens) ? j.itens : [];
        ST.noticiasCarregadas = true;
        ST.noticiasBuscando = false;
        if (ST.abertoId && ST.aba === 'inteligencia') repinta();
      }).catch(() => { ST.noticiasCarregadas = true; ST.noticiasBuscando = false; });
    }
    return `<div class="cmd-card">
      <h4>📰 Notícias Preferenciais · ${esc(cfg.setor)}</h4>
      <p class="cmd-nota">Fontes prioritárias do setor: <b>${esc(cfg.fontesPref)}</b></p>
      ${filtradas.length ? `<ul class="cmd-links">${filtradas.map((n) => `<li><a href="${esc(n.l || n.url || '#')}" target="_blank" rel="noopener noreferrer"><b>${esc(n.t || n.titulo)}</b><span>${esc(n.fonte || '')} ↗</span></a></li>`).join('')}</ul>`
        : `<p class="cmd-nota">${ST.noticiasBuscando ? 'Carregando manchetes do setor…' : 'Nenhuma manchete específica deste setor nas últimas 24h no feed atual.'}</p>`}
    </div>`;
  }

  function renderInteligenciaAvancada(item, cot) {
    const list = ST.dados?.commodities || [];
    const byId = (id) => list.find((x) => x.id === id) || null;
    const pxDe = (id) => { const it = byId(id); const q = it ? cotacaoEfetiva(it) : null; return q && Number.isFinite(+q.preco) ? +q.preco : null; };
    const id = item.id;
    const isEnergia = id === 'brent' || id === 'wti' || id === 'gas_natural';
    const isMetal = id === 'ouro' || id === 'prata' || id === 'cobre' || id === 'minerio_sgx' || id === 'minerio_dalian';

    if (isEnergia) {
      const brentPx = pxDe('brent');
      const wtiPx = pxDe('wti');
      const spreadBW = (brentPx != null && wtiPx != null) ? brentPx - wtiPx : null;
      const eia = item.eia || ST.dados?.eia || null;
      const crack = item.crack_spread || ST.dados?.crack_spread || null;
      const termo = item.estrutura_termo || null;
      return `
        <div class="cmd-card">
          <h4>🛢️ Petróleo EUA — Estoques Semanais (EIA) &amp; Margem de Refino</h4>
          <p class="cmd-nota">Relatório semanal oficial da EIA (divulgado toda quarta-feira às 11h30/12h30 BRT) — um dos principais motores de curto prazo de Brent e WTI.</p>
          <div class="cmd-kv-grid">
            <div class="cmd-kv"><span>Petróleo Cru (Comercial)</span><b>${eia?.cru != null ? esc(eia.cru) : 'Aguardando feed EIA'}</b></div>
            <div class="cmd-kv"><span>Destilados (Diesel)</span><b>${eia?.destilados != null ? esc(eia.destilados) : 'Aguardando feed EIA'}</b></div>
            <div class="cmd-kv"><span>Gasolina Total</span><b>${eia?.gasolina != null ? esc(eia.gasolina) : 'Aguardando feed EIA'}</b></div>
            <div class="cmd-kv"><span>Spread Brent − WTI (Ao Vivo)</span><b class="${spreadBW != null && spreadBW > 0 ? 'pos' : ''}">${spreadBW != null ? `US$ ${nBr(spreadBW, 2)}/bbl` : '—'}</b></div>
          </div>
        </div>
        <div class="cmd-card">
          <h4>🔥 Crack Spread 3:2:1 (Margem de Refino) &amp; Estrutura a Termo</h4>
          <div class="cmd-kv-grid">
            <div class="cmd-kv"><span>Crack Spread 3:2:1</span><b>${crack?.valor != null ? `US$ ${nBr(crack.valor, 2)}/bbl` : 'Fórmula: (2×RBOB + 1×HO − 3×WTI) / 3'}</b></div>
            <div class="cmd-kv"><span>Faixa Histórica Normal</span><b>US$ 10 – 30 / barril</b></div>
            <div class="cmd-kv"><span>Estrutura a Termo (M1−M2)</span><b>${termo ? `${esc(termo.regime)} (${nBr(termo.spread, 2)})` : 'Backwardation (>0) = físico apertado · Contango (<0) = frouxo'}</b></div>
            <div class="cmd-kv"><span>Brasil / PPI &amp; Diesel</span><b>Impacto direto no frete do Agro e margens de refino (PETR4)</b></div>
          </div>
          <p class="cmd-nota">Acima de US$ 30/bbl no Crack Spread indica refino muito aquecido e demanda forte por derivados. Em Backwardation (M1 &gt; M2), há prêmio no disponível — sinal que costuma anteceder força no preço cheio.</p>
        </div>
        <div class="cmd-card">
          <h4>🌍 Zonas Críticas &amp; Rotas Marítimas de Energia</h4>
          <ul class="cmd-lista">
            <li><b>Estreito de Ormuz:</b> ~20% do fluxo global de petróleo marítimo; prêmio geopolítico incide primeiro no Brent (marítimo).</li>
            <li><b>Canal de Suez / Mar Vermelho:</b> desvio pelo Cabo da Boa Esperança eleva frete e alonga prazo de entrega de diesel e cru.</li>
            <li><b>OPEP+ &amp; Bacia do Permiano (EUA):</b> balanço entre cortes voluntários OPEP+ e produção recorde de shale nos EUA.</li>
          </ul>
        </div>
        ${renderSazonalidadeCard(item)}
        ${renderNoticiasSetorCard(item)}
      `;
    }

    if (isMetal) {
      const ouro = pxDe('ouro'), prata = pxDe('prata'), cobre = pxDe('cobre');
      const ratioAuAg = (ouro != null && prata != null && prata > 0) ? ouro / prata : null;
      const ratioCuAu = (cobre != null && ouro != null && ouro > 0) ? (cobre / ouro) * 1000 : null;
      const juroReal = ST.dados?.painel_macro?.juro_real_eua?.valor;
      return `
        <div class="cmd-card">
          <h4>⚒️ Termômetros Intermercado de Metais &amp; Ciclo Global</h4>
          <div class="cmd-kv-grid">
            <div class="cmd-kv"><span>Razão Ouro / Prata (Au/Ag)</span><b>${ratioAuAg != null ? `${nBr(ratioAuAg, 1)}x` : '—'}</b></div>
            <div class="cmd-kv"><span>Razão Cobre / Ouro (×1000)</span><b>${ratioCuAu != null ? nBr(ratioCuAu, 2) : '—'}</b></div>
            <div class="cmd-kv"><span>Juro Real EUA (Fisher)</span><b>${juroReal != null ? sinal(juroReal, 2) : '—'}</b></div>
            <div class="cmd-kv"><span>Minério SGX vs Dalian</span><b>SGX (USD/t · 62% Fe) ≠ Dalian (CNY/t · mercado doméstico China)</b></div>
          </div>
          <p class="cmd-nota"><b>Leitura institucional:</b> Cobre/Ouro subindo historicamente acompanha expansão industrial e pressão altista em yields (US10Y); Ouro/Prata acima de 80x costuma refletir aversão a risco ou prata descontada.</p>
        </div>
        ${renderSazonalidadeCard(item)}
        ${renderNoticiasSetorCard(item)}
      `;
    }

    const par = calcParidadeAgro(item);
    return `
      ${par ? `
        <div class="cmd-card">
          <h4>🌽 ${esc(par.titulo)}</h4>
          <p class="cmd-nota">Conversão matemática explícita com câmbio USD/BRL oficial do painel macro — nunca mistura contratos sem ajustar unidade e moeda.</p>
          <div class="cmd-kv-grid">
            <div class="cmd-kv"><span>${esc(par.localLbl)}</span><b>${par.localB3 != null ? `${nBr(par.localB3, 2)} ${esc(par.unidade)}` : '—'}</b></div>
            <div class="cmd-kv"><span>${esc(par.fisicoLbl)}</span><b>${par.fisico != null ? `${nBr(par.fisico, 2)} ${esc(par.unidade)}` : 'Aguardando série CEPEA'}</b></div>
            <div class="cmd-kv"><span>${esc(par.intlLbl)}</span><b>${par.intlEquiv != null ? `${nBr(par.intlEquiv, 2)} ${esc(par.unidade)}` : '—'}</b></div>
            <div class="cmd-kv"><span>Basis Físico − Futuro B3</span><b class="${par.basisB3 != null ? (par.basisB3 >= 0 ? 'pos' : 'neg') : ''}">${par.basisB3 != null ? `${par.basisB3 >= 0 ? '+' : ''}${nBr(par.basisB3, 2)} ${esc(par.unidade)}` : '—'}</b></div>
            <div class="cmd-kv"><span>Spread B3 − Internacional equiv.</span><b class="${par.spreadInt != null ? (par.spreadInt >= 0 ? 'pos' : 'neg') : ''}">${par.spreadInt != null ? `${par.spreadInt >= 0 ? '+' : ''}${nBr(par.spreadInt, 2)} ${esc(par.unidade)}` : '—'}</b></div>
          </div>
        </div>
        <div class="cmd-card">
          <h4>📅 Sazonalidade, Curva de Vencimentos &amp; Portos</h4>
          <ul class="cmd-lista">
            <li><b>Régua Sazonal:</b> ${esc(par.sazonalidade)}</li>
            <li><b>Curva &amp; Carrego:</b> ${esc(par.vencimentos)}</li>
            <li><b>Paridade &amp; Escoamento:</b> ${esc(par.portos)}</li>
          </ul>
        </div>
      ` : ''}
      <div class="cmd-card">
        <h4>🌦️ Clima &amp; Safra Oficiais (NOAA ENSO · USDA WASDE · CONAB)</h4>
        <div class="cmd-kv-grid">
          <div class="cmd-kv"><span>Clima / Ciclo ENSO</span><b>NOAA ONI (El Niño / La Niña)</b></div>
          <div class="cmd-kv"><span>Balanço Global</span><b>USDA WASDE (mensal) &amp; Crop Progress</b></div>
          <div class="cmd-kv"><span>Safra Brasil</span><b>CONAB (progresso plantio/colheita)</b></div>
          <div class="cmd-kv"><span>Comércio Exterior</span><b>MDIC / COMEX (embarques mensais)</b></div>
        </div>
        <p class="cmd-nota">Use a aba <b>Oferta &amp; Fontes</b> para abrir os relatórios oficiais primários e a aba <b>CFTC COT</b> para checar o posicionamento líquido dos fundos (percentil 52s).</p>
      </div>
      ${renderSazonalidadeCard(item)}
      ${renderNoticiasSetorCard(item)}
    `;
  }

  function renderMarcos(item) {
    const m = item.marco_20a;
    if (!m) {
      return `
        <div class="cmd-card">
          <h4>Marcos Históricos (20 anos)</h4>
          <p class="cmd-nota">Este contrato ainda não possui série contínua de 20 anos no Radar de Marcos Históricos (disponível para Petróleo Brent, WTI, Minério SGX, Ouro e Cobre).</p>
        </div>
      `;
    }
    return `
      <div class="cmd-card">
        <h4>Posição no Histórico de 20 Anos</h4>
        <div class="cmd-kv-grid">
          <div class="cmd-kv"><span>Percentil 20 anos</span><b>P${nBr(m.percentil_20a, 0)}</b></div>
          <div class="cmd-kv"><span>Data de referência</span><b>${esc(fmtDataBr(m.data_ref))}</b></div>
          <div class="cmd-kv"><span>Mínima 20 anos</span><b>${nBr(m.min_20a, item.casas)} ${esc(item.moeda)}</b></div>
          <div class="cmd-kv"><span>Máxima 20 anos</span><b>${nBr(m.max_20a, item.casas)} ${esc(item.moeda)}</b></div>
        </div>
        ${m.marco?.ativo ? `<p class="cmd-leitura">🎯 ${esc(m.marco.texto)}</p>` : '<p class="cmd-nota">Sem marco extremo (≥ 18 meses) ativo nesta data.</p>'}
      </div>
    `;
  }

  function gerarCardPng(item) {
    const cot = cotacaoEfetiva(item);
    const W = 1080, H = 1350;
    const cv = d.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#090D16'); g.addColorStop(1, '#111827');
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    c.fillStyle = '#F59E0B'; c.font = '700 22px ui-monospace,monospace';
    c.fillText(`DIÁRIO DE TRADER · INTELIGÊNCIA DE COMMODITIES · ${item.classe_rotulo.toUpperCase()}`, 64, 86);
    c.fillStyle = '#F8FAFC'; c.font = '900 58px system-ui,-apple-system,sans-serif';
    c.fillText(item.nome, 64, 162);
    c.fillStyle = '#94A3B8'; c.font = '600 24px ui-monospace,monospace';
    c.fillText(`${item.tipo_rotulo.toUpperCase()} · ${item.bolsa} · ${item.simbolo}`, 64, 206);

    // Preço
    c.fillStyle = '#111827'; c.fillRect(64, 240, W - 128, 176);
    c.strokeStyle = 'rgba(245,158,11,0.35)'; c.lineWidth = 2; c.strokeRect(64, 240, W - 128, 176);
    c.fillStyle = '#F8FAFC'; c.font = '800 68px ui-monospace,monospace';
    c.fillText(cot ? `${nBr(cot.preco, item.casas)}` : '—', 92, 330);
    c.fillStyle = '#FBBF24'; c.font = '700 24px ui-monospace,monospace';
    c.fillText(`${item.unidade} (${item.moeda})`, 92, 378);
    c.textAlign = 'right';
    c.fillStyle = (cot?.var_pct || 0) >= 0 ? '#34D399' : '#F87171';
    c.font = '800 42px ui-monospace,monospace';
    c.fillText(cot?.var_pct != null ? sinal(cot.var_pct, 2) : '—', W - 92, 324);
    c.fillStyle = '#94A3B8'; c.font = '600 20px ui-monospace,monospace';
    c.fillText(`${item.vencimento_ref}`, W - 92, 378);
    c.textAlign = 'left';

    let y = 450;
    // CFTC COT
    if (item.cftc) {
      c.fillStyle = '#111827'; c.fillRect(64, y, W - 128, 220);
      c.strokeStyle = 'rgba(148,163,184,0.22)'; c.strokeRect(64, y, W - 128, 220);
      c.fillStyle = '#22D3EE'; c.font = '700 22px ui-monospace,monospace';
      c.fillText(`CFTC DISAGGREGATED COT · DATA ${fmtDataBr(item.cftc.data)}`, 92, y + 44);
      c.fillStyle = '#F8FAFC'; c.font = '800 38px ui-monospace,monospace';
      c.fillText(`Fundos Net: ${item.cftc.mm_net > 0 ? '+' : ''}${intBr(item.cftc.mm_net)} (P${item.cftc.mm_net_pct_52s} em 52s)`, 92, y + 104);
      c.fillStyle = '#CBD5E1'; c.font = '600 22px system-ui,sans-serif';
      c.fillText(`Open Interest: ${intBr(item.cftc.open_interest)} · ${item.cftc.leitura}`, 92, y + 154);
      c.fillStyle = '#94A3B8'; c.font = '500 20px ui-monospace,monospace';
      c.fillText(`Long: ${intBr(item.cftc.mm_long)} · Short: ${intBr(item.cftc.mm_short)} · Δ Sem: ${item.cftc.mm_net_var_sem != null ? intBr(item.cftc.mm_net_var_sem) : '—'}`, 92, y + 194);
      y += 248;
    }

    // Referência física / spot
    if (item.referencia_fisica_spot) {
      const sp = item.referencia_fisica_spot;
      c.fillStyle = '#111827'; c.fillRect(64, y, W - 128, 140);
      c.strokeStyle = 'rgba(148,163,184,0.22)'; c.strokeRect(64, y, W - 128, 140);
      c.fillStyle = '#A78BFA'; c.font = '700 20px ui-monospace,monospace';
      c.fillText(`REFERÊNCIA FÍSICA / SPOT (${sp.fonte} · ${fmtDataBr(sp.data)})`, 92, y + 42);
      c.fillStyle = '#F8FAFC'; c.font = '800 34px ui-monospace,monospace';
      c.fillText(`${sp.nome}: ${nBr(sp.valor, 2)} ${sp.unidade}`, 92, y + 98);
      y += 168;
    }

    // Painel Macro
    const M = ST.dados?.painel_macro || {};
    c.fillStyle = '#111827'; c.fillRect(64, y, W - 128, 170);
    c.strokeStyle = 'rgba(148,163,184,0.22)'; c.strokeRect(64, y, W - 128, 170);
    c.fillStyle = '#34D399'; c.font = '700 20px ui-monospace,monospace';
    c.fillText('PAINEL MACRO DE SUPORTE', 92, y + 42);
    c.fillStyle = '#E2E8F0'; c.font = '700 26px ui-monospace,monospace';
    c.fillText(`DXY: ${M.dxy ? nBr(M.dxy.valor, 2) : '—'}   ·   USD/BRL: ${M.usd_brl ? 'R$ ' + nBr(M.usd_brl.valor, 4) : '—'}`, 92, y + 96);
    c.fillText(`US 10Y: ${M.us10y ? nBr(M.us10y.valor, 2) + '%' : '—'}   ·   Juro Real EUA: ${M.juro_real_eua ? sinal(M.juro_real_eua.valor, 2) : '—'}`, 92, y + 140);

    c.fillStyle = '#64748B'; c.font = '500 20px ui-monospace,monospace';
    c.fillText(`Fonte: ${cot?.fonte || 'TradingView'} · Data: ${fmtDataBr(cot?.data)} · Contratos de bolsas distintas não são equivalentes`, 64, H - 56);
    return cv.toDataURL('image/png');
  }

  // v1593: Paridade em Reais (BRL) + Ponte direta para ações B3/EUA ligadas à commodity
  const CMD_CURTO_1594 = {
    brent: { curto: 'BRENT', candle: 'BZ=F' }, wti: { curto: 'WTI', candle: 'CL=F' },
    gas_natural: { curto: 'NG', candle: 'NG=F' }, minerio_sgx: { curto: 'FEF', candle: 'TIO=F' },
    minerio_dalian: { curto: 'DCE', candle: 'TIO=F' }, ouro: { curto: 'OURO', candle: 'GC=F' },
    prata: { curto: 'PRATA', candle: 'SI=F' }, cobre: { curto: 'COBRE', candle: 'HG=F' },
    soja: { curto: 'SOJA', candle: 'ZS=F' }, milho: { curto: 'MILHO', candle: 'ZC=F' },
    trigo: { curto: 'TRIGO', candle: 'ZW=F' }, boi_gordo: { curto: 'BOI', candle: 'LE=F' },
    cafe_ny: { curto: 'CAFÉ', candle: 'KC=F' }, acucar_ny: { curto: 'AÇÚCAR', candle: 'SB=F' },
    algodao_ny: { curto: 'ALGODÃO', candle: 'CT=F' },
  };
  function paridadeBrlCurta(item, cot) {
    const M = ST.dados?.painel_macro || {};
    const fx = Number(w.TRM?.melhorPx?.('USDBRL')?.px || w.CQ?.d?.['USD/BRL']?.ult || w.CQ?.d?.USDBRL?.ult || M.usd_brl?.valor || 0);
    if (!(cot?.preco > 0 && fx > 0) || String(item.moeda || '').toUpperCase() === 'BRL') return null;
    const id = item.id;
    if (id === 'brent' || id === 'wti') return { v: cot.preco * fx, un: 'R$/barril' };
    if (id === 'ouro' || id === 'prata') return { v: (cot.preco * fx) / 31.1035, un: 'R$/g' };
    if (id === 'soja' || id === 'trigo') return { v: (cot.preco / 100) * 2.20462 * fx, un: 'R$/sc 60kg' };
    if (id === 'milho') return { v: (cot.preco / 100) * 2.36209 * fx, un: 'R$/sc 60kg' };
    if (id === 'cafe_ny') return { v: (cot.preco / 100) * 132.277 * fx, un: 'R$/sc 60kg' };
    if (id === 'acucar_ny') return { v: (cot.preco / 100) * 110.231 * fx, un: 'R$/sc 50kg' };
    if (id === 'minerio_sgx') return { v: cot.preco * fx, un: 'R$/t' };
    if (id === 'cobre') return { v: cot.preco * 2.20462 * fx, un: 'R$/kg' };
    return null;
  }
  const CMD_ACOES_1593 = {
    brent: ['PETR4', 'PRIO3', 'BRAV3', 'RECV3', 'XOM', 'CVX', 'COP'],
    wti: ['PETR4', 'PRIO3', 'XOM', 'CVX', 'COP'],
    gas_natural: ['PETR4', 'ENEV3', 'UGPA3', 'XOM'],
    minerio_sgx: ['VALE3', 'CMIN3', 'CSNA3', 'GGBR4', 'USIM5', 'VALE'],
    minerio_dalian: ['VALE3', 'CMIN3', 'CSNA3', 'GGBR4', 'VALE'],
    ouro: ['AURA33', 'NEM', 'FCX'],
    prata: ['AURA33', 'NEM', 'FCX'],
    cobre: ['VALE3', 'FCX', 'GGBR4'],
    soja: ['SLCE3', 'AGRO3', 'SOJA3', 'DE'],
    milho: ['SLCE3', 'AGRO3', 'JBSS32', 'MBRF3', 'DE'],
    trigo: ['MDIA3', 'SLCE3', 'DE'],
    boi_gordo: ['JBSS32', 'BEEF3', 'MBRF3'],
    cafe_ny: ['SBUX', 'NESTLE', 'SMTO3'].filter((x) => x !== 'NESTLE'),
    acucar_ny: ['SMTO3', 'RAIZ4', 'JALL3'],
    algodao_ny: ['SLCE3', 'AGRO3'],
  };
  function renderParidadeEAcoesV1593(item, cot) {
    const M = ST.dados?.painel_macro || {};
    const fx = Number(w.TRM?.melhorPx?.('USDBRL')?.px || w.CQ?.d?.['USD/BRL']?.ult || w.CQ?.d?.USDBRL?.ult || M.usd_brl?.valor || 0);
    let parHtml = '';
    if (cot?.preco > 0 && fx > 0 && String(item.moeda || '').toUpperCase() !== 'BRL') {
      const id = item.id;
      let valBrl = null, unBrl = '';
      if (id === 'brent' || id === 'wti') { valBrl = cot.preco * fx; unBrl = 'R$ / barril'; }
      else if (id === 'ouro') { valBrl = (cot.preco * fx) / 31.1035; unBrl = 'R$ / grama (ouro fino)'; }
      else if (id === 'prata') { valBrl = (cot.preco * fx) / 31.1035; unBrl = 'R$ / grama'; }
      else if (id === 'soja') { valBrl = (cot.preco / 100) * 2.20462 * fx; unBrl = 'R$ / saca 60 kg (CBOT equiv.)'; }
      else if (id === 'milho') { valBrl = (cot.preco / 100) * 2.36209 * fx; unBrl = 'R$ / saca 60 kg (CBOT equiv.)'; }
      else if (id === 'trigo') { valBrl = (cot.preco / 100) * 2.20462 * fx; unBrl = 'R$ / saca 60 kg (CBOT equiv.)'; }
      else if (id === 'cafe_ny') { valBrl = (cot.preco / 100) * 132.277 * fx; unBrl = 'R$ / saca 60 kg (NY equiv.)'; }
      else if (id === 'acucar_ny') { valBrl = (cot.preco / 100) * 110.231 * fx; unBrl = 'R$ / saca 50 kg (NY equiv.)'; }
      else if (id === 'minerio_sgx') { valBrl = cot.preco * fx; unBrl = 'R$ / tonelada'; }
      else if (id === 'cobre') { valBrl = cot.preco * 2.20462 * fx; unBrl = 'R$ / kg'; }
      if (valBrl != null && Number.isFinite(valBrl)) {
        parHtml = `<div class="cmd-card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><small style="color:#94a3b8;display:block">Paridade Estimada em Reais (USD/BRL ${nBr(fx, 4)})</small><b style="font-size:18px;color:var(--gf-amb-tx,#fbbf24)">R$ ${nBr(valBrl, 2)}</b> <small style="color:#94a3b8">${esc(unBrl)}</small></div><small style="color:var(--gf-mut,#64748b)">Conversão matemática de referência (sem prêmio porto/frete)</small></div></div>`;
      }
    }
    const acoes = CMD_ACOES_1593[item.id] || [];
    const acHtml = acoes.length ? `<div class="cmd-card" style="margin-bottom:10px"><small style="color:#94a3b8;display:block;margin-bottom:6px">🔗 Ações ligadas a ${esc(item.nome)} (toque para abrir a ficha)</small><div style="display:flex;flex-wrap:wrap;gap:6px">${acoes.map((tk) => `<button type="button" class="cmd-btn" data-cmd-ir-acao="${esc(tk)}">${esc(tk)} ↗</button>`).join('')}</div></div>` : '';
    return parHtml + acHtml;
  }
  function repinta() {
    const el = (ST.hostEl && ST.hostEl.isConnected) ? ST.hostEl : d.getElementById('cmd-sheet');
    if (!el) return;
    const body = el.querySelector('.cmd-body');
    if (!body) return;

    if (ST.carregando && !ST.dados) {
      body.innerHTML = '<div class="cmd-loading">Carregando Inteligência de Commodities…</div>';
      return;
    }
    if (ST.erro && !ST.dados) {
      body.innerHTML = `<div class="cmd-card"><p class="cmd-warn">${esc(ST.erro)}</p><button type="button" class="cmd-btn" data-cmd-retry="1">Tentar novamente</button></div>`;
      return;
    }
    const item = (ST.dados?.commodities || []).find((x) => x.id === ST.abertoId);
    if (!item) {
      body.innerHTML = '<div class="cmd-card"><p class="cmd-nota">Commodity não encontrada no catálogo.</p></div>';
      return;
    }
    const cot = cotacaoEfetiva(item);
    const abas = [
      ['geral', 'Visão Geral'],
      ['inteligencia', '⚡ Inteligência'],
      ['cftc', 'CFTC COT'],
      ['oferta', 'Oferta & Fontes'],
      ['spreads', 'Spreads'],
      ['macro', 'Painel Macro'],
      ['marcos', 'Marcos 20a'],
    ];

    let conteudo = '';
    if (ST.aba === 'geral') conteudo = renderVisaoGeral(item, cot);
    else if (ST.aba === 'inteligencia') conteudo = renderInteligenciaAvancada(item, cot);
    else if (ST.aba === 'cftc') conteudo = renderCftc(item);
    else if (ST.aba === 'oferta') conteudo = renderOfertaFontes(item);
    else if (ST.aba === 'spreads') conteudo = renderSpreads(item);
    else if (ST.aba === 'macro') conteudo = renderMacro(item);
    else if (ST.aba === 'marcos') conteudo = renderMarcos(item);

    const meta1594 = CMD_CURTO_1594[item.id] || { curto: item.simbolo || item.id.toUpperCase(), candle: item.simbolo || item.id };
    const parBrl = paridadeBrlCurta(item, cot);
    const chartHtml = ST.aba === 'geral' ? (w.DiarioFichaExtras1593?.htmlSlot?.(meta1594.candle, 'commodity') || '') : '';
    const corVar = (cot?.var_pct || 0) > 0 ? 'ap-g' : (cot?.var_pct || 0) < 0 ? 'ap-r' : '';

    body.innerHTML = `
      <header class="ap-hero">
        <div class="ap-hero-l">
          <div class="ap-hero-t">
            <h2>${esc(meta1594.curto)}</h2>
            <div class="ap-tags">
              <span class="ap-tag">${esc(item.classe_rotulo)}</span>
              <span class="ap-tag">${esc(item.bolsa_sigla)}</span>
              <span class="ap-tag">${esc(item.tipo_rotulo)}</span>
            </div>
          </div>
          <p class="ap-mut ap-hero-emp">${esc(item.nome)} · ${esc(item.simbolo)} · ${esc(item.vencimento_ref)}</p>
          <div class="ap-hk">
            <div>
              <span>Cotação (${esc(item.unidade)})</span>
              <b>${cot ? nBr(cot.preco, item.casas) : '—'} <small class="${corVar}">${cot?.var_pct != null ? sinal(cot.var_pct, 2) : ''}</small></b>
            </div>
            <div>
              <span>${parBrl ? `Paridade (${esc(parBrl.un)})` : 'Referência'}</span>
              <b>${parBrl ? 'R$ ' + nBr(parBrl.v, 2) : esc(fmtDataBr(cot?.data))}</b>
            </div>
          </div>
        </div>
        <div class="ap-acoes">
          <button type="button" class="ui-cta" data-noclaro data-cmd-term="${esc(meta1594.candle)}">Gráfico no Terminal</button>
          <div class="ap-acoes-sec">
            <button type="button" class="btn s" data-cmd-png="1">📄 Card PNG</button>
            <button type="button" class="btn s" data-cmd-tg="1">✈ Telegram</button>
            <button type="button" class="btn s ap-btn-acc" data-cmd-aurea="1">🤖 Perguntar à Áurea</button>
            <button type="button" class="btn s" data-fa-ir="estudos" data-fa-ir-tk="${esc(meta1594.curto)}">Meus estudos</button>
          </div>
        </div>
      </header>

      <div class="ap-subs" role="tablist" aria-label="Seções da commodity">
        ${abas.map(([k, rot]) => `<button type="button" role="tab" class="${ST.aba === k ? 'on' : ''}" aria-selected="${ST.aba === k}" data-cmd-aba="${k}">${rot}</button>`).join('')}
      </div>

      <div class="cmd-content">${chartHtml}${ST.aba === 'geral' ? renderParidadeEAcoesV1593(item, cot) : ''}${conteudo}</div>
    `;
    w.DiarioFichaExtras1593?.hidratar?.(body);
  }

  async function baixarOuCompartilharPngV1556(dataUrl, filename, titulo) {
    const blob = await (await fetch(dataUrl)).blob();
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: titulo || 'Inteligência de Commodities' });
        w.toast?.('Card PNG pronto!');
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) {
      let ov = d.getElementById('cmd1556-png-ov');
      if (ov) ov.remove();
      ov = d.createElement('div');
      ov.id = 'cmd1556-png-ov';
      ov.style.cssText = 'position:fixed;inset:0;z-index:2147483500;background:rgba(4,7,13,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px';
      ov.innerHTML = `<div style="color:#E2E8F0;font:600 13px system-ui,sans-serif;text-align:center">Segure a imagem abaixo e toque em <b>Salvar em Fotos</b></div>
        <img src="${dataUrl}" alt="${esc(titulo || 'Inteligência de Commodities')}" style="max-width:100%;max-height:72vh;border-radius:12px;border:1px solid rgba(245,158,11,.4)"/>
        <button type="button" class="cmd-btn" style="min-width:140px">Fechar</button>`;
      ov.querySelector('button').onclick = () => ov.remove();
      ov.onclick = (e2) => { if (e2.target === ov) ov.remove(); };
      d.body.appendChild(ov);
      return;
    }
    const burl = URL.createObjectURL(blob);
    const a = d.createElement('a');
    a.href = burl; a.download = filename; a.style.display = 'none';
    d.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(burl); }, 1500);
    w.toast?.('Card PNG baixado!');
  }

  function capturarCotacaoLinha(row) {
    if (!row) return null;
    try {
      const txtPx = row.querySelector('.cqp b')?.textContent?.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
      const txtVar = row.querySelector('.cqv')?.textContent?.replace(/[^\d,.-]/g, '').replace(',', '.');
      if (txtPx && Number.isFinite(Number(txtPx)) && Number(txtPx) > 0) {
        return {
          preco: Number(txtPx),
          var_pct: txtVar && Number.isFinite(Number(txtVar)) ? Number(txtVar) : null,
          data: new Date().toISOString().slice(0, 10),
          fonte: 'Cotações ao vivo (Mercado)',
        };
      }
    } catch {}
    return null;
  }

  function montarEm(el, simboloOuId, cotacaoViva = null) {
    const id = resolverCommodity(simboloOuId);
    if (!el || !id) return false;
    const mesmo = ST.abertoId === id && ST.hostEl === el;
    ST.hostEl = el;
    ST.abertoId = id;
    if (!mesmo) ST.aba = 'geral';
    if (cotacaoViva) ST.vivoOverride = { ...cotacaoViva, id };
    else if (ST.vivoOverride && ST.vivoOverride.id !== id) ST.vivoOverride = null;
    if (!el.querySelector('.cmd-body')) el.innerHTML = '<div class="cmd-body"></div>';
    repinta();
    if (!ST.dados) carregarDados();
    return true;
  }

  function soltar(el) {
    if (!el || ST.hostEl === el) ST.hostEl = null;
  }

  function listarCatalogo() {
    if (Array.isArray(ST.dados?.commodities) && ST.dados.commodities.length) {
      return ST.dados.commodities.map((c) => ({
        id: c.id, simbolo: (CMD_CURTO_1594[c.id]?.curto) || c.simbolo || c.id.toUpperCase(), nome: c.nome || c.id, classe: c.classe_rotulo || 'Commodity',
      }));
    }
    return [
      { id: 'brent', simbolo: 'BRENT', nome: 'Petróleo Brent (ICE)', classe: 'Energia' },
      { id: 'wti', simbolo: 'WTI', nome: 'Petróleo WTI (NYMEX)', classe: 'Energia' },
      { id: 'gas_natural', simbolo: 'NG', nome: 'Gás Natural (Henry Hub)', classe: 'Energia' },
      { id: 'minerio_sgx', simbolo: 'FEF', nome: 'Minério de Ferro (SGX)', classe: 'Metais' },
      { id: 'minerio_dalian', simbolo: 'DCE', nome: 'Minério de Ferro (Dalian)', classe: 'Metais' },
      { id: 'ouro', simbolo: 'OURO', nome: 'Ouro (COMEX GC)', classe: 'Metais' },
      { id: 'prata', simbolo: 'PRATA', nome: 'Prata (COMEX SI)', classe: 'Metais' },
      { id: 'cobre', simbolo: 'COBRE', nome: 'Cobre (COMEX HG)', classe: 'Metais' },
      { id: 'soja', simbolo: 'SOJA', nome: 'Soja (CBOT ZS)', classe: 'Grãos' },
      { id: 'milho', simbolo: 'MILHO', nome: 'Milho (CBOT ZC / B3 CCM)', classe: 'Grãos' },
      { id: 'trigo', simbolo: 'TRIGO', nome: 'Trigo (CBOT ZW)', classe: 'Grãos' },
      { id: 'cafe_ny', simbolo: 'CAFÉ', nome: 'Café Arábica (NY / B3 ICF)', classe: 'Softs' },
      { id: 'acucar_ny', simbolo: 'AÇÚCAR', nome: 'Açúcar #11 (ICE NY)', classe: 'Softs' },
      { id: 'algodao_ny', simbolo: 'ALGODÃO', nome: 'Algodão #2 (ICE NY)', classe: 'Softs' },
      { id: 'boi_gordo', simbolo: 'BOI', nome: 'Boi Gordo (B3 BGI)', classe: 'Pecuária' },
    ];
  }

  function abrir(simboloOuId, cotacaoViva = null, opts = null) {
    const id = resolverCommodity(simboloOuId);
    if (!id) return false;
    ST.vivoOverride = cotacaoViva ? { ...cotacaoViva, id } : null;
    // v1593: por padrão abre na Tela Principal de Ativo unificada (tela cheia), sem modal flutuante.
    if (!(opts && opts.modal) && w.DiarioAnalisesPlus?.abrirFicha) {
      try {
        const ok = w.DiarioAnalisesPlus.abrirFicha(id);
        if (ok === true) return true;
      } catch {}
    }
    ST.hostEl = null;
    ST.abertoId = id;
    ST.aba = 'geral';

    let el = d.getElementById('cmd-sheet');
    if (!el) {
      el = d.createElement('div');
      el.id = 'cmd-sheet';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Inteligência de Commodities');
      el.innerHTML = '<div class="cmd-fundo" data-cmd-fechar="1"></div><div class="cmd-painel"><div class="cmd-barra"><span>Inteligência de Commodities</span><button type="button" data-cmd-fechar="1" aria-label="Fechar">Fechar</button></div><div class="cmd-body"></div></div>';
      d.body.appendChild(el);
    }
    d.body.classList.add('cmd-on');
    repinta();
    if (!ST.dados) carregarDados();
    return true;
  }

  function fechar() {
    const el = d.getElementById('cmd-sheet');
    if (el) el.remove();
    d.body.classList.remove('cmd-on');
    ST.hostEl = null;
    ST.abertoId = '';
  }

  d.addEventListener('click', async (ev) => {
    const btn = ev.target?.closest?.('[data-cmd-ficha],[data-cmd-fechar],[data-cmd-aba],[data-cmd-trocar],[data-cmd-retry],[data-cmd-png],[data-cmd-tg],[data-cmd-aurea],[data-cmd-term],[data-cmd-ir-acao]');
    if (!btn) {
      // v1556: clicar diretamente na linha da commodity em Mercado > Cotações abre sua ficha própria
      const row = ev.target?.closest?.('#cotbox .cqr[data-market-symbol]');
      if (row && !ev.target.closest('button, a, input, select, summary, details')) {
        const sym = row.getAttribute('data-market-symbol') || '';
        if (ehCommodity(sym)) {
          ev.preventDefault();
          ev.stopPropagation();
          abrir(sym, capturarCotacaoLinha(row));
        }
      }
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    if (btn.dataset.cmdFicha) {
      abrir(btn.dataset.cmdFicha, capturarCotacaoLinha(btn.closest('.cqr')));
      return;
    }
    if (btn.dataset.cmdFechar) { fechar(); return; }
    if (btn.dataset.cmdAba) { ST.aba = btn.dataset.cmdAba; repinta(); return; }
    if (btn.dataset.cmdTrocar) { ST.abertoId = btn.dataset.cmdTrocar; ST.vivoOverride = null; ST.aba = 'geral'; repinta(); return; }
    if (btn.dataset.cmdRetry) { carregarDados(true); return; }
    if (btn.dataset.cmdIrAcao) { const tk = btn.dataset.cmdIrAcao; fechar(); if (w.DiarioFicha?.abrir) w.DiarioFicha.abrir(tk); return; }
    if (btn.dataset.cmdTerm) { const sym = btn.dataset.cmdTerm; fechar(); try { if (w.DiarioTerminalPro?.abrir) w.DiarioTerminalPro.abrir({ fn: 'GIP', tk: sym }); else w.irPara?.('term'); } catch {} return; }
    if (btn.dataset.cmdAurea) {
      const item = (ST.dados?.commodities || []).find((x) => x.id === ST.abertoId);
      if (!item) return;
      const cot = cotacaoEfetiva(item);
      const M = ST.dados?.painel_macro || {};
      const prompt = [
        `Análise completa da commodity ${item.nome} (classe: ${item.classe_rotulo}).`,
        `Contrato: ${item.simbolo} · Bolsa: ${item.bolsa} · Tipo: ${item.tipo_rotulo} · Vencimento: ${item.vencimento_ref} · Unidade: ${item.unidade} (${item.moeda}).`,
        cot ? `Cotação: ${nBr(cot.preco, item.casas)} ${item.unidade} (variação ${cot.var_pct != null ? sinal(cot.var_pct, 2) : 'n/d'} · fonte ${cot.fonte} · data ${fmtDataBr(cot.data)}).` : 'Cotação ao vivo indisponível.',
        item.referencia_fisica_spot ? `Referência física/spot separada: ${item.referencia_fisica_spot.nome} = ${nBr(item.referencia_fisica_spot.valor, 2)} ${item.referencia_fisica_spot.unidade} (${item.referencia_fisica_spot.fonte} · ${fmtDataBr(item.referencia_fisica_spot.data)}).` : 'Sem série física oficial integrada (não confundir futuro com físico).',
        item.cftc ? `CFTC Disaggregated COT (${fmtDataBr(item.cftc.data)}): Managed Money Net ${item.cftc.mm_net > 0 ? '+' : ''}${intBr(item.cftc.mm_net)} (Δ sem ${item.cftc.mm_net_var_sem != null ? intBr(item.cftc.mm_net_var_sem) : 'n/d'} · percentil 52s P${item.cftc.mm_net_pct_52s} · Open Interest ${intBr(item.cftc.open_interest)}).` : (item.cftc_nota || 'Sem relatório CFTC.'),
        `Painel macro: DXY ${M.dxy ? nBr(M.dxy.valor, 2) : 'n/d'} · USD/BRL ${M.usd_brl ? nBr(M.usd_brl.valor, 4) : 'n/d'} · US10Y ${M.us10y ? nBr(M.us10y.valor, 2) + '%' : 'n/d'} · Juro Real EUA ${M.juro_real_eua ? sinal(M.juro_real_eua.valor, 2) : 'n/d'}.`,
        'Regras: diferencie futuro de físico, nunca misture bolsas (Chicago, NY, Londres, SGX, Dalian, B3), respeite os critérios da classe (' + item.classe_rotulo + ') e não invente dados de safra/estoque sem fonte.',
      ].join('\n');
      fechar();
      if (typeof w.DiarioConselhoIA === 'function') w.DiarioConselhoIA('schwartz', `Commodities · ${item.nome}`, prompt);
      else w.toast?.('Abra a aba Áurea / Conselho para enviar a consulta.');
      return;
    }
    if (btn.dataset.cmdPng || btn.dataset.cmdTg) {
      const item = (ST.dados?.commodities || []).find((x) => x.id === ST.abertoId);
      if (!item) return;
      const txt0 = btn.textContent;
      btn.disabled = true;
      btn.textContent = btn.dataset.cmdTg ? 'Enviando…' : 'Gerando…';
      try {
        const dataUrl = gerarCardPng(item);
        const fname = `commodity-${item.id}-${new Date().toISOString().slice(0, 10)}.png`;
        if (btn.dataset.cmdPng) {
          await baixarOuCompartilharPngV1556(dataUrl, fname, `Inteligência de Commodities · ${item.nome}`);
        } else {
          const cot = cotacaoEfetiva(item);
          const cap = `🌾 <b>${esc(item.nome)}</b> (${esc(item.tipo_rotulo)} · ${esc(item.bolsa_sigla)})\nPreço: <code>${cot ? nBr(cot.preco, item.casas) : '—'} ${esc(item.unidade)}</code> (${esc(item.moeda)})\nVencimento: ${esc(item.vencimento_ref)}${item.cftc ? `\nCFTC Fundos Net: <b>${item.cftc.mm_net > 0 ? '+' : ''}${intBr(item.cftc.mm_net)}</b> (P${item.cftc.mm_net_pct_52s} em 52s · ${fmtDataBr(item.cftc.data)})` : ''}`;
          const resp = await fetch(API_TG + '/v1/telegram/foto', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: `cmd-${item.id}-${Date.now()}`,
              tipo: 'commodities_intel',
              somenteFoto: true,
              forcar: true,
              pngBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
              filename: fname,
              caption: cap.slice(0, 980),
            }),
          });
          const r = await resp.json().catch(() => null);
          w.toast?.(r?.ok ? 'Card da commodity enviado no Telegram!' : `Falha ao enviar ao Telegram${r?.erro ? ` (${r.erro})` : ''}.`);
        }
      } catch {
        w.toast?.('Erro ao gerar card da commodity.');
      } finally {
        btn.disabled = false;
        btn.textContent = txt0;
      }
    }
  }, true);

  d.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && d.getElementById('cmd-sheet')) fechar();
  });

  const css = d.createElement('style');
  css.textContent = `
#cmd-sheet{position:fixed;inset:0;z-index:2147482100}
#cmd-sheet .cmd-fundo{position:absolute;inset:0;background:rgba(8,9,13,.6)}
#cmd-sheet .cmd-painel{position:absolute;left:0;right:0;bottom:0;max-height:90vh;overflow:auto;background:#111520;color:#E2E8F0;border-top:1px solid rgba(245,158,11,.25);border-radius:16px 16px 0 0;padding:0 16px calc(18px + env(safe-area-inset-bottom));font-variant-numeric:tabular-nums;overscroll-behavior:contain}
@media(min-width:900px){#cmd-sheet .cmd-painel{left:auto;top:0;bottom:0;width:540px;max-height:none;border-radius:0;border-left:1px solid rgba(245,158,11,.25);border-top:0;padding-top:env(safe-area-inset-top)}}
.cmd-barra{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;background:#111520;padding:12px 0;border-bottom:1px solid #1E2433;z-index:2}.cmd-barra span{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#F59E0B}
.cmd-barra button{min-height:36px;padding:6px 12px;border-radius:10px;border:1px solid #262E42;background:#181D2B;color:#E2E8F0;font-size:13px;cursor:pointer}
.cmd-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;padding:14px 0 10px}
.cmd-head h2{margin:6px 0 2px;font-size:20px;color:#fff;line-height:1.2}
.cmd-sub{font-size:12px;color:#94A3B8;display:block}
.cmd-badges{display:flex;flex-wrap:wrap;gap:6px}
.cmd-badge{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px}
.cmd-badge.cls{background:rgba(245,158,11,.16);color:#FBBF24;border:1px solid rgba(245,158,11,.35)}
.cmd-badge.mkt{background:rgba(34,211,238,.14);color:#22D3EE;border:1px solid rgba(34,211,238,.3)}
.cmd-badge.ex{background:rgba(148,163,184,.14);color:#CBD5E1;border:1px solid rgba(148,163,184,.25)}
.cmd-px{text-align:right;flex-shrink:0}.cmd-px b{display:block;font-size:24px;color:#fff}.cmd-px .cmd-un{display:block;font-size:11px;color:#FBBF24}.cmd-px small{font-size:12px;color:#94A3B8}
.cmd-px small.pos,.cmd-kv b.pos{color:#34D399}.cmd-px small.neg,.cmd-kv b.neg{color:#F87171}
.cmd-acts{display:flex;gap:8px;flex-wrap:wrap;padding:0 0 12px}
.cmd-btn{min-height:38px;padding:7px 12px;border-radius:10px;border:1px solid #262E42;background:#181D2B;color:#E2E8F0;font-size:13px;font-weight:600;cursor:pointer}
.cmd-btn.pri{background:rgba(245,158,11,.15);border-color:rgba(245,158,11,.45);color:#FBBF24}
.cmd-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 12px;border-bottom:1px solid #1E2433}
.cmd-tabs button{min-height:34px;padding:5px 11px;border-radius:999px;border:1px solid #262E42;background:#161B28;color:#94A3B8;font-size:12px;font-weight:600;cursor:pointer}
.cmd-tabs button[aria-selected="true"]{background:rgba(245,158,11,.16);border-color:rgba(245,158,11,.5);color:#FBBF24}
.cmd-content{padding:12px 0;display:grid;gap:12px}
.cmd-card{background:#161B28;border:1px solid #232A3C;border-radius:12px;padding:12px 14px}
.cmd-card.cmd-regra{border-color:rgba(245,158,11,.28)}
.cmd-card h4{margin:0 0 8px;font-size:13px;color:#F8FAFC;font-weight:700}
.cmd-kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin-top:8px}
@media(max-width:520px){.cmd-kv-grid{grid-template-columns:minmax(0,1fr)}}
.cmd-kv{display:flex;flex-direction:column;gap:2px;font-size:12px}.cmd-kv span{color:#94A3B8;font-size:11px}.cmd-kv b{color:#F8FAFC;font-size:13px;word-break:break-word}
.cmd-nota{margin:8px 0 0;font-size:12px;color:#94A3B8;line-height:1.45}
.cmd-warn{margin:0 0 8px;font-size:12px;color:#FBBF24;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.25);border-radius:8px;padding:8px 10px;line-height:1.4}
.cmd-meta{font-size:11.5px;color:#94A3B8;margin:4px 0 8px;line-height:1.4}
.cmd-lista{margin:6px 0 0;padding-left:18px;font-size:12.5px;color:#CBD5E1;display:grid;gap:4px}
.cmd-irmas{display:grid;gap:8px}
.cmd-irma-btn{display:flex;justify-content:space-between;align-items:center;gap:10px;text-align:left;width:100%;padding:10px 12px;border-radius:10px;border:1px solid #262E42;background:#111520;color:#E2E8F0;cursor:pointer}
.cmd-irma-btn b{display:block;font-size:13px;color:#fff}.cmd-irma-btn small{display:block;font-size:11px;color:#94A3B8}
.cmd-irma-px{text-align:right;flex-shrink:0}
.cmd-bar-wrap{margin-top:12px}.cmd-bar-head,.cmd-bar-foot{display:flex;justify-content:space-between;font-size:11.5px;color:#94A3B8;margin:4px 0}.cmd-bar-head b{color:#22D3EE}
.cmd-bar-bg{height:8px;border-radius:999px;background:#0B0F19;overflow:hidden}.cmd-bar-fill{height:100%;background:linear-gradient(90deg,#22D3EE,#F59E0B);border-radius:999px}
.cmd-leitura{margin:10px 0 0;font-size:12.5px;font-weight:600;color:#FBBF24}
.cmd-links{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}
.cmd-links a{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 10px;border-radius:8px;background:#111520;border:1px solid #262E42;color:#E2E8F0;text-decoration:none;font-size:12.5px}
.cmd-links a span{color:#22D3EE;font-size:11px;white-space:nowrap}
.cmd-spread{padding:10px 0;border-top:1px solid #232A3C}.cmd-spread:first-of-type{border-top:0}
.cmd-spread-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.cmd-spread-top b{font-size:13.5px;color:#fff}.cmd-spread-top span{font-size:16px;font-weight:800;color:#FBBF24}.cmd-spread-top small{font-size:11px;color:#94A3B8;font-weight:500}
.cmd-loading{padding:32px 12px;text-align:center;color:#94A3B8;font-size:13px}
body.cmd-on{overflow:hidden}
html.tema-claro #cmd-sheet .cmd-painel,body.light #cmd-sheet .cmd-painel{background:#F8FAFC;color:#0F172A}
html.tema-claro #cmd-sheet .cmd-barra,body.light #cmd-sheet .cmd-barra{background:#F8FAFC;border-color:#E2E8F0}
html.tema-claro #cmd-sheet .cmd-card,body.light #cmd-sheet .cmd-card{background:#FFFFFF;border-color:#E2E8F0}
html.tema-claro #cmd-sheet .cmd-head h2,html.tema-claro #cmd-sheet .cmd-px b,html.tema-claro #cmd-sheet .cmd-kv b,html.tema-claro #cmd-sheet .cmd-card h4,body.light #cmd-sheet .cmd-head h2,body.light #cmd-sheet .cmd-px b,body.light #cmd-sheet .cmd-kv b,body.light #cmd-sheet .cmd-card h4{color:#0F172A}`;
  d.head.appendChild(css);

  w.DiarioCommoditiesFicha = Object.freeze({
    abrir,
    fechar,
    montarEm,
    soltar,
    listarCatalogo,
    ehCommodity,
    resolverCommodity,
    ALIAS_MAP,
  });
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
