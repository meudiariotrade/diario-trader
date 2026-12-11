# Limpeza v1487

Removidos por não serem carregados nem publicados (cópia de segurança fora do repositório; o histórico do git também guarda tudo):

- `etapa1.js` (raiz): cópia antiga (v807) e divergente de `src/intelligence/etapa1.js`. O `index.html` carrega só a versão de `src/`, e o build não publica a da raiz.
- `diario_trader_v1100.zip`: pacote de instalação da v1100 (script e leia-me), já aplicado; nenhum arquivo o usa.
- `prettier` (devDependency): nenhum script, teste ou workflow chama o prettier.

Conferidos e mantidos (estão em uso): `mercado-v406.js`, `recursos.js`, `test-validacao-terminal.cjs` (roda no `npm test`), `scripts/redesign-v560.cjs` e `design-system-v560.css` (gerador do tema v560), `skills-lock.json`.
