import fs from 'node:fs'; import zlib from 'node:zlib'; import { baixarVarios } from './yahoo-mensal.mjs';
const h = JSON.parse(fs.readFileSync('dados-publicos/cvm-historico.json')), { dados, sem } = await baixarVarios([...Object.keys(h.tickers).filter((t) => !/11$/.test(t)), 'BOVA11']);
console.log(Object.keys(dados).length, 'sem', sem.length); fs.writeFileSync('precos.json.gz', zlib.gzipSync(JSON.stringify({ dados, sem })));
