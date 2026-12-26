#!/usr/bin/env python3
"""Ponte MetaTrader 5 (Exness) -> Diário de Trader. SOMENTE LEITURA.

Lê do MetaTrader 5 aberto neste PC e manda para a sua conta do Diário, na Cloudflare:
  1) Conta e posições abertas -> /v1/records/conta_mt5
  2) Operações encerradas     -> /v1/records/operacoes_mt5
  3) Fiscal do stop: guarda o primeiro stop e avisa se ele for afastado ou retirado (v1738)

Este programa não tem nenhuma função de enviar, alterar ou fechar ordem (tests/v1721-ponte-exness.test.cjs trava isso).
A senha do MetaTrader nunca é pedida nem lida: a ponte usa a conta que já estiver aberta no terminal.
"""
from __future__ import annotations

import getpass
import hashlib
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

PONTE_VERSAO = 1738
BASE_DIR = Path(__file__).resolve().parent
SESSAO_FILE = BASE_DIR / "sessao_ponte_mt5.json"
ESTADO_FILE = BASE_DIR / "estado_ponte_mt5.json"

AUTH_URL = os.environ.get("DIARIO_AUTH_URL", "https://vdzwydizostutukppcsj.supabase.co").rstrip("/")
AUTH_KEY = os.environ.get("DIARIO_AUTH_KEY", "sb_publishable_LjeuewTU7OjYrNiRzM2nJQ_iAa9UCkC")
CF_RECORDS_URL = "https://diario-sync.lucianosilva43567.workers.dev/v1/records"
# Só estas corretoras entram no Forex do diário. Outra: set MT5_CORRETORAS=exness,nome
CORRETORAS = [c.strip().lower() for c in os.environ.get("MT5_CORRETORAS", "exness").split(",") if c.strip()]

LEITURA_S = 5.0            # leitura do MT5, dentro do PC: não gasta nuvem
ENVIO_COM_POSICAO_S = 20.0  # com posição aberta: até 4.320 envios em 24 h
SEM_STOP_S = 120.0         # aberta há 2 min sem stop: avisa uma vez
ENVIO_PARADO_S = 600.0      # sem posição: um sinal de vida a cada 10 min (e na hora, se algo mudar)
LOTE = 40


_ultima_msg = ""


def log(msg: str) -> None:
    global _ultima_msg
    if msg == _ultima_msg:  # o mesmo aviso não se repete a cada tentativa
        return
    _ultima_msg = msg
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}", flush=True)


# ---------- contas puras (testadas sem o MetaTrader) ----------
def g(o: Any, campo: str, padrao: Any = 0) -> Any:
    v = o.get(campo) if isinstance(o, dict) else getattr(o, campo, None)
    return padrao if v is None else v


def simbolo(raw: str) -> str:
    """EURUSDm, XAUUSDc -> EURUSD, XAUUSD (a Exness põe uma letra minúscula no fim, por tipo de conta)."""
    s = re.sub(r"[^A-Za-z0-9]", "", str(raw or ""))
    return re.sub(r"(?<=[A-Z0-9])[a-z]$", "", s).upper()


