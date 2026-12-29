#!/usr/bin/env python3
"""Ponte Profit -> Cloudflare (100% Cloudflare · Zero escrita no Supabase).

Lê dados em tempo real do Profit (RTD COM no Windows) e envia 100% pela Cloudflare:
  1) Cotações ao vivo   -> POST https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/profit-quotes
  2) Candles 1m Replay  -> POST https://diario-sync.lucianosilva43567.workers.dev/v1/profit-candles
  3) Fluxo de Ações     -> POST https://diario-sync.lucianosilva43567.workers.dev/v1/records/fluxo_acoes
  4) Grade de Opções    -> POST https://diario-sync.lucianosilva43567.workers.dev/v1/records/opcoes_grade

Requisitos no Windows:
  - Python 3.10+
  - Profit aberto com RTD ativado (Ferramentas -> Exportar em Tempo Real -> RTD)
  - Pacotes: pywin32, requests (instalados automaticamente pelo INSTALAR_E_INICIAR.bat)
"""

from __future__ import annotations

import csv
import getpass
import hashlib
import json
import os
import re
import time
import unicodedata
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

try:
    import requests
except ImportError:
    raise SystemExit("Pacote 'requests' ausente. Execute INSTALAR_E_INICIAR.bat para instalar automaticamente.")

# v1501: versão desta ponte. Vai junto com as cotações; o app compara com a versão atual e avisa quando estiver antiga.
# v1651: aviso claro quando o Python da Microsoft Store não acha o RTD do Profit.
PONTE_VERSAO = 1778

BASE_DIR = Path(__file__).resolve().parent
SESSAO_FILE = BASE_DIR / "sessao_ponte.json"
ATIVOS_FILE = BASE_DIR / "ativos_ponte.txt"
ATIVOS_AUTO_CACHE = BASE_DIR / "ativos_auto_cache.txt"
OPCOES_FILE = BASE_DIR / "opcoes_ponte.txt"
OPCOES_AUTO_CACHE = BASE_DIR / "opcoes_auto_cache.json"
FLUXO_ESTADO_FILE = BASE_DIR / "fluxo_estado.json"  # v1472: fluxo do dia guardado no PC (religar não zera)
RELATORIOS_DIR = Path(os.environ.get("PASTA_CSV_PROFIT") or (BASE_DIR / "relatorios_profit"))
PRINTS_DIR = Path(os.environ.get("PASTA_PRINTS_PROFIT") or (BASE_DIR / "prints_profit"))

# Auth (somente emissão/renovação do JWT da sua conta — ZERO escrita no banco Supabase)
AUTH_URL = os.environ.get("DIARIO_AUTH_URL", "https://vdzwydizostutukppcsj.supabase.co").rstrip("/")
AUTH_KEY = os.environ.get("DIARIO_AUTH_KEY", "sb_publishable_LjeuewTU7OjYrNiRzM2nJQ_iAa9UCkC")

# Endpoints 100% Cloudflare
CF_QUOTES_URL = "https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/profit-quotes"
CF_SCREENER_BR_URL = "https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/screeners?market=BR&snapshot=1&universe=1"
CF_CANDLES_URL = "https://diario-sync.lucianosilva43567.workers.dev/v1/profit-candles"
CF_RECORDS_URL = "https://diario-sync.lucianosilva43567.workers.dev/v1/records"
CF_DIARIO_URL = "https://diario-sync.lucianosilva43567.workers.dev/v1/diario"
CF_FILES_URL = "https://diario-sync.lucianosilva43567.workers.dev/v1/files"

TZ_BRT = timezone(timedelta(hours=-3))
INTERVALO_QUOTES_S = 2.5
INTERVALO_QUOTES_FECHADO_S = 30.0  # v1681: fora do pregão, 1 envio a cada 30 s (limite diário de pedidos da Cloudflare)
INTERVALO_CSV_S = 10.0
CSV_ESTADO_FILE = BASE_DIR / "trades_enviados.json"  # v1778: ligar a ponte de novo não manda os mesmos trades
CSV_DIAS = 7  # em Downloads e Documentos, só arquivo salvo nos últimos dias
INTERVALO_PRINTS_S = 10.0
INTERVALO_PEDIDOS_S = 12.0
INTERVALO_PEDIDOS_FECHADO_S = 60.0  # v1681
INTERVALO_FLUXO_S = 300.0  # v1256: 180 -> 300 s (limite diário de escritas do D1)
INTERVALO_OPCOES_S = 180.0  # v1256: 60 -> 180 s, e só ativos cuja grade mudou
INTERVALO_CANDLES_S = 180.0
MAX_LOTE_QUOTES = 250
MAX_LOTE_CANDLES = 60  # v1256: 100 -> 60 por envio (limite diário de escritas do D1)
MAX_NEGOCIOS_ENVIO = 40  # v1256: negócios sintéticos por envio (antes 120)
OPCOES_CACHE_TTL_S = 12 * 3600
# v1295: opções de todo o universo do Research (176 empresas). As 24 da base seguem com
# até 10 séries; as demais entram só se tiverem negócios, com até 4 séries cada, e a
# grade delas sobe a cada 10 min (limite diário de escritas do D1).
MAX_ATIVOS_OPCOES = 180
SERIES_POR_ATIVO_BASE = 16
SERIES_POR_ATIVO_EXT = 4
INTERVALO_OPCOES_EXT_S = 600.0
OPCOES_CACHE_VER = 1741
# v1741: séries negociadas no último pregão, do arquivo oficial da B3 (scripts/atualizar-opcoes-b3.mjs, todo dia útil)
OPCOES_B3_URL = "https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/dados-publicos/opcoes-b3"

# Mês de vencimento B3 por letra (Call A-L, Put M-X)
MES_CALL = {c: i + 1 for i, c in enumerate("ABCDEFGHIJKL")}
MES_PUT = {c: i + 1 for i, c in enumerate("MNOPQRSTUVWX")}

OPCOES_ATIVOS_BASE = (
    "PETR4", "VALE3", "BOVA11", "ITUB4", "BBAS3", "BBDC4",
    "PRIO3", "WEGE3", "ELET3", "RENT3", "SUZB3", "ABEV3",
    "B3SA3", "GGBR4", "EMBR3", "MGLU3", "CSNA3", "USIM5",
    "JBSS3", "BRAV3", "CMIG4", "BPAC11", "KLBN11", "EQTL3",
)
LETRAS_CALL = "ABCDEFGHIJKL"
LETRAS_PUT = "MNOPQRSTUVWX"


def _terceira_sexta(ano: int, mes: int) -> datetime:
    d = datetime(ano, mes, 1, tzinfo=TZ_BRT)
    # weekday(): 4 = sexta-feira
    delta = (4 - d.weekday()) % 7
    dia = 1 + delta + 14
    return datetime(ano, mes, dia, tzinfo=TZ_BRT)


def _proximos_vencimentos_b3(agora: datetime, qtd: int = 2) -> list[tuple[int, str]]:
    """Retorna [(mes, 'YYYY-MM-DD'), ...] dos próximos vencimentos mensais B3 (3ª sexta-feira)."""
    out: list[tuple[int, str]] = []
    ano, mes = agora.year, agora.month
    hoje_d = agora.date()
    while len(out) < qtd:
        v = _terceira_sexta(ano, mes)
        if v.date() >= hoje_d:
            out.append((mes, v.strftime("%Y-%m-%d")))
        mes += 1
        if mes > 12:
            mes = 1
            ano += 1
    return out

def _vertices_di_v1673(agora: datetime | None = None) -> list[str]:
    """v1673: vértices de janeiro do DI1 calculados pela data (antes fixos em F26, que já venceu)."""
    ano = (agora or datetime.now()).year
    return [f"DI1F{(ano + i) % 100:02d}" for i in range(1, 10)]


ATIVOS_PADRAO = [
    # v1673: índices da B3 em tempo real pelo Profit (antes o app usava o TradingView, com 15 min de atraso)
    "IBOV", "IBXX", "SMLL", "IFIX", "IDIV",
    # Futuros, Curva DI1 & Commodities B3 (contratos genéricos: o Profit acompanha a rolagem sozinho)
    "WINFUT", "WDOFUT", "INDFUT", "DOLFUT", "BITFUT", "WSPFUT",
    "CCMFUT", "BGIFUT", "ICFFUT", "SJCFUT",
    *_vertices_di_v1673(),
    # Blue chips B3
    "PETR4", "VALE3", "ITUB4", "BBDC4", "BBAS3", "WEGE3", "ABEV3", "RENT3",
    "SUZB3", "PRIO3", "B3SA3", "ELET3", "RADL3", "EQTL3", "SBSP3", "CPLE6",
    "GGBR4", "CSNA3", "EMBR3", "JBSS3", "VIVT3", "TIMS3", "UGPA3", "BBSE3",
    "CMIG4", "TAEE11", "KLBN11", "SANB11", "BPAC11", "ITSA4", "CPFE3",
    "POMO4", "INTB3", "VLID3", "MILS3", "LEVE3", "ALLD3",
    "CXSE3", "PSSA3", "SAPR11", "EGIE3", "ISAE4", "CSMG3",
    "MULT3", "FLRY3", "CYRE3", "DIRR3", "CURY3", "TOTS3",
    # ETFs B3
    "IVVB11", "BOVA11", "SMAL11", "WRLD11", "NASD11", "GOLD11", "DIVO11",
    "B5P211", "IMAB11", "HASH11",
    # FIIs líquidos
    "HGLG11", "MXRF11", "XPML11", "KNRI11", "KNCR11", "BTLG11", "VISC11", "XPLG11",
]


def log(msg: str) -> None:
    agora = datetime.now(TZ_BRT).strftime("%H:%M:%S")
    print(f"[{agora}] {msg}", flush=True)


def _norm_ticker(raw: Any) -> str:
    tk = str(raw or "").split("#", 1)[0].strip().upper()
    if tk.endswith(".SA"):
        tk = tk[:-3]
    return tk if tk and tk.isalnum() and 3 <= len(tk) <= 12 else ""


def carregar_ativos() -> list[str]:
    if not ATIVOS_FILE.exists():
        ATIVOS_FILE.write_text(
            "# Ativos extras opcionais (1 ticker por linha).\n"
            "# A ponte ja busca AUTOMATICAMENTE todos os ativos liquidos da B3 + sua carteira (ate 250)!\n"
            + "\n".join(ATIVOS_PADRAO)
            + "\n",
            encoding="utf-8",
        )
        log(f"Arquivo de ativos criado em {ATIVOS_FILE.name} ({len(ATIVOS_PADRAO)} ativos base).")
    ativos: list[str] = []
    for linha in ATIVOS_FILE.read_text(encoding="utf-8").splitlines():
        tk = _norm_ticker(linha)
        if tk and tk not in ativos:
            ativos.append(tk)
    return ativos[:MAX_LOTE_QUOTES]


