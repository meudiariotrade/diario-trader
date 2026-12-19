// Diagnóstico somente leitura: velocidade do Workers AI para um texto longo em JSON (sem dados do usuário).
const acc = process.env.CF_ACC, tok = process.env.CF_TOK;
const modelos = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.1-8b-instruct-fp8-fast'];
const sys = 'Você é redator de um jornal de mercado. Responda APENAS com um objeto JSON válido.';
const prompt = 'Escreva em português um JSON {"manchete":{"titulo":"","texto":""},"materias":[{"titulo":"","texto":""}]} com 6 matérias fictícias de exemplo sobre economia, cada texto com uns 180 palavras. Não use números reais.';
for (const m of modelos) for (const mt of [2400, 6000]) {
  const t0 = Date.now();
  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/ai/run/${m}`, { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt }], max_tokens: mt, temperature: 0.55 }), signal: AbortSignal.timeout(150000) });
    const j = await r.json().catch(() => ({}));
    const out = String(j?.result?.response ?? j?.result?.choices?.[0]?.message?.content ?? '');
    let ok = false; try { JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); ok = true; } catch {}
    console.log(JSON.stringify({ modelo: m, max_tokens: mt, http: r.status, ms: Date.now() - t0, chars: out.length, json_ok: ok, uso: j?.result?.usage || null, erro: j?.errors?.[0]?.message || null }));
  } catch (e) { console.log(JSON.stringify({ modelo: m, max_tokens: mt, ms: Date.now() - t0, erro: String(e.message || e).slice(0, 120) })); }
}
