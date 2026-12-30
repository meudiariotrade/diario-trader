/* v1245 — entrada do Worker na Cloudflare: o mesmo index.mjs + ponto de entrada interno InternoV1245,
 * alcançável só por ligação de serviço (diario-radar e, desde a v1316, diario-trader), nunca pela internet. Separado do index.mjs porque
 * 'cloudflare:workers' não existe no Node (testes). */
import {WorkerEntrypoint} from 'cloudflare:workers';
import {cotacoesProfitV1245} from './interno-v1245.mjs';
import {leituraMacroV1316,leituraSemanaV1317} from './conselho-macro-v1316.mjs';
import {gerarAulaGeoV1806} from './aula-geopolitica-v1806.mjs';
export * from './index.mjs';
export {default} from './index.mjs';
export class InternoV1245 extends WorkerEntrypoint{
 async cotacoesProfit(uids){return cotacoesProfitV1245(this.env.PROFIT_QUOTES,uids)}
 // v1316: leitura do Schwartz/Munger para o alerta "Saiu o dado" (só pela ligação de serviço do diario-trader)
 async leituraMacro(payload,numeros){return leituraMacroV1316(this.env,payload,numeros)}
 // v1317: leitura do Dalio para a semana global da Revista do Fim de Semana
 async leituraSemana(payload,numeros){return leituraSemanaV1317(this.env,payload,numeros)}
 // v1806: aula automática de geopolítica (Financial Academy › Aulas), pedida pelo cron do diario-trader
 async aulaGeopolitica(payload){return gerarAulaGeoV1806(this.env,payload)}
}
