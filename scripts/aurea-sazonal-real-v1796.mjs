/* v1796: homologação com dado real. Roda a mesma sazonalidade do Worker (Yahoo e Banco Central) e a conta da Áurea
   para a pergunta "Quais são as médias dos últimos 5 pregões do ano no Ibov", e confere que a Áurea e a tela dão o mesmo número. */
import { createRequire } from 'node:module';
import { sazonalidade } from '../cloudflare/diario-noticias/macro-gerado.mjs';
const require = createRequire(import.meta.url);
require('../src/shared/sessoes-mercado.js');
const A = require('../src/shared/aurea-dados-app-v1796.js');
/* O Yahoo às vezes devolve 429 para o GitHub: tenta de novo, alternando query1 e query2, com espera. */
const nativo = globalThis.fetch;
globalThis.fetch = async (u, init) => {
  const url = String(u);
  if (!/finance\.yahoo\.com/.test(url)) return nativo(u, init);
  let r;
  for (let i = 0; i < 6; i++) {
    const alvo = i % 2 ? url.replace('query1.', 'query2.') : url;
    r = await nativo(alvo, { ...init, signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (r && r.status !== 429 && r.status < 500) return r;
    await new Promise((ok) => setTimeout(ok, 4000 * (i + 1)));
  }
  return r || nativo(u, init);
};
let d;
try { d = await sazonalidade(); } catch (e) { console.log('Fonte indisponível agora (não bloqueia):', e.message); process.exit(0); }
const perguntas = ['Quais são as médias dos últimos 5 pregões do ano no Ibov', 'E os 5 primeiros pregões de janeiro?', 'Rally do Papai Noel no Ibovespa', 'Como o dólar costuma fechar nos 3 últimos pregões do ano?'];
for (const q of perguntas) {
  const r = A.sazBr(d, A.interpretar(q));
  console.log('\nPergunta: ' + q + '\nResposta direta: ' + (r.direta || '(sem)') + '\n' + r.texto.split('\n').slice(2).join('\n'));
}
const c = A.calcVirada(d.fim_ano, 'ibov', 'ult', 5), tela = d.fim_ano.janelas.find((j) => j.k === 'ult5').ativos.find((a) => a.k === 'ibov');
console.log(`\nTela (5 últimos pregões): média ${tela.media}% em ${tela.qtd} anos · Áurea: ${c.st.media.toFixed(2)}% em ${c.st.qtd} anos`);
if (tela.qtd !== c.st.qtd || Math.abs(tela.media - c.st.media) > 0.011) { console.error('Áurea e tela divergem'); process.exit(1); }
