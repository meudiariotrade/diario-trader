'use strict';
// v1478: auditoria das explicações "?" e dos botões que abriam a tela errada.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const tem = (txt, re, msg) => assert.ok(re.test(txt), msg);
const nao = (txt, re, msg) => assert.ok(!re.test(txt), msg);
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const ap = ler('src/analysis/analises-plus.js');
// A explicação do "?" sai do #ap-root e vai para o body, acima da barra inferior.
tem(ap, /function qPortal\(\)/, '/function qPortal\\(\\)/');
tem(ap, /d\.body\.appendChild\(p\)/, '/d\\.body\\.appendChild\\(p\\)/');
nao(ap, /st\.q\?cartaoQ\(st\.q\):''/, 'não deveria ter ' + "/st\\.q\\?cartaoQ\\(st\\.q\\):''/");
tem(ap, /\.ap-qcard\{[^}]*overflow-y:auto/, '/\\.ap-qcard\\{[^}]*overflow-y:auto/');
tem(ap, /100dvh/, '/100dvh/');

const estilos = ler('src/domains/core/01-runtime-estilos.js');
tem(estilos, /\.hlpbox[\s\S]{0,600}overflow-y: auto/, '/\\.hlpbox[\\s\\S]{0,600}overflow-y: auto/');

const ajuda = ler('src/domains/core/13-diagnostico-e-relatorios.js');
tem(ajuda, /DiarioOrganizacao\?\.modo === "hist"\) return "hist"/, '/DiarioOrganizacao\\?\\.modo === "hist"\\) return "hist"/');
tem(ajuda, /hist: \[\s*"Histórico de trades"/, '/hist: \\{/');

const ui = ler('src/domains/layers/03-apresentacao.js');
nao(ui, /dayD\s*=/, 'não deveria ter ' + '/\\bdayD\\b/');
tem(ui, /data-v423-go="mercado:al">Configurar alertas/, '/data-v423-go="mercado:al">Configurar alertas/');
nao(ui, /Alerta disparou[\s\S]{0,120}mkt: "cq"/, 'não deveria ter ' + '/Alerta disparou[\\s\\S]{0,120}mkt: "cq"/');
nao(ui, /"Macro & Gráficos", "Indicadores macroeconômicos/, 'não deveria ter ' + '/"Macro & Gráficos", "Indicadores macroeconômicos/');

const org = ler('src/navigation/organizacao-v573.js');
tem(org, /padding-bottom:calc\(96px \+ env\(safe-area-inset-bottom,0px\)\)!important/, '/padding-bottom:calc\\(96px \\+ env\\(safe-area-inset-bottom,0px\\)\\)!important/');

// Mesas: a calculadora de posição abre Trades, e o clique de sub-aba espera a tela nova.
const M = require('../src/shared/mesas-v1300.js');
const lista = M.catalogo || M.CATALOGO || M.lista;
const fonte = ler('src/shared/mesas-v1300.js');
tem(fonte, /'fut-posicao'[^\n]*\{ rota: 'ops' \}/, "/'fut-posicao'[^\\n]*\\{ rota: 'ops' \\}/");
tem(fonte, /\[60, 160, 320, 600, 1000, 1600\]/, '/\\[60, 160, 320, 600, 1000, 1600\\]/');
void lista;
console.log('v1478 ajuda e botões ok');

// v1482: os 3 pontos que o Luciano pediu.
const term = ler('src/domains/layers/02-carteira-e-terminal.js');
tem(term, /if \(i && \/\^\(painel\|contratos\)\$\/\.test/, 'Capital/Contratos devem ficar com ajustes-v564');
tem(ui, /data-dt414-go="contratos" style="cursor:pointer">⚖️ Contratos/, 'Contratos da Rotina abre o cartão de capital');
tem(ui, /data-dt393-route="historico">'\+p\("book",20\)\+' Ver diário de trades/, 'Ver diário de trades abre o Histórico');
tem(ui, /\["r", "historico", "Diário", "book"\]/, 'Diário do menu abre o Histórico');
tem(ui, /typeof travaEstado === "function" \? travaEstado\(\)/, 'selo de trava usa travaEstado');
const nav = ler('src/navigation/organizacao.js');
tem(nav, /sub==='historico'\)\{fechaGaveta\(\);/, 'Histórico fecha a gaveta');
console.log('v1482 três pontos ok');
