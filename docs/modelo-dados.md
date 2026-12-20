# Modelo de dados e regras de cálculo

Versão de 18/12/2026, baseada nas decisões registradas no `PROJECT.MD`. Este documento substitui a seção 4 da análise da planilha (documento privado, fora do git). Todos os nomes e valores de exemplo aqui são fictícios.

## Regras de negócio

As regras que o sistema implementa, todas decididas em 17/12/2026:

1. **Sobra do mês** = rendas de salário recebidas − contas fixas do mês − ajustes vindos do mês anterior.
2. **Investimento** = R$ 2.000 + 50% do que a sobra passar de R$ 8.000. Se a sobra for pequena, o investimento diminui (até zero) para que cada parte receba pelo menos R$ 1.500 (`regra.piso_parte`). Exemplo: sobra de R$ 5.000 → partes de R$ 1.500 e investimento de R$ 500.
3. **Partes**: o que sobra depois do investimento é dividido em 3 partes iguais (cada pessoa e o conjunto). Os centavos que não dividem exatamente vão para o conjunto.
4. **Destino do investimento** (atualizada em 19/12/2026 com as caixinhas): vai primeiro para a reserva de emergência até ela chegar a 3 meses de contas fixas (3 × média das fixas dos últimos 3 meses). O que sobra vai para as caixinhas com meta, na ordem de prioridade: cada uma recebe o que precisa no mês, = (valor da meta − saldo) ÷ meses até a data limite, contando o mês atual. Se o dinheiro acabar no meio da fila, as de baixo ficam sem receber naquele mês. Com a data vencida, a caixinha precisa de tudo o que falta; com a meta atingida, não recebe. O resto vai para o longo prazo (sem data nem meta, sempre o último).
5. **Renda extra** (PLR, restituição do IR, 13º, férias): não entra na sobra. 50% vai para o investimento (mesmo destino da regra 4, continuando de onde o investimento da sobra parou) e 50% é dividido em 3 partes iguais.
6. **Contas estimadas** (ex.: luz): o valor sugerido é a média dos últimos 3 meses. Quando o valor real chega, a diferença (real − estimado) entra no mês seguinte como ajuste, reduzindo (ou aumentando) a sobra.
7. **Distribuição por etapas**: cada renda é distribuída quando entra. O sistema recalcula o total do mês com todas as rendas recebidas até ali e transfere só a diferença em relação ao que já foi distribuído. Assim o caso em que um dos salários atrasa funciona sem conta manual.
8. **Gastos variáveis** não são registrados na v1: o sistema guarda só quanto foi para cada parte.

### Exemplo: um mês com as regras (valores fictícios)

| Etapa | Valor (R$) |
| --- | ---: |
| Rendas (Ana 10.000,00 + Bruno 5.000,00) | 15.000,00 |
| (−) Contas fixas | 6.000,00 |
| (=) Sobra | 9.000,00 |
| Investimento: 2.000 + 50% × (9.000,00 − 8.000) | 2.500,00 |
| Restante para as partes | 6.500,00 |
| Ana / Bruno / conjunto | 2.166,66 / 2.166,66 / 2.166,68 |

### Exemplo: distribuição em etapas, com o segundo salário atrasado (valores fictícios)

1. Dia 5 entra o salário da Ana (11.000,00). Sobra parcial = 11.000,00 − 6.000,00 = 5.000,00. Pelo piso das partes, cada parte recebe 1.500,00 e o investimento cai para 500,00 (sem o piso seriam 2.000 e 1.000,00).
2. Quando entra o salário do Bruno (5.000,00), o sistema recalcula com as duas rendas e transfere só a diferença para cada conta: sobra 10.000,00, investimento 3.000,00, partes 2.333,33 / 2.333,33 / 2.333,34; transfere +833,33 / +833,33 / +833,34 para as partes e +2.500,00 para o investimento.

## Tabelas

Valores sempre em centavos inteiros. Totais, sobra e partes são calculados, nunca guardados, exceto o que foi de fato transferido (`distribuicao_item`), que fica registrado.

