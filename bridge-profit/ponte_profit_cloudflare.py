#!/usr/bin/env python3
"""Ponte Profit -> Cloudflare (100% Cloudflare · Zero escrita no Supabase).

Lê cotações em tempo real do Profit (RTD COM / DDE no Windows) e envia:
  1) Cotações ao vivo -> POST https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/profit-quotes
  2) Candles 1 minuto (Replay) -> POST https://diario-sync.lucianosilva43567.workers.dev/v1/profit-candles

Requisitos no Windows:
  - Python 3.10+
  - Profit aberto com RTD ativado (Ferramentas -> Exportar em Tempo Real -> RTD)
  - Pacotes: pywin32, requests (instalados automaticamente pelo INSTALAR_E_INICIAR.bat)
"""

from __future__ import annotations

import getpass
import json
import os
import sys
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

try:
    import requests
except ImportError:
    raise SystemExit("Pacote 'requests' ausente. Execute INSTALAR_E_INICIAR.bat para instalar automaticamente.")

BASE_DIR = Path(__file__).resolve().parent
SESSAO_FILE = BASE_DIR / "sessao_ponte.json"
ATIVOS_FILE = BASE_DIR / "ativos_ponte.txt"

# Auth (somente emissão/renovação do JWT da sua conta — ZERO escrita no banco Supabase)
AUTH_URL = os.environ.get("DIARIO_AUTH_URL", "https://vdzwydizostutukppcsj.supabase.co").rstrip("/")
AUTH_KEY = os.environ.get("DIARIO_AUTH_KEY", "sb_publishable_LjeuewTU7OjYrNiRzM2nJQ_iAa9UCkC")

# Endpoints 100% Cloudflare
CF_QUOTES_URL = "https://diario-screeners-quant.lucianosilva43567.workers.dev/v1/profit-quotes"
CF_CANDLES_URL = "https://diario-sync.lucianosilva43567.workers.dev/v1/profit-candles"

TZ_BRT = timezone(timedelta(hours=-3))
INTERVALO_QUOTES_S = 2.5
INTERVALO_CANDLES_S = 30.0
MAX_LOTE_QUOTES = 250
MAX_LOTE_CANDLES = 100

ATIVOS_PADRAO = [
    # Futuros & Índices
    "WINFUT", "WDOFUT", "INDG26", "DOLG26",
    # Blue chips B3
    "PETR4", "VALE3", "ITUB4", "BBDC4", "BBAS3", "WEGE3", "ABEV3", "RENT3",
    "SUZB3", "PRIO3", "B3SA3", "ELET3", "RADL3", "EQTL3", "SBSP3", "CPLE6",
    "GGBR4", "CSNA3", "EMBR3", "JBSS3", "VIVT3", "TIMS3", "UGPA3", "BBSE3",
    "CMIG4", "TAEE11", "KLBN11", "SANB11", "BPAC11", "ITSA4", "CPFE3",
    "POMO4", "INTB3", "VLID3", "MILS3", "LEVE3", "ALLD3",
    # ETFs B3
    "IVVB11", "BOVA11", "SMAL11", "WRLD11", "NASD11", "GOLD11", "DIVO11",
    "B5P211", "IMAB11", "HASH11",
    # FIIs líquidos
    "HGLG11", "MXRF11", "XPML11", "KNRI11", "KNCR11", "BTLG11", "VISC11", "XPLG11",
]


def log(msg: str) -> None:
    agora = datetime.now(TZ_BRT).strftime("%H:%M:%S")
    print(f"[{agora}] {msg}", flush=True)


def carregar_ativos() -> list[str]:
    if not ATIVOS_FILE.exists():
        ATIVOS_FILE.write_text(
            "# Um ticker por linha (linhas com # são ignoradas). Edite à vontade!\n"
            + "\n".join(ATIVOS_PADRAO)
            + "\n",
            encoding="utf-8",
        )
        log(f"Arquivo de ativos criado em {ATIVOS_FILE.name} ({len(ATIVOS_PADRAO)} ativos).")
    ativos: list[str] = []
    for linha in ATIVOS_FILE.read_text(encoding="utf-8").splitlines():
        tk = linha.split("#", 1)[0].strip().upper()
        if tk and tk.isalnum() and 1 <= len(tk) <= 20 and tk not in ativos:
            ativos.append(tk)
    return ativos[:MAX_LOTE_QUOTES]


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


