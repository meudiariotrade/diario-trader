"""Fiscal do stop (ponte da Exness) e lista de opções (ponte do Profit), sem MetaTrader nem Profit."""
import base64, gzip, importlib.util, json, pathlib, sys, types, unittest
sys.modules.setdefault("requests", types.ModuleType("requests"))
R = pathlib.Path(__file__).parents[1]
def abre(nome, arq):
    sp = importlib.util.spec_from_file_location(nome, R / arq); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m); return m
m, pf = abre("ponte_mt5", "bridge-mt5/ponte_mt5.py"), abre("ponte_pf", "bridge-profit/ponte_profit_cloudflare.py")
T = 1798200000
def pos(sl, px=2600, tipo=0, abriu=0): return dict(symbol="XAUUSDm", type=tipo, price_open=2600, price_current=px, sl=sl, time=T + abriu)
def anda(passos, tipo=0):
    v, av = None, []
    for seg, sl, px in passos:
        v, a = m.vigiar(v, pos(sl, px, tipo), T + seg); av.append(a)
    return v, av

class Fiscal(unittest.TestCase):
    def test_afastar_avisa_uma_vez(self):
        v, a = anda([(5, 2590, 2600), (10, 2590, 2595), (15, 2580, 2592), (20, 2580, 2585)])
        self.assertEqual(a, [None, None, "afastou", None]); self.assertEqual((v["ini"], v["mov"][0][1], v["pior"], v["inteira"]), (2590, 2580, 2585, True))
    def test_apertar_e_levar_para_o_lucro_nao_conta(self):
        v, a = anda([(5, 2590, 2600), (10, 2595, 2610), (15, 2605, 2620), (20, 2592, 2610)])
        self.assertEqual((a, v["mov"]), ([None] * 4, []))
    def test_retirar_e_devolver(self):
        v, a = anda([(5, 2590, 2600), (10, 0, 2595), (15, 2590, 2596), (20, 2595, 2610), (25, 0, 2610)])
        self.assertEqual(a, [None, "retirou", None, None, "retirou"]); self.assertEqual([x[1] for x in v["mov"]], [0, 2590, 0])
    def test_venda_espelha(self):
        self.assertEqual(anda([(5, 2610, 2600), (10, 2620, 2605)], 1)[1], [None, "afastou"])
        self.assertEqual(anda([(5, 2610, 2600), (10, 2605, 2595)], 1)[1], [None, None])
    def test_sem_stop_avisa_uma_vez_e_depois_aceita_o_primeiro(self):
        v, a = anda([(5, 0, 2600), (121, 0, 2600), (200, 0, 2600), (260, 2590, 2600), (300, 0, 2600)])
        self.assertEqual(a, [None, "sem", None, None, "retirou"]); self.assertEqual(v["tarde"], 260)
    def test_tocou_original(self):
        v = {"ini": 2590, "pior": 2592}; b = lambda lo, hi: dict(low=lo, high=hi, spread=100)
        self.assertFalse(m.tocou_original(v, True, 2595, [b(2591, 2600)], .01)); self.assertTrue(m.tocou_original(v, True, 2595, [b(2589, 2600)], .01))
        v = {"ini": 2610, "pior": 2605}  # venda fecha no preço de compra: 2609,5 + 1 de spread passa de 2610
        self.assertTrue(m.tocou_original(v, False, 2600, [b(2600, 2609.5)], .01)); self.assertFalse(m.tocou_original(v, False, 2600, [b(2600, 2608)], .01))
    def test_velas_so_do_trecho_mexido(self):
        class MT:
            TIMEFRAME_M1 = 1
            def copy_rates_range(self, s, tf, a, b): self.a = a.timestamp(); return [dict(time=T, low=2595, high=2600, spread=0), dict(time=T + 60, low=2500, high=2600, spread=0)]
            def symbol_info(self, s): return types.SimpleNamespace(point=.01)
        d = lambda e, seg: dict(position_id=9, entry=e, type=0 if e == 0 else 1, symbol="XAUUSDm", price=2598, time=T + seg)
        v = {"ini": 2590, "pior": 2594, "mov": [[m.iso(T + 30), 0]], "tocou": None}; mt = MT(); m.conferir_toque(mt, [d(0, 0), d(1, 100)], {"9": v}, 0)
        self.assertEqual((v["tocou"], mt.a), (False, T))  # a vela do minuto da saída não entra
    def test_operacao_leva_o_fiscal(self):
        d = lambda t, e, p, l, seg: dict(ticket=t, order=t, position_id=9, type=0 if e == 0 else 1, entry=e, volume=.1, price=p, profit=l, commission=0, swap=0, fee=0, time=T + seg, time_msc=(T + seg) * 1000, symbol="XAUUSDm")
        v = {"ini": 2590, "inteira": True, "ate": T + 98, "tarde": 3, "mov": [["x", 0]], "tocou": True}
        o = m.montar_operacoes([d(1, 0, 2600, 0, 0), d(2, 1, 2580, -200, 100)], [], "c", "USD", {"9": 2590}, 0, {"9": v})[0][0]
        self.assertEqual((o["risco"], o["fiscal"]), (100, {"inteira": True, "tarde": 3, "mov": [["x", 0]], "tocou": True}))
    def test_alerta_sai_na_hora_e_nao_leva_numero_da_conta(self):
        info = dict(login=123456789, company="Exness", trade_mode=2, currency="USD", leverage=2, balance=1, equity=1, margin=0, margin_free=1, profit=0)
        a = m.montar_conta(info, [], "c1", 0, []); a["fila"] = 0; b = {**a, "alertas": [{"id": "a" * 14}]}
        self.assertTrue(m.deve_enviar(b, a, 1)); self.assertFalse(m.deve_enviar(b, b, 1))

