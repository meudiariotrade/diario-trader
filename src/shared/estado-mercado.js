/* v1474 · Inteligência central de mercado.
 * Uma única leitura de sessão por cotação, usada pelo app e pelos workers (import lateral, como sessoes-mercado.js).
 * Evolui DiarioSessoes (calendário) e consome as cotações já normalizadas (DiarioMarketData / linhas do worker).
 * Sem rede, timers, Supabase ou dados privados. Nunca declara tempo real sem prova da fonte.
 * Ordem editorial: estado do mercado → instrumento → cotação → horário/sessão → períodos compatíveis → movimento → texto. */
(function(root){
 'use strict';
 if(root.DiarioEstadoMercado)return;
 const SESSOES=Object.freeze({PRE:'PRE_MARKET',REG:'REGULAR_SESSION',POS:'AFTER_HOURS',FUT:'FUTURES_SESSION',FECH:'LAST_CLOSE',ATRASO:'DELAYED',INDISP:'UNAVAILABLE'});
 const S=SESSOES;
 // tipo: indice_vista | futuro_indice | fx_vista | fx_futuro | etf | adr | commodity | cripto | taxa | indice_dolar | volatilidade
 // grade: US_VISTA (só pregão regular) | US_ACAO (pré/regular/pós/overnight) | CME (Globex) | B3_VISTA | B3_FUT | FX (24/5) | CRIPTO (24/7) | LOCAL (praça estrangeira)
 // v1489: calendários de feriados das praças estrangeiras (fonte: circulares/calendários oficiais das bolsas).
 // Cobertura: dez/2026 a dez/2027. Fora disso (ou praça sem calendário) o feriado segue "não verificado".
 // meia: fechamento antecipado (minutos no horário local). Conferir e atualizar todo ano.
 // v1501: horario (opcional): grade do dia que substitui as janelas (abertura atrasada / pregão deslocado).
 // fonte/conferido: de onde saiu cada calendário e quando foi conferido; provisorio: datas ainda sem circular da bolsa.
 const CAL_EXT={
  XETRA:{fechado:['2026-12-24','2026-12-25','2026-12-31','2027-01-01','2027-03-26','2027-03-29','2027-12-24','2027-12-31'],meia:{}},
  // Euronext Paris (CAC 40), pregão 9h–17h30 (Europe/Paris). Fonte: Euronext, "2027 Holiday Calendar for Euronext's Cash and
  // Derivatives markets" (aviso de 06/11/2026) e página Trading hours & holidays (calendário 2026). Conferido em 12/12/2026.
  // Meio pregão 24/12 e 31/12 confirmado nos avisos oficiais de 2026 (IF251107CADE) e de 2027. O horário de cada fase
  // sai só no anexo de fim de ano, no portal Connect (exige login); 14h05 é o fechamento que a Euronext publica nos
  // avisos de meio pregão ("instruments closing by 14:05 CET at the latest"). Reconferido em 12/12/2026 (v1503).
  EURONEXT:{fechado:['2026-12-25','2027-01-01','2027-03-26','2027-03-29'],meia:{'2026-12-24':845,'2026-12-31':845,'2027-12-24':845,'2027-12-31':845},
   fonte:'Euronext — 2027 Holiday Calendar (aviso de 06/11/2026) e Trading hours & holidays',conferido:'2026-12-12'},
  // LSE (FTSE 100), pregão 8h–16h30 (Europe/London). Fonte: London Stock Exchange, "What are our business days?"
  // (2026 e 2027). Meio pregão 24/12 e 31/12: "Markets closing process commences from 12:30 London time". Conferido em 12/12/2026.
  LSE:{fechado:['2026-12-25','2026-12-28','2027-01-01','2027-03-26','2027-03-29','2027-05-03','2027-05-31','2027-08-30','2027-12-27','2027-12-28'],meia:{'2026-12-24':750,'2026-12-31':750,'2027-12-24':750,'2027-12-31':750},
   fonte:'London Stock Exchange — What are our business days? (2026 e 2027)',conferido:'2026-12-12'},
  HKEX:{fechado:['2026-12-25','2027-01-01','2027-02-08','2027-02-09','2027-03-26','2027-03-29','2027-04-05','2027-05-13','2027-06-09','2027-07-01','2027-09-16','2027-10-01','2027-10-08','2027-12-27'],meia:{'2026-12-24':720,'2026-12-31':720,'2027-02-05':720,'2027-12-24':720,'2027-12-31':720}},
  CHINA:{fechado:['2027-01-01','2027-02-05','2027-02-08','2027-02-09','2027-02-10','2027-02-11','2027-02-12','2027-04-05','2027-05-03','2027-05-04','2027-05-05','2027-06-09','2027-09-15','2027-10-01','2027-10-04','2027-10-05','2027-10-06','2027-10-07'],meia:{}},
  TSE:{fechado:['2026-12-31','2027-01-01','2027-01-11','2027-02-11','2027-02-23','2027-03-22','2027-04-29','2027-05-03','2027-05-04','2027-05-05','2027-07-19','2027-08-11','2027-09-20','2027-09-23','2027-10-11','2027-11-03','2027-11-23','2027-12-31'],meia:{}},
  // KRX (Kospi), pregão 9h–15h30 (Asia/Seoul). Regra da KRX: fecha nos feriados oficiais (Regulamento de Feriados dos
  // Órgãos Públicos, inclusive os substitutos), no Dia do Trabalho (1º/5) e no último dia útil do ano.
  // Dez/2026: 25/12 Natal, 31/12 último dia útil. 2027: PROVISÓRIO ATÉ A CIRCULAR DE 2027 DA KRX (conferido em 12/12/2026),
  // montado pelo 월력요항 2027 da Agência Aeroespacial da Coreia (KASA/KASI): Seollal 06–08/02 + substituto 09/02,
  // Dia do Trabalho 01/05 (sábado) com substituto 03/05, Constituição 17/07 (sábado) com substituto 19/07,
  // Libertação 15/08 → 16/08, Chuseok 14–16/09, Gaecheonjeol 03/10 → 04/10, Hangeul 09/10 → 11/10, Natal 25/12 → 27/12.
  // horario: 1º pregão do ano abre às 10h (prática da KRX); dia do vestibular nacional (수능 18/11/2027, Ministério da
  // Educação) abre às 10h e fecha às 16h30. Ambos provisórios até o aviso da KRX.
  // Reconferido em 12/12/2026 (v1503): a página de feriados da KRX ainda só lista até 2026 (a KRX costuma publicar no
  // fim de dezembro); as datas acima batem com o 월력요항 2027 e com as compilações independentes.
  KRX:{fechado:['2026-12-25','2026-12-31','2027-01-01','2027-02-08','2027-02-09','2027-03-01','2027-05-03','2027-05-05','2027-05-13','2027-07-19','2027-08-16','2027-09-14','2027-09-15','2027-09-16','2027-10-04','2027-10-11','2027-12-27','2027-12-31'],meia:{},
   horario:{'2027-01-04':[[600,930]],'2027-11-18':[[600,990]]},
   fonte:'KRX — Trading Hours/Market Holidays (regra de feriados); 2027 pelo 월력요항 2027 (KASA/KASI)',conferido:'2026-12-12',provisorio:'2027'},
  // TWSE (Taiex), pregão 9h–13h30 (Asia/Taipei). Fonte: TWSE, "Holiday Schedule" / 市場開休市日期 (民國115 e 116).
  // Conferido em 12/12/2026. 02 e 03/02/2027: sem pregão (só liquidação). 31/12/2027: substituto do 1º/1/2028 (sábado).
  // 31/12/2026 tem pregão normal (último pregão do ano); a TWSE não tem meio pregão.
  TWSE:{fechado:['2026-12-25','2027-01-01','2027-02-02','2027-02-03','2027-02-04','2027-02-05','2027-02-08','2027-02-09','2027-02-10','2027-03-01','2027-04-05','2027-04-06','2027-04-30','2027-06-09','2027-09-15','2027-09-28','2027-10-11','2027-10-25','2027-12-24','2027-12-31'],meia:{},
   fonte:'TWSE — Holiday Schedule (民國115 e 116)',conferido:'2026-12-12'}
 };
 for(const c of Object.values(CAL_EXT))c.set=new Set(c.fechado);
 const CAL_COBRE=d=>d>='2026-12-01'&&d<='2027-12-31';
 const L=(tz,janelas,mercado,cal)=>({grade:'LOCAL',tz,janelas,mercado,...(cal&&CAL_EXT[cal]?{cal}:{feriadoVerificado:false})});
 const CAT={
  '^GSPC':{nome:'S&P 500 à vista',falado:'S&P quinhentos à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'NYSE',par:'ES=F'},
  '^IXIC':{nome:'Nasdaq Composite à vista',falado:'Nasdaq Composite à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'Nasdaq',par:'NQ=F'},
  '^NDX':{nome:'Nasdaq 100 à vista',falado:'Nasdaq cem à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'Nasdaq',par:'NQ=F'},
  '^DJI':{nome:'Dow Jones à vista',falado:'Dow Jones à vista',tipo:'indice_vista',grade:'US_VISTA',mercado:'NYSE',par:'YM=F'},
  '^VIX':{nome:'VIX',falado:'VIX',tipo:'volatilidade',grade:'US_VISTA',mercado:'Cboe'},
  'ES=F':{nome:'S&P 500 futuro',falado:'futuro do S&P quinhentos',tipo:'futuro_indice',grade:'CME',mercado:'CME',subjacente:'^GSPC'},
  'NQ=F':{nome:'Nasdaq 100 futuro',falado:'futuro da Nasdaq cem',tipo:'futuro_indice',grade:'CME',mercado:'CME',subjacente:'^NDX'},
  'YM=F':{nome:'Dow Jones futuro',falado:'futuro do Dow Jones',tipo:'futuro_indice',grade:'CME',mercado:'CBOT',subjacente:'^DJI'},
  'CL=F':{nome:'Petróleo WTI',falado:'petróleo WTI',tipo:'commodity',grade:'CME',mercado:'NYMEX'},
  'BZ=F':{nome:'Petróleo Brent',falado:'petróleo Brent',tipo:'commodity',grade:'CME',mercado:'ICE'},
  'GC=F':{nome:'Ouro',falado:'ouro',tipo:'commodity',grade:'CME',mercado:'COMEX'},
  'TIO=F':{nome:'Minério de ferro (Singapura)',falado:'minério de ferro em Singapura',tipo:'commodity',grade:'DESCONHECIDA',mercado:'SGX'},
  'DCE:I':{nome:'Minério de ferro (Dalian)',falado:'minério de ferro em Dalian',tipo:'commodity',...L('Asia/Shanghai',[[540,690],[810,900],[1260,1380]],'DCE','CHINA')},
  'DX-Y.NYB':{nome:'DXY',falado:'DXY',tipo:'indice_dolar',grade:'FX',mercado:'ICE'},
  'US10Y':{nome:'Treasury 10 anos',falado:'juro do Treasury de dez anos',tipo:'taxa',grade:'FX',mercado:'EUA'},
  'BRL=X':{nome:'Dólar à vista',falado:'dólar à vista',tipo:'fx_vista',grade:'FX',mercado:'Câmbio',par:'WDO'},
  'USDMXN':{nome:'Dólar/peso mexicano',falado:'dólar contra o peso mexicano',tipo:'fx_vista',grade:'FX',mercado:'Câmbio'},
  'USDZAR':{nome:'Dólar/rand',falado:'dólar contra o rand',tipo:'fx_vista',grade:'FX',mercado:'Câmbio'},
  'WDO':{nome:'Dólar futuro (WDO)',falado:'dólar futuro',tipo:'fx_futuro',grade:'B3_FUT',mercado:'B3',sessao:'WDO',subjacente:'BRL=X'},
  'WIN':{nome:'Ibovespa futuro (WIN)',falado:'índice futuro',tipo:'futuro_indice',grade:'B3_FUT',mercado:'B3',sessao:'WIN',subjacente:'^BVSP'},
  'DI':{nome:'DI futuro',falado:'juros futuros',tipo:'taxa',grade:'B3_FUT',mercado:'B3',sessao:'DI'},
  '^BVSP':{nome:'Ibovespa',falado:'Ibovespa',tipo:'indice_vista',grade:'B3_VISTA',mercado:'B3',par:'WIN'},
  'EWZ':{nome:'EWZ',falado:'EWZ',tipo:'etf',grade:'US_ACAO',mercado:'NYSE Arca',par:'^BVSP'},
  'BTC-USD':{nome:'Bitcoin',falado:'bitcoin',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  'ETH-USD':{nome:'Ethereum',falado:'ethereum',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  'SOL-USD':{nome:'Solana',falado:'solana',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  'XRP-USD':{nome:'XRP',falado:'XRP',tipo:'cripto',grade:'CRIPTO',mercado:'Cripto'},
  '^N225':{nome:'Nikkei 225',falado:'Nikkei',tipo:'indice_vista',...L('Asia/Tokyo',[[540,690],[750,930]],'Tóquio','TSE')},
  '^KS11':{nome:'Kospi',falado:'Kospi',tipo:'indice_vista',...L('Asia/Seoul',[[540,930]],'Seul','KRX')},
  '^TWII':{nome:'Taiex',falado:'Taiex',tipo:'indice_vista',...L('Asia/Taipei',[[540,810]],'Taipé','TWSE')},
  '000001.SS':{nome:'Xangai Composto',falado:'bolsa de Xangai',tipo:'indice_vista',...L('Asia/Shanghai',[[570,690],[780,900]],'Xangai','CHINA')},
  '399001.SZ':{nome:'Shenzhen Component',falado:'bolsa de Shenzhen',tipo:'indice_vista',...L('Asia/Shanghai',[[570,690],[780,900]],'Shenzhen','CHINA')},
  '^HSI':{nome:'Hang Seng',falado:'Hang Seng',tipo:'indice_vista',...L('Asia/Hong_Kong',[[570,720],[780,960]],'Hong Kong','HKEX')},
  '^GDAXI':{nome:'DAX',falado:'DAX, de Frankfurt',tipo:'indice_vista',...L('Europe/Berlin',[[540,1050]],'Frankfurt','XETRA')},
  '^STOXX50E':{nome:'Euro Stoxx 50',falado:'Euro Stoxx cinquenta',tipo:'indice_vista',...L('Europe/Berlin',[[540,1050]],'Zona do euro','XETRA')},
  '^FTSE':{nome:'FTSE 100',falado:'FTSE cem, de Londres',tipo:'indice_vista',...L('Europe/London',[[480,990]],'Londres','LSE')},
  '^FCHI':{nome:'CAC 40',falado:'CAC quarenta, de Paris',tipo:'indice_vista',...L('Europe/Paris',[[540,1050]],'Paris','EURONEXT')}
 };
 const ADRS=['PBR','PBR.A','VALE','ITUB','BBD','BBDO','ABEV','SBS','GGB','SID','ERJ','EBR','CIG','UGP','BSBR','BDORY','XP','NU','STNE','PAGS','SUZ','BRFS','TIMB','VIV','CBD','AZUL','BAK','ELP','CSAN'];
 for(const a of ADRS)CAT[a]={nome:a+' (ADR)',falado:'ADR '+a.split('.')[0],tipo:'adr',grade:'US_ACAO',mercado:'NYSE'};
 // Apelidos de nome (itens que chegam só com rótulo, como no pulso da Rádio).
 const NOMES=[
  [/^s&p\s*(500)?\s*fut|^es1?!?$|^es=f$|mini s&p/i,'ES=F'],[/^nasdaq\s*(100)?\s*fut|^nq1?!?$|^nq=f$/i,'NQ=F'],[/^dow\s*(jones)?\s*fut|^ym1?!?$|^ym=f$/i,'YM=F'],
  [/^s&p\s*500|^spx$|^\^gspc$/i,'^GSPC'],[/^nasdaq\s*100|^ndx$/i,'^NDX'],[/^nasdaq/i,'^IXIC'],[/^dow/i,'^DJI'],
  [/^ibov|^ibovespa/i,'^BVSP'],[/^win|índice futuro|indice futuro|ibov(espa)? fut/i,'WIN'],[/^wdo|d[oó]lar futuro/i,'WDO'],[/^d[oó]lar|^usd\/?brl|^brl=x/i,'BRL=X'],
  [/^ewz/i,'EWZ'],[/^brent/i,'BZ=F'],[/^wti|^petr[oó]leo wti/i,'CL=F'],[/^ouro|^gold/i,'GC=F'],[/^dxy/i,'DX-Y.NYB'],[/^vix/i,'^VIX'],
  [/min[eé]rio.*(sgx|singapura)|^sgx|fef/i,'TIO=F'],[/min[eé]rio.*dalian|^dce/i,'DCE:I'],[/^bitcoin|^btc/i,'BTC-USD'],[/^ethereum|^eth/i,'ETH-USD'],
  [/^nikkei/i,'^N225'],[/^kospi/i,'^KS11'],[/^taiex/i,'^TWII'],[/^xangai|shanghai/i,'000001.SS'],[/^hang seng/i,'^HSI'],[/^dax/i,'^GDAXI'],[/^ftse/i,'^FTSE'],[/stoxx/i,'^STOXX50E'],[/^cac/i,'^FCHI'],
  [/treasury.*10|^us10y|10 anos/i,'US10Y']
 ];
 const num=v=>{const n=typeof v==='string'?Number(v.replace(',','.')):Number(v);return Number.isFinite(n)?n:null;};
 const ts=v=>{if(v==null||v==='')return null;const n=typeof v==='number'?(v<1e12?v*1000:v):Date.parse(v);return Number.isFinite(n)?n:null;};
 function chave(x){
  const s=String(x||'').trim();if(!s)return null;
  if(CAT[s])return s;
  const u=s.toUpperCase().replace(/^(AMEX|NYSE|NASDAQ|BMFBOVESPA|BMF|CME_MINI|CBOT_MINI|CME|COMEX|NYMEX|ICEUS|ICEEUR|TVC|SP|DJ|INDEX|FX_IDC|FX):/,'');
  if(CAT[u])return u;
  if(/^WIN[FGHJKMNQUVXZ]?\d{0,4}!?$|^WIN1!$/.test(u))return 'WIN';
  if(/^WDO[FGHJKMNQUVXZ]?\d{0,4}!?$|^WDO1!$/.test(u))return 'WDO';
  if(/^ES[FGHJKMNQUVXZ]\d{2,4}$|^ES1!$/.test(u))return 'ES=F';
  if(/^NQ[FGHJKMNQUVXZ]\d{2,4}$|^NQ1!$/.test(u))return 'NQ=F';
  if(/^YM[FGHJKMNQUVXZ]\d{2,4}$|^YM1!$/.test(u))return 'YM=F';
  if(/^IBOV$/.test(u))return '^BVSP';if(/^SPX$/.test(u))return '^GSPC';if(/^IXIC$/.test(u))return '^IXIC';if(/^NDX$/.test(u))return '^NDX';if(/^DJI$/.test(u))return '^DJI';
  if(/^USDBRL$/.test(u))return 'BRL=X';if(/^DXY$/.test(u))return 'DX-Y.NYB';
  for(const [rx,k] of NOMES)if(rx.test(s))return k;
  return null;
 }
 function instrumento(x){const k=chave(x);return k?Object.freeze({chave:k,...CAT[k]}):null;}
 const DS=()=>root.DiarioSessoes||null;
 function local(t,tz){
  const d=DS();if(d)return d.local(t,tz);
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,minute:+p.hour*60 + +p.minute,weekend:['Sat','Sun'].includes(p.weekday),day:p.weekday};
 }
 const shift=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 /* Estado do instrumento num instante. aberto: true/false/null (null = calendário não verificado). */
 function estado(meta,t){
  const ds=DS();
  if(!meta)return {aberto:null,fase:'desconhecido',data:null,motivo:'Instrumento sem cadastro'};
  if(meta.grade==='CRIPTO')return {aberto:true,fase:'24h',data:local(t,'UTC').date,verificado:true};
  if(meta.grade==='FX'){
   const n=local(t,'America/New_York'),fech=(n.day==='Fri'&&n.minute>=1020)||n.day==='Sat'||(n.day==='Sun'&&n.minute<1020);
   return {aberto:!fech,fase:fech?'fechado':'24h',data:n.minute>=1020?shift(n.date,1):n.date,verificado:true,motivo:fech?'Fim de semana do mercado de câmbio':null};
  }
  if(meta.grade==='LOCAL'){
   const n=local(t,meta.tz),cal=meta.cal&&CAL_EXT[meta.cal],cobre=!!cal&&CAL_COBRE(n.date);
   const feriado=cobre&&cal.set.has(n.date);
   const corte=cobre&&cal.meia[n.date]!=null?cal.meia[n.date]:null;
   // v1501: grade especial do dia (abertura atrasada / pregão deslocado), quando a bolsa publica.
   const especial=cobre&&cal.horario&&cal.horario[n.date]?cal.horario[n.date]:null;
   const base=especial||meta.janelas;
   const janelas=corte==null?base:base.map(([a,b])=>[a,Math.min(b,corte)]).filter(([a,b])=>b>a);
   const dentro=!n.weekend&&!feriado&&janelas.some(([a,b])=>n.minute>=a&&n.minute<b);
   const grade=janelas.length?janelas:base,primeira=base[0][0],ultima=grade[grade.length-1][1];
   return {aberto:dentro,fase:dentro?'regular':(n.weekend||feriado)?'fechado':n.minute<primeira?'pre':n.minute>=ultima?'pos':'intervalo',data:n.date,verificado:cobre,
    abertura:primeira,fechamento:ultima,meiaSessao:corte!=null,horarioEspecial:!!especial,provisorio:!!(cobre&&cal.provisorio&&n.date.slice(0,4)===cal.provisorio),motivo:dentro?null:n.weekend?'Fim de semana':feriado?'Feriado em '+meta.mercado:corte!=null&&n.minute>=ultima?'Sessão reduzida (véspera de feriado) encerrada':'Fora do horário local','feriadoVerificado':cobre};
  }
  if(!ds)return {aberto:null,fase:'desconhecido',data:null,motivo:'Calendário indisponível'};
  if(meta.grade==='CME'){
   const s=ds.session('ES',t),c=local(t,'America/Chicago'),data=c.minute>=1020?shift(c.date,1):c.date;
   if(s.state==='desconhecido'){
    // Véspera/dia de feriado americano: grade especial da CME não verificada.
    const n=local(t,'America/New_York'),fds=c.day==='Sat'||(c.day==='Sun'&&c.minute<1020)||(c.day==='Fri'&&c.minute>=960);
    return {aberto:fds?false:null,fase:fds?'fechado':'desconhecido',data,verificado:false,motivo:fds?'Fim de semana da CME':s.reason||'Grade especial da CME por feriado americano'};
   }
   return {aberto:s.state==='regular',fase:s.state==='regular'?'futuros':s.state,data,verificado:true,motivo:s.state==='intervalo'?'Pausa diária da CME':s.state==='fechado'?'Fim de semana da CME':null};
  }
  if(meta.grade==='B3_VISTA'||meta.grade==='B3_FUT'){
   const s=ds.session(meta.grade==='B3_VISTA'?'B3':meta.sessao,t);
   const ab=s.state==='regular'||s.state==='leilao';
   return {aberto:s.state==='desconhecido'?null:ab,fase:ab?(meta.grade==='B3_FUT'?'futuros':'regular'):s.state,data:s.date,verificado:s.verified!==false,abertura:s.open,fechamento:s.close,previousDate:s.previousDate,motivo:s.reason||null};
  }
  if(meta.grade==='US_VISTA'||meta.grade==='US_ACAO'){
   const s=ds.session('NYSE',t);
   if(s.state==='desconhecido')return {aberto:null,fase:'desconhecido',data:s.date,verificado:false,motivo:s.reason};
   const fase=s.sessao==='overnight'?'overnight':s.state==='post'?(s.sessao==='intervalo'?'fechado':'pos'):s.state;
   const ab=meta.grade==='US_VISTA'?s.state==='regular':!!s.negociando;
   return {aberto:ab,fase,data:s.date,verificado:true,abertura:s.open,fechamento:s.close,previousDate:s.previousDate,motivo:s.reason||null};
  }
  return {aberto:null,fase:'desconhecido',data:null,verificado:false,motivo:'Grade de negociação não verificada'};
 }
 function faseSessao(meta,est){
  if(meta.grade==='CME'||meta.grade==='B3_FUT')return S.FUT;
  if(meta.grade==='US_ACAO')return est.fase==='pre'||est.fase==='overnight'?S.PRE:est.fase==='pos'?S.POS:S.REG;
  return S.REG;
 }
 const limiteMin=meta=>meta.grade==='CRIPTO'?10:meta.grade==='LOCAL'||meta.grade==='DESCONHECIDA'?40:20;
 function atrasoConhecido(q){
  const m=String(q?.modoAtualizacao||q?.update_mode||'');
  const d=m.match(/delayed[^0-9]*(\d+)/i);if(d)return Math.round(+d[1]/60);
  if(/^delayed/i.test(m))return 15;
  const a=num(q?.atrasoMin);return a!=null&&a>0?a:0;
 }
 function simboloIncompativel(meta,sym){
  const s=String(sym||'').toUpperCase();if(!s)return false;
  const ehFut=/1!$|[FGHJKMNQUVXZ]\d{2,4}$|=F$/.test(s.replace(/^[A-Z_]+:/,''));
  if(meta.tipo==='indice_vista'&&meta.grade!=='LOCAL'&&ehFut)return true;
  if(meta.tipo==='futuro_indice'&&meta.grade==='CME'&&/^(SP:|TVC:|NASDAQ:|DJ:|INDEX:)?(SPX|IXIC|NDX|DJI)$/.test(s))return true;
  if(meta.tipo==='fx_vista'&&/^(BMFBOVESPA:)?WDO/.test(s))return true;
  if(meta.tipo==='fx_futuro'&&/USDBRL|BRL=X/.test(s))return true;
  return false;
 }
 function tempoRealProvado(q,idadeMin,atraso){
  if(atraso>0||idadeMin==null||idadeMin<0)return false;
  const f=String(q?.fonte||q?.source||'');
  if(/^Profit/i.test(f)&&q?.live===true&&idadeMin<=3)return true;
  if(/^Binance/i.test(f)&&q?.live===true&&idadeMin<=2)return true;
  return String(q?.modoAtualizacao||'')==='streaming'&&idadeMin<=2;
 }
 /* Classifica uma cotação. q: {px,d1|var|chg,priceAt|horarioPreco|ts,fonte,modoAtualizacao,live,fechamentoAnterior,simboloFonte,baseVariacao} */
 function classificar(entrada,q,now=Date.now()){
  const meta=instrumento(entrada)||instrumento(q?.s)||instrumento(q?.n);
  const px=num(q?.px??q?.close??q?.preco),d1=num(q?.d1??q?.var??q?.chg??q?.chp??q?.change);
  const fonte=q?.fonte||q?.source||null,alertas=[];
  const base={instrumento:meta?.chave||String(entrada||q?.n||''),nome:meta?.nome||q?.n||String(entrada||''),falado:meta?.falado||meta?.nome||q?.n||'',tipo:meta?.tipo||'desconhecido',
   mercado:meta?.mercado||null,fuso:meta?.tz||(meta?.grade?.startsWith('B3')?'America/Sao_Paulo':meta?.grade==='CME'?'America/Chicago':meta?.grade?.startsWith('US')||meta?.grade==='FX'?'America/New_York':'UTC'),
   fonte,px,d1,horarioCotacao:null,horarioReferencia:null,atrasoMin:null,idadeMin:null,tempoReal:false};
  if(!meta){alertas.push({codigo:'INSTRUMENTO_DESCONHECIDO',texto:'Instrumento sem cadastro na inteligência central'});return fim({...base,sessao:S.INDISP,estadoMercado:'desconhecido',alertas,usavelNarrativa:false,motivo:'Instrumento não classificado'});}
  const agora=estado(meta,now);
  if(!(px>0))return fim({...base,sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,motivo:'Sem cotação'});
  if(simboloIncompativel(meta,q?.simboloFonte||q?.s)){
   alertas.push({codigo:'INSTRUMENTO_INCOMPATIVEL',texto:meta.nome+' recebeu cotação de outro instrumento ('+(q?.simboloFonte||q?.s)+')'});
   return fim({...base,sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,bloqueado:true,motivo:'Cotação de instrumento diferente'});
  }
  const prev=num(q?.fechamentoAnterior??q?.previousClose);
  if(prev>0&&d1!=null&&q?.baseVariacao!=='24h'&&Math.abs((px/prev-1)*100-d1)>0.1)
   alertas.push({codigo:'VARIACAO_REFERENCIA_ERRADA',texto:meta.nome+': variação não bate com o fechamento de referência'});
  const t=ts(q?.priceAt??q?.horarioPreco??q?.dadoEm??q?.em??q?.ts??q?.update_time);
  const atraso=atrasoConhecido(q);
  if(t==null){
   alertas.push({codigo:'SEM_HORARIO',texto:meta.nome+': fonte sem horário de referência'});
   return fim({...base,atrasoMin:atraso||null,sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,motivo:'Sem horário de referência: não dá para saber a que sessão pertence'});
  }
  if(t>now+5*60000){
   alertas.push({codigo:'HORARIO_INCOMPATIVEL',texto:meta.nome+': horário da cotação está no futuro'});
   return fim({...base,horarioCotacao:new Date(t).toISOString(),sessao:S.INDISP,estadoMercado:agora.fase,mercadoAberto:agora.aberto,alertas,usavelNarrativa:false,bloqueado:true,motivo:'Horário incompatível'});
  }
  const doDado=estado(meta,t),idade=Math.max(0,(now-t)/60000),lim=limiteMin(meta);
  let sessao,sessaoBase=null,motivo=null,sessaoData=doDado.data;
  // Cotação de pregão regular com carimbo logo após o fechamento (consolidação) pertence ao pregão.
  const posFechamento=(meta.grade==='US_VISTA'||meta.grade==='B3_VISTA')&&!doDado.aberto&&doDado.fase==='pos';
  if(agora.aberto===true){
   const mesma=doDado.aberto===true&&doDado.data===agora.data&&(meta.grade!=='US_ACAO'||faseSessao(meta,doDado)===faseSessao(meta,agora));
   if(mesma){
    if(atraso>0||idade>lim){sessao=S.ATRASO;sessaoBase=faseSessao(meta,agora);motivo=atraso>0?'Fonte com atraso de '+atraso+' min':'Última atualização há '+Math.round(idade)+' min com mercado aberto';
     if(idade>lim)alertas.push({codigo:'COTACAO_ATRASADA',texto:meta.nome+': sem atualização há '+Math.round(idade)+' min com mercado aberto'});}
    else sessao=faseSessao(meta,agora);
   }else if(meta.grade==='B3_VISTA'&&doDado.data===agora.data&&doDado.fase==='pre'){
    // v1805: carimbo do leilão de abertura de hoje (antes das 10h) é da sessão de hoje, só sem negócio novo: atraso, não fechamento de ontem.
    sessao=S.ATRASO;sessaoBase=faseSessao(meta,agora);motivo='Cotação do leilão de abertura de hoje; sem negócio novo há '+Math.round(idade)+' min';
    alertas.push({codigo:'COTACAO_ATRASADA',texto:meta.nome+': sem atualização há '+Math.round(idade)+' min com mercado aberto'});
   }else{
    sessao=S.FECH;motivo='Mercado aberto, mas a cotação é de sessão anterior';
    const desde=agora.abertura!=null?(local(now,meta.tz||(meta.grade.startsWith('B3')?'America/Sao_Paulo':'America/New_York')).minute-agora.abertura):null;
    if(meta.grade==='LOCAL'&&idade>lim)alertas.push({codigo:'POSSIVEL_FERIADO_OU_ATRASO',texto:meta.nome+': praça no horário de pregão, mas sem negócio de hoje (feriado local não verificado ou atraso)'});
    else if(desde==null||desde>lim)alertas.push({codigo:'REFERENCIA_ANTERIOR_COM_MERCADO_ABERTO',texto:meta.nome+': mercado aberto, cotação ainda é da sessão anterior'});
   }
  }else if(agora.aberto===false){
   sessao=S.FECH;motivo=agora.motivo||'Mercado sem negociação agora';
   if(q?.live===true)alertas.push({codigo:'MERCADO_FECHADO_COMO_ATUAL',texto:meta.nome+': fonte marca como ao vivo, mas o mercado está fechado'});
  }else{
   // Calendário não verificado: só a idade da cotação decide, sempre com aviso.
   alertas.push({codigo:'SESSAO_NAO_VERIFICADA',texto:meta.nome+': grade de negociação não verificada para hoje'});
   if(idade<=lim&&!atraso){sessao=meta.grade==='CME'?S.FUT:faseSessao(meta,doDado);}else{sessao=S.FECH;motivo='Sem negócio recente e grade não verificada';}
  }
  if(sessao===S.FECH&&posFechamento)sessaoData=doDado.data;
  // Carimbo antes da abertura (madrugada, leilão de pré-abertura): o último negócio é da sessão anterior.
  if(sessao===S.FECH&&doDado.fase==='pre'&&meta.grade!=='US_ACAO'&&doDado.previousDate)sessaoData=doDado.previousDate;
  const tempoReal=tempoRealProvado(q,idade,atraso)&&(sessao===S.REG||sessao===S.FUT||sessao===S.PRE||sessao===S.POS);
  if(atraso>0&&q?.live===true)alertas.push({codigo:'ATRASADO_COMO_ATUAL',texto:meta.nome+': fonte com atraso de '+atraso+' min marcada como ao vivo'});
  const tipoVariacao=q?.baseVariacao==='24h'||meta.grade==='CRIPTO'?'variacao_24h':sessao===S.FECH?'variacao_da_sessao_encerrada':meta.grade==='CME'||meta.grade==='B3_FUT'?'vs_ajuste_anterior':sessao===S.PRE?'pre_mercado_vs_fechamento':sessao===S.POS?'pos_mercado_vs_fechamento':'vs_fechamento_anterior';
  return fim({...base,horarioCotacao:new Date(t).toISOString(),horarioReferencia:new Date(t).toISOString(),atrasoMin:atraso||(sessao===S.ATRASO?Math.round(idade):0),idadeMin:Math.round(idade),tempoReal,
   estadoMercado:agora.fase,mercadoAberto:agora.aberto,sessao,sessaoBase,subsessao:doDado.fase==='overnight'?'overnight':meta.grade==='FX'||meta.grade==='CRIPTO'?'24h':null,
   sessaoData,tipoVariacao,feriadoVerificado:meta.feriadoVerificado!==false&&(meta.grade!=='LOCAL'?agora.verificado!==false:agora.feriadoVerificado===true),alertas,usavelNarrativa:!alertas.some(a=>BLOQUEIAM.has(a.codigo)),motivo,now});
 }
 const BLOQUEIAM=new Set(['INSTRUMENTO_INCOMPATIVEL','HORARIO_INCOMPATIVEL','SEM_HORARIO','MERCADO_FECHADO_COMO_ATUAL','ATRASADO_COMO_ATUAL','VARIACAO_REFERENCIA_ERRADA']);
 const pct=v=>v==null?'s/ var.':(v>0?'+':'')+v.toFixed(2).replace('.',',')+'%';
 const hhmm=(iso,tz='America/Sao_Paulo')=>{const n=local(Date.parse(iso),tz);return String(Math.floor(n.minute/60)).padStart(2,'0')+'h'+String(n.minute%60).padStart(2,'0');};
 const DIAS=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
 function quando(data,now){
  if(!data)return 'da última sessão';
  const hoje=local(now,'America/Sao_Paulo').date,dm=data.slice(8,10)+'/'+data.slice(5,7);
  if(data===hoje)return 'hoje ('+dm+')';
  if(data===shift(hoje,-1))return 'ontem ('+dm+')';
  return (new Date(data+'T12:00:00Z').getUTCDay()===0||new Date(data+'T12:00:00Z').getUTCDay()===6?'no ':'na ')+DIAS[new Date(data+'T12:00:00Z').getUTCDay()]+' ('+dm+')';
 }
 function rotular(c,now){
  const n=c.nome,v=pct(c.d1),h=c.horarioCotacao?hhmm(c.horarioCotacao):'';
  switch(c.sessao){
   case S.REG:return n+': '+v+' na sessão de hoje ('+h+(c.tempoReal?', tempo real':'')+')';
   case S.FUT:return n+': '+v+' na sessão atual dos futuros ('+h+(c.tempoReal?', tempo real':'')+')';
   case S.PRE:return n+': '+v+' no '+(c.subsessao==='overnight'?'overnight':'pré-mercado')+' ('+h+')';
   case S.POS:return n+': '+v+' no pós-mercado ('+h+')';
   case S.FECH:return n+': '+v+' no fechamento '+(c.sessaoData?'de '+quando(c.sessaoData,now):'anterior')+' · não é movimento de agora';
   case S.ATRASO:return n+': '+v+' com atraso'+(c.atrasoMin?' de '+c.atrasoMin+' min':'')+' ('+h+')';
   default:return n+': sem cotação confirmada'+(c.motivo?' ('+c.motivo.toLowerCase()+')':'');
  }
 }
 function fim(c){const now=c.now||Date.now();delete c.now;c.rotulo=rotular(c,now);c.atual=c.sessao===S.REG||c.sessao===S.FUT||c.sessao===S.PRE||c.sessao===S.POS;return Object.freeze(c);}
 /* Comparabilidade temporal entre duas cotações classificadas. */
 function comparar(a,b){
  if(!a||!b)return {comparavel:false,texto:'Falta uma das cotações'};
  if(a.sessao===S.INDISP||b.sessao===S.INDISP)return {comparavel:false,texto:(a.sessao===S.INDISP?a.nome:b.nome)+' indisponível; sem comparação'};
  const dm=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'?',periodo=c=>c.sessao===S.FECH?'fechamento de '+dm(c.sessaoData):c.sessao===S.ATRASO?'sessão atual com atraso':c.sessao===S.FUT?'sessão atual dos futuros':c.sessao===S.PRE?'pré-mercado':c.sessao===S.POS?'pós-mercado':'sessão de hoje';
  const mesmoPeriodo=a.sessao===S.FECH&&b.sessao===S.FECH?a.sessaoData===b.sessaoData:a.atual&&b.atual&&a.sessaoData===b.sessaoData||(a.atual&&b.atual&&(a.tipo==='cripto'||b.tipo==='cripto'||a.subsessao==='24h'||b.subsessao==='24h'));
  if(!mesmoPeriodo)return {comparavel:false,periodos:[periodo(a),periodo(b)],texto:a.nome+' ('+periodo(a)+') e '+b.nome+' ('+periodo(b)+') são de períodos diferentes; não comparar como o mesmo movimento'};
  const divergem=a.d1!=null&&b.d1!=null&&Math.sign(a.d1)!==Math.sign(b.d1)&&Math.abs(a.d1)>=0.15&&Math.abs(b.d1)>=0.15;
  return {comparavel:true,periodos:[periodo(a),periodo(b)],divergem,diferenca:a.d1!=null&&b.d1!=null?+(a.d1-b.d1).toFixed(2):null,
   texto:divergem?a.nome+' ('+pct(a.d1)+') e '+b.nome+' ('+pct(b.d1)+') divergem no mesmo período':a.nome+' e '+b.nome+' no mesmo período'};
 }
 // Memória curta em RAM para reversão intradiária (sem timers; limpa ao trocar de sessão).
 const MEM=new Map();
 function registrar(c){
  if(!c||!c.atual||c.d1==null)return;
  const k=c.instrumento+'|'+c.sessaoData,arr=MEM.get(k)||[];
  if(!arr.length||arr[arr.length-1].t!==c.horarioCotacao)arr.push({t:c.horarioCotacao,d1:c.d1});
  if(arr.length>80)arr.shift();MEM.set(k,arr);
  if(MEM.size>120)MEM.delete(MEM.keys().next().value);
 }
 function reversao(c,serie){
  const s=serie||MEM.get(c?.instrumento+'|'+c?.sessaoData)||[];
  if(!c||c.d1==null||s.length<2)return null;
  const max=Math.max(...s.map(x=>x.d1)),min=Math.min(...s.map(x=>x.d1));
  if(max>=0.3&&c.d1<=-0.1)return {instrumento:c.instrumento,nome:c.nome,de:'alta',para:'queda',extremo:max,atual:c.d1,texto:c.nome+' virou: chegou a '+pct(max)+' na sessão e agora marca '+pct(c.d1)};
  if(min<=-0.3&&c.d1>=0.1)return {instrumento:c.instrumento,nome:c.nome,de:'queda',para:'alta',extremo:min,atual:c.d1,texto:c.nome+' virou: chegou a '+pct(min)+' na sessão e agora marca '+pct(c.d1)};
  return null;
 }
 const PARES=[['^GSPC','ES=F'],['^NDX','NQ=F'],['^IXIC','NQ=F'],['^DJI','YM=F'],['BRL=X','WDO'],['^BVSP','WIN'],['^BVSP','EWZ']];
 /* Leitura central do momento. entradas: {chave:cotação} ou [{chave|n|s, ...cotação}]. */
 function leitura(entradas,now=Date.now(),opts={}){
  const lista=Array.isArray(entradas)?entradas.map(x=>[x?.chave||x?.k||x?.s||x?.n,x]):Object.entries(entradas||{});
  const itens=[],vistos=new Map(),alertas=[];
  for(const [k,q] of lista){
   const c=classificar(k,q,now);
   if(vistos.has(c.instrumento)){
    const o=vistos.get(c.instrumento);
    if(o.px&&c.px&&Math.abs(c.px/o.px-1)>0.005&&o.sessao===c.sessao)alertas.push({codigo:'DIVERGENCIA_FONTES',texto:c.nome+': '+(o.fonte||'fonte 1')+' e '+(c.fonte||'fonte 2')+' divergem'});
    else alertas.push({codigo:'COTACAO_DUPLICADA',texto:c.nome+' recebido em duplicidade; mantida a primeira cotação'});
    continue;
   }
   vistos.set(c.instrumento,c);itens.push(c);alertas.push(...c.alertas);
   if(opts.registrar!==false)registrar(c);
  }
  // Mesma cotação em instrumentos diferentes (ex.: índice à vista preenchido com o futuro).
  for(let i=0;i<itens.length;i++)for(let j=i+1;j<itens.length;j++){
   const a=itens[i],b=itens[j];
   if(a.px&&a.px===b.px&&a.d1===b.d1&&a.horarioCotacao===b.horarioCotacao&&a.tipo!==b.tipo)alertas.push({codigo:'COTACAO_DUPLICADA',texto:a.nome+' e '+b.nome+' chegaram com a mesma cotação; um deles está mal classificado'});
  }
  const por=k=>itens.find(c=>c.instrumento===k);
  const comparacoes=[],divergencias=[];
  for(const [x,y] of PARES){const a=por(x),b=por(y);if(!a||!b)continue;const r=comparar(a,b);comparacoes.push({a:x,b:y,...r});if(r.divergem)divergencias.push(r.texto);}
  const reversoes=itens.map(c=>reversao(c)).filter(Boolean);
  const meta=k=>({chave:k,...CAT[k]});
  const m=(k)=>{const e=estado(meta(k),now);return {aberto:e.aberto,fase:e.fase,data:e.data,motivo:e.motivo||null,verificado:e.verificado!==false};};
  const mercados={b3:m('^BVSP'),win:m('WIN'),wdo:m('WDO'),euaVista:m('^GSPC'),euaEstendido:m('EWZ'),futurosEua:m('ES=F'),cambio:m('BRL=X'),cripto:m('BTC-USD'),
   europa:m('^GDAXI'),londres:m('^FTSE'),toquio:m('^N225'),hongKong:m('^HSI'),xangai:m('000001.SS')};
  const grupo=s=>itens.filter(c=>c.sessao===s);
  return Object.freeze({at:new Date(now).toISOString(),mercados,itens,
   atuais:itens.filter(c=>c.atual&&c.usavelNarrativa),fechamentos:grupo(S.FECH).filter(c=>c.usavelNarrativa),atrasados:grupo(S.ATRASO).filter(c=>c.usavelNarrativa),
   indisponiveis:itens.filter(c=>c.sessao===S.INDISP||!c.usavelNarrativa),porSessao:Object.fromEntries(Object.values(S).map(s=>[s,grupo(s).map(c=>c.instrumento)])),
   comparacoes,divergencias,reversoes,alertas,bloqueados:itens.filter(c=>!c.usavelNarrativa).map(c=>c.instrumento),
   resumo:resumoMercados(mercados)});
 }
 function resumoMercados(m){
  const out=[];
  out.push('B3 '+(m.b3.aberto?'em pregão':m.b3.fase==='pre'?'antes da abertura':m.b3.fase==='desconhecido'?'com calendário não verificado':'fechada'));
  out.push('Bolsas de Nova York '+(m.euaVista.aberto?'em pregão regular':m.euaEstendido.aberto?(m.euaEstendido.fase==='pos'?'no pós-mercado':'no pré-mercado'):'fechadas')+(m.euaVista.aberto?'':' (índices à vista no último fechamento)'));
  out.push('Futuros americanos '+(m.futurosEua.aberto===true?'negociando':m.futurosEua.aberto===null?'em grade especial não verificada':'parados'));
  return out;
 }
 /* Estado resumido para os módulos que só precisam saber o que está aberto. */
 function mercadosAbertos(now=Date.now()){
  const L0=leitura([],now,{registrar:false}).mercados;
  return {b3Aberto:L0.b3.aberto===true,winAberto:L0.win.aberto===true,wdoAberto:L0.wdo.aberto===true,usVistaAberto:L0.euaVista.aberto===true,
   usEstendido:L0.euaEstendido.aberto===true&&L0.euaVista.aberto!==true,ewzAdrsNegociando:L0.euaEstendido.aberto===true,futurosEuaAberto:L0.futurosEua.aberto===true,
   futurosEuaVerificado:L0.futurosEua.verificado,faseEua:L0.euaEstendido.fase,mercados:L0};
 }
 /* v1474: a variação de um ativo à vista de Nova York (S&P, Nasdaq, Dow, EWZ, ADRs) só é "de hoje" com o pregão regular aberto
    e depois da folga do atraso da fonte. Antes disso ela ainda é a do pregão anterior. A hora vem de Nova York (America/New_York),
    então a abertura em Brasília muda sozinha com o horário de verão americano (10h30 ou 11h30). */
 function vistaEuaDoDia(now=Date.now(),folgaMin=20){
  const t=new Date(now).getTime();if(!Number.isFinite(t))return false;
  const ab=mercadosAbertos(t);if(!ab.usVistaAberto)return false;
  const S=root.DiarioSessoes;if(!S||typeof S.local!=='function')return false;
  return S.local(t,'America/New_York').minute>=570+Math.max(0,+folgaMin||0);
 }
 /* Itens prontos para narrativa: só o que passou na validação, com rótulo de sessão. */
 function paraNarrativa(lt){
  if(!lt)return null;
  const it=c=>({n:c.nome,falado:c.falado,var:c.d1,sessao:c.sessao,data:c.sessaoData,rotulo:c.rotulo,tempoReal:c.tempoReal,atrasoMin:c.atrasoMin||0});
  return {estado:lt.resumo,agora:lt.atuais.map(it),atrasados:lt.atrasados.map(it),fechamentosAnteriores:lt.fechamentos.map(it),
   indisponiveis:lt.indisponiveis.map(c=>c.nome),periodosDiferentes:lt.comparacoes.filter(c=>!c.comparavel&&c.periodos).map(c=>c.texto),
   divergencias:lt.divergencias,reversoes:lt.reversoes.map(r=>r.texto),alertas:[...new Set(lt.alertas.map(a=>a.texto))].slice(0,8)};
 }
 const REGRAS_EDITORIAIS=[
  'Ordem obrigatória: estado de cada mercado, instrumento, cotação, horário e sessão, só então o movimento.',
  'Índice à vista e futuro são instrumentos diferentes: nunca use a variação de um como se fosse do outro.',
  'Item marcado como fechamento anterior (LAST_CLOSE) só pode ser narrado no passado ("fechou ontem em alta de"), nunca como movimento de agora.',
  'Não diga que um mercado abriu, opera, sobe ou cai se ele está fechado ou em pré-mercado; para Nova York antes das 11h30 de Brasília fale dos futuros e do fechamento anterior.',
  'Cotação atrasada é dita como atrasada. Cotação indisponível não é preenchida com valor antigo nem estimada.',
  'Quando dois itens são de períodos diferentes, explique a diferença em vez de compará-los.',
  'Separe fato, contexto e interpretação. Não atribua causa sem evidência presente nos dados.',
  'Não diga "tempo real" ou "ao vivo" sem marcação de tempo real no item.'
 ].join('\n');
 /* Guarda pós-geração: aponta frases que contradizem o estado dos mercados. */
 const VERBO_AGORA=/\b(abriu|abrem|abre|abrindo|opera|operam|operando|sobe|sobem|subindo|cai|caem|caindo|avança|avançam|avançando|recua|recuam|recuando|ganha|ganham|perde|perdem|dispara|disparam|despenca|despencam|renova|lidera|lideram|em alta|em queda|no azul|no vermelho|neste momento|agora)\b/i;
 const PASSADO=/\b(fechou|fecharam|fechamento|encerrou|encerraram|ontem|anterior|última sessão|ultima sessao|pregão passado|pregao passado|sessão passada|terminou|terminaram|ficou|ficaram|véspera|vespera|na sexta|na quinta|na quarta|na terça|na segunda)\b/i;
 const US_VISTA_RX=/\b(s&p\s*(500|quinhentos)|nasdaq|dow jones|dow\b|wall street|nova york|bolsas? americanas?|bolsas? de nova york|nyse)\b/i;
 const B3_RX=/\b(ibovespa|ibov\b|bolsa brasileira|b3)\b/i;
 function frases(t){return String(t||'').replace(/\s+/g,' ').split(/(?<=[.!?;])\s+|\n+/).map(s=>s.trim()).filter(Boolean);}
 function validarTexto(texto,ctx){
  const mer=ctx?.mercados||ctx||{};const violacoes=[];
  const usAb=mer.euaVista?.aberto===true,usEst=mer.euaEstendido?.aberto===true,b3Ab=mer.b3?.aberto===true;
  const temTempoReal=(ctx?.itens||[]).some(c=>c.tempoReal);
  for(const f of frases(texto)){
   const futuro=/\bfutur/i.test(f),pre=/\bpr[ée][- ]?(mercado|abertura)|pré-market|premarket|overnight/i.test(f),passado=PASSADO.test(f);
   if(!usAb&&US_VISTA_RX.test(f)&&VERBO_AGORA.test(f)&&!futuro&&!passado&&!(pre&&usEst)&&!/\bewz|adr/i.test(f))
    violacoes.push({regra:'EUA_VISTA_FECHADO_NARRADO_COMO_AGORA',trecho:f});
   if(!usAb&&/\b(wall street|nova york|bolsas? americanas?|nyse)\b[^.]{0,40}\b(abriu|abrem|abre)\b/i.test(f)&&!/\b(vai abrir|abre às|abre as|antes de abrir|antes da abertura|ainda não abriu|ainda nao abriu)\b/i.test(f))
    violacoes.push({regra:'ABERTURA_INEXISTENTE_EUA',trecho:f});
   if(!b3Ab&&B3_RX.test(f)&&VERBO_AGORA.test(f)&&!futuro&&!passado&&!/\b(vai abrir|abre às|abre as|antes da abertura|ainda não abriu|ainda nao abriu|pode abrir|deve abrir|tende a abrir)\b/i.test(f))
    violacoes.push({regra:'B3_FECHADA_NARRADA_COMO_AGORA',trecho:f});
   if(!temTempoReal&&/\b(tempo real|ao vivo)\b/i.test(f)&&!/\b(sem|não|nao) (é |esta |está )?(em )?(tempo real|ao vivo)/i.test(f))
    violacoes.push({regra:'TEMPO_REAL_SEM_PROVA',trecho:f});
  }
  return {ok:!violacoes.length,violacoes};
 }
 root.DiarioEstadoMercado=Object.freeze({SESSOES,instrumento,chave,estado,classificar,comparar,leitura,mercadosAbertos,vistaEuaDoDia,paraNarrativa,validarTexto,registrar,reversao,REGRAS_EDITORIAIS,catalogo:()=>Object.keys(CAT),
  /* v1644: calendários das praças estrangeiras para a tela CDR do Terminal (só leitura). */ calendarios:()=>CAL_EXT,version:1474});
})(typeof window!=='undefined'?window:globalThis);
