#!/usr/bin/env node
/* v1742 — Guarda a voz das videoaulas para sempre, no ramo aulas-voz: <aula>/<marca>.mp3 e indice.json.
 * Cada parte é gerada uma única vez (voz do Gemini, cota grátis do dia). Acabou a cota, para e continua na próxima rodada.
 * v1743: aula que a cota não terminou sai inteira na voz reserva (Antônio, a mesma da ponte do PC), em r-<marca>.mp3; quando a do Gemini fica completa, a reserva é apagada.
 * O app só mostra uma aula nova quando todas as partes dela estão aqui. Uso: node scripts/vozes-aulas.mjs <pasta do ramo aulas-voz> */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const V = createRequire(import.meta.url)('../src/studies/videoaula-v1718.js');
const RAIZ = path.resolve(import.meta.dirname, '..'), AULAS = path.join(RAIZ, 'src/studies/videoaulas'), URL_VOZ = 'https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/voz-aula', RESERVA = 'pt-BR-AntonioNeural';

/** Índice a partir do que existe na pasta: v[marca] = [segundos, pausas]; ok = todas as partes prontas. */
export function indiceDe(aulas, medidas, reservas = {}) {
  const o = {}; for (const [id, a] of Object.entries(aulas)) { const ms = a.blocos.map((b) => V.marca(V.texto(b))), v = {}; for (const m of ms) if (medidas[id]?.[m]) v[m] = medidas[id][m]; const toda = ms.every((m) => v[m]), r = {}; if (!toda && ms.every((m) => reservas[id]?.[m])) for (const m of ms) r[m] = reservas[id][m]; o[id] = { ok: toda || !!Object.keys(r).length, partes: ms.length, prontas: Object.keys(v).length, v, ...(Object.keys(r).length ? { r } : {}) }; } return o;
}
export function lerPcm(wav) {
  let taxa = 24000, off = 12; while (off + 8 <= wav.length) { const id = wav.toString('latin1', off, off + 4), t = wav.readUInt32LE(off + 4); if (id === 'fmt ') taxa = wav.readUInt32LE(off + 12); if (id === 'data') { const fim = Math.min(wav.length, off + 8 + (t || wav.length)), n = (fim - off - 8) >> 1, p = new Int16Array(n); for (let i = 0; i < n; i++) p[i] = wav.readInt16LE(off + 8 + i * 2); return { pcm: p, taxa }; } off += 8 + t + (t & 1); } throw Error('áudio sem som');
}
/** Voz curta demais ou longa demais para o texto é falha do gerador, não aula. */
export const coerente = (letras, seg) => { const r = letras / seg; return r > 9 && r < 22; };

