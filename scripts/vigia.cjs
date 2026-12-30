'use strict';
/* v1736 — Vigia: fica lendo os aviões militares (a cada 8 min) e os canais de TV (a cada 40 min) por MINUTOS, sem depender de um disparo por leitura.
 * Aviões vão para o ramo dados-avioes, sempre um commit só; a TV vai para dados-publicos/tv-canais.json do ramo. Uma falha não para a ronda. */
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const R = path.join(__dirname, '..'), AVI = 8 * 6e4, TV = 40 * 6e4, QUEM = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];
/** O que está na hora: {avioes, tv}. A TV só entra se a lista gravada já tem 40 min. */
const devido = (agora, ult) => ({ avioes: agora - ult.avioes >= AVI - 5000, cuba: agora - (ult.cuba || 0) >= AVI - 5000, tv: agora - ult.tv >= TV });
function roda(cmd, args, cwd = R) { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 6e5 }); if (r.status !== 0) throw new Error(`${cmd} ${args.find((x) => /^[a-z]+$/.test(x)) || ''} falhou: ${String(r.stderr || r.error?.message || '').replace(/x-access-token:[^@]+@/g, '').slice(-300)}`); return r.stdout; }
function avioes() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'avi-')); try { roda('node', [path.join(__dirname, 'avioes-reserva.cjs'), path.join(d, 'avioes-mil.json')]); roda('git', ['init', '-q', '-b', 'dados-avioes'], d); roda('git', ['add', 'avioes-mil.json'], d); roda('git', [...QUEM, 'commit', '-qm', 'dados: aviões militares, última leitura'], d); roda('git', ['push', '-q', '--force', `https://x-access-token:${process.env.TOKEN}@github.com/${process.env.GITHUB_REPOSITORY}.git`, 'dados-avioes'], d); } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
/** v1762: Cuba (notícias, internet, calor e GPS) no ramo dados-cuba, também um commit só. */
function cuba() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cuba-')); try { roda('node', [path.join(__dirname, 'cuba-dados.cjs'), path.join(d, 'cuba.json')]); roda('git', ['init', '-q', '-b', 'dados-cuba'], d); roda('git', ['add', 'cuba.json'], d); roda('git', [...QUEM, 'commit', '-qm', 'dados: Cuba, última leitura'], d); roda('git', ['push', '-q', '--force', `https://x-access-token:${process.env.TOKEN}@github.com/${process.env.GITHUB_REPOSITORY}.git`, 'dados-cuba'], d); } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
/** v1820: evita commitar tv-canais.json no main quando apenas gerado_em mudou (corta churn de ~150 commits/semana). */
function tvMudou(antesTxt, depoisTxt) {
  try {
    const strip = (s) => { const j = JSON.parse(s); delete j.gerado_em; delete j.atualizado_em; return JSON.stringify(j); };
    return strip(antesTxt) !== strip(depoisTxt);
  } catch { return antesTxt !== depoisTxt; }
}
function tv() {
  const f = 'dados-publicos/tv-canais.json', fp = path.join(R, f), ramo = process.env.RAMO || 'main'; roda('git', ['pull', '-q', '--rebase', 'origin', ramo]);
  const antes = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
  roda('node', [path.join(__dirname, 'tv-canais.cjs')]); if (!roda('git', ['status', '--porcelain', '--', f]).trim()) return;
  const depois = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
  if (antes && !tvMudou(antes, depois)) { roda('git', ['checkout', '--', f]); return; }
  roda('git', ['add', f]); roda('git', [...QUEM, 'commit', '-qm', 'dados: TV ao vivo (v1736)']); for (let i = 0; ; i++) try { roda('git', [...QUEM, 'pull', '-q', '--rebase', 'origin', ramo]); roda('git', ['push', '-q', 'origin', `HEAD:${ramo}`]); return; } catch (e) { if (i > 2) throw e; }
}
async function main() {
  const fim = Date.now() + (Number(process.env.MINUTOS) || 110) * 6e4, ult = { avioes: 0, cuba: 0, tv: 0 }; try { ult.tv = Date.parse(JSON.parse(fs.readFileSync(path.join(R, 'dados-publicos/tv-canais.json'), 'utf8')).gerado_em) || 0; } catch { /* primeira vez */ }
  let ok = 0, erros = 0; while (Date.now() < fim) { const d = devido(Date.now(), ult); for (const [k, f] of [['avioes', avioes], ['cuba', cuba], ['tv', tv]]) if (d[k]) { ult[k] = Date.now(); try { f(); ok++; console.log(new Date().toISOString(), k, 'ok'); } catch (e) { erros++; console.log(new Date().toISOString(), k, e.message); if (k === 'tv') try { roda('git', ['checkout', '--', '.']); } catch { /* segue */ } } } await new Promise((r) => setTimeout(r, Math.min(20000, Math.max(0, fim - Date.now())))); }
  console.log('fim', ok, 'leituras', erros, 'falhas'); if (!ok) process.exit(1);
}
module.exports = { devido, tvMudou, AVI, TV };
if (require.main === module) main();
