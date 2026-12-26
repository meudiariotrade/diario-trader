/* v1245 — entrada do Worker na Cloudflare: o mesmo index.mjs + ponto de entrada interno InternoV1245,
 * alcançável só por ligação de serviço (diario-radar), nunca pela internet. Separado do index.mjs porque
 * 'cloudflare:workers' não existe no Node (testes). */
import {WorkerEntrypoint} from 'cloudflare:workers';
import {gradeOpcoesV1245,fluxoAcoesV1728,alertasStopV1741} from './interno-v1245.mjs';
import {lerTodosEstudosAlertasV1501,gravarEstadoEstudosV1501} from './estudos-alertas-v1501.mjs';
export * from './index.mjs';
export {default} from './index.mjs';
export class InternoV1245 extends WorkerEntrypoint{
 async gradeOpcoes(uids,desdeIso){return gradeOpcoesV1245(this.env.DB,uids,desdeIso)}
 async fluxoAcoes(uids,dia){return fluxoAcoesV1728(this.env.DB,uids,dia)}
 async alertasStop(uids,desdeIso){return alertasStopV1741(this.env.DB,uids,desdeIso)}
 /* v1501: alertas de Meus Estudos para o cron do diario-radar (só leitura da lista; o estado volta por aqui). */
 async estudosAlertas(limite){return lerTodosEstudosAlertasV1501(this.env.FILES_KV,Math.max(1,Math.min(Number(limite)||50,200)))}
 async estudosAlertasEstado(uid,estado){return gravarEstadoEstudosV1501(this.env.FILES_KV,uid,estado)}
}