| Tabela | Campos | Observações |
| --- | --- | --- |
| `pessoa` | id, nome, ativa | As duas pessoas do casal. |
| `conta` | id, nome, tipo (`pessoal`, `conjunto`, `reserva`, `caixinha`, `longo_prazo`), pessoa_id?, ativa, valor_meta?, data_meta?, prioridade | As contas de destino: a pessoal de cada pessoa, conjunto, reserva de emergência, as caixinhas com meta e o longo prazo. `valor_meta`, `data_meta` e `prioridade` (1 = recebe primeiro) só valem para caixinhas. |
| `categoria` | id, nome, grupo (`renda`, `fixa`), pessoa_id? (renda), valor_padrao, modo_estimativa (`fixo`, `media_3_meses`), ordem, ativa | Nome canônico ("Luz" uma vez só). Substitui a aba Configurações. |
| `regra` | id, vigente_desde, invest_base, sobra_limite, invest_pct_excedente, piso_parte, extra_pct_invest, reserva_meta_meses | Parâmetros das regras 2, 4 e 5 (hoje 200000, 800000, 50, 150000, 50, 3). Versionada: mudar um valor cria uma nova linha, e os meses antigos continuam calculados com a regra da época. |
| `mes` | id, ano, mes, status (`aberto`, `fechado`), regra_id | Fechar congela o mês. |
| `renda` | id, mes_id, categoria_id, pessoa_id, descricao, valor, data_recebimento?, tipo (`salario`, `extra`) | `data_recebimento` vazia = ainda não entrou, não entra no cálculo. |
| `despesa` | id, mes_id, categoria_id, descricao, valor_estimado, valor_real?, pago | `valor_real` vazio = ainda estimado (luz antes do dia 15). |
| `ajuste` | id, mes_destino_id, despesa_origem_id, valor | Criado quando o `valor_real` de uma despesa chega depois da distribuição. Positivo = a conta veio maior. |
| `distribuicao` | id, mes_id, data, observacao | Uma linha por etapa (dia 5, dia em que a outra renda entrou...). |
| `distribuicao_item` | id, distribuicao_id, conta_id, valor, origem (`sobra`, `extra`) | O que foi transferido para cada conta naquela etapa. |
| `saldo_conta` | id, conta_id, data, saldo | Saldo real informado por você (inclui rendimento). É a fonte da verdade para a meta da reserva e para projeções; o sistema não calcula saldo pelas transferências. |

## Respondidas em 18/12/2026

- Sobra pequena: garantir um mínimo nas partes, reduzindo o investimento.
- Saldo da reserva: informado manualmente (saldo real).
- Histórico da planilha: não será importado.
- Piso de cada parte: R$ 1.500.
- Meta da reserva: 3 × média das contas fixas dos últimos 3 meses.

## Decisões de implementação

Pontos que as regras não definiam e foram resolvidos na etapa 2 (19/12/2026), em `packages/core`:

1. **Arredondamento**: percentuais (50% do excedente, 50% da renda extra) são arredondados para baixo no centavo; o centavo que sobra fica nas partes. Médias (estimativa da luz, meta da reserva) são arredondadas para o centavo mais próximo.
2. **Sobra abaixo de 3 × piso** (menor que R$ 4.500): investimento zero e as 3 partes dividem o que houver, mesmo abaixo do piso.
3. **Sobra negativa**: nada é distribuído da sobra e o sistema mostra o déficit. O déficit não é levado automaticamente para o mês seguinte. A renda extra continua sendo distribuída normalmente.
4. **Despesas no cálculo do mês**: entram sempre pelo `valor_estimado`. Quando o `valor_real` é lançado, a diferença vira ajuste do mês seguinte, mesmo que a distribuição do mês ainda não esteja completa (assim o mês nunca conta a diferença duas vezes). Se o valor real chegar antes da primeira distribuição, basta corrigir o estimado.
5. **Meta da reserva**: usa a média das contas fixas dos 3 meses mais recentes, incluindo o mês atual. Com menos de 3 meses de histórico (o sistema começa do zero), usa os meses que existem.
6. **Saldo da reserva no cálculo**: é o saldo real informado sem contar as transferências do próprio mês. Assim, recalcular o mês nas etapas seguintes divide o investimento entre reserva e longo prazo do mesmo jeito.
7. **Reserva e renda extra no mesmo mês**: o investimento da sobra enche a reserva primeiro; o da renda extra completa o que faltar, e o resto vai para o longo prazo.
8. **Estimativa da luz**: a média usa o valor real de cada mês (ou o estimado, se o real não chegou). Sem histórico, usa o valor padrão da categoria.
9. **Distribuição em etapas**: a diferença é calculada por conta e por origem (sobra ou extra). Se um valor estimado subir depois de uma transferência, a diferença pode ser negativa (o sistema avisa que foi transferido a mais). Por causa dos centavos que vão para o conjunto, a diferença do conjunto pode ser de −1 centavo em alguns casos.
10. **Contas no código**: as partes pessoais são `personal_1` e `personal_2` (sempre iguais); quem é 1 ou 2 é definido pela API.

Pontos resolvidos nas etapas 3 a 6 (19/12/2026), na API e nas telas:

