/* v1300 — Mesas e Mapa do app (Fase 1).
 * Índice único das ferramentas que JÁ existem no app, agrupadas por mesa (Ações, Opções, Futuros,
 * Notícias & Macro, Cripto) e pelo momento do dia (antes da abertura, no pregão, depois do fechamento).
 * Não muda layout nem tira nada do lugar: aparece dentro da busca global (lupa do topo / Ctrl+K)
 * e cada item abre a tela original pelo roteador do app. Sem rede, sem timers, sem gravação.
 */
;(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiarioMesas = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
'use strict';

const MESAS = Object.freeze([
  ['acoes', 'Ações'],
  ['opcoes', 'Opções'],
  ['futuros', 'Futuros e day trade'],
  ['macro', 'Notícias, agenda e macro'],
  ['cripto', 'Cripto'],
]);
const MOMENTOS = Object.freeze({ antes: 'Antes da abertura', durante: 'No pregão', depois: 'Depois do fechamento', qualquer: 'A qualquer hora' });

/* Cada ferramenta: [id, mesa, momento, nome, descrição, palavras-chave, destino].
 * Destino: rota do roteador (DiarioRotas) + opcional: clique num seletor da tela, sub-aba das Carteiras
 * (localStorage diario-teses-subtab-v1083) ou botão pelo texto. */
const T = (id, mesa, momento, nome, desc, chaves, destino) => Object.freeze({ id, mesa, momento, nome, desc, chaves, destino: Object.freeze(destino) });
const CATALOGO = Object.freeze([
  // Ações
  T('acoes-rankings', 'acoes', 'antes', 'Rankings de ações, FIIs e ETFs', 'Brasil e EUA com nota fundamentalista', 'ranking screener acoes fiis etfs fundamentos', { rota: 'analises', clique: '[data-an-sub="rankpro"]' }),
  T('acoes-radar', 'acoes', 'antes', 'Radar e distorções', 'Dispersão visual e ativos fora do padrão', 'radar distorcao dispersao', { rota: 'analises', clique: '[data-an-sub="radar"]' }),
  T('acoes-tecnico', 'acoes', 'antes', 'Técnico Brasil', 'Varredura com nota, gatilho, stop, alvo e retorno sobre o risco', 'tecnico screener sinais pullback rompimento nota setup', { rota: 'analises', clique: '[data-an-sub="tecnico-br"]' }),
  T('acoes-tecnico-eua', 'acoes', 'antes', 'Técnico EUA e cripto', 'A mesma varredura para EUA e cripto', 'tecnico eua stocks cripto', { rota: 'analises', clique: '[data-an-sub="tecnico-world"]' }),
  T('acoes-cotacoes', 'acoes', 'durante', 'Cotações e Panorama do mercado', 'Monitor de cotações; toque no ativo abre a ficha', 'cotacoes monitor panorama ibov b3 ficha ativo', { rota: 'mercado:cq' }),
  T('acoes-panorama-img', 'acoes', 'qualquer', 'Gerar imagem do Panorama', 'A imagem do Panorama do Mercado para compartilhar', 'imagem png panorama compartilhar print', { rota: 'mercado:cq', clique: '[data-imgger="1"]' }),
  T('acoes-indices', 'acoes', 'durante', 'Índices B3: quem move os pontos', 'Contribuição de cada ação em pontos e amplitude por índice (Ibov, Small, Financeiro…)', 'contribuicao pontos ibov ibovespa indice amplitude altas baixas smll ifnc idiv termometro', { rota: 'mercado:cq', rolar: '#ib1301' }),
  T('acoes-ls', 'acoes', 'durante', 'Long & Short', 'Pares, razão, z-score e regras da operação', 'long short pares par razao', { rota: 'mercado:ls' }),
  T('acoes-swing', 'acoes', 'durante', 'Swing Trade (mesa)', 'Sinais do Técnico, setups armados e posições', 'swing trade setups sinais armar', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'tec' }),
  T('acoes-carteira-br', 'acoes', 'depois', 'Carteira BR', 'Ações da carteira com teses e acompanhamento', 'carteira acoes br teses mensal', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'mensal' }),
  T('acoes-conselho', 'acoes', 'depois', 'O Conselho', 'Graham, Livermore, Munger, Markowitz, Schwartz e Dow', 'conselho graham livermore munger dossie empresa', { rota: 'analises', clique: '[data-an-sub="pesquisa"]' }),
  T('acoes-patrimonio', 'acoes', 'depois', 'Patrimônio e carteiras', 'Visão geral, renda fixa, EUA, FIIs, ETFs', 'patrimonio carteiras renda fixa visao geral rebalanceamento', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'geral' }),
  // Opções
  T('opcoes-grade', 'opcoes', 'durante', 'Grade de opções ao vivo', 'Grade do Profit com IV Rank e vencimentos', 'opcoes grade profit iv rank volatilidade strike', { rota: 'analises', clique: '[data-an-sub="opcoes"]' }),
  T('opcoes-travas', 'opcoes', 'antes', 'Travas e carteira de opções', 'Radar de travas e as sugeridas pelos sinais do Técnico', 'travas trava alta baixa carteira opcoes radar', { rota: 'analises', clique: '[data-an-sub="teses"]', sub: 'opcoes' }),
  T('opcoes-fluxo-ewz', 'opcoes', 'durante', 'Fluxo de opções do EWZ', 'Calls × puts e prêmio negociado no EWZ', 'fluxo opcoes ewz calls puts', { rota: 'mercado:fl' }),
  T('opcoes-operacoes', 'opcoes', 'depois', 'Minhas operações de opções', 'Posições abertas, vencimentos e resultado', 'operacoes opcoes posicoes vencimento resultado', { rota: 'opc' }),
  // Futuros e day trade
  T('fut-termometro', 'futuros', 'antes', 'Termômetro de abertura WIN e WDO', 'Abertura teórica pelos mercados de fora', 'termometro abertura win wdo indice dolar teorica', { rota: 'home' }),
  T('fut-justo', 'futuros', 'antes', 'Preço justo do WIN', 'Cash and carry: Ibovespa à vista × DI até o vencimento, contra o preço do contrato', 'preco justo win ind cash carry carrego vencimento di ibovespa a vista agio desagio', { rota: 'mercado:cq', ficha: 'WIN' }),
  T('fut-preparo', 'futuros', 'antes', 'Preparo do pregão e checklist', 'Plano do dia, limites e "Posso operar agora?"', 'preparo checklist plano limites posso operar rotina', { rota: 'dia' }),
  T('fut-terminal', 'futuros', 'durante', 'Terminal', 'Gráfico avançado, comandos e contexto do ativo', 'terminal grafico comandos win wdo', { rota: 'term' }),
  T('fut-daytrade', 'futuros', 'durante', 'Day trade B3', 'Registrar e acompanhar as operações do dia', 'day trade operacoes registrar win wdo', { rota: 'ops' }),
  T('fut-posicao', 'futuros', 'durante', 'Tamanho de posição pelo risco', 'Contratos pelo risco em R$, parcial e risco zero', 'calculadora posicao risco contratos parcial', { rota: 'ops' }) /* v1478: a calculadora fica em Trades (antes abria Desempenho) */,
  T('fut-importar', 'futuros', 'depois', 'Importar do Profit', 'Subir o relatório de operações', 'importar profit csv relatorio', { rota: 'import' }),
  T('fut-desempenho', 'futuros', 'depois', 'Desempenho e revisão', 'Estatísticas, curva de capital e revisão', 'desempenho estatisticas revisao curva capital', { rota: 'stats' }),
  // Notícias, agenda e macro
  T('macro-noticias', 'macro', 'qualquer', 'Notícias, Jornal e Revista', 'Mesa de notícias, Bom Dia, Jornal do Pregão, Fechamento e Revista de fim de semana', 'noticias jornal revista bom dia fechamento cvm fato relevante', { rota: 'mercado:nt' }),
  T('macro-agenda', 'macro', 'antes', 'Agenda econômica', 'Indicadores, balanços e vencimentos da B3', 'agenda calendario economico balancos vencimentos copom payroll', { rota: 'mercado:ag' }),
  T('macro-juros', 'macro', 'antes', 'Juros e DI', 'Selic, curva de juros e DI futuro', 'juros di selic curva copom', { rota: 'juros' }),
  T('macro-graficos', 'macro', 'qualquer', 'Gráficos TradingView', 'Atalhos para abrir gráficos no TradingView', 'graficos tradingview grafico macro', { rota: 'graf' }),
  T('macro-pulso', 'macro', 'durante', 'Pulso do mercado', 'Leitura do pregão em tempo real', 'pulso sessao leitura', { rota: 'mercado:lab' }),
  // Cripto
  T('cripto-mesa', 'cripto', 'qualquer', 'Cripto ao vivo', 'BTC e ETH, funding, posições em aberto e liquidações', 'cripto btc eth bitcoin funding liquidacoes', { rota: 'mercado:cq', clique: '[data-cqa="cripto"]' }),
]);

