const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { minify } = require('terser');
const root = path.resolve(__dirname,'..');
const config = JSON.parse(fs.readFileSync(path.join(root,'release.config.json'),'utf8'));
const PINNED_INDEX_SCRIPTS = new Set([
  'nucleo-v560.js', 'camadas-v560.js', 'analises.js', 'navegacao-simples.js',
  'terminal-inicio.js', 'terminal-comandos.js', 'projeto-2027.js', 'aulas-recuperacao.js',
  'src/intelligence/previsoes-login-v1501.js', 'src/shared/ponte-versao-v1501.js',
  'src/analysis/ciclo-pring-v1693.js', 'src/market/marcos-vivo-v1693.js',
  'src/market/bancos-centrais-v1693.js', 'src/market/ciclo-pring-ui-v1693.js',
  'src/market/proventos-v1695.js', 'src/shared/catalogo-fundamentos-v1754.js',
  'screeners-inteligencia.js', 'src/shared/ficha-extras-v1593.js',
  'terminal-launcher-v1563.js', 'src/intelligence/editorial-estudio-v1501.js',
  'src/intelligence/contexto-editorial.js', 'terminal-fonte-v533.js',
]);
async function bundleIndexDeferScripts(html, outputs, version) {
  const tagRe = /<script\s+defer\s+src="([^"?]+)\?v=[^"]+"><\/script>/g;
  const matches = [];
  let m;
  while ((m = tagRe.exec(html))) {
    matches.push({ start: m.index, end: m.index + m[0].length, file: m[1], full: m[0] });
  }
  const runs = [];
  let cur = [];
  for (const item of matches) {
    const canBundle = !PINNED_INDEX_SCRIPTS.has(item.file) && (outputs[item.file] !== undefined || fs.existsSync(path.join(root, item.file)));
    const contiguous = cur.length > 0 && /^\s*$/.test(html.slice(cur[cur.length - 1].end, item.start));
    if (canBundle) {
      if (contiguous) cur.push(item);
      else { if (cur.length >= 2) runs.push(cur); cur = [item]; }
    } else {
      if (cur.length >= 2) runs.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) runs.push(cur);

  let outHtml = html;
  let loteIdx = runs.length;
  const lotes = [];
  for (let i = runs.length - 1; i >= 0; i--) {
    const run = runs[i];
    const loteName = `boot-lote-${loteIdx--}.js`;
    lotes.unshift(loteName);
    const parts = run.map((it) => {
      const code = outputs[it.file] !== undefined
        ? outputs[it.file]
        : fs.readFileSync(path.join(root, it.file), 'utf8').replaceAll('__APP_VERSION__', String(version));
      return `${code.replace(/\n+$/, '')}\n;\n`;
    });
    const rawBody = parts.join('');
    const digest = crypto.createHash('sha256').update(rawBody).digest('hex');
    const minBody = (await minify(rawBody, { compress: false, mangle: false, format: { comments: false } })).code;
    outputs[loteName] = `/* Lote de boot (${run.length} módulos) · SHA256 ${digest} */\n` + minBody.replace(/\n+$/, '') + '\n';
    const replacement = `<script defer src="${loteName}?v=${version}"></script>`;
    outHtml = outHtml.slice(0, run[0].start) + replacement + outHtml.slice(run[run.length - 1].end);
  }
  return { html: outHtml, lotes };
}
async function generate(check = false) {
  const outputs = {};
  for(const [output,inputs] of Object.entries(config.sources||{})) {
    const source=inputs.map(input=>fs.readFileSync(path.join(root,input),'utf8')).join('');
    if(check&&fs.readFileSync(path.join(root,output),'utf8')!==source)throw new Error('Agregado desatualizado: '+output);
    if(!check)fs.writeFileSync(path.join(root,output),source);
  }
  for (const [output,input] of Object.entries(config.bundles)) {
    const source = fs.readFileSync(path.join(root,input),'utf8');
    const digest = crypto.createHash('sha256').update(source).digest('hex');
    const resolved = source.replaceAll('__APP_VERSION__',String(config.version));
    const result = output.endsWith('.js')
      ? (await minify(resolved,{ compress:false,mangle:false,format:{comments:false} })).code
      : resolved;
    outputs[output] = '/* Gerado de ' + input + ' · SHA256 ' + digest + ' */\n' + result.replace(/\n+$/,'') + '\n';
  }
  outputs['version.js'] = 'window.DIARIO_RELEASE=Object.freeze(' + JSON.stringify({version:config.version,label:'v'+config.version,base:config.base}) + ');\n';
  let bootLotes = [];
  for (const [output,input] of Object.entries(config.templates || {})) {
    let tpl = fs.readFileSync(path.join(root,input),'utf8').replaceAll('__APP_VERSION__',String(config.version));
    if (output === 'index.html') {
      const preloads = `<link rel="preload" href="nucleo-v560.js?v=${config.version}" as="script">\n<link rel="preload" href="camadas-v560.js?v=${config.version}" as="script">\n`;
      tpl = tpl.replace('</head>', preloads + '</head>');
      const bundled = await bundleIndexDeferScripts(tpl, outputs, config.version);
      tpl = bundled.html;
      bootLotes = bundled.lotes;
    }
    outputs[output] = tpl;
  }
  if (bootLotes.length && outputs['sw.js']) {
    const prefix = bootLotes.map((f) => JSON.stringify(f)).join(',') + ',';
    outputs['sw.js'] = outputs['sw.js'].replace('CORE=[', 'CORE=[' + prefix);
  }
  outputs['deploy.txt']='v'+config.version+'\n';
  for(const file of ['package.json','package-lock.json']) {
    const json=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
    json.version=config.version+'.0.0'; if(json.packages?.[''])json.packages[''].version=json.version;
    outputs[file]=JSON.stringify(json,null,2)+'\n';
  }
  for (const [output,content] of Object.entries(outputs)) {
    const filename = path.join(root,output);
    if (check) { if (!fs.existsSync(filename) || fs.readFileSync(filename,'utf8') !== content) throw new Error('Bundle desatualizado: '+output+'. Execute npm run bundle.'); }
    else fs.writeFileSync(filename,content);
  }
  return Object.keys(outputs);
}
module.exports={generate};
if(require.main===module) generate(process.argv.includes('--check')).then(files=>console.log('Bundles '+(process.argv.includes('--check')?'conferidos':'gerados')+': '+files.join(', '))).catch(e=>{console.error(e.message);process.exitCode=1});