async function main() {
  const pasta = path.resolve(process.argv[2] || 'aulas-voz'), arq = path.join(pasta, 'indice.json'), minutos = Number(process.env.MINUTOS || 40), fim = Date.now() + minutos * 6e4;
  const aulas = Object.fromEntries(fs.readdirSync(AULAS).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(AULAS, f), 'utf8'))]));
  const antes = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')).aulas : {}, medidas = Object.fromEntries(Object.entries(antes).map(([id, a]) => [id, { ...a.v }])), reservas = Object.fromEntries(Object.entries(antes).map(([id, a]) => [id, { ...a.r }])); let novas = 0, parou = '';
  const pega = async (id, b, so) => { const r = await fetch(`${URL_VOZ}?id=${id}&b=${b}${so ? '&so=guardada' : ''}`, { signal: AbortSignal.timeout(150000) }); return r.ok ? { wav: Buffer.from(await r.arrayBuffer()) } : { erro: r.status + ' ' + (await r.text()).slice(0, 160) }; };
  const salva = (id, m, letras, wav, onde = medidas, pre = '') => {
    const { pcm, taxa } = lerPcm(wav), seg = pcm.length / taxa; if (!coerente(letras, seg)) throw Error(`voz de ${seg.toFixed(0)} s para ${letras} letras`);
    const dir = path.join(pasta, id), tmp = path.join(pasta, 'x.wav'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(tmp, wav); execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', tmp, '-ac', '1', '-b:a', '64k', path.join(dir, pre + m + '.mp3')]); fs.unlinkSync(tmp);
    (onde[id] ||= {})[m] = [Math.round(seg * 100) / 100, V.pausas(pcm, taxa).map((p) => p.map((x) => Math.round(x * 100) / 100))]; novas++;
  };
  const faltam = Object.entries(aulas).flatMap(([id, a]) => a.blocos.map((b, i) => ({ id, i, t: V.texto(b) })).filter((x) => !(medidas[id]?.[V.marca(x.t)] && fs.existsSync(path.join(pasta, id, V.marca(x.t) + '.mp3')))));
  console.log('Faltam', faltam.length, 'partes'); const resto = [];
  for (const x of faltam) { try { const r = await pega(x.id, x.i, true); if (r.wav) { salva(x.id, V.marca(x.t), x.t.length, r.wav); console.log('guardada', x.id, x.i + 1); } else resto.push(x); } catch (e) { console.log(x.id, x.i + 1, e.message); resto.push(x); } }
  let ruins = 0; for (const x of resto) {
    if (parou || Date.now() > fim) break; try { const r = await pega(x.id, x.i, false); if (r.wav) { salva(x.id, V.marca(x.t), x.t.length, r.wav); ruins = 0; console.log('nova', x.id, x.i + 1); } else { console.log(x.id, x.i + 1, r.erro); if (/^404/.test(r.erro)) continue; if (/ 429|responde.* 429/.test(r.erro) || ++ruins >= 3) parou = r.erro; } } catch (e) { console.log(x.id, x.i + 1, e.message); if (++ruins >= 3) parou = e.message; }
    await new Promise((ok) => setTimeout(ok, Number(process.env.PAUSA || 8000)));
  }
  // Reserva: a aula que ficou incompleta sai inteira numa voz só. Falhou uma parte, a aula espera a próxima rodada.
  for (const [id, a] of Object.entries(aulas)) {
    const ps = a.blocos.map((b) => V.texto(b)).map((t) => ({ t, m: V.marca(t) })); if (ps.every((p) => medidas[id]?.[p.m])) continue;
    try { for (const p of ps) { if (reservas[id]?.[p.m] && fs.existsSync(path.join(pasta, id, 'r-' + p.m + '.mp3'))) continue; const txt = path.join(pasta, 'x.txt'), mp3 = path.join(pasta, 'x.mp3'), wav = path.join(pasta, 'y.wav'); try { fs.writeFileSync(txt, p.t); execFileSync('edge-tts', ['--voice', RESERVA, '-f', txt, '--write-media', mp3], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 180000 }); execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', mp3, '-ac', '1', '-ar', '24000', wav]); salva(id, p.m, p.t.length, fs.readFileSync(wav), reservas, 'r-'); } finally { for (const f of [txt, mp3, wav]) fs.rmSync(f, { force: true }); } } console.log('reserva', id, 'completa'); } catch (e) { console.log('reserva', id, String(e.stderr || e.message).slice(-200)); }
  }
  const ind = indiceDe(aulas, medidas, reservas); for (const id of fs.readdirSync(pasta)) { const dir = path.join(pasta, id); if (id.startsWith('.') || !fs.statSync(dir).isDirectory()) continue; for (const f of fs.readdirSync(dir)) if (f.endsWith('.mp3') && !(f.startsWith('r-') ? ind[id]?.r?.[f.slice(2, -4)] : ind[id]?.v?.[f.slice(0, -4)])) fs.unlinkSync(path.join(dir, f)); }
  const s = JSON.stringify({ versao: 1742, voz: 'Gemini, Charon', aulas: ind }); if (!fs.existsSync(arq) || fs.readFileSync(arq, 'utf8') !== s) fs.writeFileSync(arq, s);
  for (const [id, a] of Object.entries(ind)) console.log(id, a.prontas + '/' + a.partes, a.r ? 'na voz reserva' : a.ok ? 'completa' : ''); console.log('Novas:', novas, parou ? '· parou: ' + parou : '');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
