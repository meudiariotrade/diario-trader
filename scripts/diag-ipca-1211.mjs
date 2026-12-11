// Diagnóstico somente leitura (GET): fontes oficiais do IPCA de nov/2026.
const j = async (u) => { const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } }); const t = await r.text(); return r.status + ' ' + t.slice(0, 900); };
(async () => {
  for (const u of [
    'https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/63,2265/p/last%202',
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados/ultimos/2?formato=json',
    'https://api.bcb.gov.br/dados/serie/bcdata.sgs.13522/dados/ultimos/2?formato=json',
    'https://servicodados.ibge.gov.br/api/v3/agregados/1737/periodos/-2/variaveis/63%7C2265?localidades=N1[all]',
  ]) { try { console.log(u, '\n', await j(u)); } catch (e) { console.log(u, 'ERRO', e.message); } }
})();