class Opcoes(unittest.TestCase):
    def test_todos_os_ativos_da_base_saem_do_arquivo_da_b3(self):
        idx = json.loads((R / "dados-publicos/opcoes-b3/indice.json").read_text()); hoje = idx["data"]; tem = [a for a in pf.OPCOES_ATIVOS_BASE if a in idx["ativos"]]
        self.assertGreaterEqual(len(tem), 18)
        for a in tem:
            s = pf.series_da_b3(a, json.loads((R / f"dados-publicos/opcoes-b3/{a}.json").read_text())["series"], hoje, 16)
            self.assertGreaterEqual(len(s), 2, a); self.assertTrue(all(x["v"] >= hoje and x["t"] == ("P" if x["c"][4] in pf.MES_PUT else "C") for x in s), a)
    def test_mais_negociadas_e_sem_vencidas(self):
        l = [dict(c="PETRA40", t="C", k=40, v="2027-01-15", n=5), dict(c="PETRA41W2", t="C", k=41, v="2027-01-08", n=50), dict(c="PETRL40", t="C", k=40, v="2026-12-18", n=999), dict(c="ruim", t="C", k=1, v="2027-01-15", n=9)]
        self.assertEqual([x["c"] for x in pf.series_da_b3("PETR4", l, "2026-12-26", 9)], ["PETRA41W2", "PETRA40"])
    def test_diario_comprimido_e_opcoes_abertas(self):
        d = {"ax": {"ponteOpc": [{"tk": "VALEA60", "sub": "VALE3", "em": 5}]}, "trades": [{"tipo": "O", "ativo": "PETRA40", "sub": "PETR4", "strike": "40", "venc": "2027-01-15", "exit": ""}, {"tipo": "O", "ativo": "PETRA41", "exit": "1"}, {"tipo": "D", "ativo": "WINZ26", "exit": ""}]}
        gz = "gz1:" + base64.b64encode(gzip.compress(json.dumps(d).encode())).decode()
        for payload in ({"gz": gz}, {"data": d}): self.assertEqual([p["tk"] for p in pf.pedidos_do_diario(pf.abrir_diario(payload))], ["VALEA60", "PETRA40"])
        self.assertEqual(pf.pedidos_do_diario("gz1:x"), [])
unittest.main()