class ProfitRTDReader:
    """Leitor RTD nativo via COM (rtdtrading.rtdserver) no Windows."""

    PROGIDS = ("rtdtrading.rtdserver", "ProfitRTD.RTDServer", "Nelogica.RTDServer")
    CAMPOS = ("ULT", "VAR", "ABE", "MAX", "MIN", "FEC", "NEG", "DAT", "HOR")

    def __init__(self, ativos: list[str]) -> None:
        self.ativos = ativos
        self.rtd = None
        self.topics: dict[int, tuple[str, str]] = {}
        self.dados: dict[str, dict[str, Any]] = {tk: {} for tk in ativos}
        self._conectar()

    def _conectar(self) -> None:
        if os.name != "nt":
            raise RuntimeError("A leitura do Profit (RTD COM) requer Windows com Profit aberto.")
        try:
            import pythoncom
            import win32com.client
        except ImportError as exc:
            raise RuntimeError("Pacote pywin32 não instalado. Execute INSTALAR_E_INICIAR.bat.") from exc

        pythoncom.CoInitialize()
        ultimo_erro = None
        for progid in self.PROGIDS:
            try:
                srv = win32com.client.Dispatch(progid)
                self.rtd = srv
                log(f"Conectado ao servidor RTD do Profit ({progid}).")
                break
            except Exception as err:
                ultimo_erro = err
        if self.rtd is None:
            raise RuntimeError(
                "Não consegui conectar ao RTD do Profit. "
                "Verifique se o Profit está aberto e com RTD ativo em "
                "Ferramentas -> Exportar em Tempo Real -> RTD. "
                f"Detalhe: {ultimo_erro}"
            )

        # Assina cada tópico (ticker + campo)
        tid = 1
        for tk in self.ativos:
            sym = f"{tk}_B_0"
            for campo in self.CAMPOS:
                try:
                    val = self.rtd.ConnectData(tid, [sym, campo], True)
                    self.topics[tid] = (tk, campo)
                    if val is not None:
                        self.dados[tk][campo] = val
                    tid += 1
                except Exception:
                    pass
        log(f"Assinados {len(self.ativos)} ativos ({len(self.topics)} tópicos RTD).")

    def ler_lote(self) -> list[dict[str, Any]]:
        if self.rtd is None:
            return []
        try:
            atualizacoes = self.rtd.RefreshData(0)
            # RefreshData retorna (count, ((tid1, tid2, ...), (val1, val2, ...)))
            if isinstance(atualizacoes, tuple) and len(atualizacoes) == 2:
                matriz = atualizacoes[1]
                if isinstance(matriz, tuple) and len(matriz) == 2:
                    tids, vals = matriz
                    for tid, val in zip(tids, vals):
                        par = self.topics.get(int(tid))
                        if par:
                            tk, campo = par
                            self.dados[tk][campo] = val
        except Exception:
            pass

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
        # Mantém apenas últimos 5 minutos em memória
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
        json={"sent_at": sent_at, "cotacoes": cotacoes[:MAX_LOTE_QUOTES]},
        timeout=12,
    )
    if r.status_code == 401 and auth.renovar():
        r = requests.post(
            CF_QUOTES_URL,
            headers={"Authorization": f"Bearer {auth.token()}", "Content-Type": "application/json"},
            json={"sent_at": sent_at + 1, "cotacoes": cotacoes[:MAX_LOTE_QUOTES]},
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


def main() -> None:
    print("============================================================")
    print("  DIARIO DE TRADER — PONTE PROFIT 100% CLOUDFLARE (v1204)")
    print("  Cotações ao vivo + Candles 1m (Replay) · Zero Supabase DB")
    print("============================================================\n")

    ativos = carregar_ativos()
    if not ativos:
        raise SystemExit("Nenhum ativo encontrado em ativos_ponte.txt.")

    auth = AuthSession()
    auth.token()

    leitor = ProfitRTDReader(ativos)
    agregador = CandleAggregator1m()

    ultimo_sent_at = 0
    ultimo_flush_candles = time.time()
    ciclos = 0

    log("Ponte ativa! Pressione Ctrl+C para encerrar.\n")
    while True:
        inicio = time.time()
        try:
            cotacoes = leitor.ler_lote()
            if cotacoes:
                agregador.atualizar(cotacoes)
                ok, ultimo_sent_at, info = enviar_quotes(auth, cotacoes, ultimo_sent_at)
                ciclos += 1
                if not ok or ciclos % 10 == 1:
                    log(f"Quotes Cloudflare: {info}")
            else:
                if ciclos % 10 == 0:
                    log("Aguardando ticks do Profit RTD (verifique se o mercado/Profit RTD está ativo)…")
                ciclos += 1

            if time.time() - ultimo_flush_candles >= INTERVALO_CANDLES_S:
                candles = agregador.drenar()
                if candles:
                    ok_c, info_c = enviar_candles(auth, candles)
                    log(f"Replay D1 Cloudflare: {info_c}" if ok_c else f"Replay D1 aviso: {info_c}")
                ultimo_flush_candles = time.time()
        except KeyboardInterrupt:
            log("Ponte encerrada pelo usuário.")
            break
        except Exception as err:
            log(f"Aviso no ciclo: {err}")

        espera = max(1.1, INTERVALO_QUOTES_S - (time.time() - inicio))
        time.sleep(espera)


if __name__ == "__main__":
    main()
