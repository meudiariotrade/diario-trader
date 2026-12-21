-- Fase B (Knowledge Brain): migração puramente aditiva para alinhar as categorias
-- já usadas no cliente (src/ai/cerebro-ia.js e src/ai/cerebro-estudos.js) com o banco.
-- Não altera nem apaga nenhum registro existente.
--
-- Rollback seguro:
--   alter table public.conhecimento_trading
--     drop constraint if exists conhecimento_trading_categoria_check,
--     add constraint conhecimento_trading_categoria_check
--       check (categoria in ('Analise_Tecnica','Fibonaccing','Price_Action','Fundamentalista','Fatos_Relevantes_Macro','Gestao_Risco'));

alter table public.conhecimento_trading
  drop constraint if exists conhecimento_trading_categoria_check,
  add constraint conhecimento_trading_categoria_check
    check (categoria in (
      'Analise_Tecnica',
      'Fibonaccing',
      'Price_Action',
      'Fundamentalista',
      'Fatos_Relevantes_Macro',
      'Gestao_Risco',
      'Opcoes',
      'Economia'
    ));