def iso(seg: float, desvio_s: int = 0) -> str:
    return datetime.fromtimestamp(float(seg) - desvio_s, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def desvio_servidor(ticks: list[float], agora: float) -> int:
    """Hora do servidor menos UTC, em segundos. A Exness usa GMT+0; só corrige se um tique vier do 'futuro'."""
    frente = max([t for t in ticks if t], default=0) - agora
    return int(round(frente / 1800) * 1800) if 600 < frente < 15 * 3600 else 0


def id_conta(login: Any, servidor: str) -> str:
    return "c" + hashlib.sha256(f"{login}|{servidor}".encode()).hexdigest()[:12]


def fator_moeda(moeda: str) -> tuple[str, float]:
    """Conta em centavos de dólar (USC) vira dólar."""
    m = str(moeda or "").upper()
    return ("USD", 0.01) if m in ("USC", "USX") else (m, 1.0)


def vigiar(v: dict | None, p: Any, agora: float, desvio_s: int = 0) -> tuple[dict, str | None]:
    """Fiscal do stop: compara o stop de agora com o primeiro stop da posição. Só lê; não mexe em ordem.

    ini = primeiro stop do lado da perda; mov = [[hora UTC, stop ou 0]] quando passa do original ou some.
    Apertar o stop ou levar para o lucro não conta. Devolve o aviso: 'retirou', 'afastou', 'sem' ou None.
    """
    lado = 1 if int(g(p, "type")) == 0 else -1
    ent, sl, px = float(g(p, "price_open")), float(g(p, "sl")), float(g(p, "price_current"))
    novo = v is None
    v = dict(v or {"ini": 0, "pior": px, "mov": [], "aviso": "", "tarde": None, "desde": agora})
    aberta_s = max(0.0, agora - (float(g(p, "time")) - desvio_s))
    v["ate"] = agora
    if novo:
        v["inteira"] = aberta_s <= 60  # a ponte viu a posição desde o começo
    if px > 0:
        v["pior"] = min(v["pior"], px) if lado == 1 else max(v["pior"], px)
    if not v["ini"]:
        if sl and (ent - sl) * lado > 0:
            v["ini"], v["tarde"], v["ultimo"], v["aviso"] = sl, round(aberta_s), sl, ""
        elif not sl and aberta_s >= SEM_STOP_S and v["aviso"] != "sem":
            v["aviso"] = "sem"
            return v, "sem"
        return v, None
    if sl == v.get("ultimo", v["ini"]):
        return v, None
    v["ultimo"] = sl
    folga = abs(ent - v["ini"]) * 0.01  # 1% do risco: arredondamento não é stop mexido
    ruim = lambda x: not x or (v["ini"] - x) * lado > folga
    pior_que_antes = ruim(sl)
    if not pior_que_antes and not v["mov"]:
        return v, None  # stop apertado ou no lucro: nada a registrar
    if not pior_que_antes and not ruim(v["mov"][-1][1]):
        return v, None  # já estava de volta no lugar: apertar mais não é notícia
    v["mov"] = (v["mov"][:1] + v["mov"][1:][-18:] + [[iso(agora), round(sl, 6)]])
    if not pior_que_antes:
        return v, None  # voltou para o lugar
    return v, "afastou" if sl else "retirou"


def tocou_original(v: dict, lado_compra: bool, saida: float, barras: list[Any], ponto: float) -> bool:
    """O preço passou pelo stop original depois que ele foi mexido? barras = 1 min do trecho; a venda fecha no preço de compra (com spread)."""
    ini = v["ini"]
    if lado_compra:
        return min([v["pior"], saida] + [float(b["low"]) for b in barras]) <= ini
    return max([v["pior"], saida] + [float(b["high"]) + float(b["spread"]) * ponto for b in barras]) >= ini


def texto_aviso(tipo: str, p: Any, v: dict) -> tuple[str, str]:
    nome = f"{simbolo(g(p, 'symbol', ''))} ({'compra' if int(g(p, 'type')) == 0 else 'venda'})"
    fmt = lambda x: f"{float(x):.6f}".rstrip("0").rstrip(".").replace(".", ",")
    if tipo == "retirou":
        return f"🛑 Você tirou o stop de {nome}", f"O stop original era {fmt(v['ini'])}. Coloque de volta agora, antes de olhar o preço."
    if tipo == "afastou":
        return f"🛑 Você afastou o stop de {nome}", f"Era {fmt(v['ini'])} e agora está em {fmt(g(p, 'sl'))}. O combinado na entrada era o primeiro."
    return f"⚠️ {nome} está sem stop", "A posição está aberta há mais de 2 minutos sem stop. Coloque um agora."


def avisar_no_pc(titulo: str, corpo: str) -> None:
    """Janela por cima de tudo no PC, na hora. O celular recebe o mesmo aviso em até 5 minutos."""
    log(f"{titulo}. {corpo}")
    if os.name != "nt":
        return
    import ctypes
    import threading
    threading.Thread(target=lambda: ctypes.windll.user32.MessageBoxW(0, corpo, titulo, 0x30 | 0x1000 | 0x10000), daemon=True).start()


def montar_operacoes(deals: list[Any], ordens: list[Any], conta: str, moeda_conta: str,
                     stops: dict[str, float] | None = None, desvio_s: int = 0,
                     vigias: dict[str, dict] | None = None) -> tuple[list[dict], int]:
    """Junta os negócios de cada posição JÁ ENCERRADA em uma operação.

    Resultado = lucro + swap + comissão + taxa de todos os negócios da posição, como o MetaTrader soma.
    Fechamento parcial só entra quando a posição zera. Posição incompleta é contada, nunca estimada.
    """
    stops = stops or {}
    moeda, fat = fator_moeda(moeda_conta)
    grupos: dict[int, list[Any]] = {}
    for d in deals:
        pid = int(g(d, "position_id"))
        if pid and int(g(d, "type", 99)) in (0, 1):
            grupos.setdefault(pid, []).append(d)
    por_ordem: dict[int, list[Any]] = {}
    for o in ordens:
        por_ordem.setdefault(int(g(o, "position_id")), []).append(o)
    saida: list[dict] = []
    puladas = 0
    for pid, ds in grupos.items():
        ds.sort(key=lambda d: (int(g(d, "time_msc") or g(d, "time") * 1000), int(g(d, "ticket"))))
        ent = [d for d in ds if int(g(d, "entry", -1)) == 0]
        sai = [d for d in ds if int(g(d, "entry", -1)) in (1, 3)]
        if not sai:
            continue  # ainda aberta
        v_ent = sum(float(g(d, "volume")) for d in ent)
        v_sai = sum(float(g(d, "volume")) for d in sai)
        if not ent or any(int(g(d, "entry", -1)) == 2 for d in ds) or v_sai > v_ent + 1e-6:
            puladas += 1
            continue
        if v_ent - v_sai > 1e-6:
            continue  # parcial: espera zerar
        p_ent = sum(float(g(d, "price")) * float(g(d, "volume")) for d in ent) / v_ent
        p_sai = sum(float(g(d, "price")) * float(g(d, "volume")) for d in sai) / v_sai
        bruto = sum(float(g(d, "profit")) for d in ds)
        extras = sum(float(g(d, c)) for d in ds for c in ("commission", "swap", "fee"))
        os_pos = sorted(por_ordem.get(pid, []), key=lambda o: int(g(o, "time_setup_msc") or g(o, "time_setup") * 1000))
        compra = int(g(ent[0], "type")) == 0
        abre = [o for o in os_pos if int(g(o, "ticket")) in {int(g(d, "order")) for d in ent}]
        stop = float(stops.get(str(pid)) or next((g(o, "sl") for o in abre if float(g(o, "sl"))), 0) or 0)
        alvo = float(next((g(o, "tp") for o in abre if float(g(o, "tp"))), 0) or 0)
        risco = None
        # Só é risco se o stop está do lado da perda; o valor por ponto sai do resultado real da operação.
        if stop and (p_ent - stop) * (1 if compra else -1) > 0 and abs(p_sai - p_ent) > 1e-9 and abs(bruto) > 0:
            risco = abs(bruto) * abs(p_ent - stop) / abs(p_sai - p_ent) * fat
        chave = "mt" + hashlib.sha256(f"{conta}|{pid}".encode()).hexdigest()[:14]
        op: dict[str, Any] = {
            "id": chave, "conta": conta, "ativo": simbolo(g(ent[0], "symbol", "")), "lado": "C" if compra else "V",
            "lotes": round(v_ent, 4), "entrada": round(p_ent, 6), "saida": round(p_sai, 6),
            "abertura": iso(g(ent[0], "time"), desvio_s), "fechamento": iso(g(sai[-1], "time"), desvio_s),
            "moeda": moeda, "resultado": round((bruto + extras) * fat, 2), "custos": round(-extras * fat, 2),
            "parciais": len(sai), "importado": False,
        }
        if stop:
            op["stop"] = round(stop, 6)
        v = (vigias or {}).get(str(pid))
        if v:
            fim = float(g(sai[-1], "time")) - desvio_s
            op["fiscal"] = {"inteira": bool(v.get("inteira")) and abs(fim - v.get("ate", 0)) <= 60, "tarde": v.get("tarde"),
                            "mov": v.get("mov", []), "tocou": v.get("tocou")}
        if alvo:
            op["alvo"] = round(alvo, 6)
        if risco:
            op["risco"] = round(risco, 2)
        saida.append(op)
    saida.sort(key=lambda o: o["fechamento"])
    return saida, puladas


def montar_conta(info: Any, posicoes: list[Any], conta: str, desvio_s: int = 0, alertas: list[dict] | None = None) -> dict:
    moeda, fat = fator_moeda(g(info, "currency", ""))
    v = lambda c: round(float(g(info, c)) * fat, 2)
    return {
        "alertas": (alertas or [])[-5:],
        "conta": conta, "corretora": str(g(info, "company", "") or "MetaTrader")[:60],
        "final": str(g(info, "login", ""))[-3:],  # só os 3 últimos números saem do PC
        "real": int(g(info, "trade_mode", 0)) == 2, "moeda": moeda, "alavancagem": int(g(info, "leverage")),
        "saldo": v("balance"), "patrimonio": v("equity"), "margem": v("margin"), "livre": v("margin_free"),
        "aberto": v("profit"),
        "posicoes": [{
            "ativo": simbolo(g(p, "symbol", "")), "lado": "C" if int(g(p, "type")) == 0 else "V",
            "lotes": round(float(g(p, "volume")), 4), "entrada": g(p, "price_open"), "agora": g(p, "price_current"),
            "stop": g(p, "sl") or None, "alvo": g(p, "tp") or None,
            "resultado": round((float(g(p, "profit")) + float(g(p, "swap"))) * fat, 2), "abertura": iso(g(p, "time"), desvio_s),
        } for p in posicoes[:60]],
        "versao": PONTE_VERSAO,
    }


def deve_enviar(novo: dict, ultimo: dict | None, passou_s: float) -> bool:
    if ultimo is None:
        return True
    # Abriu, fechou, mudou stop/alvo, saldo ou chegou operação: vai na hora.
    forma = lambda c: (c["saldo"], c.get("fila"), [a["id"] for a in c.get("alertas", [])], [(p["ativo"], p["lado"], p["lotes"], p["entrada"], p["stop"], p["alvo"]) for p in c["posicoes"]])
    if forma(novo) != forma(ultimo):
        return True
    return passou_s >= (ENVIO_COM_POSICAO_S if novo["posicoes"] else ENVIO_PARADO_S)


# ---------- sessão do Diário (separada da ponte do Profit, para uma não derrubar o login da outra) ----------
class Sessao:
    def __init__(self) -> None:
        self.d = ler_json(SESSAO_FILE)

    def _post(self, tipo: str, corpo: dict) -> Any:
        import requests
        return requests.post(f"{AUTH_URL}/auth/v1/token?grant_type={tipo}",
                             headers={"apikey": AUTH_KEY, "Content-Type": "application/json"}, json=corpo, timeout=15)

    def _guardar(self, r: dict) -> None:
        self.d = {"access": r.get("access_token", ""), "refresh": r.get("refresh_token") or self.d.get("refresh", ""),
                  "vence": time.time() + max(120, int(r.get("expires_in") or 3600) - 180)}
        gravar_json(SESSAO_FILE, self.d)

    def token(self) -> str:
        if self.d.get("access") and time.time() < float(self.d.get("vence") or 0):
            return self.d["access"]
        if self.d.get("refresh"):
            r = self._post("refresh_token", {"refresh_token": self.d["refresh"]})
            if r.ok:
                self._guardar(r.json())
                return self.d["access"]
            if r.status_code not in (400, 401, 403):
                raise RuntimeError(f"login indisponível agora (HTTP {r.status_code})")
        print("\n=== Entre com a sua conta do DIÁRIO DE TRADER (não é a da Exness) ===")
        email = input("E-mail: ").strip()
        r = self._post("password", {"email": email, "password": getpass.getpass("Senha (não aparece ao digitar): ")})
        if not r.ok:
            raise SystemExit(f"Não consegui entrar (HTTP {r.status_code}). Confira o e-mail e a senha.")
        self._guardar(r.json())
        log("Login do Diário feito.")
        return self.d["access"]


def ler_json(p: Path) -> dict:
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
        return d if isinstance(d, dict) else {}
    except Exception:
        return {}


def gravar_json(p: Path, d: dict) -> None:
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(d), encoding="utf-8")
    tmp.replace(p)


