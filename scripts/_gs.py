import json,math,urllib.request,datetime as dt,inspect
import pandas as pd
def y(s):
    r=urllib.request.Request(f'https://query1.finance.yahoo.com/v8/finance/chart/{s}?range=14mo&interval=1d',headers={'User-Agent':'Mozilla/5.0'})
    x=json.load(urllib.request.urlopen(r,timeout=30))['chart']['result'][0]; c=x['indicators']['quote'][0]['close']; g=x['meta'].get('gmtoffset',0)
    d={}
    for t,v in zip(x['timestamp'],c):
        if v: d[dt.datetime.fromtimestamp(t+g,dt.timezone.utc).date().isoformat()]=round(v,4)
    return d
S={k:y(v) for k,v in {'PETR4':'PETR4.SA','VALE3':'VALE3.SA','ITUB4':'ITUB4.SA','IBOV':'%5EBVSP','NVDA':'NVDA','SPX':'%5EGSPC'}.items()}
hoje='2026-12-26'; S={k:{d:v for d,v in m.items() if '2025-12-20'<=d<hoje} for k,m in S.items()}
import gs_quant
from importlib.metadata import version
from gs_quant.timeseries import volatility,correlation,beta,max_drawdown,returns,Returns,sharpe_ratio,SeriesType
from gs_quant.timeseries.econometrics import get_ratio_pure,excess_returns_pure
from gs_quant.timeseries import Window
ps={k:pd.Series(list(m.values()),index=[dt.date.fromisoformat(d) for d in m]) for k,m in S.items()}
o={'versao':version('gs-quant'),'series':S,'vol':{},'volLog':{},'maxDD':{},'pares':{},'sharpe0':{},'erros':[]}
def f(n,g):
    try: v=float(g().iloc[-1]); return v
    except Exception as e: o['erros'].append(n+': '+repr(e)[:200]); return None
for k,p in ps.items():
    o['vol'][k]=f('vol',lambda:volatility(p)); o['volLog'][k]=f('vl',lambda:volatility(p,returns_type=Returns.LOGARITHMIC)); o['maxDD'][k]=f('dd',lambda:max_drawdown(p)); o['sharpe0'][k]=f('sh',lambda:get_ratio_pure(p,len(p)-1))
for a,b in [('PETR4','IBOV'),('VALE3','IBOV'),('ITUB4','IBOV'),('NVDA','SPX'),('PETR4','VALE3'),('PETR4','NVDA'),('ITUB4','SPX')]:
    x,z=ps[a],ps[b]; o['pares'][a+'|'+b]={'corr':f('c',lambda:correlation(x,z)),'corrLog':f('cl',lambda:correlation(x,z,returns_type=Returns.LOGARITHMIC)),'corr60log':f('c60',lambda:correlation(x,z,60,returns_type=Returns.LOGARITHMIC)),'corr60':f('c6',lambda:correlation(x,z,60)),'beta':f('b',lambda:beta(x,z))}
S0=json.load(open('_gs.json'))['series'] if 0 else None
json.dump(o,open('_gs.json','w')); print(json.dumps({k:v for k,v in o.items() if k!='series'},indent=0)); print({k:len(v) for k,v in S.items()})
print(inspect.getsource(get_ratio_pure)); print(inspect.getsource(beta)[-900:])