def descobrir_ativos_automatico(auth: "AuthSession") -> list[str]:
    """Combina: ativos_ponte.txt + carteira/trades da Cloudflare D1 + universo B3 completo do app (até 250)."""
    combinados: list[str] = []
    vistos: set[str] = set()

    def add(tk_raw: Any) -> None:
        if len(combinados) >= MAX_LOTE_QUOTES:
            return
        tk = _norm_ticker(tk_raw)
        if tk and tk not in vistos:
            vistos.add(tk)
            combinados.append(tk)

    # 1) Manuais do usuário + Futuros/ETFs/FIIs base
    manuais = carregar_ativos()
    for tk in manuais:
        add(tk)
    for tk in ATIVOS_PADRAO:
        add(tk)

    # 2) Ativos da sua conta na Cloudflare D1 (carteira_cfg + operacoes_profit)
    conta_count = 0
    try:
        tok = auth.token()
        headers = {"Authorization": f"Bearer {tok}"}
        for colecao in ("carteira_cfg", "operacoes_profit"):
            try:
                r = requests.get(f"{CF_RECORDS_URL}/{colecao}", headers=headers, timeout=8)
                if not r.ok:
                    continue
                payload = r.json()
                rows = payload.get("rows") if isinstance(payload, dict) else (payload if isinstance(payload, list) else [])
                for row in rows or []:
                    if not isinstance(row, dict):
                        continue
                    for k in ("ativo", "ticker", "papel", "symbol"):
                        tk = _norm_ticker(row.get(k))
                        if tk and tk not in vistos and len(combinados) < MAX_LOTE_QUOTES:
                            add(tk)
                            conta_count += 1
                    # carteira_cfg pode guardar lista de ativos em campos JSON/array
                    for k in ("ativos", "tickers", "papeis"):
                        arr = row.get(k)
                        if isinstance(arr, list):
                            for item in arr:
                                tk = _norm_ticker(item.get("ticker") if isinstance(item, dict) else item)
                                if tk and tk not in vistos and len(combinados) < MAX_LOTE_QUOTES:
                                    add(tk)
                                    conta_count += 1
            except Exception:
                continue
    except Exception:
        pass

    # 3) Universo completo B3 do app via Cloudflare Screener (ordenado por liquidez)
    universo_count = 0
    try:
        r = requests.get(CF_SCREENER_BR_URL, timeout=12)
        if r.ok:
            data = r.json()
            u_rows = data.get("universe_rows") or data.get("rows") or []
            if isinstance(u_rows, list):
                def _liq(row: Any) -> float:
                    if not isinstance(row, dict):
                        return 0.0
                    for k in ("liq_diaria", "liquidez", "volume", "vol", "market_cap", "mkt_cap"):
                        v = to_float(row.get(k))
                        if v is not None and v > 0:
                            return v
                    return 0.0
                for row in sorted(u_rows, key=_liq, reverse=True):
                    if len(combinados) >= MAX_LOTE_QUOTES:
                        break
                    if not isinstance(row, dict):
                        continue
                    tk = _norm_ticker(row.get("ticker") or row.get("symbol") or row.get("ativo"))
                    if tk and tk not in vistos:
                        add(tk)
                        universo_count += 1
    except Exception as err:
        log(f"Aviso universo automático B3 (usando lista local): {err}")

    try:
        ATIVOS_AUTO_CACHE.write_text("\n".join(combinados) + "\n", encoding="utf-8")
    except Exception:
        pass

    log(
        f"Ativos automáticos carregados: {len(combinados)}/{MAX_LOTE_QUOTES} "
        f"(base/manual={len(manuais)}, conta D1=+{conta_count}, universo B3 Cloudflare=+{universo_count})."
    )
    return combinados


def carregar_opcoes() -> list[dict[str, Any]]:
    """Lê opcoes_ponte.txt no formato: ATIVO:CODIGO:STRIKE[:YYYY-MM-DD]
    Exemplo: PETR4:PETRL420:42.00:2026-12-18
    """
    if not OPCOES_FILE.exists():
        OPCOES_FILE.write_text(
            "# Grade de Opções extras (opcional — a ponte ja descobre opcoes liquidas automaticamente!)\n"
            "# Formato: ATIVO:CODIGO_OPCAO:STRIKE:VENCIMENTO(opcional YYYY-MM-DD)\n"
            "# Exemplo:\n"
            "# PETR4:PETRL420:42.00:2026-12-18\n",
            encoding="utf-8",
        )
        return []
    out: list[dict[str, Any]] = []
    for linha in OPCOES_FILE.read_text(encoding="utf-8").splitlines():
        raw = linha.split("#", 1)[0].strip().upper()
        if not raw:
            continue
        partes = [p.strip() for p in raw.split(":")]
        if len(partes) < 3:
            continue
        ativo, cod, k_str = partes[0], partes[1], partes[2]
        venc = partes[3] if len(partes) >= 4 else ""
        k = to_float(k_str)
        if not ativo or not cod or k is None or k <= 0:
            continue
        m_cod = re.match(r"^[A-Z0-9]{4}([A-X])\d+", cod)
        letra = m_cod.group(1) if m_cod else "A"
        tipo = "P" if letra in MES_PUT else "C"
        mes = MES_PUT.get(letra) or MES_CALL.get(letra) or datetime.now(TZ_BRT).month
        out.append({"ativo": ativo, "c": cod, "t": tipo, "k": k, "m": mes, "v": venc})
    return out


def universo_opcoes_research() -> list[str]:
    """v1295: base fixa + ações do universo do Research (Cloudflare Screener), por liquidez."""
    out: list[str] = list(OPCOES_ATIVOS_BASE)
    vistos: set[str] = set(out)
    try:
        r = requests.get(CF_SCREENER_BR_URL, timeout=12)
        if r.ok:
            data = r.json()
            u_rows = data.get("universe_rows") or data.get("rows") or []
            if isinstance(u_rows, list):
                def _liq(row: Any) -> float:
                    if not isinstance(row, dict):
                        return 0.0
                    for k in ("liq_diaria", "liquidez", "volume", "vol"):
                        v = to_float(row.get(k))
                        if v is not None and v > 0:
                            return v
                    return 0.0
                for row in sorted(u_rows, key=_liq, reverse=True):
                    if len(out) >= MAX_ATIVOS_OPCOES:
                        break
                    if not isinstance(row, dict):
                        continue
                    tk = _norm_ticker(row.get("ticker") or row.get("symbol") or row.get("ativo"))
                    # Só ações/units (opções listadas na B3); FIIs, BDRs e futuros ficam de fora.
                    if tk and tk not in vistos and re.match(r"^[A-Z]{4}(3|4|5|6|11)$", tk):
                        vistos.add(tk)
                        out.append(tk)
    except Exception as err:
        log(f"Aviso universo de opções (usando só a base): {err}")
    return out


def series_da_b3(ativo: str, linhas: list[Any], hoje_iso: str, limite: int) -> list[dict[str, Any]]:
    """v1741: séries mais negociadas no último pregão (arquivo oficial COTAHIST), em até 4 vencimentos."""
    ok = [x for x in linhas if isinstance(x, dict) and re.match(r"^[A-Z0-9]{4}[A-X]\d+(W\d)?$", str(x.get("c") or ""))
          and x.get("t") in ("C", "P") and (to_float(x.get("k")) or 0) > 0 and str(x.get("v") or "") >= hoje_iso]
    vencs = set(sorted({x["v"] for x in ok})[:4])
    ok = sorted((x for x in ok if x["v"] in vencs), key=lambda x: -(to_float(x.get("n")) or 0))[:limite]
    return [{"ativo": ativo, "c": x["c"], "t": x["t"], "k": float(x["k"]), "m": int(x["v"][5:7]), "v": x["v"]} for x in ok]


