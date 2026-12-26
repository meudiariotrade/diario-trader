import json,time,subprocess,glob,os
t=json.load(open('_t.json'))['a'];L=[]
try:
    from kokoro import KPipeline
    import numpy as np, soundfile as sf
    p=KPipeline(lang_code='p')
    for v in ['pm_alex','pm_santa','pf_dora']:
        a=time.time();x=np.concatenate([np.asarray(c) for _,_,c in p(t,voice=v,speed=1)]);sf.write(v+'.wav',x,24000)
        L.append(f'{v}: {len(x)/24000:.0f}s de audio em {time.time()-a:.0f}s, {len(t)/(len(x)/24000):.1f} letras/s')
except Exception as e: L.append('kokoro '+repr(e))
for v in ['faber-medium','cadu-medium','jeff-medium']:
    try:
        n=v.split('-')[0];u=f'https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/{n}/medium/pt_BR-{v}.onnx'
        subprocess.run(['curl','-sfLO',u],check=True);subprocess.run(['curl','-sfLO',u+'.json'],check=True)
        a=time.time();subprocess.run(['python3','-m','piper','-m',f'pt_BR-{v}.onnx','-f',f'piper_{n}.wav'],input=t.encode(),check=True)
        L.append(f'piper {n} em {time.time()-a:.0f}s')
    except Exception as e: L.append(f'piper {v} '+repr(e)[:200])
for f in glob.glob('*.wav'):
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',f,'-ac','1','-b:a','48k',f[:-4]+'.mp3']);L.append(f+' '+str(os.path.getsize(f[:-4]+'.mp3')//1024)+' KB')
open('_saida.txt','w').write('\n'.join(L)+'\n')