def enviar(sessao: Sessao, colecao: str, linhas: list[dict]) -> None:
    import requests
    r = requests.post(f"{CF_RECORDS_URL}/{colecao}", json=linhas, timeout=20, headers={
        "Authorization": f"Bearer {sessao.token()}", "Prefer": "resolution=merge-duplicates"})
    if not r.ok:
        raise RuntimeError(f"{colecao}: HTTP {r.status_code} {r.text[:120]}")


def mt5_aberto() -> bool:
    """O pacote do MetaTrader abre o terminal sozinho; aqui só se conecta se você já o abriu."""
    if os.name != "nt":
        return True
    import subprocess
    try:
        saida = subprocess.run(["tasklist", "/FI", "IMAGENAME eq terminal64.exe", "/NH"], capture_output=True, timeout=10).stdout
        return b"terminal64.exe" in saida.lower()
    except Exception:
        return True


def conectar(mt5: Any) -> Any:
    """Devolve a conta aberta no terminal, ou None com o motivo no log."""
    if not mt5_aberto():
        log("O MetaTrader 5 está fechado. Abra e entre na conta Exness; a ponte continua sozinha.")
        return None
    caminho = os.environ.get("MT5_CAMINHO")  # só para quem tem mais de um MT5 instalado
    if not (mt5.initialize(caminho) if caminho else mt5.initialize()):
        log(f"MetaTrader 5 não respondeu ({mt5.last_error()}). Abra o MT5 e entre na conta.")
        return None
    info = mt5.account_info()
    if info is None or not info.login:
        log("O MT5 está aberto, mas sem conta conectada. Entre na conta Exness.")
        return None
    nome = f"{info.company} {info.server}".lower()
    if not any(c in nome for c in CORRETORAS):
        log(f"Conta de outra corretora ({info.company}): não vai para o diário.")
        return None
    return info


