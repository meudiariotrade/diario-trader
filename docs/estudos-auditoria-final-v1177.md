# Auditoria final do Estúdio de Estudos — v1177

## Escopo
Oito etapas v1170–v1177, restritas à Central de Estudos. Foram lidos os motores de cards, coleções, gráficos, Mercado na Prática e Professor Áurea, a integração das telas e o currículo estático. A v1176 está confirmada no site público. Os quatro workflows da v1176 concluíram com sucesso. A v1177 ainda depende de CI e deploy.

## Correções
- Gráficos de baixa: inverter os rótulos dos pivôs ao espelhar preços; cor da linha coerente; rótulos de níveis com espaçamento sem mover os níveis matemáticos. Carregar o motor antes de gerar gráfico a partir da Academia.
- Comparativos de coleções: manter até cinco linhas; card avulso continua sendo síntese de até três. Rascunhos inalterados não truncam o original. Validar chaves de formato.
- Agenda: escolher primeiro campo de resultado efetivamente preenchido, conservar zero, rejeitar NaN e data inválida. Panorama tolera entradas nulas e estruturas inválidas.
- Cancelar a preparação de ZIP se sair da coleção, trocar de material ou conta.
- Currículo: esclarecer resultado de trava de opções líquido dos prêmios e antes dos custos, hipótese simplificada da dinâmica dívida/PIB, riscos dos Treasuries e interpretação não determinística de inclinação da curva.

## Testes
Novas regressões matemáticas de retração e projeção de Fibonacci nos dois sentidos, pivôs, integridade de rascunho, cinco linhas de comparativos, agenda e panorama. O workflow existente conserva os testes de 45 aulas, 13 temas em três níveis, navegação desktop/mobile, seis estilos, formatos, PNG, ZIP, editor, gráficos e Mercado na Prática. Não afirmar aprovação antes do resultado do CI.

## Limites da validação
Testes de browser automatizados em Chromium com dados determinísticos não equivalem a testes em iPhone físico/Safari, conta autenticada, compartilhamento real por WhatsApp, chamada de IA real, consulta de todos os ativos reais ou revisão independente de todo o currículo. O material privado e o Mentor 3D não foram modificados. Os gráficos anexados e rascunhos ficam na sessão; panorama semanal requer texto importado; cards são sínteses, e coleções podem exigir um formato maior se não couberem. Nenhuma nova dependência externa, chamada automática de IA, migração de dados ou alteração do Terminal/Supabase.
