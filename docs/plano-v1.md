# Plano da primeira versão (v1)

Versão de 18/12/2026. Escopo: as funcionalidades "essenciais" do `PROJECT.MD`, com as regras de `docs/modelo-dados.md`. Stack: Bun + Hono + `bun:sqlite` (Drizzle) + Vite/React.

## O que entra e o que fica para depois

| Entra na v1 | Fica para versões seguintes |
| --- | --- |
| Cadastro de pessoas, contas, rendas e contas fixas com valor padrão | Gastos variáveis por categoria |
| Abrir mês com tudo pré-preenchido | Gráficos e dashboard |
| Distribuição automática, em etapas | Metas com acompanhamento — caixinhas (feito, ver abaixo) |
| Estimativa da luz e ajuste no mês seguinte | Previsões e projeções |
| Renda extra com regra própria | Sugestões de economia |
| Histórico mês a mês | Importação de extrato (CSV/OFX) |
| | Importação da planilha (descartada em 18/12/2026) |
| Iniciar com um clique e backup copiando um arquivo | |

### Metas com acompanhamento (caixinhas) — implementado em 20/12/2026

Ideia de 19/12/2026, aprovada como proposta. Regras em `PROJECT.MD` (decisões de 19/12/2026) e em `docs/modelo-dados.md` (regra 4 e decisões 32–36):

1. O investimento do mês (R$ 2.000 + 50% acima de R$ 8.000, com o piso das partes) enche primeiro a reserva de emergência até a meta.
2. O que sobra vai para as caixinhas por prioridade; cada uma recebe (meta − saldo) ÷ meses até a data. Se o dinheiro acabar, as de menor prioridade ficam sem receber no mês.
3. O resto vai para o longo prazo, que é a última caixinha, sem data nem meta.
4. A metade da renda extra que vai para o investimento segue a mesma ordem.

Telas: Cadastros → Caixinhas (meta, data, saldo com barra de progresso, quanto precisa no mês, prioridade arrastando), Saldos e Início mostram as caixinhas, e o cálculo do mês mostra quanto foi para a reserva, para cada caixinha e para o longo prazo.

## Estrutura do repositório

Código em inglês; documentação e interface em português.

```
finance-duo/
  PROJECT.MD
  docs/
  packages/core/     regras de cálculo em TypeScript puro + testes (bun test)
  apps/api/          Hono + Drizzle + bun:sqlite
  apps/web/          Vite + React
  data/finance.db    banco (fora do git; é o arquivo de backup)
  iniciar.bat        sobe o servidor e abre o navegador
```

## Etapas

Cada etapa termina com algo que funciona e pode ser testado.

1. **Esqueleto**: workspace Bun, Hono servindo uma página React, banco criado com as migrações do Drizzle, `iniciar.bat`.
2. **Regras de cálculo** (`packages/core`): sobra, investimento com piso das partes, destino reserva/longo prazo, renda extra, ajustes e distribuição em etapas. Os números reais de 2026 viram casos de teste (sem importar a planilha).
3. **Cadastros**: telas de pessoas, contas, rendas padrão e contas fixas padrão (com modo de estimativa).
4. **Mês**: abrir mês (gera rendas e despesas a partir dos padrões), marcar renda como recebida, ajustar valores, ver a distribuição sugerida e confirmar as transferências, lançar o valor real da luz, fechar o mês.
5. **Histórico**: lista de meses com renda, fixas, sobra, investido e partes; total do ano.
6. **Acabamento**: backup (botão ou instrução para copiar `data/finance.db`), README com como iniciar.

## Antes de começar

- Informar o saldo inicial da reserva ao começar a usar.
- Criar o repositório git nesta pasta (você disse que vai fazer isso).
- Confirmar que o Bun está instalado no Windows (`bun --version`).