def conferir_toque(mt5: Any, deals: Any, vig: dict[str, dict], desvio_s: int) -> None:
    """Só para posição encerrada com stop mexido: vê nas velas de 1 minuto se o stop original teria sido acionado."""
    for pid, v in vig.items():
        if not v.get("mov") or v.get("tocou") is not None:
            continue
        ds = [d for d in deals if str(g(d, "position_id")) == pid]
        sai = [d for d in ds if int(g(d, "entry", -1)) in (1, 3)]
        ent = [d for d in ds if int(g(d, "entry", -1)) == 0]
        if not sai or not ent:
            continue
        fim, compra = float(g(sai[-1], "time")), int(g(ent[0], "type")) == 0
        de = datetime.strptime(v["mov"][0][0], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp() + desvio_s
        inicio = int(de // 60) * 60  # antes de mexer, o stop ainda protegia: o minuto inteiro pode entrar
        barras = mt5.copy_rates_range(g(ent[0], "symbol", ""), mt5.TIMEFRAME_M1, datetime.fromtimestamp(inicio, timezone.utc), datetime.fromtimestamp(fim, timezone.utc))
        ficha = mt5.symbol_info(g(ent[0], "symbol", ""))
        if barras is None or ficha is None:
            # sem velas, só dá para afirmar que tocou; o contrário fica em aberto
            v["tocou"] = True if tocou_original(v, compra, float(g(sai[-1], "price")), [], 0) else None
            continue
        # a vela do minuto da saída pode seguir depois dela: fica de fora (o preço da saída já entra)
        uteis = [b for b in barras if float(b["time"]) + 60 <= fim]
        v["tocou"] = tocou_original(v, compra, float(g(sai[-1], "price")), uteis, float(ficha.point))


def main() -> None:
    print("=" * 60 + f"\n  PONTE EXNESS (MetaTrader 5) v{PONTE_VERSAO} · SOMENTE LEITURA\n" + "=" * 60)
    try:
        import MetaTrader5 as mt5  # type: ignore
        import requests  # noqa: F401
    except ImportError as e:
        raise SystemExit(f"Falta um pacote ({e.name}). Rode o INSTALAR_E_INICIAR.bat.")
    sessao = Sessao()
    sessao.token()
    estado = ler_json(ESTADO_FILE)  # {conta: {enviadas:[ids], stops:{posição: primeiro stop visto}}}
    ultimo: dict[str, dict] = {}
    quando: dict[str, float] = {}
    total_antes: dict[str, int] = {}
    espera = LEITURA_S
    while True:
        try:
            info = conectar(mt5)
            if info is None:
                espera = 30.0
            else:
                conta = id_conta(info.login, info.server)
                est = estado.setdefault(conta, {"enviadas": [], "stops": {}})
                pos_raw = mt5.positions_get()
                if pos_raw is None:
                    raise RuntimeError(f"posições indisponíveis {mt5.last_error()}")
                pos = list(pos_raw)
                ticks = [getattr(mt5.symbol_info_tick(s), "time", 0) for s in {p.symbol for p in pos}]
                desvio = desvio_servidor(ticks, time.time())
                mudou = False
                for p in pos:
                    if p.sl and str(p.identifier) not in est["stops"]:
                        est["stops"][str(p.identifier)] = p.sl
                        mudou = True
                vig = est.setdefault("vig", {})
                for p in pos:
                    pid, antes = str(p.identifier), vig.get(str(p.identifier))
                    vig[pid], tipo = vigiar(antes, p, time.time(), desvio)
                    chave = lambda x: x and (x["ini"], x["aviso"], len(x["mov"]))
                    if chave(antes) != chave(vig[pid]):
                        mudou = True
                    if tipo:
                        titulo, corpo = texto_aviso(tipo, p, vig[pid])
                        marca = hashlib.sha256(f"{conta}|{pid}|{tipo}|{len(vig[pid]['mov'])}".encode()).hexdigest()[:14]
                        est["alertas"] = (est.get("alertas", []) + [{"id": marca, "em": iso(time.time()), "titulo": titulo, "corpo": corpo}])[-5:]
                        avisar_no_pc(titulo, corpo)
                de, ate = datetime(2010, 1, 1, tzinfo=timezone.utc), datetime.now(timezone.utc) + timedelta(days=2)
                total = mt5.history_deals_total(de, ate)
                if total is not None and total != total_antes.get(conta) and info.trade_mode == 2:
                    deals, ordens = mt5.history_deals_get(de, ate), mt5.history_orders_get(de, ate)
                    if deals is None or ordens is None:
                        raise RuntimeError(f"histórico indisponível {mt5.last_error()}")
                    conferir_toque(mt5, deals, vig, desvio)
                    ops, puladas = montar_operacoes(list(deals), list(ordens), conta, info.currency, est["stops"], desvio, vig)
                    ja = set(est["enviadas"])
                    novas = [o for o in ops if o["id"] not in ja]
                    for i in range(0, len(novas), LOTE):
                        parte = novas[i:i + LOTE]
                        enviar(sessao, "operacoes_mt5", parte)
                        est["enviadas"] += [o["id"] for o in parte]
                        gravar_json(ESTADO_FILE, estado)
                    if novas:
                        log(f"{len(novas)} operação(ões) encerrada(s) enviada(s) ao diário.")
                    if puladas:
                        log(f"{puladas} posição(ões) com histórico incompleto ficaram de fora.")
                    abertas = {str(p.identifier) for p in pos}
                    est["vig"] = {k: x for k, x in vig.items() if k in abertas}
                    mudou = True
                    total_antes[conta] = total
                if mudou:
                    gravar_json(ESTADO_FILE, estado)
                atual = montar_conta(info, pos, conta, desvio, est.get("alertas"))
                atual["fila"] = len(est["enviadas"])  # o app só busca operações quando este número muda
                agora = time.time()
                if deve_enviar(atual, ultimo.get(conta), agora - quando.get(conta, 0)):
                    enviar(sessao, "conta_mt5", [{**atual, "em": iso(agora)}])
                    if conta not in ultimo:
                        log(f"Conta final {atual['final']} ({'real' if atual['real'] else 'DEMO: operações não entram no diário'}) conectada.")
                    ultimo[conta], quando[conta] = atual, agora
                espera = LEITURA_S
        except KeyboardInterrupt:
            break
        except SystemExit:
            raise
        except Exception as e:  # rede ou terminal: tenta de novo, cada vez mais devagar
            espera = min(300.0, max(15.0, espera * 2))
            log(f"Aviso: {e}. Nova tentativa em {int(espera)} s.")
        try:
            time.sleep(espera)
        except KeyboardInterrupt:
            break
    mt5.shutdown()
    log("Ponte encerrada.")


if __name__ == "__main__":
    sys.exit(main())