11. **Dados iniciais**: na primeira vez que o servidor sobe, cada tabela vazia recebe os dados iniciais (as 2 pessoas, as 5 contas, a regra atual valendo a partir de jan/2027, os 2 salários e as contas fixas). Nomes e valores vêm de `data/seed.json` quando o arquivo existe (fora do git); senão, de um exemplo fictício (ver 38). Tudo pode ser editado em Cadastros.
12. **Meses antes da primeira regra** (ex.: dez/2026 com a regra que vale a partir de jan/2027): usam a versão mais antiga.
13. **Nova versão da regra**: meses abertos a partir da data escolhida passam a usar a nova versão; meses fechados continuam com a regra da época.
14. **Meta da reserva**: a média usa as contas fixas como o mês as contou (valores estimados), igual à sobra. Assim, lançar a luz real depois da distribuição não muda o que já foi dividido.
15. **Saldo da reserva no mesmo dia de uma transferência**: é considerado anterior a ela (o fluxo normal é informar o saldo e depois transferir). Transferências de datas anteriores ao saldo são consideradas já incluídas nele.
16. **Saldo desatualizado**: o sistema não soma as transferências ao saldo (decisão de 18/12: saldo é sempre o real). Se houve transferências para a reserva depois do último saldo informado, o mês mostra um aviso pedindo para atualizar o saldo antes de confirmar.
17. **Valor real antes da distribuição**: ao lançar o valor real de uma conta num mês que ainda não teve distribuição, o estimado passa a ser o real automaticamente (não gera ajuste).
18. **Quando o ajuste é criado**: na hora em que o valor real é lançado, se o mês seguinte já estiver aberto; senão, quando o mês seguinte for aberto. Se o valor real for corrigido, o ajuste é atualizado. Se o mês seguinte já estiver fechado, o ajuste entra nele mesmo assim e aparece como valor a transferir ao reabrir.
19. **Partes pessoais** (revista em 20/12/2026, ver 37): `personal_1` e `personal_2` são as contas pessoais ativas das duas pessoas ativas, na ordem de cadastro das pessoas.
20. **Rendas padrão sem pessoa** não são geradas ao abrir o mês (toda renda precisa de uma pessoa).
21. **Mês fechado**: não aceita alterações; pode ser reaberto. Fechar com valores a transferir pede confirmação.
22. **Distribuição confirmada por engano**: pode ser removida enquanto o mês está aberto.
23. **Backup**: o botão "Baixar backup" gera uma cópia consistente do banco (SQLite `VACUUM INTO`), sem precisar desligar o servidor.
24. **Cliente HTTP do front**: axios com uma instância única (`apps/web/src/lib/http.ts`). O cliente tipado do Hono (`hc`) exigiria reescrever as rotas da API em cadeia e fazer o front checar tipos do código do servidor (Bun/Drizzle); com as rotas atuais os tipos não seriam inferidos, então o ganho não compensa.
25. **Remover cadastros**: pessoa, conta, renda padrão e conta fixa padrão só são apagadas se nada nos meses depende delas (rendas, contas, transferências, saldos informados, ligações entre pessoa e conta/renda). Senão a API responde 409 com a explicação e a tela sugere Inativar, para o histórico continuar completo.
26. **Ordem**: rendas e contas fixas padrão são ordenadas arrastando; a nova ordem é salva numa chamada só (`PUT /api/categories/order`). Pessoas e contas não têm ordem própria (a ordem das pessoas define Pessoal 1 e 2).
27. **Edição nas tabelas**: nada é salvo ao digitar. Cada linha tem Editar → Salvar/Cancelar (Enter salva, Esc cancela). Ações de um clique continuam imediatas: Ativo/Inativo, Pago e "Recebi hoje".
28. **Excluir mês**: só um mês aberto, e só se o mês seguinte não tiver ajustes vindos dele (nesse caso, excluir o seguinte antes). Apaga rendas, contas, ajustes recebidos e distribuições do mês; não mexe em cadastros nem em saldos informados.
29. **Resetar banco (período de testes)**: Cadastros → Sistema. Pede para digitar RESETAR; antes de apagar, salva uma cópia do banco em `backups/` ao lado do arquivo do banco (`data/backups/finance-AAAA-MM-DD-HHMMSS.db`), depois apaga tudo e recria os dados iniciais, como na primeira vez. Para voltar a uma cópia: com o servidor desligado, substitua `data/finance.db` por ela.
30. **Layout**: as tabelas ocupam a largura toda; o cálculo do mês e as transferências ficam abaixo delas e só vão para a lateral em telas bem largas (a partir de 1536 px). Nenhuma tabela rola para o lado a partir de 1024 px, nem em modo de edição. O histórico mostra os valores sem "R$" para caber.
31. **Adicionar itens**: toda tabela tem um botão "+ Adicionar …" no cabeçalho do card (ao lado do título), que abre o formulário numa janela. Assim adicionar não depende de rolar até o fim de uma tabela longa; a página rola normalmente, sem rolagem interna nas tabelas.
32. **Caixinhas no banco**: são contas do tipo `goal` com `target_amount`, `target_date` e `priority` (migração `0002_goal_accounts`, que recria a tabela `account` porque o SQLite não altera CHECK; as contas existentes e tudo que aponta para elas continuam iguais). Ficam em Cadastros → Caixinhas (adicionar, editar, inativar/remover como os outros cadastros, arrastar para mudar a prioridade); não aparecem em Pessoas e contas. Uma caixinha nova entra no fim da fila.
33. **Cálculo com caixinhas**: só as caixinhas ativas entram, na ordem de prioridade. O "precisa no mês" é arredondado para cima no centavo. O saldo usado é o último informado sem as transferências do próprio mês (como a reserva, decisão 6), então recalcular o mês nas etapas seguintes dá a mesma divisão; mudar a prioridade ou criar uma caixinha num mês aberto gera só a diferença a transferir (pode ser negativa para quem recebeu antes). Nas linhas de distribuição, a caixinha aparece como `goal:<id da conta>`.
34. **Meses fechados não mudam**: um mês fechado considera só as caixinhas que receberam transferência nele, cada uma com o valor que recebeu, na prioridade atual. Caixinhas criadas, removidas ou reordenadas depois não alteram o que o mês mostra nem criam valores a transferir. Antes das caixinhas, todo o investimento depois da reserva ia para o longo prazo, e esses meses continuam assim.
35. **Longo prazo obrigatório**: recebe o que sobra e precisa existir. A API recusa remover, inativar ou mudar o tipo da última conta de longo prazo ativa (409). O histórico conta como "Investido" o que foi para reserva, caixinhas e longo prazo.
36. **Aviso de saldo das caixinhas**: no mês aberto, aparece um aviso quando uma caixinha está sem saldo informado (o cálculo usa R$ 0,00) ou recebeu transferências depois do último saldo informado. Em Cadastros → Caixinhas, o "precisa no mês" é o do mês do calendário, com o último saldo informado.
37. **Contas de destino sem ambiguidade** (20/12/2026): antes, as partes 1 e 2 eram "as duas primeiras contas pessoais ativas" e conjunto, reserva e longo prazo eram "a primeira ativa de cada tipo"; uma conta a mais ficava de fora sem aviso. Agora:
    - toda conta pessoal precisa de uma pessoa, e cada pessoa tem no máximo uma conta pessoal ativa (a API responde 400/409 com a explicação);
    - as partes 1 e 2 vêm das pessoas ativas, na ordem de cadastro; a conta de cada uma é a parte dela;
    - só pode haver uma conta conjunta, uma reserva de emergência e um longo prazo ativos (409). Para trocar de banco: inativar a antiga e criar (ou ativar) a nova. O longo prazo não pode ser inativado nem removido, então é renomeado;
    - se faltar uma conta, sobrar uma (bancos com dados antigos) ou não houver exatamente 2 pessoas ativas, a tela do mês mostra o que ajustar e não deixa confirmar a distribuição;
    - o longo prazo aparece só em Cadastros → Caixinhas, com o nome editável ali; Pessoas e contas mostra pessoais, conjunta e reserva.
    Transferências já feitas não mudam: continuam ligadas às mesmas contas.
