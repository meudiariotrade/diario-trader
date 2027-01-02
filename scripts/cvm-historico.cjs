'use strict';
// v847: histórico anual (DFP) de 10 exercícios por companhia aberta, direto dos CSV públicos da CVM.
// Roda no GitHub Actions; o app lê pela Cloudflare. Nenhum dado privado, nenhum acesso ao Supabase.
const fs=require('node:fs'),path=require('node:path'),{inflateRawSync}=require('node:zlib');
const BASE='https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC';
const OUT=path.resolve(__dirname,'../dados-publicos/cvm-historico.json');
const MAX_MEMBER=60_000_000,MAX_CSV=400_000_000;
const cnpj=x=>String(x||'').replace(/\D/g,'');
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

function parseLine(line){const out=[];let cur='',q=false;
 for(let i=0;i<line.length;i++){const c=line[i];
  if(c==='"'){if(q&&line[i+1]==='"'){cur+='"';i++}else q=!q}
  else if(c===';'&&!q){out.push(cur);cur=''}else cur+=c}
 out.push(cur);return out}
function* linhas(text){
 const ls=text.replace(/^﻿/,'').replace(/\r/g,'').split('\n'),h=parseLine(ls.shift()||'');
 for(const l of ls){if(!l)continue;const c=parseLine(l),r={};for(let i=0;i<h.length;i++)r[h[i]]=c[i]||'';yield r}
}
function numero(v){const raw=String(v||'').trim(),p=raw.includes(',')?raw.replace(/\./g,'').replace(',','.'):raw;
 if(!/^-?\d+(?:\.\d+)?$/.test(p))return null;const n=Number(p);return Number.isFinite(n)?n:null}
const escala=r=>String(r.ESCALA_MOEDA||'').toUpperCase()==='MIL'?1000:1;
const ultimo=r=>norm(r.ORDEM_EXERC).toUpperCase()==='ULTIMO';

async function range(url,header){
 const r=await fetch(url,{headers:{Range:header,'Accept-Encoding':'identity','User-Agent':'DiarioTrader-CVM-historico (public-financial-data; weekly)'},signal:AbortSignal.timeout(90_000)});
 if(r.status!==206)throw Error('CVM Range HTTP '+r.status+' '+url);
 return Buffer.from(await r.arrayBuffer());
}
/* Lê um CSV de dentro do ZIP da CVM sem baixar o ZIP inteiro (diretório central + membro). */
async function membro(url,arquivo){
 const tail=await range(url,'bytes=-65536');let p=-1;
 for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50){p=i;break}
 if(p<0)throw Error('ZIP sem diretório central '+url);
 const size=tail.readUInt32LE(p+12),off=tail.readUInt32LE(p+16),dir=await range(url,'bytes='+off+'-'+(off+size-1));
 let m=null;
 for(let i=0;i+46<=dir.length;){
  if(dir.readUInt32LE(i)!==0x02014b50)break;
  const nl=dir.readUInt16LE(i+28),el=dir.readUInt16LE(i+30),cl=dir.readUInt16LE(i+32);
  const nome=dir.subarray(i+46,i+46+nl).toString('utf8').split('/').pop().toLowerCase();
  if(nome===arquivo.toLowerCase()){m={local:dir.readUInt32LE(i+42),comp:dir.readUInt32LE(i+20),met:dir.readUInt16LE(i+10)};break}
  i+=46+nl+el+cl;
 }
 if(!m||m.comp<=0||m.comp>MAX_MEMBER)throw Error('CSV ausente/grande: '+arquivo);
 const h=await range(url,'bytes='+m.local+'-'+(m.local+511));
 const st=m.local+30+h.readUInt16LE(26)+h.readUInt16LE(28);
 const pay=await range(url,'bytes='+st+'-'+(st+m.comp-1));
 const raw=m.met===8?inflateRawSync(pay,{maxOutputLength:MAX_CSV}):m.met===0?pay:null;
 if(!raw)throw Error('Compressão desconhecida');
 return new TextDecoder('windows-1252').decode(raw);
}

