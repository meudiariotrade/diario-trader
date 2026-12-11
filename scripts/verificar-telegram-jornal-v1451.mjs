// v1451 — Conferência do Telegram do Jornal do Pregão 2.0 na rota publicada.
// 1. status: bot configurado e tipo do chat (sem expor id nem token);
// 2. envio automático de edição com pendências é recusado (nada vai ao Telegram);
// 3. histórico responde e não contém token;
// 4. teste real (resumo + PDF) SOMENTE se o chat configurado for privado; repetido para provar que não duplica.
const BASE = 'https://diario-trader.lucianosilva43567.workers.dev/v1/telegram/jornal';
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { bruto: t.slice(0, 200) }; } };
const post = (corpo) => fetch(BASE + '/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then(j);

function pdfMinimo(texto) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const conteudo = `BT /F1 16 Tf 60 760 Td (${texto.replace(/[()\\]/g, '')}) Tj ET`;
  objs[3] = `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`;
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1').toString('base64');
}

(async () => {
  const st = await fetch(BASE + '/status').then(j);
  console.log('status', JSON.stringify(st));
  if (!st.ok) throw Error('rota de status indisponível');
  if (JSON.stringify(st).match(/bot\d+:|\d{6,}:/)) throw Error('status expôs credencial');
  if (!st.configurado) { console.log('Bot não configurado no Worker: nenhum envio testado.'); return; }

  const resumo = { manchete: { titulo: 'Teste do Jornal do Pregão 2.0 (conferência automática da publicação)', porque: 'Mensagem de teste do próprio app; pode ignorar.' }, economia: [], empresas: [], internacional: [], agenda: [], riscos: [] };
  const bloqueio = await post({ edicao: { id: 'jr-2026-12-11-bloqueio', dia: '2026-12-11', periodo: 'manha' }, modo: 'resumo', origem: 'auto', validacao: { status: 'com_pendencias', pendencias: 2 }, resumo });
  console.log('automático com pendências', JSON.stringify(bloqueio));
  if (bloqueio.ok || bloqueio.motivo !== 'bloqueado_validacao') throw Error('o envio automático com pendências não foi bloqueado');

  if (st.tipo_chat !== 'private') {
    console.log(`Chat configurado é do tipo "${st.tipo_chat}": teste real NÃO enviado (só chat privado recebe teste automático).`);
  } else {
    const ed = { id: 'jr-2026-12-11-teste', dia: '2026-12-11', periodo: 'manha', nome: 'Teste' };
    const corpo = { edicao: ed, modo: 'completo', origem: 'manual', validacao: { status: 'aprovada', pendencias: 0 }, resumo, pdfBase64: pdfMinimo('Jornal do Pregao 2.0 - teste de envio do PDF'), filename: 'jornal-do-pregao-teste.pdf' };
    const r1 = await post(corpo);
    console.log('envio real 1', JSON.stringify(r1));
    if (!r1.ok) throw Error('envio real falhou: ' + (r1.motivo || '') + ' ' + (r1.descricao || ''));
    const r2 = await post(corpo);
    console.log('envio real 2 (deve ser duplicado)', JSON.stringify(r2));
    if (!r2.ok || (r2.enviados || []).length) throw Error('o reenvio repetiu mensagens');
  }
  const h = await fetch(BASE + '/historico').then(j);
  console.log('histórico', (h.envios || []).length, 'registros; último:', JSON.stringify((h.envios || [])[0] || null));
  if (!h.ok || JSON.stringify(h).match(/bot\d+:|api\.telegram\.org\/bot/)) throw Error('histórico indisponível ou expôs credencial');
})().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
