'use strict';
/* v1808 — dados de exemplo das aulas de geopolítica, usados pelos testes da v1806 e da v1808. */
const H = 36e5, T0 = Date.parse('2026-12-30T14:14:00Z');
const frase = (k, n = 60) => Array.from({ length: n }, (_, i) => ['O', 'governo', 'de', 'Cuba', 'informou', 'que', 'a', 'refinaria', 'segue', 'parada', 'desde', 'o', 'ataque', 'segundo', 'o', 'comunicado'][(i + k) % 16]).join(' ') + '.';
function resultado(extra = {}) {
  return {
    titulo: 'O ataque em Havana e a disputa entre Estados Unidos e China no Caribe', subtitulo: 'Do embargo de 1962 ao petróleo venezuelano, o que levou ao ataque e por onde ele chega aos mercados.',
    pre: 'Ajuda saber o que é uma sanção econômica.', objetivos: ['Contar o que aconteceu e o que cada lado diz', 'Ligar o fato à história de Cuba desde 1959', 'Saber por onde o fato chega ao petróleo e ao dólar'],
    aconteceu: [frase(1, 120), frase(2, 120), frase(3, 100)],
    historico: [{ periodo: '1959', texto: frase(4, 120) }, { periodo: '1962', texto: frase(5, 120) }, { periodo: '1991', texto: frase(6, 120) }, { periodo: '2000 a 2025', texto: frase(7, 120) }, { periodo: 'Janeiro de 2026', texto: frase(8, 100) }],
    atores: [{ nome: 'Estados Unidos', quer: 'Diz querer tirar um posto de escuta de perto da Flórida', em_jogo: 'Segurança e influência no Caribe' }, { nome: 'Cuba', quer: 'Diz que o posto não existe', em_jogo: 'Energia e comida' }, { nome: 'China', quer: 'Nega ter posto militar na ilha', em_jogo: 'Contratos de níquel' }],
    argumentos: [{ lado: 'Governo dos EUA', diz: 'Afirma que havia um drone e um posto de escuta chinês na ilha.' }, { lado: 'Governos de Cuba e da China', diz: 'Negam os dois e chamam o ataque de violação da soberania.' }],
    ganha_perde: [{ quem: 'Estados Unidos', efeito: 'ganha', porque: frase(9, 30) }, { quem: 'Cuba', efeito: 'perde', porque: frase(10, 30) }, { quem: 'China', efeito: 'incerto', porque: frase(11, 30) }],
    outras_leituras: [frase(12, 50)],
    mercados: [{ mercado: 'Petróleo', canal: frase(13, 40), pode: frase(14, 30) }, { mercado: 'Dólar', canal: frase(15, 40), pode: frase(0, 30) }, { mercado: 'Bolsa do Brasil', canal: frase(1, 40), pode: frase(2, 30) }],
    fatos: [frase(3, 30), frase(4, 30)], interpretacoes: [{ quem: 'Analistas citados pela Reuters', diz: frase(5, 40) }], duvidas: [frase(6, 30)],
    cenarios: [{ nome: 'O caso para aqui', se: frase(7, 40), sinais: ['Navios voltando a Havana'] }, { nome: 'Novos ataques', se: frase(8, 40), sinais: ['Avisos da FAA'] }],
    revisao: [{ q: 'Quando começou o embargo?', a: 'Em 1962.' }, { q: 'O que os EUA alegam?', a: 'Um posto de escuta chinês.' }, { q: 'O que Cuba e China dizem?', a: 'Negam.' }, { q: 'Por onde chega ao petróleo?', a: 'Pelo risco no Caribe.' }, { q: 'O que acompanhar?', a: 'Navios e avisos de voo.' }],
    resumo: ['Os EUA atacaram Havana.', 'Cuba e China negam o posto.', 'O petróleo sente pelo risco no Caribe.'],
    fontes: [{ nome: 'Reuters', sobre: 'o ataque' }, { nome: 'Departamento de Estado dos EUA', sobre: 'o embargo' }],
    ...extra,
  };
}
const fonte = (nome, h, url = 'https://jornal.example/' + nome) => ({ nome, url, publicadoEm: new Date(T0 - h * H).toISOString() });
const evento = (x = {}) => ({ id: 'ev-cuba', titulo: 'EUA atacam Havana e dizem ter destruído posto de escuta chinês', tema: 'politica_economica', prioridade: 'normal', primeiraPublicacao: new Date(T0 - 6 * H).toISOString(), ultimaAtualizacao: new Date(T0 - 1 * H).toISOString(), fontes: [fonte('Reuters', 6), fonte('g1 Economia', 5), fonte('CNN Brasil Economia', 4), fonte('Bloomberg', 2), fonte('Reuters', 1, 'https://jornal.example/r2')], ...x });
const MERC = { atualizadoEm: new Date(T0 - 600e3).toISOString(), fonte: 'TradingView (atrasado)', mercados: { grupos: [{ g: 'Commodities', itens: [{ s: 'ICEEUR:BRN1!', n: 'Petróleo Brent', px: 78.4, d1: 2.31 }, { s: 'TVC:GOLD', n: 'Ouro', px: 2711.2, d1: 0.4 }] }, { g: 'Moedas', itens: [{ s: 'FX_IDC:USDBRL', n: 'USD/BRL', px: 6.12, d1: -0.2 }] }, { g: 'Juros dos EUA', itens: [{ s: 'TVC:US10Y', n: 'Treasury 10 anos', px: 4.4, d1: 1.2 }] }] } };

function d1() {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(':memory:');
  const prep = (sql) => { let a = {}; const e = { bind: (...v) => { a = Object.fromEntries(v.map((x, i) => ['?' + (i + 1), x])); return e; }, all: async () => ({ results: db.prepare(sql).all(a) }), first: async () => db.prepare(sql).get(a) ?? null, run: async () => { db.prepare(sql).run(a); return {}; } }; return e; };
  return { prepare: prep, batch: async (l) => { for (const x of l) await x.run(); return []; }, _db: db };
}

module.exports = { H, T0, frase, resultado, fonte, evento, MERC, d1 };
