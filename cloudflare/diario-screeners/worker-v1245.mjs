/* v1245 — entrada do Worker na Cloudflare: o mesmo index.mjs + ponto de entrada interno InternoV1245,
 * alcançável só por ligação de serviço (diario-radar), nunca pela internet. Separado do index.mjs porque
 * 'cloudflare:workers' não existe no Node (testes). */
import {WorkerEntrypoint} from 'cloudflare:workers';
import {cotacoesProfitV1245} from './interno-v1245.mjs';
export * from './index.mjs';
export {default} from './index.mjs';
export class InternoV1245 extends WorkerEntrypoint{
 async cotacoesProfit(uids){return cotacoesProfitV1245(this.env.PROFIT_QUOTES,uids)}
}
