"""Contas da ponte da Exness com negócios de exemplo, sem MetaTrader (rodado por v1721-ponte-exness.test.cjs)."""
import importlib.util, pathlib, unittest
p = pathlib.Path(__file__).parents[1] / "bridge-mt5" / "ponte_mt5.py"
sp = importlib.util.spec_from_file_location("ponte_mt5", p); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
T = 1798200000

def deal(t, pid, tipo, entry, vol, preco, lucro=0, com=0, swap=0, seg=0, order=None, sym="XAUUSDm"):
    return dict(ticket=t, order=order or t, position_id=pid, type=tipo, entry=entry, volume=vol, price=preco, profit=lucro,
                commission=com, swap=swap, fee=0, time=T + seg, time_msc=(T + seg) * 1000, symbol=sym)
def ordem(t, pid, sl=0, tp=0):
    return dict(ticket=t, position_id=pid, sl=sl, tp=tp, time_setup=T, time_setup_msc=T * 1000)

class Contas(unittest.TestCase):
    def test_compra_simples_com_custos_e_risco(self):
        # 0,10 lote de ouro (100 onças por lote): 2600 -> 2612 = US$ 120; stop 2594 = risco de US$ 60
        ds = [deal(1, 9, 0, 0, .1, 2600, com=-.35), deal(2, 9, 1, 1, .1, 2612, 120, com=-.35, swap=-1, seg=3600)]
        (o,), n = m.montar_operacoes(ds, [ordem(1, 9, 2594, 2620), ordem(2, 9)], "c1", "USD")
        self.assertEqual((o["ativo"], o["lado"], o["resultado"], o["custos"], o["risco"], o["stop"], o["alvo"], n), ("XAUUSD", "C", 118.3, 1.7, 60, 2594, 2620, 0))
        self.assertRegex(o["id"], r"^mt[0-9a-f]{14}$")
    def test_venda_no_prejuizo(self):
        ds = [deal(1, 9, 1, 0, 1, 1.1, sym="EURUSDm"), deal(2, 9, 0, 1, 1, 1.102, -200, sym="EURUSDm")]
        o = m.montar_operacoes(ds, [ordem(1, 9, 1.103)], "c1", "USD")[0][0]
        self.assertEqual((o["ativo"], o["lado"], o["resultado"], o["risco"]), ("EURUSD", "V", -200, 300))
    def test_parcial_so_entra_quando_zera(self):
        a, b, c = deal(1, 9, 0, 0, .2, 100), deal(2, 9, 1, 1, .1, 110, 10, seg=5), deal(3, 9, 1, 1, .1, 130, 30, seg=9)
        self.assertEqual(m.montar_operacoes([a, b], [], "c1", "USD"), ([], 0))
        o = m.montar_operacoes([c, a, b], [], "c1", "USD")[0][0]
        self.assertEqual((o["saida"], o["resultado"], o["lotes"], o["parciais"]), (120, 40, .2, 2))
    def test_aberta_deposito_e_incompleta(self):
        dep = dict(ticket=5, order=0, position_id=0, type=2, entry=0, volume=0, price=0, profit=2000, time=T, symbol="")
        self.assertEqual(m.montar_operacoes([dep, deal(1, 9, 0, 0, .1, 100)], [], "c1", "USD"), ([], 0))
        self.assertEqual(m.montar_operacoes([deal(2, 9, 1, 1, .1, 110, 10)], [], "c1", "USD"), ([], 1))
    def test_stop_no_lucro_nao_vira_risco_e_primeiro_stop_visto_vale(self):
        ds = [deal(1, 9, 0, 0, .1, 100), deal(2, 9, 1, 1, .1, 110, 100)]
        self.assertNotIn("risco", m.montar_operacoes(ds, [ordem(1, 9, 105)], "c1", "USD")[0][0])
        self.assertEqual(m.montar_operacoes(ds, [], "c1", "USD", {"9": 95})[0][0]["risco"], 50)
    def test_conta_em_centavos_e_moeda(self):
        ds = [deal(1, 9, 0, 0, .1, 100), deal(2, 9, 1, 1, .1, 110, 250)]
        o = m.montar_operacoes(ds, [], "c1", "USC")[0][0]
        self.assertEqual((o["moeda"], o["resultado"]), ("USD", 2.5))
    def test_hora_do_servidor(self):
        self.assertEqual(m.desvio_servidor([T + 7199], T), 7200)
        self.assertEqual(m.desvio_servidor([T - 90000, T + 2], T), 0)
        self.assertEqual(m.desvio_servidor([], T), 0)
        self.assertEqual(m.iso(T, 7200), m.iso(T - 7200))
    def test_simbolo(self):
        self.assertEqual([m.simbolo(s) for s in ("EURUSDm", "XAUUSD", "US500m", "USTECc", "BTCUSDz")], ["EURUSD", "XAUUSD", "US500", "USTEC", "BTCUSD"])
    def test_conta_nao_leva_numero_inteiro_e_ritmo(self):
        info = dict(login=123456789, company="Exness", trade_mode=2, currency="USD", leverage=2, balance=400, equity=410, margin=50, margin_free=360, profit=10)
        pos = dict(symbol="XAUUSDm", type=0, volume=.01, price_open=2600, price_current=2610, sl=0, tp=0, profit=10, swap=0, time=T)
        c = m.montar_conta(info, [pos], "c1"); c["fila"] = 0
        self.assertNotIn("123456789", str(c)); self.assertEqual(c["final"], "789"); self.assertIsNone(c["posicoes"][0]["stop"])
        self.assertFalse(m.deve_enviar(c, c, 10)); self.assertTrue(m.deve_enviar(c, c, 20))
        vazio = {**c, "posicoes": []}
        self.assertTrue(m.deve_enviar(vazio, c, 1)); self.assertFalse(m.deve_enviar(vazio, vazio, 599)); self.assertTrue(m.deve_enviar(vazio, vazio, 600))
unittest.main()