/* Mantém só a versão mais recente do documento de cada companhia no exercício. */
function versoes(text){const v=new Map();
 for(const r of linhas(text)){const c=cnpj(r.CNPJ_CIA),n=Number(r.VERSAO)||0;if(c.length===14&&n>(v.get(c)||0))v.set(c,n)}
 return v}
function conta(emp,ano){emp.anos[ano]=emp.anos[ano]||{};return emp.anos[ano]}

/* Contas usadas (CVM, DFP consolidado; individual se a companhia não tem consolidado):
   receita 3.01 · lucro 3.11 · ativo 1 · caixa 1.01.01 + 1.01.02 · PL (grupo 2.xx "Patrimônio Líquido")
   · dívida bruta = empréstimos (2.01.04 + 2.02.01) · dividendos/JCP pagos (6.03.* no DFC) · ações (composição do capital).
   v1432: FCO = DFC 6.01 (caixa líquido das atividades operacionais).
   v1428: EBIT = DRE 3.05 "Resultado antes do resultado financeiro e dos tributos" (padrão das companhias não
   financeiras; bancos e seguradoras usam outra numeração e ficam de fora) · D&A = ajustes do DFC (6.01.01.*)
   de depreciação, amortização e exaustão, somando só as contas-folha. */
function aplicaDRE(text,emps,ano,grupo){const v=versoes(text);
 for(const r of linhas(text)){const c=cnpj(r.CNPJ_CIA);if(!ultimo(r)||Number(r.VERSAO)!==v.get(c)||r.DT_FIM_EXERC.slice(0,4)!==String(ano))continue;
  const e=emps.get(c);if(!e||(grupo==='ind'&&e.grupo[ano]==='con'))continue;const a=conta(e,ano),n=numero(r.VL_CONTA);if(n==null)continue;
  const ds=norm(r.DS_CONTA);
  /* Bancos e seguradoras usam outra numeração na DRE: o lucro vem pela descrição da conta de nível 2. */
  const k=r.CD_CONTA==='3.01'?'rec':r.CD_CONTA==='3.11'?'luc':r.CD_CONTA==='3.05'&&/^resultado antes do resultado financeiro/.test(ds)?'ebit':/^3\.\d{2}$/.test(r.CD_CONTA)&&/^lucro.{0,25}(liquido|prejuizo).{0,40}periodo/.test(ds)?'luc2':r.CD_CONTA==='3.02'&&/^custo/.test(ds)&&n?'cpv':r.CD_CONTA==='3.08'&&/^imposto de renda/.test(ds)?'ir':/^3\.\d{2}\.01$/.test(r.CD_CONTA)&&/^atribuido a? ?(os )?socios da empresa controladora/.test(ds)&&n?'lucc':null;if(!k)continue;
  a[k]=(k==='cpv'?Math.abs(n):n)*escala(r);e.grupo[ano]=grupo;}
 for(const e of emps.values()){const a=e.anos[ano];if(a&&a.luc==null&&a.luc2!=null)a.luc=a.luc2;if(a)delete a.luc2}
}
function aplicaBP(text,emps,ano,grupo,lado){const v=versoes(text);
 for(const r of linhas(text)){const c=cnpj(r.CNPJ_CIA);if(!ultimo(r)||Number(r.VERSAO)!==v.get(c)||r.DT_REFER.slice(0,4)!==String(ano))continue;
  const e=emps.get(c);if(!e||e.grupo[ano]!==grupo)continue;const a=conta(e,ano),n=numero(r.VL_CONTA);if(n==null)continue;
  const x=n*escala(r),cd=r.CD_CONTA,ds=norm(r.DS_CONTA);
  if(lado==='A'){if(cd==='1')a.at=x;else if(cd==='1.01'&&/^ativo circulante/.test(ds))a.ac=x;else if(cd==='1.01.01'||cd==='1.01.02')a.cx=(a.cx||0)+x;
   /* v1496: base da ponte de caixa real (imobilizado e capital de giro), pela descrição para não pegar conta de outro nome. */
   else if(cd==='1.02.03'&&/^imobilizado/.test(ds))a.imob=x;else if(cd==='1.01.03'&&/receber/.test(ds))a.receb=x;else if(cd==='1.01.04'&&/^estoque/.test(ds))a.estoq=x;}
  else{if(/^2\.\d{2}$/.test(cd)&&/^patrimonio liquido/.test(ds))a.pl=x;
   else if((cd==='2.01.04'||cd==='2.02.01')&&/emprestimo/.test(ds))a.div=(a.div||0)+x;
   else if(cd==='2.01.02'&&/^fornecedor/.test(ds))a.forn=x;
   else if(cd==='2.01'&&/^passivo circulante/.test(ds))a.pc=x;else if(cd==='2.02'&&/^passivo nao circulante/.test(ds))a.pnc=x;
   else if(/^2\.\d{2}\.\d{2}$/.test(cd)&&/^(participacao dos acionistas nao controladores|patrimonio liquido atribuido aos nao controladores)/.test(ds)&&x)a.plm=x;}
 }
}
const RE_DA=/deprecia|exaust|amortiza/,RE_DA_NAO=/emprestim|financiament|debentur|capta|transac|juros|premio|desconto|valor presente|agio|desagio|bonus|custo|tribut|imposto|arrendamento financeiro a pagar/;
function aplicaDFC(text,emps,ano,grupo){const v=versoes(text),achados=new Map(),da=new Map(),capex=new Map();
 for(const r of linhas(text)){const c=cnpj(r.CNPJ_CIA);if(!ultimo(r)||Number(r.VERSAO)!==v.get(c)||r.DT_FIM_EXERC.slice(0,4)!==String(ano))continue;
  const e=emps.get(c);if(!e||e.grupo[ano]!==grupo)continue;
  const dsn=norm(r.DS_CONTA);
  /* v1432: caixa líquido das atividades operacionais (DFC 6.01), para a qualidade do lucro. */
  if(r.CD_CONTA==='6.01'){const n=numero(r.VL_CONTA);if(n!=null)conta(e,ano).fco=Math.round(n*escala(r));continue}
  /* v1754: caixa de investimento e de financiamento, para a tabela de fluxo de caixa. */
  if(r.CD_CONTA==='6.02'||r.CD_CONTA==='6.03'){const n=numero(r.VL_CONTA);if(n!=null)conta(e,ano)[r.CD_CONTA==='6.02'?'fci':'fcn']=Math.round(n*escala(r));continue}
  /* v1496: variação de ativos e passivos dentro do FCO (6.01.02) e aquisição de imobilizado/intangível (6.02.*). */
  if(r.CD_CONTA==='6.01.02'&&/variac/.test(dsn)){const n=numero(r.VL_CONTA);if(n!=null)conta(e,ano).vgiro=Math.round(n*escala(r));continue}
  if(/^6\.02\.\d/.test(r.CD_CONTA)&&/aquisi|compra|adic/.test(dsn)&&/imobilizad|intangive/.test(dsn)&&!/venda|alienac|baixa/.test(dsn)){const n=numero(r.VL_CONTA);
   if(n!=null)(capex.get(c)||capex.set(c,[]).get(c)).push({cd:r.CD_CONTA,x:Math.abs(n*escala(r))});continue}
  if(/^6\.01\.01\.\d/.test(r.CD_CONTA)&&RE_DA.test(dsn)&&!RE_DA_NAO.test(dsn)){const n=numero(r.VL_CONTA);
   if(n!=null)(da.get(c)||da.set(c,[]).get(c)).push({cd:r.CD_CONTA,x:Math.abs(n*escala(r))});continue}
  if(!/^6\.03\./.test(r.CD_CONTA)||!/dividend|juros sobre (o )?capital|jcp/.test(dsn))continue;
  const n=numero(r.VL_CONTA);if(n==null)continue;
  (achados.get(c)||achados.set(c,[]).get(c)).push({cd:r.CD_CONTA,x:Math.abs(n*escala(r))});}
 for(const [c,ls] of achados){const folhas=ls.filter(a=>!ls.some(b=>b!==a&&b.cd.startsWith(a.cd+'.')));
  conta(emps.get(c),ano).dvd=folhas.reduce((s,a)=>s+a.x,0)}
 for(const [c,ls] of da){const folhas=ls.filter(a=>!ls.some(b=>b!==a&&b.cd.startsWith(a.cd+'.')));
  conta(emps.get(c),ano).da=folhas.reduce((s,a)=>s+a.x,0)}
 for(const [c,ls] of capex){const folhas=ls.filter(a=>!ls.some(b=>b!==a&&b.cd.startsWith(a.cd+'.')));
  conta(emps.get(c),ano).capex=folhas.reduce((s,a)=>s+a.x,0)}
}
function aplicaCapital(text,emps,ano){const v=versoes(text);
 for(const r of linhas(text)){const c=cnpj(r.CNPJ_CIA),e=emps.get(c);if(!e||Number(r.VERSAO)!==v.get(c))continue;
  const tot=numero(r.QT_ACAO_TOTAL_CAP_INTEGR),tes=numero(r.QT_ACAO_TOTAL_TESOURO)||0;
  if(tot>0)conta(e,ano).acoes=tot-tes;}
 /* Parte das companhias informa a composição do capital em milhares: corrige pelo valor patrimonial por ação. */
 for(const e of emps.values()){const a=e.anos[ano];if(a?.acoes>0&&a.pl>0&&a.pl/a.acoes>1000)a.acoes*=1000}
}
/* FCA: código de negociação → CNPJ (ex.: PETR4 → 33000167000101).
 * v1409: extrai múltiplos códigos em campos compostos (Units/ações) e garante fallback oficial CVM verificado. */
