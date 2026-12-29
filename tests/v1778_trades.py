"""v1778: Histórico de Ordens do Profit -> diário. Uso: python v1778_trades.py arquivo.csv (imprime as operações) ou sem argumento (testes)."""
import importlib.util, json, os, pathlib, sys, tempfile, time, types, unittest
sys.modules.setdefault("requests", types.ModuleType("requests"))
sp = importlib.util.spec_from_file_location("ponte_pf", pathlib.Path(__file__).parents[1] / "bridge-profit/ponte_profit_cloudflare.py")
p = importlib.util.module_from_spec(sp); sp.loader.exec_module(p); p.log = lambda m: None
FIX = pathlib.Path(__file__).parent / "fixtures/profit-historico-ordens-v1778.csv"
if len(sys.argv) > 1:
    print(json.dumps(p.operacoes_do_historico(FIX.read_text(encoding="cp1252")))); sys.exit(0)

class Trades(unittest.TestCase):
    def setUp(self):
        r = pathlib.Path(tempfile.mkdtemp()); self.rel, self.down = r / "relatorios_profit", r / "Downloads"; self.down.mkdir()
        self.est = r / "e.json"; self.w = self.novo(); self.mandou = []; self.resp = (True, "ok"); p.enviar_records_d1 = lambda a, c, b: (self.mandou.append((c, len(b))), self.resp)[1]
    def novo(self): return p.ProfitCsvWatcher(self.rel, [self.down], self.est)
    def por(self, pasta, nome="ordens.csv", dias=0):
        a = pasta / nome; a.write_bytes(FIX.read_bytes()); t = time.time() - dias * 86400; os.utime(a, (t, t)); return a
    def test_acha_em_downloads_e_manda_uma_vez(self):
        self.por(self.down); self.assertEqual(p.enviar_trades_csv(None, self.w), 3); self.assertEqual(p.enviar_trades_csv(None, self.w), 0)
        self.assertEqual(p.enviar_trades_csv(None, self.novo()), 0)  # ligar a ponte de novo não repete
        self.assertEqual(self.mandou, [("operacoes_profit", 3)])
    def test_internet_caiu_tenta_de_novo(self):
        self.por(self.down); self.resp = (False, "HTTP 500"); self.assertEqual(p.enviar_trades_csv(None, self.w), 0)
        self.resp = (True, "ok"); self.assertEqual(p.enviar_trades_csv(None, self.w), 3)
    def test_arquivo_velho_ou_de_outro_assunto_fica_de_fora(self):
        self.por(self.down, dias=9); (self.down / "banco.csv").write_text("Data;Ativo;Preço\n01/12/2026;PETR4;40,00\n", encoding="utf-8")
        self.assertEqual(p.enviar_trades_csv(None, self.w), 0)
    def test_pasta_antiga_continua(self):
        self.por(self.rel); self.assertEqual(p.enviar_trades_csv(None, self.w), 3)
    def test_relatorio_de_performance_continua(self):
        (self.rel / "perf.csv").write_text("Ativo;Abertura;Fechamento;Qtd Compra;Lado;Preço Compra;Preço Venda;Res. Operação\nWINZ26;01/12/2026 10:00:00;01/12/2026 10:10:00;2;C;160.000,00;160.100,00;40,00\n", encoding="cp1252")
        self.assertEqual(p.enviar_trades_csv(None, self.w), 1)
    def test_venda_sem_compra_no_arquivo_nao_vira_trade(self):
        ops, fora = p.operacoes_do_historico(FIX.read_text(encoding="cp1252")); self.assertEqual(fora, ["PETR4"]); self.assertNotIn("PETR4", [o["ativo"] for o in ops])
unittest.main()