def descobrir_opcoes_automatico(manuais: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Escolhe as séries mais negociadas de cada ativo + mescla com as manuais.

    v1741: a lista vem do arquivo da B3 que o app publica todo dia. O site usado antes bloqueava a partir do 4º pedido
    seguido (HTTP 429) e a falha era engolida: só PETR4, VALE3 e BOVA11 atualizavam. Ativo que falhar fica à vista no log.
    """
    auto_list: list[dict[str, Any]] = []
    hoje_iso = datetime.now(TZ_BRT).strftime("%Y-%m-%d")
    guardadas: list[dict[str, Any]] = []
    usar_cache = False
    try:
        cache = json.loads(OPCOES_AUTO_CACHE.read_text(encoding="utf-8"))
        guardadas = [x for x in cache.get("opcoes") or [] if str(x.get("v") or "") >= hoje_iso]
        usar_cache = (int(cache.get("ver") or 0) >= OPCOES_CACHE_VER and bool(guardadas)
                      and time.time() - float(cache.get("ts") or 0) < OPCOES_CACHE_TTL_S)
    except Exception:
        pass

    if usar_cache:
        auto_list = guardadas
    else:
        sess = requests.Session()
        falhas: list[str] = []
        try:
            r = sess.get(f"{OPCOES_B3_URL}/indice.json", timeout=15)
            r.raise_for_status()
            com_opcoes = set((r.json().get("ativos") or {}).keys())
        except Exception as err:
            com_opcoes = set()
            log(f"Opções: lista da B3 fora do ar ({err}).")
        for ativo in [a for a in universo_opcoes_research() if a in com_opcoes]:
            base = ativo in OPCOES_ATIVOS_BASE
            linhas: list[Any] | None = None
            for tentativa in range(2):
                try:
                    r = sess.get(f"{OPCOES_B3_URL}/{ativo}.json", timeout=15)
                    r.raise_for_status()
                    linhas = r.json().get("series") or []
                    break
                except Exception:
                    time.sleep(1 + tentativa)
            if linhas is None:
                falhas.append(ativo)
                achou = [x for x in guardadas if x.get("ativo") == ativo]
            else:
                achou = series_da_b3(ativo, linhas, hoje_iso, SERIES_POR_ATIVO_BASE if base else SERIES_POR_ATIVO_EXT)
            auto_list += achou if base else [{**x, "ext": 1} for x in achou]
        if falhas:
            log(f"Opções: sem a lista de {', '.join(falhas[:12])}{'…' if len(falhas) > 12 else ''}.")
        if auto_list:
            try:
                # lista com falha vale só 30 min: a próxima abertura tenta de novo
                ts = time.time() - (OPCOES_CACHE_TTL_S - 1800 if falhas else 0)
                OPCOES_AUTO_CACHE.write_text(json.dumps({"ver": OPCOES_CACHE_VER, "ts": ts, "opcoes": auto_list}, ensure_ascii=False), encoding="utf-8")
            except Exception:
                pass
        elif guardadas:
            auto_list = guardadas
            log(f"Opções: usando a última lista guardada ({len(auto_list)} séries).")

    # Mescla manuais (prioridade) + automáticas sem duplicar código
    finais: list[dict[str, Any]] = []
    vistos: set[str] = set()
    for item in [*manuais, *auto_list]:
        cod = str(item.get("c") or "").upper()
        if cod and cod not in vistos:
            vistos.add(cod)
            finais.append(item)
    log(f"Opções automáticas carregadas: {len(finais)} séries ({len(manuais)} manuais + {len(auto_list)} automáticas).")
    return finais


class AuthSession:
    def __init__(self) -> None:
        self.access_token = ""
        self.refresh_token = ""
        self.expires_at = 0.0
        self.email = ""
        self._carregar()

    def _carregar(self) -> None:
        if not SESSAO_FILE.exists():
            return
        try:
            d = json.loads(SESSAO_FILE.read_text(encoding="utf-8"))
            self.access_token = str(d.get("access_token") or "")
            self.refresh_token = str(d.get("refresh_token") or "")
            self.expires_at = float(d.get("expires_at") or 0)
            self.email = str(d.get("email") or "")
        except Exception:
            pass

    def _salvar(self) -> None:
        SESSAO_FILE.write_text(
            json.dumps(
                {
                    "email": self.email,
                    "access_token": self.access_token,
                    "refresh_token": self.refresh_token,
                    "expires_at": self.expires_at,
                },
                indent=2,
            ),
            encoding="utf-8",
        )

    def _aplicar_resposta(self, data: dict[str, Any], email_hint: str = "") -> None:
        self.access_token = str(data.get("access_token") or "")
        self.refresh_token = str(data.get("refresh_token") or self.refresh_token)
        expires_in = int(data.get("expires_in") or 3600)
        self.expires_at = time.time() + max(120, expires_in - 180)
        user = data.get("user") or {}
        self.email = str(user.get("email") or email_hint or self.email)
        self._salvar()

    def login_interativo(self) -> None:
        print("\n=== Login da conta Diário de Trader (salvo localmente) ===")
        email = input("E-mail da conta: ").strip()
        senha = getpass.getpass("Senha: ")
        r = requests.post(
            f"{AUTH_URL}/auth/v1/token?grant_type=password",
            headers={"apikey": AUTH_KEY, "Content-Type": "application/json"},
            json={"email": email, "password": senha},
            timeout=15,
        )
        if not r.ok:
            raise SystemExit(f"Falha no login (HTTP {r.status_code}): {r.text[:200]}")
        self._aplicar_resposta(r.json(), email)
        log(f"Login OK para {self.email}.")

    def renovar(self) -> bool:
        if not self.refresh_token:
            return False
        try:
            r = requests.post(
                f"{AUTH_URL}/auth/v1/token?grant_type=refresh_token",
                headers={"apikey": AUTH_KEY, "Content-Type": "application/json"},
                json={"refresh_token": self.refresh_token},
                timeout=15,
            )
            if not r.ok:
                return False
            self._aplicar_resposta(r.json())
            return True
        except Exception:
            return False

    def token(self) -> str:
        if self.access_token and time.time() < self.expires_at:
            return self.access_token
        if self.renovar():
            return self.access_token
        self.login_interativo()
        return self.access_token


def to_float(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, (int, float)):
        f = float(val)
        return f if f == f else None
    s = str(val).strip().replace("%", "").replace("R$", "").strip()
    if not s or s in ("-", "--", "N/A", "N/D"):
        return None
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        f = float(s)
        return f if f == f else None
    except ValueError:
        return None


FUTUROS_PREFIX = ("WIN", "WDO", "IND", "DOL", "DI1", "CCM", "BGI", "BIT", "WSP", "ISP", "DAP", "ICF", "SJC")


def bolsa_sufixo(tk: str) -> str:
    return "_F_0" if tk.startswith(FUTUROS_PREFIX) else "_B_0"


class ProfitRTDReader:
    """Leitor RTD nativo via comtypes (IRtdServer / IRTDUpdateEvent COM vtable) no Windows."""

    PROGIDS = ("rtdtrading.rtdserver", "ProfitRTD.RTDServer", "Nelogica.RTDServer")
    CAMPOS_ATIVO = ("ULT", "VAR", "ABE", "MAX", "MIN", "FEC", "NEG", "VOL", "DAT", "HOR", "OCP", "OVD", "QOC", "QOV")
    CAMPOS_OPCAO = ("ULT", "OCP", "OVD", "FEC", "NEG", "PEX", "IVP", "CAB", "QOC", "QOV", "VEN")

    def __init__(self, ativos: list[str], opcoes: list[dict[str, Any]]) -> None:
        self.ativos = ativos
        self.opcoes = list(opcoes)
        self.rtd = None
        self.cb_obj = None
        self.comtypes_mod = None
        self._next_tid = 1
        self._chamar_connect = None
        self.ultimo_tick_ts = time.time()
        self.topics: dict[int, tuple[str, str]] = {}
        self.dados: dict[str, dict[str, Any]] = {tk: {} for tk in ativos}
        for op in self.opcoes:
            self.dados.setdefault(op["c"], {})
        self._conectar()

    def _conectar(self) -> None:
        if os.name != "nt":
            raise RuntimeError("A leitura do Profit (RTD COM) requer Windows com Profit aberto.")
        try:
            import ctypes
            import comtypes
            import comtypes.automation
            import comtypes.client
            from comtypes import COMMETHOD, GUID, HRESULT
        except ImportError as exc:
            raise RuntimeError("Pacote comtypes não instalado. Execute INSTALAR_E_INICIAR.bat.") from exc

        self.comtypes_mod = comtypes
        comtypes.CoInitialize()

        # Interfaces oficiais Microsoft Excel RTD (IRTDUpdateEvent + IRtdServer)
        class IRTDUpdateEvent(comtypes.automation.IDispatch):
            _iid_ = GUID("{A43788C1-D91B-11D3-8F39-00C04F3651B8}")
            _idlflags_ = ["dual", "oleautomation"]
            _methods_ = [
                COMMETHOD([comtypes.dispid(10)], HRESULT, "UpdateNotify"),
                COMMETHOD([comtypes.dispid(11), "propget"], HRESULT, "HeartbeatInterval", (["out", "retval"], ctypes.POINTER(ctypes.c_long), "plRetVal")),
                COMMETHOD([comtypes.dispid(11), "propput"], HRESULT, "HeartbeatInterval", (["in"], ctypes.c_long, "plRetVal")),
                COMMETHOD([comtypes.dispid(12)], HRESULT, "Disconnect"),
            ]

        class IRtdServer(comtypes.automation.IDispatch):
            _iid_ = GUID("{EC0E6191-DB51-11D3-8F3E-00C04F3651B8}")
            _idlflags_ = ["dual", "oleautomation"]
            _methods_ = [
                COMMETHOD([comtypes.dispid(10)], HRESULT, "ServerStart", (["in"], ctypes.POINTER(IRTDUpdateEvent), "CallbackObject"), (["out", "retval"], ctypes.POINTER(ctypes.c_long), "pfRes")),
                COMMETHOD([comtypes.dispid(11)], HRESULT, "ConnectData", (["in"], ctypes.c_long, "TopicID"), (["in"], ctypes.POINTER(comtypes.automation._midlSAFEARRAY(comtypes.automation.VARIANT)), "Strings"), (["in", "out"], ctypes.POINTER(comtypes.automation.VARIANT_BOOL), "GetNewValues"), (["out", "retval"], ctypes.POINTER(comtypes.automation.VARIANT), "pvarOut")),
                COMMETHOD([comtypes.dispid(12)], HRESULT, "RefreshData", (["in", "out"], ctypes.POINTER(ctypes.c_long), "TopicCount"), (["out", "retval"], ctypes.POINTER(comtypes.automation._midlSAFEARRAY(comtypes.automation.VARIANT)), "parrayOut")),
                COMMETHOD([comtypes.dispid(13)], HRESULT, "DisconnectData", (["in"], ctypes.c_long, "TopicID")),
                COMMETHOD([comtypes.dispid(14)], HRESULT, "Heartbeat", (["out", "retval"], ctypes.POINTER(ctypes.c_long), "pfRes")),
                COMMETHOD([comtypes.dispid(15)], HRESULT, "ServerTerminate"),
            ]

        class RTDUpdateCallback(comtypes.COMObject):
            _com_interfaces_ = [IRTDUpdateEvent]

            def __init__(self) -> None:
                super().__init__()
                self._hb = 15000
                self.notified = False
                self.disconnected = False

            def UpdateNotify(self) -> int:
                self.notified = True
                return 0

            def _get_HeartbeatInterval(self) -> int:
                return self._hb

            def _set_HeartbeatInterval(self, val: int) -> None:
                self._hb = int(val)

            def Disconnect(self) -> int:
                self.disconnected = True
                return 0

        ultimo_erro = None
        for progid in self.PROGIDS:
            try:
                srv = comtypes.client.CreateObject(progid, interface=IRtdServer)
                self.rtd = srv
                log(f"Conectado ao servidor RTD do Profit ({progid}).")
                break
            except Exception as err:
                ultimo_erro = err
        if self.rtd is None:
            # v1651: -2147221005 = o Windows não acha a classe do RTD. Com o Python da Microsoft Store
            # (pasta WindowsApps) o registro do Profit fica invisível; com o python.org funciona.
            dica = ""
            if "-2147221005" in str(ultimo_erro) or "classe" in str(ultimo_erro).lower() or "class string" in str(ultimo_erro).lower():
                import sys
                pacote = False
                try:  # v1651: rodando dentro de um app da Store/MSIX (Python install manager ou Python da Store)?
                    n = ctypes.c_uint32(0)
                    pacote = ctypes.windll.kernel32.GetCurrentPackageFullName(ctypes.byref(n), None) != 15700
                except Exception:
                    pass
                if pacote or "windowsapps" in (sys.executable or "").lower():
                    dica = (" A ponte abriu pelo atalho 'python' do Windows (Python install manager ou Microsoft Store), "
                            "que roda isolado e não enxerga o RTD do Profit. Rode ATUALIZAR_PONTE.bat uma vez: "
                            "a ponte passa a abrir direto pelo python.exe instalado.")
                else:
                    dica = (" O Windows não achou o servidor RTD do Profit: ative o RTD no Profit "
                            "e, se seguir, reinstale o Profit.")
            raise RuntimeError(
                "Não consegui conectar ao RTD do Profit. "
                "Verifique se o Profit está aberto e com RTD ativo em "
                "Ferramentas -> Exportar em Tempo Real -> RTD. "
                f"Detalhe: {ultimo_erro}.{dica}"
            )

        self.cb_obj = RTDUpdateCallback()
        cb_ptr = self.cb_obj.QueryInterface(IRTDUpdateEvent)
        res_start = self.rtd.ServerStart(cb_ptr)
        log(f"RTD ServerStart OK (retorno={res_start}).")

        SA_VAR = comtypes.automation._midlSAFEARRAY(comtypes.automation.VARIANT)
        tid = 1
        iniciais = 0
        primeiro_erro = None
        modo_connect = [0]  # 0=auto, 1=(sa, True), 2=(byref(sa), True), 3=(byref(sa), byref(vb))

        def chamar_connect(topic_id: int, sym: str, campo: str) -> Any:
            sa = SA_VAR.from_param([sym, campo])
            if modo_connect[0] == 1:
                return self.rtd.ConnectData(topic_id, sa, True)
            if modo_connect[0] == 2:
                return self.rtd.ConnectData(topic_id, ctypes.byref(sa), True)
            if modo_connect[0] == 3:
                return self.rtd.ConnectData(topic_id, ctypes.byref(sa), ctypes.byref(comtypes.automation.VARIANT_BOOL(True)))
            last_exc: Exception | None = None
            for idx, fn in (
                (1, lambda: self.rtd.ConnectData(topic_id, sa, True)),
                (2, lambda: self.rtd.ConnectData(topic_id, ctypes.byref(sa), True)),
                (3, lambda: self.rtd.ConnectData(topic_id, ctypes.byref(sa), ctypes.byref(comtypes.automation.VARIANT_BOOL(True)))),
            ):
                try:
                    out = fn()
                    modo_connect[0] = idx
                    return out
                except Exception as exc:
                    last_exc = exc
            raise last_exc or RuntimeError("Falha em ConnectData")

        def _unwrap_com(v: Any) -> Any:
            if v is None or isinstance(v, (int, float, str, bool)):
                return v
            if hasattr(v, "value"):
                try:
                    return _unwrap_com(v.value)
                except Exception:
                    return v
            return v

        self._unwrap_com = _unwrap_com
        self._refresh_err_logged = False
        self._diag_logged = False
        amostra_connect: str | None = None

        def assinar(tk_destino: str, sym: str, campo: str) -> None:
            nonlocal tid, iniciais, primeiro_erro, amostra_connect
            try:
                res = chamar_connect(tid, sym, campo)
                raw_val = res[1] if isinstance(res, (tuple, list)) and len(res) >= 2 else res
                val = _unwrap_com(raw_val)
                self.topics[tid] = (tk_destino, campo)
                if amostra_connect is None and campo == "ULT":
                    amostra_connect = f"{tk_destino}.ULT={val!r}"
                s_val = "" if val is None else str(val).strip()
                if s_val and s_val not in ("...", "--", "-", "N/D", "N/A"):
                    self.dados[tk_destino][campo] = val
                    iniciais += 1
                tid += 1
            except Exception as err:
                if primeiro_erro is None:
                    primeiro_erro = err

        for tk in self.ativos:
            sym = f"{tk}{bolsa_sufixo(tk)}"
            for campo in self.CAMPOS_ATIVO:
                assinar(tk, sym, campo)
        for op in self.opcoes:
            cod = op["c"]
            sym = f"{cod}_B_0"
            for campo in self.CAMPOS_OPCAO:
                assinar(cod, sym, campo)

        if primeiro_erro is not None:
            log(f"Aviso ConnectData: {primeiro_erro}")
        self._next_tid = tid
        self._chamar_connect = chamar_connect
        comtypes.client.PumpEvents(0.25)
        log(f"Assinados {len(self.ativos)} ativos + {len(self.opcoes)} opções ({len(self.topics)} tópicos, {iniciais} valores iniciais).")
        if amostra_connect:
            log(f"Amostra inicial RTD: {amostra_connect}")

    def descobrir_opcoes_via_rtd(self) -> int:
        """Descobre séries reais de opções dos 24 ativos B3 direto no Profit RTD (sem depender de sites externos)."""
        if self.rtd is None or self._chamar_connect is None:
            return 0
        import comtypes.client

        unwrap = getattr(self, "_unwrap_com", lambda x: x)
        vencs = _proximos_vencimentos_b3(datetime.now(TZ_BRT), qtd=3)
        ja_tem = {op["c"] for op in self.opcoes}
        candidatos: list[dict[str, Any]] = []
        vistos_cand: set[str] = set()

        gigantes_div = {
            "PETR4", "VALE3", "ITUB4", "BBAS3", "BBDC4", "BOVA11",
            "PRIO3", "ABEV3", "B3SA3", "WEGE3", "ELET3", "RENT3",
            "SUZB3", "GGBR4", "EMBR3", "MGLU3",
        }
        for ativo in OPCOES_ATIVOS_BASE:
            spot = to_float((self.dados.get(ativo) or {}).get("ULT")) or to_float((self.dados.get(ativo) or {}).get("FEC"))
            if not spot or spot <= 0:
                continue
            raiz = ativo[:4]
            if ativo in gigantes_div and 5 <= spot <= 95:
                # Varredura fina (passo 0.1 = todos os códigos de 3 dígitos em ±12% do spot) para grade completa + dividendos
                k_min = max(1.0, spot * 0.88)
                k_max = spot * 1.12
                strikes = [round(x / 10.0, 2) for x in range(int(round(k_min * 10)), int(round(k_max * 10)) + 1)]
            else:
                if spot < 15:
                    passo = 0.25
                elif spot < 60:
                    passo = 0.5
                elif spot < 120:
                    passo = 1.0
                else:
                    passo = 2.0
                k_min = max(passo, spot * 0.85)
                k_max = spot * 1.15
                strikes = []
                k_cur = round(round(k_min / passo) * passo, 2)
                while k_cur <= k_max + 1e-6:
                    strikes.append(round(k_cur, 2))
                    k_cur = round(k_cur + passo, 2)

            for mes, venc_iso in vencs:
                letra_c = LETRAS_CALL[mes - 1]
                letra_p = LETRAS_PUT[mes - 1]
                for tipo, letra in (("C", letra_c), ("P", letra_p)):
                    for k in strikes:
                        sufixos: list[str] = []
                        if k < 10:
                            sufixos.append(str(int(round(k * 100))))
                            sufixos.append(str(int(round(k * 10))))
                        elif abs(k - round(k)) < 1e-6:
                            ki = int(round(k))
                            sufixos.append(str(ki * 10))
                            sufixos.append(str(ki))
                        else:
                            sufixos.append(str(int(round(k * 10))))
                        for suf in sufixos:
                            cod = f"{raiz}{letra}{suf}"
                            if cod in ja_tem or cod in vistos_cand:
                                continue
                            vistos_cand.add(cod)
                            candidatos.append({"ativo": ativo, "c": cod, "t": tipo, "k": k, "m": mes, "v": venc_iso})

        if not candidatos:
            return 0

        log(f"Procurando séries de opções ativas direto no Profit RTD ({len(OPCOES_ATIVOS_BASE)} ativos, {len(candidatos)} códigos)…")
        encontradas: list[dict[str, Any]] = []
        # Testa ULT + FEC em lotes rápidos no próprio Profit RTD
        probe_tids: list[tuple[int, int, dict[str, Any]]] = []
        for cand in candidatos:
            sym = f"{cand['c']}_B_0"
            t_ult = self._next_tid
            self._next_tid += 1
            t_fec = self._next_tid
            self._next_tid += 1
            try:
                r1 = self._chamar_connect(t_ult, sym, "ULT")
                v1 = to_float(unwrap(r1[1] if isinstance(r1, (tuple, list)) and len(r1) >= 2 else r1))
                r2 = self._chamar_connect(t_fec, sym, "FEC")
                v2 = to_float(unwrap(r2[1] if isinstance(r2, (tuple, list)) and len(r2) >= 2 else r2))
                if (v1 is not None and v1 > 0) or (v2 is not None and v2 > 0):
                    encontradas.append(cand)
                    self.dados.setdefault(cand["c"], {})
                    if v1 is not None and v1 > 0:
                        self.dados[cand["c"]]["ULT"] = v1
                    if v2 is not None and v2 > 0:
                        self.dados[cand["c"]]["FEC"] = v2
                    self.topics[t_ult] = (cand["c"], "ULT")
                    self.topics[t_fec] = (cand["c"], "FEC")
                else:
                    probe_tids.append((t_ult, t_fec, cand))
            except Exception:
                continue

        # Desconecta candidatos inexistentes para não pesar o RTD do Profit
        for t_ult, t_fec, _ in probe_tids:
            for tid_rm in (t_ult, t_fec):
                try:
                    self.rtd.DisconnectData(tid_rm)
                except Exception:
                    pass

        # Assina os demais campos institucionais apenas para as séries reais encontradas
        for op in encontradas:
            cod = op["c"]
            sym = f"{cod}_B_0"
            for campo in ("OCP", "OVD", "NEG", "PEX", "IVP", "CAB", "QOC", "QOV", "VEN"):
                t_id = self._next_tid
                self._next_tid += 1
                try:
                    res = self._chamar_connect(t_id, sym, campo)
                    val = unwrap(res[1] if isinstance(res, (tuple, list)) and len(res) >= 2 else res)
                    self.topics[t_id] = (cod, campo)
                    if val is not None and str(val).strip() not in ("", "...", "--", "-", "N/D", "N/A"):
                        self.dados[cod][campo] = val
                except Exception:
                    continue

        if encontradas:
            self.opcoes.extend(encontradas)
            ativos_ok = sorted({op["ativo"] for op in encontradas})
            try:
                OPCOES_AUTO_CACHE.write_text(
                    json.dumps({"ver": OPCOES_CACHE_VER, "ts": time.time(), "opcoes": self.opcoes}, ensure_ascii=False),
                    encoding="utf-8",
                )
            except Exception:
                pass
            comtypes.client.PumpEvents(0.2)
            log(f"Opções descobertas direto no Profit RTD: {len(encontradas)} séries em {len(ativos_ok)} ativos ({', '.join(ativos_ok[:10])}{'…' if len(ativos_ok) > 10 else ''}).")
        else:
            log("Nenhuma série de opção ativa encontrada na varredura RTD agora.")
        return len(encontradas)

    def assinar_opcao_avulsa(self, cod_raw: str, sub_raw: str = "") -> bool:
        """Assina sob demanda uma opção pedida no app ('Analisar uma opção') e seu subjacente."""
        if self.rtd is None or self._chamar_connect is None:
            return False
        cod = _norm_ticker(cod_raw)
        if not cod or not re.match(r"^[A-Z0-9]{4}[A-X]\d+(W\d)?$", cod):
            return False
        if any(op["c"] == cod for op in self.opcoes):
            return False
        sub = _norm_ticker(sub_raw)
        if not sub:
            raiz = cod[:4]
            sub = next((tk for tk in self.ativos if tk.startswith(raiz)), raiz + "4")

        unwrap = getattr(self, "_unwrap_com", lambda x: x)
        # Garante que o ativo subjacente também tenha cotação no RTD
        if sub not in self.dados:
            self.dados[sub] = {}
            sym_sub = f"{sub}{bolsa_sufixo(sub)}"
            for campo in ("ULT", "FEC"):
                t_id = self._next_tid
                self._next_tid += 1
                try:
                    res = self._chamar_connect(t_id, sym_sub, campo)
                    val = unwrap(res[1] if isinstance(res, (tuple, list)) and len(res) >= 2 else res)
                    self.topics[t_id] = (sub, campo)
                    if val is not None and str(val).strip() not in ("", "...", "--", "-", "N/D", "N/A"):
                        self.dados[sub][campo] = val
                except Exception:
                    continue

        self.dados.setdefault(cod, {})
        sym = f"{cod}_B_0"
        for campo in self.CAMPOS_OPCAO:
            t_id = self._next_tid
            self._next_tid += 1
            try:
                res = self._chamar_connect(t_id, sym, campo)
                val = unwrap(res[1] if isinstance(res, (tuple, list)) and len(res) >= 2 else res)
                self.topics[t_id] = (cod, campo)
                if val is not None and str(val).strip() not in ("", "...", "--", "-", "N/D", "N/A"):
                    self.dados[cod][campo] = val
            except Exception:
                continue

        letra = cod[4]
        tipo = "P" if letra in MES_PUT else "C"
        mes = MES_PUT.get(letra) or MES_CALL.get(letra) or datetime.now(TZ_BRT).month
        num_str = cod[5:]
        k_est = float(num_str) / 10.0 if len(num_str) >= 3 and int(num_str) > 150 else float(num_str)
        ano = datetime.now(TZ_BRT).year
        venc_dt = _terceira_sexta(ano, mes)
        if venc_dt.date() < datetime.now(TZ_BRT).date():
            venc_dt = _terceira_sexta(ano + 1, mes)
        self.opcoes.append(
            {"ativo": sub, "c": cod, "t": tipo, "k": round(k_est, 2), "m": mes, "v": venc_dt.strftime("%Y-%m-%d")}
        )
        log(f"Opção avulsa assinada sob demanda no Profit RTD: {cod} (ativo {sub}).")
        return True

    def heartbeat_ok(self) -> bool:
        if self.rtd is None:
            return False
        if getattr(self.cb_obj, "disconnected", False):
            return False
        try:
            hb = self.rtd.Heartbeat()
            return int(hb) > 0
        except Exception:
            return False

    def reconectar(self) -> bool:
        log("Reiniciando conexão COM RTD com o Profit…")
        try:
            if self.rtd is not None:
                try:
                    self.rtd.ServerTerminate()
                except Exception:
                    pass
            self.rtd = None
            self.cb_obj = None
            self.topics.clear()
            self._next_tid = 1
            self._conectar()
            self.ultimo_tick_ts = time.time()
            return True
        except Exception as err:
            log(f"Reconexão RTD adiada (Profit fechado?): {err}")
            return False

    def aguardar(self, segundos: float) -> None:
        if segundos <= 0:
            return
        try:
            import comtypes.client
            comtypes.client.PumpEvents(segundos)
        except Exception:
            time.sleep(segundos)

    def atualizar_rtd(self) -> None:
        if self.rtd is None:
            return
        try:
            import ctypes
            import comtypes.client
            comtypes.client.PumpEvents(0.15)
            try:
                res = self.rtd.RefreshData(0)
            except TypeError:
                cnt = ctypes.c_long(0)
                res = self.rtd.RefreshData(ctypes.byref(cnt))
            # res pode ser [topic_count, matriz_2d], (topic_count, matriz_2d) ou matriz_2d diretamente
            if isinstance(res, (tuple, list)) and len(res) == 2 and isinstance(res[0], int):
                qtd_ret, matriz = res[0], res[1]
            else:
                qtd_ret, matriz = -1, res
            if not matriz:
                if not self._diag_logged:
                    self._diag_logged = True
                    log(f"Diagnóstico RefreshData: qtd={qtd_ret}, matriz={matriz!r}, notify={getattr(self.cb_obj, 'notified', None)}")
                return
            unwrap = getattr(self, "_unwrap_com", lambda x: x)
            pares: list[tuple[int, Any]] = []
            if isinstance(matriz, (tuple, list)) and len(matriz) > 0:
                if isinstance(matriz[0], (tuple, list)):
                    # Decide entre formato (2, N) [linha0=tids, linha1=vals] e formato (N, 2) [(tid, val), ...]
                    eh_2xN = False
                    if len(matriz) == 2 and len(matriz[0]) == len(matriz[1]):
                        if len(matriz[0]) != 2:
                            eh_2xN = True
                        else:
                            # Caso N==2: se matriz[0][1] for um topic_id válido e matriz[1][0] NÃO for, é (2, 2) por linhas
                            t00 = unwrap(matriz[0][0])
                            t01 = unwrap(matriz[0][1])
                            t10 = unwrap(matriz[1][0])
                            eh_2xN = (
                                isinstance(t00, int) and t00 in self.topics
                                and isinstance(t01, int) and t01 in self.topics
                                and not (isinstance(t10, int) and t10 in self.topics)
                            )
                    if eh_2xN:
                        for raw_tid, raw_val in zip(matriz[0], matriz[1]):
                            tid_v = unwrap(raw_tid)
                            if isinstance(tid_v, (int, float)):
                                pares.append((int(tid_v), unwrap(raw_val)))
                    else:
                        for item in matriz:
                            if isinstance(item, (tuple, list)) and len(item) >= 2:
                                tid_v = unwrap(item[0])
                                if isinstance(tid_v, (int, float)):
                                    pares.append((int(tid_v), unwrap(item[1])))
            aplicados = 0
            for tid, val in pares:
                par = self.topics.get(tid)
                if par and val is not None:
                    tk, campo = par
                    self.dados[tk][campo] = val
                    aplicados += 1
            if aplicados > 0:
                self.ultimo_tick_ts = time.time()
            if not self._diag_logged and aplicados > 0:
                self._diag_logged = True
                ex = pares[0]
                tk0, cp0 = self.topics.get(ex[0], ("?", "?"))
                log(f"RefreshData ativo: {aplicados} atualizações (ex: {tk0}.{cp0}={ex[1]!r}).")
        except Exception as err:
            if not self._refresh_err_logged:
                self._refresh_err_logged = True
                log(f"Aviso RefreshData: {err}")

    def ler_lote(self) -> list[dict[str, Any]]:
        self.atualizar_rtd()
        agora_brt = datetime.now(TZ_BRT)
        lote: list[dict[str, Any]] = []
        for tk in self.ativos:
            d = self.dados.get(tk) or {}
            ult = to_float(d.get("ULT"))
            if ult is None or ult <= 0:
                continue
            dat = str(d.get("DAT") or "").strip()
            hor = str(d.get("HOR") or "").strip()
            if len(dat) != 10 or "/" not in dat:
                dat = agora_brt.strftime("%d/%m/%Y")
            if ":" not in hor:
                hor = agora_brt.strftime("%H:%M:%S")
            item: dict[str, Any] = {"ticker": tk, "ult": ult, "dat": dat, "hor": hor}
            for k_out, k_in in (("var", "VAR"), ("abe", "ABE"), ("max", "MAX"), ("min", "MIN"), ("fec", "FEC"), ("neg", "NEG")):
                num = to_float(d.get(k_in))
                if num is not None:
                    item[k_out] = num
            lote.append(item)
        return lote

    def ler_grade_opcoes(self) -> list[dict[str, Any]]:
        if not self.opcoes:
            return []
        por_ativo: dict[str, list[dict[str, Any]]] = {}
        for op in self.opcoes:
            d = self.dados.get(op["c"]) or {}
            u = to_float(d.get("ULT"))
            b = to_float(d.get("OCP"))
            a = to_float(d.get("OVD"))
            f = to_float(d.get("FEC"))
            n = to_float(d.get("NEG")) or 0
            pex = to_float(d.get("PEX"))
            ivp = to_float(d.get("IVP"))
            cab = to_float(d.get("CAB"))
            qoc = to_float(d.get("QOC"))
            qov = to_float(d.get("QOV"))
            ven_raw = str(d.get("VEN") or "").strip()
            if u is None and b is None and a is None and f is None:
                continue
            venc_iso = op["v"]
            m_ven = re.match(r"^(\d{2})/(\d{2})/(\d{4})", ven_raw)
            if m_ven:
                venc_iso = f"{m_ven.group(3)}-{m_ven.group(2)}-{m_ven.group(1)}"
            elif re.match(r"^\d{4}-\d{2}-\d{2}", ven_raw):
                venc_iso = ven_raw[:10]
            m_key = venc_iso[:7] if (venc_iso and len(venc_iso) >= 7) else str(op["m"])
            k_final = pex if (pex is not None and pex > 0) else op["k"]
            item: dict[str, Any] = {"c": op["c"], "t": op["t"], "k": k_final, "m": m_key, "n": int(n)}
            if pex is None or pex <= 0:
                item["ke"] = True
            if venc_iso:
                item["v"] = venc_iso
            if b is not None and b > 0:
                item["b"] = b
            if a is not None and a > 0:
                item["a"] = a
            if u is not None and u > 0:
                item["u"] = u
            if f is not None and f > 0:
                item["f"] = f
            if ivp is not None and ivp > 0:
                item["ivp"] = ivp
            if cab is not None and cab > 0:
                item["oi"] = int(round(cab))
            if qoc is not None and qoc > 0:
                item["qoc"] = int(round(qoc))
            if qov is not None and qov > 0:
                item["qov"] = int(round(qov))
            por_ativo.setdefault(op["ativo"], []).append(item)

        agora_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        grades: list[dict[str, Any]] = []
        for ativo, series in por_ativo.items():
            spot = to_float((self.dados.get(ativo) or {}).get("ULT"))
            if not spot or spot <= 0:
                continue
            grades.append({"ativo": ativo, "spot": spot, "series": series, "updated_at": agora_iso})
        return grades


def assinatura_grade(g: dict[str, Any]) -> str:
    """v1256: conteúdo da grade sem o horário, para saber se mudou desde o último envio."""
    return json.dumps({"spot": g.get("spot"), "series": g.get("series")}, sort_keys=True, default=str)


class FluxoTracker:
    """Estima fluxo direcional (compra vs venda) e negócios (fluxo_negocios) a partir do RTD."""

    def __init__(self) -> None:
        self.estado: dict[str, dict[str, float]] = {}
        self.negocios: list[dict[str, Any]] = []
        self._seq = 0
        self._enviado: dict[str, tuple] = {}  # v1256: último fluxo enviado por ativo (só reenvia o que mudou)
        self._quando: dict[str, float] = {}  # v1472: quando cada ativo subiu por último (revezamento dos lotes de 50)
        self.dia = datetime.now(TZ_BRT).strftime("%Y-%m-%d")
        self._guardado: dict[str, dict[str, float]] = self._carregar()

    def _carregar(self) -> dict[str, dict[str, float]]:
        """v1472: se a ponte foi religada no mesmo dia, continua a compra e a venda de onde parou."""
        try:
            d = json.loads(FLUXO_ESTADO_FILE.read_text(encoding="utf-8"))
            if d.get("dia") == self.dia and isinstance(d.get("ativos"), dict):
                return {
                    str(k): {"compra": float(v.get("compra") or 0), "venda": float(v.get("venda") or 0)}
                    for k, v in d["ativos"].items() if isinstance(v, dict)
                }
        except Exception:
            pass
        return {}

    def guardar(self) -> None:
        try:
            FLUXO_ESTADO_FILE.write_text(json.dumps({
                "dia": self.dia,
                "ativos": {tk: {"compra": round(st["compra"], 2), "venda": round(st["venda"], 2)} for tk, st in self.estado.items()},
            }), encoding="utf-8")
        except Exception:
            pass

    def atualizar(self, leitor: ProfitRTDReader) -> None:
        agora_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        dia = datetime.now(TZ_BRT).strftime("%Y-%m-%d")
        if dia != self.dia:
            # v1472: virou o dia — a compra e a venda de ontem não entram no fluxo de hoje.
            self.dia, self.estado, self._enviado, self._quando, self._guardado = dia, {}, {}, {}, {}
        for tk in leitor.ativos:
            d = leitor.dados.get(tk) or {}
            ult = to_float(d.get("ULT"))
            vol = to_float(d.get("VOL")) or 0.0
            neg = to_float(d.get("NEG")) or 0.0
            var = to_float(d.get("VAR")) or 0.0
            if ult is None or ult <= 0:
                continue
            st = self.estado.get(tk)
            if st is None:
                g = self._guardado.get(tk) or {}
                self.estado[tk] = {"ult": ult, "vol": vol, "neg": neg, "var": var,
                                   "compra": g.get("compra", 0.0), "venda": g.get("venda", 0.0)}
                continue
            dv = max(0.0, vol - st["vol"])
            dn = max(0.0, neg - st["neg"])
            if dv > 0:
                if ult > st["ult"]:
                    st["compra"] += dv
                    side = "buy"
                elif ult < st["ult"]:
                    st["venda"] += dv
                    side = "sell"
                else:
                    st["compra"] += dv * 0.5
                    st["venda"] += dv * 0.5
                    side = "buy" if var >= 0 else "sell"
                if dn > 0 and len(self.negocios) < 300:
                    self._seq += 1
                    qty = max(1, int(round(dv / max(ult, 0.01))))
                    tid_str = f"rtd_{tk}_{int(time.time() * 1000)}_{self._seq}"
                    self.negocios.append(
                        {
                            "trade_id": tid_str,
                            "ticker": tk,
                            "traded_at": agora_iso,
                            "price": round(ult, 4),
                            "quantity": qty,
                            "side": side,
                            "buyer": "RTD",
                            "seller": "RTD",
                            "source": "profit_rtd_cf",
                        }
                    )
            st["ult"], st["vol"], st["neg"], st["var"] = ult, vol, neg, var

    def drenar_negocios(self) -> list[dict[str, Any]]:
        # v1256: no máximo MAX_NEGOCIOS_ENVIO por envio; o excedente é descartado (cada negócio é uma linha nova no D1).
        out = self.negocios[:MAX_NEGOCIOS_ENVIO]
        self.negocios = []
        return out

    def snapshot(self) -> list[dict[str, Any]]:
        dia = self.dia
        agora_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        rows: list[dict[str, Any]] = []
        for tk, st in self.estado.items():
            if st["vol"] <= 0 and st["neg"] <= 0:
                continue
            assinatura = (dia, round(st["vol"], 2), int(st["neg"]))
            if self._enviado.get(tk) == assinatura:
                continue
            rows.append(
                {
                    "dia": dia,
                    "ativo": tk,
                    "ult": round(st["ult"], 4),
                    "var": round(st["var"], 2),
                    "neg": int(st["neg"]),
                    "vol": round(st["vol"], 2),
                    "compra": round(st["compra"], 2),
                    "venda": round(st["venda"], 2),
                    "saldo": round(st["compra"] - st["venda"], 2),
                    "updated_at": agora_iso,
                }
            )
        # v1472: com até 250 ativos, os 50 primeiros mudavam sempre e os outros nunca subiam.
        # Agora sobe primeiro quem está há mais tempo sem subir (mesmo número de escritas no D1).
        rows.sort(key=lambda r: self._quando.get(r["ativo"], 0.0))
        return rows[:50]

    def confirmar(self, rows: list[dict[str, Any]]) -> None:
        """v1256: marca como enviados (só depois de o D1 aceitar), para não regravar ativo parado."""
        agora = time.time()
        for r in rows:
            self._enviado[r["ativo"]] = (r["dia"], r["vol"], r["neg"])
            self._quando[r["ativo"]] = agora


class ProfitPrintWatcher:
    """Monitora prints do Profit em prints_profit/ e capturas novas do Windows -> Cloudflare R2 + profit_prints (D1)."""

    EXTS = (".jpg", ".jpeg", ".png", ".webp")

    def __init__(self, pasta: Path) -> None:
        self.pasta = pasta
        self.pasta.mkdir(parents=True, exist_ok=True)
        self.inicio_ts = time.time() - 5.0
        self.enviados: set[str] = set()
        home = Path.home()
        self.pastas_extras = [
            p for p in (
                home / "Pictures" / "Screenshots",
                home / "Imagens" / "Capturas de tela",
                home / "OneDrive" / "Pictures" / "Screenshots",
                home / "OneDrive" / "Imagens" / "Capturas de tela",
            )
            if p.exists() and p.is_dir()
        ]

    def _candidatos(self) -> list[Path]:
        out: list[Path] = []
        for arq in sorted(self.pasta.iterdir()):
            if arq.is_file() and arq.suffix.lower() in self.EXTS:
                out.append(arq)
        for extra in self.pastas_extras:
            try:
                for arq in sorted(extra.iterdir()):
                    if arq.is_file() and arq.suffix.lower() in self.EXTS:
                        if arq.stat().st_mtime >= self.inicio_ts:
                            out.append(arq)
            except OSError:
                continue
        return out

    def verificar_e_enviar(self, auth: AuthSession) -> int:
        enviados_agora = 0
        for arq in self._candidatos():
            key_path = str(arq.resolve())
            if key_path in self.enviados:
                continue
            try:
                raw = arq.read_bytes()
                if not raw or len(raw) > 8 * 1024 * 1024:
                    self.enviados.add(key_path)
                    continue
                mtime = arq.stat().st_mtime
                h = hashlib.sha1(raw).hexdigest()[:14]
                chave = f"pp_{int(mtime)}_{h}"
                tirada_iso = datetime.fromtimestamp(mtime, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                ctype = "image/png" if arq.suffix.lower() == ".png" else ("image/webp" if arq.suffix.lower() == ".webp" else "image/jpeg")
                tok = auth.token()
                r_up = requests.put(
                    f"{CF_FILES_URL}/fotos/{chave}.jpg",
                    headers={"Authorization": f"Bearer {tok}", "Content-Type": ctype},
                    data=raw,
                    timeout=25,
                )
                if not r_up.ok:
                    log(f"Print R2 aviso ({arq.name}): HTTP {r_up.status_code}")
                    continue
                rec = {"id": chave, "chave": chave, "tirada": tirada_iso, "usado": False}
                ok_d1, info_d1 = enviar_records_d1(auth, "profit_prints", [rec])
                if ok_d1:
                    self.enviados.add(key_path)
                    enviados_agora += 1
                    log(f"Print Profit -> Cloudflare R2+D1: {arq.name} ({info_d1})")
                else:
                    log(f"Print D1 aviso ({arq.name}): {info_d1}")
            except Exception as err:
                log(f"Print erro ({arq.name}): {err}")
        return enviados_agora


_DIARIO_VISTO: dict[str, Any] = {"rev": None, "pedidos": [], "erro": ""}


def pedidos_do_diario(data: Any) -> list[dict[str, Any]]:
    """Opções que a ponte precisa acompanhar: as pedidas em 'Analisar uma opção' e as que você tem abertas (v1741)."""
    if not isinstance(data, dict):
        return []
    out: list[dict[str, Any]] = []
    ax = data.get("ax") if isinstance(data.get("ax"), dict) else {}
    for p in ax.get("ponteOpc") or []:
        if isinstance(p, dict) and p.get("tk"):
            out.append({"tk": p["tk"], "sub": p.get("sub") or "", "em": int(p.get("em") or 0)})
    for t in data.get("trades") or []:
        if isinstance(t, dict) and t.get("tipo") == "O" and str(t.get("exit") or "").strip() == "":
            out.append({"tk": str(t.get("ativo") or ""), "sub": t.get("sub") or "", "em": 0, "k": to_float(t.get("strike")), "v": str(t.get("venc") or "")[:10]})
    return out


def abrir_diario(payload: Any) -> Any:
    """O diário grande viaja comprimido (gz1:) e é aberto aqui, sem gastar o tempo do servidor."""
    if isinstance(payload, dict) and isinstance(payload.get("gz"), str) and payload["gz"].startswith("gz1:"):
        import base64
        import gzip
        return json.loads(gzip.decompress(base64.b64decode(payload["gz"][4:])).decode("utf-8"))
    return payload.get("data") if isinstance(payload, dict) else None


def verificar_pedidos_opcoes(auth: AuthSession, leitor: ProfitRTDReader) -> int:
    """Assina no Profit as opções pedidas no app e as abertas no diário. Só baixa o diário quando ele mudou."""
    novos = 0
    try:
        h = {"Authorization": f"Bearer {auth.token()}"}
        r = requests.get(CF_DIARIO_URL, params={"meta": "1"}, headers=h, timeout=10)
        r.raise_for_status()
        rev = r.json().get("revision")
        if rev != _DIARIO_VISTO["rev"]:
            r = requests.get(CF_DIARIO_URL, params={"gz": "1"}, headers=h, timeout=20)
            r.raise_for_status()
            _DIARIO_VISTO["pedidos"] = pedidos_do_diario(abrir_diario(r.json()))
            _DIARIO_VISTO["rev"] = rev
        _DIARIO_VISTO["erro"] = ""
        agora_ms = int(time.time() * 1000)
        for p in _DIARIO_VISTO["pedidos"]:
            if p["em"] and agora_ms - p["em"] > 3 * 3600 * 1000:
                continue
            tk = str(p["tk"]).strip().upper()
            if tk and leitor.assinar_opcao_avulsa(tk, str(p["sub"]).strip().upper()):
                novos += 1
                if p.get("k") and p.get("v"):  # strike e vencimento do seu trade valem mais que a estimativa pelo código
                    leitor.opcoes[-1].update({"k": p["k"], "v": p["v"], "m": int(p["v"][5:7])})
    except Exception as err:
        if str(err) != _DIARIO_VISTO["erro"]:
            _DIARIO_VISTO["erro"] = str(err)
            log(f"Opções pedidas no app: não consegui ler agora ({err}).")
    return novos


class CandleAggregator1m:
    """Agrega ticks em candles 1 minuto (UTC epoch) para o Replay no Cloudflare D1."""

    def __init__(self) -> None:
        self.atual: dict[tuple[str, int], dict[str, Any]] = {}
        self.sujos: set[tuple[str, int]] = set()

    def atualizar(self, cotacoes: list[dict[str, Any]]) -> None:
        now_min = (int(time.time()) // 60) * 60
        for r in cotacoes:
            tk = r["ticker"]
            px = float(r["ult"])
            if px <= 0:
                continue
            chave = (tk, now_min)
            c = self.atual.get(chave)
            if c is None:
                c = {"ativo": tk, "t": now_min, "o": px, "h": px, "l": px, "c": px, "v": 0.0}
                self.atual[chave] = c
            else:
                if px > c["h"]:
                    c["h"] = px
                if px < c["l"]:
                    c["l"] = px
                c["c"] = px
            self.sujos.add(chave)

    def drenar(self) -> list[dict[str, Any]]:
        if not self.sujos:
            return []
        itens = [self.atual[k] for k in list(self.sujos)[:MAX_LOTE_CANDLES] if k in self.atual]
        for k in list(self.sujos)[:MAX_LOTE_CANDLES]:
            self.sujos.discard(k)
        corte = ((int(time.time()) // 60) - 5) * 60
        for k in [k for k in self.atual if k[1] < corte]:
            self.atual.pop(k, None)
        return itens


def enviar_quotes(auth: AuthSession, cotacoes: list[dict[str, Any]], ultimo_sent_at: int) -> tuple[bool, int, str]:
    now_ms = int(time.time() * 1000)
    sent_at = max(now_ms, ultimo_sent_at + 1)
    r = requests.post(
        CF_QUOTES_URL,
        headers={"Authorization": f"Bearer {auth.token()}", "Content-Type": "application/json"},
        json={"sent_at": sent_at, "cotacoes": cotacoes[:MAX_LOTE_QUOTES], "ponte": {"versao": PONTE_VERSAO}},
        timeout=12,
    )
    if r.status_code == 401 and auth.renovar():
        r = requests.post(
            CF_QUOTES_URL,
            headers={"Authorization": f"Bearer {auth.token()}", "Content-Type": "application/json"},
            json={"sent_at": sent_at + 1, "cotacoes": cotacoes[:MAX_LOTE_QUOTES], "ponte": {"versao": PONTE_VERSAO}},
            timeout=12,
        )
    if r.ok:
        return True, sent_at, f"OK ({len(cotacoes)} ativos)"
    return False, sent_at, f"HTTP {r.status_code}: {r.text[:120]}"


def enviar_candles(auth: AuthSession, candles: list[dict[str, Any]]) -> tuple[bool, str]:
    if not candles:
        return True, "0"
    r = requests.post(
        CF_CANDLES_URL,
        headers={"Authorization": f"Bearer {auth.token()}", "Content-Type": "application/json"},
        json={"candles": candles[:MAX_LOTE_CANDLES]},
        timeout=15,
    )
    if r.ok:
        return True, f"{len(candles)} candles 1m salvos no D1"
    return False, f"HTTP {r.status_code}: {r.text[:120]}"


def enviar_records_d1(auth: AuthSession, colecao: str, registros: list[dict[str, Any]]) -> tuple[bool, str]:
    if not registros:
        return True, "0"
    r = requests.post(
        f"{CF_RECORDS_URL}/{colecao}",
        headers={
            "Authorization": f"Bearer {auth.token()}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates",
        },
        json=registros[:50],
        timeout=15,
    )
    if r.ok:
        return True, f"{len(registros[:50])} registro(s) em {colecao}"
    return False, f"HTTP {r.status_code}: {r.text[:120]}"


def pastas_do_usuario() -> list[Path]:
    """v1778: onde o Profit costuma salvar o CSV: Downloads, Documentos e Área de Trabalho (com ou sem OneDrive)."""
    achadas: list[Path] = []
    try:
        import winreg  # type: ignore

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
            for nome in ("{374DE290-123F-4565-9164-39C4925E467B}", "Personal", "Desktop"):
                try:
                    achadas.append(Path(os.path.expandvars(str(winreg.QueryValueEx(k, nome)[0]))))
                except OSError:
                    continue
    except Exception:
        pass
    casa = Path.home()
    achadas += [casa / n for n in ("Downloads", "Documents", "Desktop")]
    unicas: list[Path] = []
    for x in achadas:
        if x.is_dir() and x not in unicas:
            unicas.append(x)
    return unicas


def _base36(n: int) -> str:
    d, out = "0123456789abcdefghijklmnopqrstuvwxyz", ""
    while n:
        n, r = divmod(n, 36)
        out = d[r] + out
    return out or "0"


def _hash_app(t: str) -> str:
    """O mesmo número que o app calcula em Importar relatório: assim o trade trazido dos dois jeitos não duplica."""
    h = 5381
    for c in t:
        h = (h * 33 + ord(c)) & 0xFFFFFFFF
    return _base36(h)


_FUTURO = re.compile(r"^(WIN|WDO|IND|DOL)[FGHJKMNQUVXZ]\d{2}$")


def operacoes_do_historico(texto: str) -> tuple[list[dict[str, Any]], list[str]] | None:
    """v1778: Histórico de Ordens do Profit -> operações encerradas. Mesma leitura do app (impParse e impTrips).

    None = o arquivo é outro. O segundo item são os ativos que ficaram de fora por terem posição sem par no arquivo.
    """
    linhas = texto.replace("\r", "").lstrip("\ufeff").split("\n")
    cab = linhas[1].split(";") if len(linhas) > 2 else []
    if len(cab) < 14 or "Ativo" not in cab[4] or "Lado" not in cab[5]:
        return None

    def quando(v: str) -> datetime | None:
        m = re.search(r"(\d{2}/\d{2}/\d{4})\s+(\d{2}:\d{2}:\d{2})", v or "")
        return datetime.strptime(m.group(1) + " " + m.group(2), "%d/%m/%Y %H:%M:%S").replace(tzinfo=TZ_BRT) if m else None

    def num(v: str) -> float | None:
        try:
            return float((v or "").strip().replace(".", "").replace(",", "."))
        except ValueError:
            return None

    ordens: list[dict[str, Any]] = []
    fills: list[dict[str, Any]] = []
    for linha in linhas[2:]:
        c = linha.split(";")
        if not linha.strip() or len(c) < 14:
            continue
        if c[0] != "":
            ordens.append({"a": c[4].strip(), "lado": c[5].strip(), "em": quando(c[7]), "stop": num(c[10]), "tipo": c[22] if len(c) > 22 else ""})
        elif ordens and c[6] == "Trade":
            t, px, q = quando(c[7]), num(c[12]), num(c[13])
            if t and px is not None and q and ordens[-1]["lado"] in ("C", "V"):
                fills.append({"t": t, "a": ordens[-1]["a"], "s": ordens[-1]["lado"], "p": px, "q": q})
    fills.sort(key=lambda f: f["t"])
    por_ativo: dict[str, list[dict[str, Any]]] = {}
    for f in fills:
        por_ativo.setdefault(f["a"], []).append(f)
    agora = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    ops: list[dict[str, Any]] = []
    fora: list[str] = []
    for ativo, fs in por_ativo.items():
        pos, viagem, fechadas = 0.0, None, []
        for f in fs:
            d, q = (1 if f["s"] == "C" else -1), f["q"]
            while q > 1e-9:
                if abs(pos) < 1e-9:
                    viagem = {"side": f["s"], "t0": f["t"], "op": [(f["p"], q)], "cl": []}
                    pos, q = d * q, 0.0
                elif (pos > 0) == (d > 0):
                    pos += d * q
                    viagem["op"].append((f["p"], q))
                    q = 0.0
                else:
                    p = min(q, abs(pos))
                    viagem["cl"].append((f["p"], p))
                    pos += d * p
                    q -= p
                    if abs(pos) < 1e-9:
                        fechadas.append({**viagem, "t1": f["t"]})
                        viagem = None
        # Ação ou opção com sobra: pode ser a venda de algo comprado antes do período. Não dá para saber, então não envia.
        if viagem and not _FUTURO.match(ativo):
            fora.append(ativo)
            continue
        for v in fechadas:
            qtd = sum(q for _, q in v["op"])
            ent = sum(p * q for p, q in v["op"]) / qtd
            sai = sum(p * q for p, q in v["cl"]) / sum(q for _, q in v["cl"])
            contra, sinal = ("V", 1) if v["side"] == "C" else ("C", -1)
            stops = sorted(
                (o["em"], o["stop"]) for o in ordens
                if o["a"] == ativo and o["lado"] == contra and o["tipo"].startswith("Stop") and o["stop"] and o["em"]
                and v["t0"] - timedelta(seconds=120) <= o["em"] <= v["t1"] + timedelta(seconds=5)
            )
            stop = stops[0][1] if stops and (ent - stops[0][1]) * sinal > 0 else None
            txt_q = str(int(qtd)) if qtd == int(qtd) else str(qtd)
            chave = f"{ativo}{v['side']}{v['t0'].strftime('%Y-%m-%dT%H:%M')}{txt_q}{ent:.4f}"
            iso_utc = lambda t: t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            ext = "imp" + _hash_app(chave)
            op = {"id": ext, "id_externo": ext, "ativo": ativo, "lado": v["side"], "qtd": qtd, "preco_entrada": round(ent, 4),
                  "preco_saida": round(sai, 4), "abertura": iso_utc(v["t0"]), "fechamento": iso_utc(v["t1"]), "importado": False, "criado": agora}
            if stop is not None:
                op["stop"] = round(stop, 4)
                op["stops"] = [[t.strftime("%Y-%m-%dT%H:%M"), round(x, 4)] for t, x in stops[:20]]  # fiscal do stop
            ops.append(op)
    return ops, fora


class ProfitCsvWatcher:
    """Acha os CSVs do Profit e envia as operações para a aba Trades (/v1/records/operacoes_profit).

    relatorios_profit/: Histórico de Ordens ou Relatório de Performance.
    Downloads, Documentos e Área de Trabalho (v1778): só o Histórico de Ordens, salvo nos últimos 7 dias.
    """

    def __init__(self, pasta: Path, extras: list[Path] | None = None, estado: Path | None = None) -> None:
        self.pasta = pasta
        self.pasta.mkdir(parents=True, exist_ok=True)
        self.extras = [x for x in (extras or []) if x.resolve() != pasta.resolve()]
        self.estado = estado
        self.vistos: dict[str, float] = {}
        self.enviados: set[str] = set()
        try:
            if estado and estado.exists():
                self.enviados = set(json.loads(estado.read_text(encoding="utf-8")))
        except Exception:
            pass

    @staticmethod
    def _norm(s: str) -> str:
        s = unicodedata.normalize("NFD", str(s or ""))
        s = "".join(c for c in s if unicodedata.category(c) != "Mn")
        return re.sub(r"\s+", " ", s.lower()).strip()

    @staticmethod
    def _lado(s: str) -> str | None:
        v = str(s or "").strip().upper()
        if v.startswith("C") or v in ("BUY", "LONG"):
            return "C"
        if v.startswith("V") or v in ("SELL", "SHORT"):
            return "V"
        return None

    @staticmethod
    def _dt_iso(raw: str) -> str | None:
        s = str(raw or "").strip()
        for fmt in ("%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S"):
            try:
                dt = datetime.strptime(s[:19], fmt).replace(tzinfo=TZ_BRT)
                return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            except ValueError:
                continue
        return None

    def _ler_arquivo(self, arq: Path) -> list[dict[str, Any]]:
        texto = ""
        for enc in ("utf-8-sig", "cp1252", "latin-1"):
            try:
                texto = arq.read_text(encoding=enc)
                break
            except Exception:
                continue
        if not texto:
            return []
        hist = operacoes_do_historico(texto)
        if hist is not None:
            ops, fora = hist
            novas = [o for o in ops if o["id_externo"] not in self.enviados]
            log(f"Histórico de ordens lido ({arq.name}): {len(ops)} operação(ões) encerrada(s), {len(novas)} nova(s).")
            if fora:
                log(f"Ficaram de fora, por posição sem par no arquivo: {', '.join(sorted(fora))}. Traga pelo app em Importar relatório.")
            return novas
        if arq.parent.resolve() != self.pasta.resolve():
            return []  # nas pastas do usuário há CSV de todo tipo
        linhas = [l for l in texto.splitlines() if l.strip()]
        sep = ";" if any(";" in l for l in linhas[:10]) else ","
        header_idx = -1
        cols: list[str] = []
        for idx, linha in enumerate(linhas[:25]):
            partes = [self._norm(c) for c in next(csv.reader([linha], delimiter=sep))]
            if any("ativo" in c or "papel" in c or "ticker" in c for c in partes) and any(
                "abertura" in c or "data" in c for c in partes
            ):
                header_idx = idx
                cols = partes
                break
        if header_idx < 0:
            return []

        def acha(*pats: str, nao: tuple[str, ...] = ()) -> int:
            for i, c in enumerate(cols):
                if any(p in c for p in pats) and not any(n in c for n in nao):
                    return i
            return -1

        i_ativo = acha("ativo", "papel", "ticker")
        i_lado = acha("lado", "tipo", "operacao")
        i_qtd = acha("qtd compra", "qtd venda", "qtd", "quant")
        i_ab = acha("abertura", "data entrada", "data")
        i_fe = acha("fechamento", "data saida")
        i_ent = acha("preco compra", "preco entrada", "entrada", "preco medio", "preco", nao=("data", "hora"))
        i_sai = acha("preco venda", "preco saida", "saida", nao=("data", "hora"))
        i_res = acha("res. operacao", "resultado", "res. intervalo")
        i_cus = acha("custo", "taxa", "corretagem")
        if i_ativo < 0 or i_ab < 0 or i_ent < 0:
            return []

        ops: list[dict[str, Any]] = []
        agora_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        reader = csv.reader(linhas[header_idx + 1 :], delimiter=sep)
        for row in reader:
            if len(row) <= max(i_ativo, i_ab, i_ent):
                continue
            ativo = re.sub(r"[^A-Z0-9]", "", str(row[i_ativo] or "").upper())
            if not ativo or len(ativo) < 4:
                continue
            ab = self._dt_iso(row[i_ab])
            if not ab:
                continue
            fe = self._dt_iso(row[i_fe]) if i_fe >= 0 and i_fe < len(row) else None
            lado = self._lado(row[i_lado]) if i_lado >= 0 and i_lado < len(row) else "C"
            if not lado:
                lado = "C"
            qtd = to_float(row[i_qtd]) if i_qtd >= 0 and i_qtd < len(row) else 1.0
            ent = to_float(row[i_ent])
            sai = to_float(row[i_sai]) if i_sai >= 0 and i_sai < len(row) else None
            # Em CSV do Profit com Preço Compra / Preço Venda, se lado for Venda, entrada = Preço Venda
            if lado == "V" and i_ent >= 0 and "compra" in cols[i_ent] and sai is not None:
                ent, sai = sai, ent
            if ent is None or ent <= 0 or qtd is None or qtd <= 0:
                continue
            res = to_float(row[i_res]) if i_res >= 0 and i_res < len(row) else None
            cus = to_float(row[i_cus]) if i_cus >= 0 and i_cus < len(row) else None
            chave = f"{ativo}|{lado}|{qtd}|{ent}|{sai or ''}|{ab}"
            ext_id = "imp" + hashlib.sha1(chave.encode("utf-8")).hexdigest()[:14]
            if ext_id in self.enviados:
                continue
            rec: dict[str, Any] = {
                "id": ext_id,
                "id_externo": ext_id,
                "ativo": ativo,
                "lado": lado,
                "qtd": abs(qtd),
                "preco_entrada": ent,
                "abertura": ab,
                "importado": False,
                "criado": agora_iso,
            }
            if sai is not None and sai >= 0:
                rec["preco_saida"] = sai
            if fe:
                rec["fechamento"] = fe
            if res is not None:
                rec["resultado"] = res
            if cus is not None:
                rec["custos"] = abs(cus)
            ops.append(rec)
        return ops

    def _arquivos(self) -> list[Path]:
        limite, lista = time.time() - CSV_DIAS * 86400, list(self.pasta.glob("*.csv"))
        for pasta in self.extras:
            try:
                lista += [a for a in pasta.glob("*.csv") if a.stat().st_mtime >= limite and a.stat().st_size <= 5_000_000]
            except OSError:
                continue
        return sorted(lista)

    def verificar(self) -> list[dict[str, Any]]:
        novos: dict[str, dict[str, Any]] = {}
        for arq in self._arquivos():
            try:
                mtime = arq.stat().st_mtime
            except OSError:
                continue
            key = str(arq.resolve())
            if self.vistos.get(key) == mtime:
                continue
            self.vistos[key] = mtime
            for op in self._ler_arquivo(arq):
                novos[op["id_externo"]] = op
        return list(novos.values())

    def falhou(self) -> None:
        """v1778: a nuvem recusou ou a internet caiu. Lê os arquivos de novo na próxima volta, em vez de perder os trades."""
        self.vistos.clear()

    def marcar_enviados(self, ops: list[dict[str, Any]]) -> None:
        for op in ops:
            self.enviados.add(str(op["id_externo"]))
        if self.estado:
            try:
                self.estado.write_text(json.dumps(sorted(self.enviados)), encoding="utf-8")
            except OSError:
                pass


def enviar_trades_csv(auth: "AuthSession", watcher: ProfitCsvWatcher) -> int:
    """Lê os CSVs e envia o que é novo. Devolve quantas operações foram aceitas."""
    novas, aceitas = watcher.verificar(), 0
    for i in range(0, len(novas), 50):
        bloco = novas[i : i + 50]
        try:
            ok, info = enviar_records_d1(auth, "operacoes_profit", bloco)
        except Exception as err:
            ok, info = False, str(err)[:120]
        if not ok:
            watcher.falhou()
            log(f"Trades do Profit não subiram ({info}). Tento de novo.")
            break
        watcher.marcar_enviados(bloco)
        aceitas += len(bloco)
        log(f"{len(bloco)} trade(s) do Profit enviados ao diário.")
    return aceitas


def _garantir_instancia_unica() -> None:
    """Encerra instância anterior da ponte (via ponte.pid) para evitar 2 janelas disputando a Cloudflare (HTTP 429)."""
    pid_file = BASE_DIR / "ponte.pid"
    meu_pid = os.getpid()
    if pid_file.exists():
        try:
            old_pid = int(pid_file.read_text(encoding="utf-8").strip())
            if old_pid and old_pid != meu_pid:
                if os.name == "nt":
                    import subprocess
                    subprocess.run(
                        ["taskkill", "/F", "/PID", str(old_pid)],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        check=False,
                    )
                else:
                    os.kill(old_pid, 15)
                log(f"Instância anterior da ponte (PID {old_pid}) encerrada automaticamente.")
                time.sleep(0.5)
        except Exception:
            pass
    try:
        pid_file.write_text(str(meu_pid), encoding="utf-8")
    except Exception:
        pass


def em_pregao(agora: datetime | None = None) -> bool:
    """v1681: segunda a sexta, 8h50 às 18h40 de Brasília (leilões, pregão e after)."""
    d = agora or datetime.now(TZ_BRT)
    minuto = d.hour * 60 + d.minute
    return d.weekday() < 5 and 530 <= minuto <= 1120


def main() -> None:
    print("============================================================")
    print(f"  DIARIO DE TRADER — PONTE PROFIT 100% CLOUDFLARE (v{PONTE_VERSAO})")
    print("  Auto-Update + Espera Profit + 250 Ativos + Opções do Research")
    print("============================================================\n")

    _garantir_instancia_unica()
    auth = AuthSession()
    auth.token()

    ativos = descobrir_ativos_automatico(auth)
    if not ativos:
        raise SystemExit("Nenhum ativo encontrado.")
    opcoes = descobrir_opcoes_automatico(carregar_opcoes())
    # v1295: a grade só sobe com o preço do ativo-objeto, então garante a assinatura dele.
    for op in opcoes:
        obj = _norm_ticker(op.get("ativo"))
        if obj and obj not in ativos:
            ativos.append(obj)

    # v1778: os trades sobem mesmo com o Profit fechado ou sem RTD.
    csv_watcher = ProfitCsvWatcher(RELATORIOS_DIR, pastas_do_usuario(), CSV_ESTADO_FILE)
    log("Procurando o Histórico de Ordens (CSV) em: " + " | ".join(str(x) for x in [RELATORIOS_DIR, *csv_watcher.extras]))

    leitor = None
    while leitor is None:
        enviar_trades_csv(auth, csv_watcher)
        try:
            leitor = ProfitRTDReader(ativos, opcoes)
        except KeyboardInterrupt:
            log("Ponte encerrada pelo usuário.")
            return
        except Exception as err:
            log(f"Aguardando o Profit abrir com RTD ativo (nova tentativa em 10s)… [{err}]")
            time.sleep(10)

    if len(leitor.opcoes) < 10:
        leitor.descobrir_opcoes_via_rtd()
    agregador = CandleAggregator1m()
    fluxo = FluxoTracker()
    print_watcher = ProfitPrintWatcher(PRINTS_DIR)
    log(f"Monitorando Prints do Profit (Cloudflare R2) em: {PRINTS_DIR}")

    ultimo_sent_at = 0
    ultimo_envio_quotes = 0.0
    ultimo_flush_csv = 0.0
    ultimo_flush_prints = 0.0
    ultimo_flush_pedidos = 0.0
    ultimo_flush_candles = time.time()
    ultimo_flush_fluxo = time.time()
    ultimo_flush_opcoes = 0.0
    ultimo_hb = time.time()
    ultimo_status = time.time()
    ultima_lat_ms = 0
    ultimos_ativos_ok = 0
    grade_enviada: dict[str, str] = {}  # v1256: só regrava a grade de um ativo quando ela muda
    grade_ext_ts: dict[str, float] = {}  # v1295: ativos fora da base sobem no máximo a cada 10 min
    ciclos = 0

    log("Ponte ativa! Pressione Ctrl+C para encerrar.\n")
    while True:
        inicio = time.time()
        try:
            cotacoes = leitor.ler_lote()
            if cotacoes:
                agregador.atualizar(cotacoes)
                fluxo.atualizar(leitor)
                ultimos_ativos_ok = len(cotacoes)
                # v1681: no pregão envia a cada ciclo; fora dele, a cada 30 s. A leitura do Profit não para.
                if em_pregao() or time.time() - ultimo_envio_quotes >= INTERVALO_QUOTES_FECHADO_S:
                    t0 = time.time()
                    ultimo_envio_quotes = t0
                    ok, ultimo_sent_at, info = enviar_quotes(auth, cotacoes, ultimo_sent_at)
                    ultima_lat_ms = int((time.time() - t0) * 1000)
                    ciclos += 1
                    if not ok or ciclos == 1:
                        log(f"Quotes Cloudflare: {info} ({ultima_lat_ms}ms)")
                    if not ok and "429" in info:
                        leitor.aguardar(1.5)
            else:
                if ciclos % 10 == 0:
                    log("Aguardando ticks do Profit RTD (verifique se o mercado/Profit RTD está ativo)…")
                ciclos += 1

            agora = time.time()
            # Auto-reconexão via Heartbeat + detecção de queda/Profit reiniciado
            if agora - ultimo_hb >= 30.0:
                hora_brt = datetime.now(TZ_BRT).hour
                sem_tick = agora - leitor.ultimo_tick_ts
                if not leitor.heartbeat_ok() or (9 <= hora_brt <= 18 and sem_tick > 120.0):
                    log("Profit RTD desconectado ou sem ticks — tentando reconectar automaticamente…")
                    leitor.reconectar()
                ultimo_hb = agora

            if agora - ultimo_flush_pedidos >= (INTERVALO_PEDIDOS_S if em_pregao() else INTERVALO_PEDIDOS_FECHADO_S):
                novos_ped = verificar_pedidos_opcoes(auth, leitor)
                if novos_ped > 0:
                    ultimo_flush_opcoes = 0.0
                ultimo_flush_pedidos = agora

            if agora - ultimo_flush_csv >= INTERVALO_CSV_S:
                enviar_trades_csv(auth, csv_watcher)
                ultimo_flush_csv = agora

            if agora - ultimo_flush_prints >= INTERVALO_PRINTS_S:
                print_watcher.verificar_e_enviar(auth)
                ultimo_flush_prints = agora

            if agora - ultimo_flush_opcoes >= INTERVALO_OPCOES_S:
                ext_ativos = {op["ativo"] for op in leitor.opcoes if op.get("ext")}
                grades = [
                    g for g in leitor.ler_grade_opcoes()
                    if grade_enviada.get(g["ativo"]) != assinatura_grade(g)
                    and (g["ativo"] not in ext_ativos or agora - grade_ext_ts.get(g["ativo"], 0.0) >= INTERVALO_OPCOES_EXT_S)
                ]
                if grades:
                    ok_o, info_o = enviar_records_d1(auth, "opcoes_grade", grades)
                    if ok_o:
                        for g in grades:
                            grade_enviada[g["ativo"]] = assinatura_grade(g)
                            if g["ativo"] in ext_ativos:
                                grade_ext_ts[g["ativo"]] = agora
                    if not ok_o or ciclos <= 2:
                        log(f"Opções D1: {info_o}" if ok_o else f"Opções D1 aviso: {info_o}")
                ultimo_flush_opcoes = agora

            if agora - ultimo_flush_fluxo >= INTERVALO_FLUXO_S:
                f_rows = fluxo.snapshot()
                fluxo.guardar()
                if f_rows:
                    ok_f, info_f = enviar_records_d1(auth, "fluxo_acoes", f_rows)
                    if ok_f:
                        fluxo.confirmar(f_rows)
                    if not ok_f or ciclos <= 200:
                        log(f"Fluxo D1: {info_f}" if ok_f else f"Fluxo D1 aviso: {info_f}")
                neg_rows = fluxo.drenar_negocios()
                if neg_rows:
                    for i in range(0, len(neg_rows), 60):
                        bloco_n = neg_rows[i : i + 60]
                        ok_n, info_n = enviar_records_d1(auth, "fluxo_negocios", bloco_n)
                        if not ok_n:
                            log(f"Negócios D1 aviso: {info_n}")
                            break
                ultimo_flush_fluxo = agora

            if agora - ultimo_flush_candles >= INTERVALO_CANDLES_S:
                candles = agregador.drenar()
                if candles:
                    ok_c, info_c = enviar_candles(auth, candles)
                    if not ok_c:
                        log(f"Replay D1 aviso: {info_c}")
                ultimo_flush_candles = agora

            if agora - ultimo_status >= 60.0:
                op_com_inst = sum(
                    1 for op in leitor.opcoes
                    if to_float((leitor.dados.get(op["c"]) or {}).get("CAB"))
                    or to_float((leitor.dados.get(op["c"]) or {}).get("IVP"))
                )
                hb_txt = "OK" if leitor.heartbeat_ok() else "reconectando"
                log(
                    f"Status: {ultimos_ativos_ok} ativos | {len(leitor.opcoes)} opções "
                    f"({op_com_inst} c/ CAB/IVP) | Cloudflare {ultima_lat_ms}ms | RTD {hb_txt}"
                )
                ultimo_status = agora
        except KeyboardInterrupt:
            log("Ponte encerrada pelo usuário.")
            break
        except Exception as err:
            log(f"Aviso no ciclo: {err}")

        espera = max(1.1, INTERVALO_QUOTES_S - (time.time() - inicio))
        leitor.aguardar(espera)


if __name__ == "__main__":
    main()
