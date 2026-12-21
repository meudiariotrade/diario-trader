// v1658 — Fase 2 da Academia: extrai declarações do código-fonte de Estudos para testar sem navegador.
// Lê sempre src/ (fonte de verdade). Não altera nenhum arquivo.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), acorn = require('acorn');
const root = path.resolve(__dirname, '../..');
const ler = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const cache = new Map();
function ast(file) {
  if (!cache.has(file)) { const src = ler(file); cache.set(file, { src, ast: acorn.parse(src, { ecmaVersion: 'latest' }) }); }
  return cache.get(file);
}
function nomes(node) {
  if (node.type === 'FunctionDeclaration') return [node.id.name];
  if (node.type === 'VariableDeclaration') return node.declarations.map((d) => d.id && d.id.name).filter(Boolean);
  return [];
}
/** Declarações de nível superior (função ou const/let/var) que declaram algum dos nomes, na ordem do arquivo. */
function declaracoes(file, lista) {
  const { src, ast: a } = ast(file), pedidos = new Set(lista), achados = new Set(), partes = [];
  for (const node of a.body) {
    const n = nomes(node);
    if (n.some((x) => pedidos.has(x))) { partes.push(src.slice(node.start, node.end)); n.forEach((x) => achados.add(x)); }
  }
  const faltam = lista.filter((x) => !achados.has(x));
  if (faltam.length) throw new Error(file + ': declarações ausentes ' + faltam.join(', '));
  return partes.join('\n');
}
/** Blocos de nível superior ({ const e = X; X = function… }) que reatribuem o nome (camadas de embrulho). */
function embrulhos(file, nome) {
  const { src, ast: a } = ast(file), re = new RegExp('(^|[^\\w.])' + nome + '\\s*=\\s*(async\\s+)?function');
  return a.body.filter((n) => n.type === 'BlockStatement' && re.test(src.slice(n.start, n.end))).map((n) => src.slice(n.start, n.end));
}
/** Primeira declaração (em qualquer profundidade) com esse nome. */
function profunda(file, nome) {
  const { src, ast: a } = ast(file); let achou = null;
  (function walk(n) {
    if (achou || !n || typeof n !== 'object') return;
    if ((n.type === 'FunctionDeclaration' && n.id && n.id.name === nome) || (n.type === 'VariableDeclaration' && n.declarations.some((d) => d.id && d.id.name === nome))) { achou = src.slice(n.start, n.end); return; }
    for (const v of Object.values(n)) Array.isArray(v) ? v.forEach(walk) : v && typeof v === 'object' && walk(v);
  })(a);
  if (!achou) throw new Error(file + ': ' + nome + ' ausente');
  return achou;
}
const diasMais = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Contexto com o núcleo do Inglês real (13 + 16) e o ingles.js real. */
function contextoIngles(opcoes = {}) {
  const hoje = { v: opcoes.hoje || '2026-12-21' }, salvos = [];
  const ctx = { console, Date, Math, JSON, Object, Array, String, Number, Set, Map, Boolean, RegExp, Error,
    S: opcoes.S || { ax: {} }, tab: 'estudos', diasMais, sum: (l) => l.reduce((a, b) => a + b, 0),
    loc: () => hoje.v + 'T10:00:00', save: () => salvos.push(1), render() {}, scrollTo() {}, toast() {}, numAuto() {},
    APP_STORAGE: { getItem: () => null, setItem() {} }, navigator: {}, document: { createElement: () => ({}), head: { appendChild() {} } } };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  // Mesma ordem do app: o núcleo (17) intercepta window.EN_DATA e acrescenta o tema "opc" ao carregar ingles.js.
  vm.runInContext(profunda('src/domains/core/17-fontes-e-balancos.js', 'fe') + '\n' + profunda('src/domains/core/17-fontes-e-balancos.js', 'Fe') +
    ';let __w;Object.defineProperty(window,"EN_DATA",{configurable:true,get(){return __w},set(H){__w=H;Fe(H)}});', ctx);
  vm.runInContext(ler('ingles.js'), ctx);
  vm.runInContext(declaracoes('src/domains/core/13-diagnostico-e-relatorios.js', ['EN', 'enS', 'enTodos', 'enTemas', 'enDevidas', 'enProg', 'enRegistra', 'enXp', 'enSeq', 'enTotal', 'enDoDia']), ctx);
  vm.runInContext(declaracoes('src/domains/core/16-rotina-e-disciplina.js', ['DUO_TAM', 'duoVidas', 'duoUnid', 'duoAtual']), ctx);
  // const/let do vm não viram propriedades do contexto: expõe os que os testes leem.
  vm.runInContext('Object.assign(globalThis,{EN,enS,enTodos,enTemas,EN_BOX,enHoje,enTotal,enNivel,DUO_TAM,duoS})', ctx);
  return { ctx, hoje, salvos };
}
module.exports = { root, ler, declaracoes, embrulhos, profunda, diasMais, contextoIngles };
