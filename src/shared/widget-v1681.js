/* v1681 — Widget de cotações e notícias.
 * PC: janelinha que fica por cima de tudo (Picture-in-Picture de documento do Chrome/Edge; sem isso, janela comum).
 *     Usa os mesmos preços do app (DiarioMarketData e Profit) e segue ao vivo com o app minimizado.
 * iPhone: o iOS só aceita widget de app nativo; entregamos um script pronto para o Scriptable (app gratuito), que o
 *     sistema atualiza sozinho a cada 5 a 15 min.
 * Economia (CLAUDE.md §8.2): com o app aberto na frente, não faz nenhum pedido próprio. Fechou a janela, para tudo. */
(function (w) {
  'use strict';
  const d = w.document; if (!d || w.DiarioWidget) return;
  const LISTA = [['^BVSP', 'IBOV', 0], ['WIN', 'Mini índice', 0], ['WDO', 'Mini dólar', 1], ['BRL=X', 'Dólar', 4], ['^GSPC', 'S&P 500', 2], ['^IXIC', 'Nasdaq', 2], ['^VIX', 'VIX', 2], ['BTC-USD', 'Bitcoin', 0], ['GC=F', 'Ouro', 2], ['BZ=F', 'Brent', 2]];
  const ABAS = ['idx', 'fx', 'fut', 'cri', 'cmd'];
  const ROTA = 'https://diario-trader.lucianosilva43567.workers.dev/v1/';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (v, c) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  let jan = null, timer = 0, tListas = 0, tNoticias = 0, noticias = [], ultimo = {};

  function linha([k, nome, casas], agora = Date.now()) {
    let q = null; try { q = w.DiarioMarketData?.get?.(k) || null; } catch {}
    if (!q || !(q.px > 0)) return { k, nome, px: null, txt: '—', d1: null, idade: null };
    const at = Date.parse(q.horarioPreco || q.dadoEm || '') || null;
    return { k, nome, px: q.px, txt: n(q.px, casas), d1: Number.isFinite(q.d1) ? q.d1 : null, idade: at ? Math.max(0, agora - at) : null, fonte: q.fonte || '' };
  }
  /** Rótulo de frescor: ao vivo até 60 s; depois o horário do preço. */
  function frescor(l, agora = Date.now()) {
    if (l.idade == null) return '';
    if (l.idade < 60000) return 'ao vivo';
    return new Date(agora - l.idade).toLocaleString('pt-BR', l.idade > 72e6 ? { day: '2-digit', month: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
  }
  const CSS = `:root{color-scheme:dark;--b:#1d1e22;--c:#26272c;--l:#34353b;--t:#f3f3f1;--m:#9a9ca2}
:root.claro{color-scheme:light;--b:#efeeea;--c:#f8f7f4;--l:#e2e0da;--t:#141518;--m:#66676d}
*{box-sizing:border-box}body{margin:0;background:var(--b);color:var(--t);font:500 12px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column;height:100vh;overflow:hidden}
header{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;color:var(--m);font-size:11px}header b{color:var(--t);font-size:12px}
main{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px;padding:0 8px 8px;align-content:start}
.q{background:var(--c);border:1px solid var(--l);border-radius:10px;padding:7px 10px;min-width:0}
.q div{display:flex;justify-content:space-between;gap:6px;align-items:baseline}.q span{color:var(--m);font-size:11px;white-space:nowrap}
.q strong{font:700 15px/1.3 ui-monospace,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}.q em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums}
.up{color:#22b07d}.dn{color:#e5534b}.claro .up{color:#0b7a53}.claro .dn{color:#b8322b}
.sobe strong{color:#22b07d}.cai strong{color:#e5534b}
footer{border-top:1px solid var(--l);height:34px;display:flex;align-items:center;overflow:hidden;white-space:nowrap}
footer div{display:inline-flex;gap:28px;padding-left:12px;animation:anda var(--dur,60s) linear infinite}footer:hover div,footer:focus-within div{animation-play-state:paused}
footer a{color:var(--t);text-decoration:none}footer a i{font-style:normal;color:var(--m);margin-right:6px}footer a:hover{text-decoration:underline}
@keyframes anda{to{transform:translateX(-50%)}}@media (prefers-reduced-motion:reduce){footer{overflow-x:auto}footer div{animation:none}}`;

  function pinta() {
    if (!jan || jan.closed) return fecha();
    const doc = jan.document, main = doc.querySelector('main'); if (!main) return;
    const agora = Date.now();
    for (const it of LISTA) {
      const l = linha(it, agora); let el = main.querySelector('[data-k="' + it[0] + '"]');
      if (!el) { el = doc.createElement('div'); el.className = 'q'; el.dataset.k = it[0]; el.innerHTML = '<div><span></span><span></span></div><div><strong></strong><em></em></div>'; main.append(el); }
      const [a, b, p, v] = el.querySelectorAll('span,strong,em');
      const poe = (x, t) => { if (x.textContent !== t) x.textContent = t; };
      poe(a, l.nome); poe(b, frescor(l, agora)); poe(p, l.txt);
      poe(v, l.d1 == null ? '' : (l.d1 >= 0 ? '+' : '−') + n(Math.abs(l.d1), 2) + '%'); v.className = l.d1 == null ? '' : l.d1 >= 0 ? 'up' : 'dn';
      const an = ultimo[l.k]; el.className = 'q' + (l.px && an && l.px !== an ? (l.px > an ? ' sobe' : ' cai') : ''); if (l.px) ultimo[l.k] = l.px;
    }
    const h = doc.querySelector('time'), hora = new Date(agora).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' }); if (h.textContent !== hora) h.textContent = hora;
    const s = doc.querySelector('header span'), fora = !!w.DiarioNuvem?.fora?.(); const tx = fora ? 'nuvem fora · últimos preços' : ''; if (s.textContent !== tx) s.textContent = tx;
  }
  function pintaNoticias() {
    const el = jan?.document?.querySelector('footer div'); if (!el) return;
    const um = noticias.map((x) => `<a href="${esc(x.l)}" target="_blank" rel="noopener noreferrer"><i>${esc(new Date(x.d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))}</i>${esc(x.t)}</a>`).join('');
    const txt = um ? um + um : '<span>Sem notícias agora.</span>';
    if (el.dataset.h === txt) return; el.dataset.h = txt; el.innerHTML = txt;
    el.style.setProperty('--dur', Math.max(40, noticias.reduce((a, x) => a + x.t.length, 0) / 9) + 's');
  }
  async function dados() {
    if (w.DIARIO_DEMO) return;
    const agora = Date.now(), jget = (u) => w.fetch(ROTA + u, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    /* App escondido atrás de outra janela: o ciclo normal pausa, então o widget puxa os preços dele. */
    if (d.hidden) {
      try { if (typeof cqPonte === 'function') void cqPonte(false, true); } catch {}
      if (agora - tListas >= 10000) {
        tListas = agora;
        void Promise.all(ABAS.map(async (a) => { const j = await jget('macro?modo=cotacoes&aba=' + a); try { if (Array.isArray(j?.itens) && j.itens.length && typeof CQ !== 'undefined') { const m = w.DiarioPreco?.mesclarItens; if (typeof m === 'function' && Array.isArray(CQ.d[a]?.itens)) j.itens = m(CQ.d[a].itens, j.itens); /* v1805: mais velho não volta */ CQ.d[a] = j; CQ.ts[a] = Date.now(); } } catch {} }));
      }
    }
    if (agora - tNoticias >= 120000) {
      tNoticias = agora; const j = await jget('noticias');
      const l = (j?.itens || []).filter((x) => x?.t && /^https?:\/\//.test(x.l || '')).slice(0, 14); if (l.length) noticias = l; pintaNoticias();
    }
  }
  function fecha() { if (timer) { try { jan?.clearInterval?.(timer); } catch {} clearInterval(timer); } timer = 0; jan = null; ultimo = {}; }
  async function abrir() {
    if (jan && !jan.closed) { try { jan.focus(); } catch {} return true; }
    const tam = { width: 380, height: 420 };
    try { jan = w.documentPictureInPicture ? await w.documentPictureInPicture.requestWindow(tam) : w.open('', 'diario-widget', 'popup,width=380,height=420'); } catch { jan = w.open('', 'diario-widget', 'popup,width=380,height=420'); }
    if (!jan) { try { w.toast?.('O navegador bloqueou a janelinha. Libere pop-ups para este site e tente de novo.'); } catch {} return false; }
    const doc = jan.document; doc.title = 'Diário · Cotações'; doc.documentElement.lang = 'pt-BR'; doc.documentElement.classList.toggle('claro', d.documentElement.dataset.v427Tema === 'claro');
    doc.head.innerHTML = '<style>' + CSS + '</style>'; doc.body.innerHTML = '<header><b>Diário · ao vivo</b><span role="status"></span><time></time></header><main aria-label="Cotações"></main><footer aria-label="Notícias"><div></div></footer>';
    jan.addEventListener('pagehide', fecha, { once: true });
    tListas = 0; tNoticias = 0; pinta(); pintaNoticias(); void dados();
    /* Relógio da própria janelinha: o navegador atrasa os timers de aba escondida. */
    timer = jan.setInterval(() => { void dados(); pinta(); }, 2000);
    return true;
  }
  const IPHONE = `// Diário de Trader — widget para o Scriptable (iPhone). Tamanho médio ou grande.
const R="${ROTA}";
const j=async u=>{const f=FileManager.local(),p=f.joinPath(f.cacheDirectory(),"dt-"+u.replace(/\\W/g,"")+".json");try{const q=new Request(R+u);q.timeoutInterval=12;const x=await q.loadJSON();if(q.response.statusCode!==200)throw 0;f.writeString(p,JSON.stringify(x));return x}catch(e){return f.fileExists(p)?JSON.parse(f.readString(p)):null}};
const L=[["idx",/IBOV$/,"IBOV",0],["fx",/USDBRL$/,"Dólar",3],["idx",/SPX$/,"S&P 500",0],["cri",/BTCUSD/,"Bitcoin",0],["idx",/IXIC$|NDX$/,"Nasdaq",0],["cmd",/GOLD$/,"Ouro",0]];
const m=await j("macro?modo=lote&abas=idx,fx,cri,cmd"),nt=await j("noticias");
const bg=Color.dynamic(new Color("#efeeea"),new Color("#1d1e22")),tx=Color.dynamic(new Color("#141518"),new Color("#f3f3f1")),mu=Color.dynamic(new Color("#66676d"),new Color("#9a9ca2"));
const w=new ListWidget();w.backgroundColor=bg;w.setPadding(12,14,10,14);w.url="https://meudiariotrade.github.io/diario-trader/";
const g=config.widgetFamily==="small"?1:2,cab=w.addStack(),c1=cab.addText("Diário de Trader");c1.font=Font.boldSystemFont(11);c1.textColor=tx;cab.addSpacer();const c2=cab.addText(new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}));c2.font=Font.systemFont(11);c2.textColor=mu;w.addSpacer(6);
const itens=L.map(([a,r,n,d])=>{const q=(m?.lote?.[a]?.body?.itens||[]).find(x=>r.test(x.s||""));return q&&q.px>0?{n,p:q.px.toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d}),v:q.d1}:{n,p:"—",v:null}});
for(let i=0;i<(g===1?3:6);i+=g){const s=w.addStack();s.spacing=14;for(const q of itens.slice(i,i+g)){const c=s.addStack();const a=c.addText(q.n+" ");a.font=Font.systemFont(12);a.textColor=mu;c.addSpacer();const b=c.addText(q.p);b.font=Font.semiboldMonospacedSystemFont(12);b.textColor=tx;b.lineLimit=1;if(q.v!=null){const e=c.addText(" "+(q.v>=0?"+":"−")+Math.abs(q.v).toFixed(2).replace(".",",")+"%");e.font=Font.semiboldSystemFont(11);e.textColor=new Color(q.v>=0?"#22b07d":"#e5534b")}}w.addSpacer(4)}
if(g>1){w.addSpacer(4);for(const x of(nt?.itens||[]).slice(0,config.widgetFamily==="large"?7:2)){const t=w.addText("• "+x.t);t.font=Font.systemFont(11);t.textColor=tx;t.lineLimit=config.widgetFamily==="large"?2:1;t.url=x.l;w.addSpacer(2)}}
w.refreshAfterDate=new Date(Date.now()+5*60000);Script.setWidget(w);if(!config.runsInWidget)await w.presentMedium();Script.complete();`;

  const pc = () => !!w.matchMedia?.('(min-width:901px) and (pointer:fine)').matches;
  function cartao() {
    const host = d.querySelector('#app .dt395-native-mais'); if (!host || d.getElementById('wg1681')) return;
    const s = d.createElement('section'); s.id = 'wg1681'; s.className = 'card';
    s.innerHTML = '<h3>Widget de cotações e notícias</h3>' + (pc()
      ? '<p class="sm mut">Janelinha que fica por cima dos outros programas, com preços ao vivo e as notícias passando.</p><button type="button" class="btn" data-widget1681="abrir">Abrir janelinha</button>'
      : '<p class="sm mut">Cotações e manchetes na Tela de Início do iPhone. O iOS atualiza sozinho a cada 5 a 15 minutos; IBOV com até 15 min de atraso.</p><ol class="sm"><li>Instale o app gratuito <b>Scriptable</b> pela App Store.</li><li>Toque em "Copiar widget", abra o Scriptable, toque em <b>+</b> e cole.</li><li>Na Tela de Início, adicione o widget do Scriptable (médio ou grande) e escolha esse script.</li></ol><button type="button" class="btn" data-widget1681="copiar">Copiar widget</button>');
    const ref = d.getElementById('atl842') || host.querySelector('#dt414-settings'); ref ? ref.after(s) : host.append(s);
  }
  d.addEventListener('click', async (e) => {
    const b = e.target.closest?.('[data-widget1681]'); if (!b) return;
    if (b.dataset.widget1681 === 'abrir') return void abrir();
    try { await w.navigator.clipboard.writeText(IPHONE); b.textContent = 'Copiado'; } catch { const t = d.createElement('textarea'); t.value = IPHONE; t.rows = 6; t.readOnly = true; t.setAttribute('aria-label', 'Código do widget'); b.after(t); t.select(); b.textContent = 'Selecione e copie abaixo'; }
  });
  /* A lista de Cotações redesenha a barra sozinha a cada leitura: o botão entra junto no desenho (htmlBotao). */
  const liga = () => { try { cartao(); } catch {} };
  w.addEventListener('diario:render', liga); d.addEventListener('diario:tela', liga);
  d.readyState === 'loading' ? d.addEventListener('DOMContentLoaded', liga) : liga();
  w.DiarioWidget = Object.freeze({ htmlBotao: () => (pc() ? '<button type="button" class="m624-b" data-widget1681="abrir" title="Janelinha com cotações e notícias por cima dos outros programas">Widget</button>' : ''), abrir, fecha, linha, frescor, liga, IPHONE, LISTA, aberto: () => !!(jan && !jan.closed) });
})(window);