const ROTAS_VALIDAS = new Set(['home', 'dia', 'ops', 'analises', 'carteiras', 'opc', 'swing', 'mercado', 'graf', 'term', 'juros', 'stats', 'import', 'imposto', 'estudos', 'conta', 'mais', 'status']);

function semAcento(v) { return String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/** Momento do dia pelo relógio de Brasília (§4: antes das 9h, 9h–17h, depois das 17h). */
function momentoAgora(agora = Date.now()) {
  let h = 12, dia = 'Mon';
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(agora)).map((x) => [x.type, x.value]));
    h = +p.hour; dia = p.weekday;
  } catch (e) {}
  if (dia === 'Sat' || dia === 'Sun') return 'antes'; // fim de semana: preparação da semana
  return h < 9 ? 'antes' : h < 17 ? 'durante' : 'depois';
}

function buscar(q, limite = 8) {
  const termos = semAcento(q).trim().split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  const pont = (t) => {
    const nome = semAcento(t.nome), resto = semAcento(t.desc + ' ' + t.chaves + ' ' + (MESAS.find((m) => m[0] === t.mesa) || [])[1]);
    let s = 0;
    for (const x of termos) { if (nome.includes(x)) s += 3; else if (resto.includes(x)) s += 1; else return 0; }
    return s;
  };
  return CATALOGO.map((t) => [t, pont(t)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, limite).map((x) => x[0]);
}

/** Ferramentas da hora (momento atual + "a qualquer hora"), uma por mesa primeiro. */
function agora(m = momentoAgora(), limite = 6) {
  const daHora = CATALOGO.filter((t) => t.momento === m);
  const ordem = [];
  for (const [mesa] of MESAS) { const t = daHora.find((x) => x.mesa === mesa); if (t) ordem.push(t); }
  for (const t of daHora) if (!ordem.includes(t)) ordem.push(t);
  return ordem.slice(0, limite);
}

const botao = (t) => '<button type="button" class="b-it" data-b949-tipo="mesa" data-b949-go="' + esc(t.id) + '"><b>' + esc(t.nome) + '</b><small>' + esc(t.desc) + '</small></button>';

/** HTML para a busca global: sem texto = Mapa do app (agora + mesas); com texto = ferramentas encontradas. */
function htmlBusca(q, opts = {}) {
  const termo = String(q ?? '').trim();
  if (termo) {
    const achou = buscar(termo, opts.limite || 6);
    return achou.length ? '<div class="b-grp">Ferramentas das mesas</div>' + achou.map(botao).join('') : '';
  }
  const m = opts.momento || momentoAgora(opts.agora);
  let h = '<div class="b-grp">Agora · ' + esc(MOMENTOS[m]) + '</div>' + agora(m).map(botao).join('');
  for (const [mesa, nome] of MESAS) {
    const itens = CATALOGO.filter((t) => t.mesa === mesa);
    h += '<details class="b-mesa"><summary class="b-grp">Mesa · ' + esc(nome) + ' <small>(' + itens.length + ')</small></summary>' +
      ['antes', 'durante', 'depois', 'qualquer'].map((mo) => {
        const l = itens.filter((t) => t.momento === mo);
        return l.length ? '<p class="b-mom">' + esc(MOMENTOS[mo]) + '</p>' + l.map(botao).join('') : '';
      }).join('') + '</details>';
  }
  return h;
}

/** Abre a ferramenta pela rota original. Executa o clique de sub-aba logo após o render síncrono. */
function abrir(id, env = root) {
  const t = CATALOGO.find((x) => x.id === id);
  if (!t) return false;
  const d = env.document, x = t.destino;
  try {
    if (x.sub) env.localStorage?.setItem('diario-teses-subtab-v1083', JSON.stringify(x.sub));
  } catch (e) {}
  try {
    if (env.DiarioRotas?.navigate) env.DiarioRotas.navigate(x.rota);
    else if (typeof env.irPara === 'function') env.irPara(String(x.rota).split(':')[0]);
  } catch (e) { return false; }
  /* v1478: a troca de tela usa startViewTransition, então a tela nova ainda não existe logo após navegar.
     O clique de sub-aba e a rolagem esperam a tela aparecer (algumas tentativas curtas, sem polling contínuo). */
  const acha = (sel) => d && (d.querySelector('#app:not(.v503-fantasma) ' + sel) || d.querySelector(sel));
  let clicou = !x.clique, rolou = !x.rolar;
  const tenta = () => {
    if (!clicou) {
      const alvo = acha(x.clique);
      if (alvo) {
        clicou = true;
        if (!alvo.classList.contains('selected') && !alvo.classList.contains('on')) alvo.click();
        else if (x.clique.includes('imgger')) alvo.click();
      }
    }
    if (!rolou) {
      const alvo = acha(x.rolar);
      if (alvo) { rolou = true; try { alvo.scrollIntoView?.({ block: 'start' }); } catch (e) {} }
    }
    return clicou && rolou;
  };
  if (!tenta() && d) {
    const st = env.setTimeout ? env.setTimeout.bind(env) : setTimeout;
    [60, 160, 320, 600, 1000, 1600].forEach((ms) => st(() => { if (!(clicou && rolou)) tenta(); }, ms));
  }
  if (x.ficha) { try { env.DiarioFicha?.abrir?.(x.ficha); } catch (e) {} } // v1302: abre a ficha do ativo por cima da tela
  return true;
}

return Object.freeze({ versao: 1300, MESAS, MOMENTOS, CATALOGO, ROTAS_VALIDAS, momentoAgora, buscar, agora, htmlBusca, abrir });
});
