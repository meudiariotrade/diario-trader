-- v1147 — Freio de egress (30/11/2026, a pedido do dono do app).
-- A ponte antiga do Profit (v312) lia o diário inteiro (coluna data) a cada ~1 min com o login do usuário:
-- 19.419 leituras desde 16/11, ~4,9 GB de egress no plano grátis. O diário mora no D1 da Cloudflare desde 23/11.
-- Logado/anônimo continuam vendo só user_id, updated_at e revision; service_role não muda.
revoke select on public.diario from authenticated, anon;
grant select (user_id, updated_at, revision) on public.diario to authenticated;
-- Para desfazer: grant select on public.diario to authenticated;