const FALLBACK_TICKERS_CVM={BPAC11:'30306294000145',BPAC3:'30306294000145',BPAC5:'30306294000145',B3SA3:'09346601000125'};
function aplicaTickers(text,tickers){
 for(const r of linhas(text)){const c=cnpj(r.CNPJ_Companhia);if(c.length!==14)continue;
  const matches=String(r.Codigo_Negociacao||'').toUpperCase().match(/[A-Z]{4}\d{1,2}/g)||[];
  for(const t of matches)tickers[t]=c;}
}

const {ultimosAnos,exercicioCheio}=require('./ano-cvm.cjs');
async function main(){
 const agora=new Date(),fim=agora.getUTCFullYear()-1,inicio=fim-10/* v1842: um ano a mais, para ninguém ficar com 9 enquanto o balanço do ano que acabou não sai */,emps=new Map(),tickers={},falhas=[];
 const cad=await (await fetch('https://dados.cvm.gov.br/dados/CIA_ABERTA/CAD/DADOS/cad_cia_aberta.csv',{signal:AbortSignal.timeout(60_000)})).arrayBuffer();
 for(const r of linhas(new TextDecoder('windows-1252').decode(cad))){const c=cnpj(r.CNPJ_CIA);
  if(c.length===14&&/ATIVO/i.test(r.SIT||''))emps.set(c,{nome:String(r.DENOM_SOCIAL||'').trim().slice(0,120),setor:String(r.SETOR_ATIV||'').trim().slice(0,80),anos:{},grupo:{}})}
 for(const a of [fim+1,fim,fim-1,fim-2]){try{aplicaTickers(await membro(BASE+'/FCA/DADOS/fca_cia_aberta_'+a+'.zip','fca_cia_aberta_valor_mobiliario_'+a+'.csv'),tickers)}catch(e){falhas.push('FCA '+a+': '+e.message)}}
 for(let ano=inicio;ano<=fim;ano++){
  const url=BASE+'/DFP/DADOS/dfp_cia_aberta_'+ano+'.zip',arq=p=>'dfp_cia_aberta_'+p+'_'+ano+'.csv';
  for(const [g,fn] of [['con','DRE_con'],['ind','DRE_ind']]){try{aplicaDRE(await membro(url,arq(fn)),emps,ano,g)}catch(e){falhas.push(ano+' '+fn+': '+e.message)}}
  for(const [g,s] of [['con','_con'],['ind','_ind']]){
   for(const [lado,p] of [['A','BPA'],['P','BPP']]){try{aplicaBP(await membro(url,arq(p+s)),emps,ano,g,lado)}catch(e){falhas.push(ano+' '+p+s+': '+e.message)}}
   for(const p of ['DFC_MI','DFC_MD']){try{aplicaDFC(await membro(url,arq(p+s)),emps,ano,g)}catch(e){falhas.push(ano+' '+p+s+': '+e.message)}}
  }
  try{aplicaCapital(await membro(url,arq('composicao_capital')),emps,ano)}catch(e){if(ano>=2020)falhas.push(ano+' capital: '+e.message)}
  console.log('DFP',ano,'ok');
 }
 const empresas={};
 for(const [c,e] of emps){const anos={};
  for(const [a,v] of Object.entries(e.anos))if(v.rec!=null||v.luc!=null||v.pl!=null)anos[a]=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,Math.round(x)]));
  if(Object.keys(anos).length>=2)empresas[c]={n:e.nome,s:e.setor,a:ultimosAnos(anos,10)}}
 const cheio=exercicioCheio(Object.values(empresas).map(e=>Object.keys(e.a)))||fim;
 for(const [tk,cn] of Object.entries(FALLBACK_TICKERS_CVM))if(!tickers[tk]&&empresas[cn])tickers[tk]=cn;
 const usados=Object.fromEntries(Object.entries(tickers).filter(([,c])=>empresas[c]));
 if(Object.keys(empresas).length<150||Object.keys(usados).length<150)throw Error('Histórico incompleto: '+Object.keys(empresas).length+' empresas, '+Object.keys(usados).length+' tickers. '+falhas.slice(0,5).join(' | '));
 const out={versao:1,gerado_em:agora.toISOString(),exercicios:[cheio-9,cheio],fonte:'CVM · DFP (DRE, BPA, BPP, DFC, composição do capital) + FCA (códigos de negociação) + cadastro',
  unidade:'reais (escala MIL convertida)',campos:{rec:'receita 3.01',luc:'lucro 3.11',at:'ativo total',cx:'caixa + aplicações (1.01.01/1.01.02)',pl:'patrimônio líquido',div:'empréstimos e financiamentos (2.01.04 + 2.02.01)',ebit:'resultado antes do resultado financeiro e dos tributos (DRE 3.05)',da:'depreciação, amortização e exaustão (ajustes do DFC 6.01.01)',dvd:'dividendos e JCP pagos (DFC 6.03)',fco:'caixa líquido das atividades operacionais (DFC 6.01)',vgiro:'variações nos ativos e passivos dentro do FCO (DFC 6.01.02)',capex:'aquisição de imobilizado e intangível (DFC 6.02, contas-folha)',imob:'imobilizado (BPA 1.02.03)',receb:'contas a receber (BPA 1.01.03)',estoq:'estoques (BPA 1.01.04)',forn:'fornecedores (BPP 2.01.02)',acoes:'ações em circulação (total − tesouraria)',cpv:'custo das vendas (DRE 3.02)',ir:'imposto de renda e contribuição social (DRE 3.08)',lucc:'lucro do controlador',ac:'ativo circulante (BPA 1.01)',pc:'passivo circulante (BPP 2.01)',pnc:'passivo não circulante (BPP 2.02)',plm:'patrimônio dos não controladores',fci:'caixa de investimento (DFC 6.02)',fcn:'caixa de financiamento (DFC 6.03)'},
  advertencias:falhas.slice(0,40),tickers:usados,empresas};
 fs.writeFileSync(OUT,JSON.stringify(out));
 console.log('cvm-historico:',Object.keys(empresas).length,'empresas,',Object.keys(usados).length,'tickers,',(fs.statSync(OUT).size/1e6).toFixed(2),'MB');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exit(1)});
module.exports={parseLine,linhas,numero,aplicaDRE,aplicaBP,aplicaDFC,aplicaCapital,aplicaTickers,versoes,membro};
