-- v1501: registro das automações (automacao_log) só para o dono ler; escrita só pelo servidor (service_role).
-- Aplicada em produção em 12/12/2026 a pedido do dono. Pode ser reaplicada sem erro.
drop policy if exists "automacao leitura" on public.automacao_log;
drop policy if exists "automacao leitura dono" on public.automacao_log;
create policy "automacao leitura dono" on public.automacao_log as permissive for select to authenticated
  using ((select auth.uid()) = 'be69a02b-ee64-45f7-aa25-f07879b35ffa'::uuid);
revoke insert, update, delete, truncate, references, trigger on public.automacao_log from authenticated;
revoke all on public.automacao_log from anon;
