'use strict';
// v1483: tela aberta pelo menu começa no topo (Configurações abria no meio, em "Modo do aplicativo").
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
function tem(txt, re, msg) { if (!re.test(txt)) { console.error('falhou: ' + msg); process.exit(1); } }
function nao(txt, re, msg) { if (re.test(txt)) { console.error('falhou: ' + msg); process.exit(1); } }
const org = ler('src/navigation/organizacao.js');
nao(org, /render\(\);scrollTo\(0,C\.get\('scroll:'\+route,0\)\)\}/, 'navigate não pode voltar à rolagem guardada da tela');
tem(org, /render\(\);scrollTo\(0,0\)/, 'navigate abre a tela no topo');
tem(org, /const abriu=!lastRoute;lastRoute=route;fechaGaveta\(\);scrollTo\(0,abriu\?C\.get\('scroll:'\+route,0\):0\)/, 'troca de tela começa no topo; rolagem guardada só ao abrir o app');
const nav = ler('src/domains/layers/01-navegacao-e-fluxos.js');
tem(nav, /rota: s\.DiarioRotas\?\.current\?\.\(\)/, 'trava de rolagem guarda a tela');
tem(nav, /trocou \? s\.scrollTo\(0, 0\) : s\.scrollTo\(M\.x, M\.y\)/, 'ao fechar o menu numa tela nova, vai ao topo');
console.log('v1483 rolagem no topo ok');
const apr = ler('src/domains/layers/03-apresentacao.js');
nao(apr, /const tv = f\(\(\) => typeof travaEstado/, 'selo de trava não pode calcular a trava dentro do desenho');
tem(apr, /data-v1483-trava/, 'selo de trava marcado para atualizar depois do desenho');
tem(apr, /\[data-v1483-trava\]"\);\s*const st = el && typeof travaEstado === "function" \? travaEstado\(\) : null;/, 'selo de trava lê o estado real depois do desenho');
console.log('v1483 selo de trava fora do desenho ok');