38. **Repositório público sem dados reais** (20/12/2026): os dados iniciais no código são um exemplo fictício (Ana e Bruno, contas fixas genéricas que somam R$ 6.000). Os valores reais ficam em `data/seed.json` (lido na subida do servidor e no Resetar banco) e a análise da planilha em `docs/privado/`; as duas pastas estão no `.gitignore`. Os testes usam só valores fictícios.

## Nomes no código

Todo o código é escrito em inglês. As tabelas e campos acima ficam assim:

| Documento | Código |
| --- | --- |
| `pessoa` | `person` |
| `conta` (pessoal, conjunto, reserva, caixinha, longo_prazo) | `account` (`personal`, `joint`, `emergency_reserve`, `goal`, `long_term`) |
| valor_meta / data_meta / prioridade | `target_amount` / `target_date` / `priority` |
| `categoria` (renda, fixa) | `category` (`income`, `fixed_expense`) |
| `regra` | `rule_set` |
| `mes` | `month` |
| `renda` (salario, extra) | `income` (`salary`, `extra`) |
| `despesa` | `expense` |
| `ajuste` | `adjustment` |
| `distribuicao` / `distribuicao_item` | `distribution` / `distribution_item` |
| `saldo_conta` | `account_balance` |
| sobra / investimento / parte / piso | `surplus` / `investment` / `share` / `share_floor` |
