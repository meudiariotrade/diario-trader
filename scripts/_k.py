import asyncio,edge_tts,json
T=open('scripts/_fala.txt',encoding='utf8').read().strip()
async def m():
    L=[v['ShortName'] for v in await edge_tts.list_voices() if v['Locale']=='pt-BR'];o=['vozes: '+', '.join(L)]
    for n in ['pt-BR-AntonioNeural','pt-BR-FranciscaNeural','pt-BR-ThalitaMultilingualNeural']:
        try: await edge_tts.Communicate(T,n).save(n.split('-')[2].replace('Neural','').replace('Multilingual','')+'.mp3');o.append(n+' ok')
        except Exception as e:o.append(n+' '+repr(e)[:200])
    open('_saida.txt','w').write('\n'.join(o))
asyncio.run(m())
