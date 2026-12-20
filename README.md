# Finanças do casal

Sistema local para organizar as finanças da casa. Roda só no seu computador, sem login e sem nuvem.
Decisões e regras: `PROJECT.MD`, `docs/modelo-dados.md` e `docs/plano-v1.md`.

## Requisitos

- Windows
- [Bun](https://bun.sh) **1.5.0** (versão usada no desenvolvimento). Para instalar:

  ```powershell
  powershell -c "irm bun.sh/install.ps1 | iex"
  ```

## Como iniciar

Dê dois cliques em **`iniciar.bat`**. Ele instala as dependências (só na primeira vez), compila a interface,
sobe o servidor e abre o navegador em http://localhost:3210. Para desligar, feche a janela preta.

Na primeira vez, o sistema já vem com as duas pessoas, as 5 contas (pessoal de cada um, conjunto, reserva de
emergência e longo prazo), as regras de distribuição, os salários e as contas fixas. Tudo pode ser alterado em
**Cadastros**.

Esses dados iniciais vêm de `data/seed.json`, se o arquivo existir (é onde ficam os nomes e valores reais; a pasta
`data/` nunca vai para o git). Sem ele, o sistema usa um exemplo fictício (Ana e Bruno). O mesmo vale para o
**Resetar banco**. Formato:

```json
{
  "people": [{ "name": "Ana", "salary": 10000 }, { "name": "Bruno", "salary": 5000 }],
  "fixedExpenses": [{ "name": "Aluguel", "amount": 2500 }, { "name": "Luz", "amount": 300, "threeMonthAverage": true }]
}
```

## Antes do primeiro mês

1. Em **Cadastros → Saldos**, informe o saldo atual da reserva de emergência e do longo prazo.
2. Confira em **Cadastros → Rendas padrão** e **Contas fixas padrão** se os valores estão certos.

## Uso no dia a dia

1. **Dia 5 (salário):** vá em **Mês** e clique em **Abrir**. Rendas e contas fixas vêm preenchidas (a luz pela
   média dos últimos 3 meses) e a diferença da luz do mês anterior entra sozinha como ajuste.
2. Ajuste algum valor se precisar e clique em **Recebi hoje** na renda que entrou.
3. Veja o **Cálculo do mês** e a lista de **Transferências**. Faça as transferências no banco e clique em
   **Confirmar transferências**.
4. **Quando outra renda entrar** (ex.: salário atrasado), marque como recebida: o sistema mostra só a diferença a
   transferir. Confirme de novo.
5. **Renda extra** (PLR, restituição do IR, 13º, férias): **+ Adicionar renda**, tipo "Renda extra". Metade vai para o
   investimento e metade é dividida em 3.
6. **Quando a conta de luz chegar:** digite o valor real na coluna **Valor real**. A diferença entra no próximo mês.
7. Sempre que olhar a caixinha, atualize o saldo em **Cadastros → Saldos**. O mês avisa quando o saldo está
   desatualizado.
8. **No fim do mês:** clique em **Fechar mês**. Um mês fechado não muda mais (dá para reabrir se precisar).

O **Histórico** mostra mês a mês a renda, as contas, a sobra, o investido e as partes, com o total do ano.

## Backup

Todos os dados ficam em um único arquivo: **`data/finance.db`**. Duas formas de fazer backup:

- Clique em **Baixar backup** no topo da página (funciona com o sistema aberto).
- Ou feche o servidor e copie o arquivo `data/finance.db` para outro lugar (pendrive, nuvem pessoal etc.).

Para restaurar, feche o servidor e coloque a cópia em `data/finance.db`.

O arquivo do banco não vai para o git (está no `.gitignore`).

### Resetar o banco (período de testes)

Em **Cadastros → Sistema → Resetar banco de dados** (pede para digitar RESETAR) o app volta ao estado da primeira vez que abriu. Antes de apagar, ele salva uma cópia do banco em `data/backups/`; para voltar a ela, feche o servidor e coloque a cópia no lugar de `data/finance.db`.

## Comandos (para desenvolvimento)

| Comando | O que faz |
| --- | --- |
| `bun install` | Instala as dependências |
| `bun run dev` | Modo desenvolvimento: API em http://localhost:3210 e interface com recarga automática em http://localhost:5173 |
| `bun run build` | Compila a interface (`apps/web/dist`) |
| `bun run start` | Sobe o servidor de produção (API + interface) em http://localhost:3210 |
| `bun test` | Roda os testes |
| `bun run typecheck` | Confere os tipos do TypeScript |
| `bun run db:generate` | Gera uma nova migração depois de mudar `apps/api/src/db/schema.ts` |
| `bun run db:migrate` | Aplica as migrações (o servidor também aplica sozinho ao iniciar) |

Variáveis opcionais: `PORT` (porta do servidor, padrão 3210) e `FINANCE_DB_FILE` (outro arquivo de banco, útil para
testar sem mexer nos dados reais).

## Estrutura

```
packages/core/   regras de cálculo (TypeScript puro) e testes
apps/api/        servidor (Hono + Drizzle + bun:sqlite)
apps/web/        interface (Vite + React + shadcn/ui + TanStack Query)
data/            banco de dados (finance.db)
```
