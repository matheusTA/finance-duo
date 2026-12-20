# Projeto: Sistema de finanças do casal

## Contexto
Eu e minha esposa organizamos as finanças da casa numa planilha do Google Sheets.
Quero substituir essa planilha por um sistema próprio, mais fácil de usar e com
recursos de análise e previsão. A planilha atual (.xlsx) está nos arquivos do
projeto; consulte-a sempre que precisar entender a lógica ou os dados históricos.

## Como a planilha funciona hoje
- Cada mês tem uma aba própria.
- Uma aba de "configurações globais" guarda os valores que se repetem
  (salários, contas fixas, etc.), para eu não precisar digitar tudo de novo a cada mês.
- Em cada mês eu registro:
  1. A renda de cada um (minha e da minha esposa).
  2. As contas fixas da casa.
- Depois disso o dinheiro é distribuído assim:
  1. Renda total − contas fixas = sobra.
  2. Da sobra, separo um valor para investimento
     [fixo ou percentual? hoje faço como: 2 mil fixo por mês].
  3. O restante é dividido em 3 partes iguais:
     - uma parte minha (para as minhas contas e gastos pessoais),
     - uma parte dela (para as contas e gastos dela),
     - uma parte "conjunta" (para gastos em comum: restaurante, cinema, viagens etc.).

### Exemplo
- Eu recebo R$ 10.000 e ela recebe R$ 5.000 → total de R$ 15.000
- Contas fixas da casa: R$ 5.000 → sobra de R$ 10.000
- Investimento: R$ 2.000 → restam R$ 8.000
- Divisão por 3: ≈ R$ 2.666,67 para mim, ≈ R$ 2.666,67 para ela
  e ≈ R$ 2.666,67 na conta conjunta

### Dor que sinto usando a planilha
- Eu recebo o salario dia 5 e faço todos os calculos e divisões de dinheiro, porem algumas contas so fecham no dia 15 como por exemplo a conta de luz
  entao eu tenho que supor quanto vai ser o valor dela naquele mes, mas pode ser um pouco a mais ou a menos.

## Objetivo
Construir um sistema (web local está ótimo) que:
1. Reproduza essa lógica de distribuição mensal sem retrabalho.
2. Me ajude a entender onde estamos gastando.
3. Dê sugestões de economia.
4. Permita definir metas (ex.: juntar X até tal data) e acompanhar o progresso.
5. Faça previsões (ex.: projeção de saldo, de investimentos acumulados
   e de gastos para os próximos meses).

## Funcionalidades
### Essenciais (primeira versão)
- Cadastro de rendas (por pessoa) e de contas fixas, com valores padrão
  que se repetem automaticamente todo mês e podem ser ajustados pontualmente.
- Fechamento mensal com o cálculo automático da distribuição
  (investimento + 3 partes).
- Regras de distribuição configuráveis (valor ou % de investimento, proporção
  das partes — hoje é 1/3 para cada, mas pode mudar).
- Histórico mês a mês.
- Importação dos dados históricos da planilha atual.

### Desejáveis (próximas versões)
- Registro de gastos variáveis por categoria e por "bolso"
  (meu, dela, conjunto).
- Dashboard com gráficos: gastos por categoria, evolução mensal,
  comparação entre meses.
- Metas financeiras com acompanhamento.
- Previsões e projeções.
- Sugestões de economia com base no histórico.
- Importação de extrato bancário/fatura de cartão (CSV/OFX)

## Restrições técnicas
- Roda localmente no meu computador; nada hospedado na nuvem.
- Sem login nem autenticação (só nós dois usamos, na mesma máquina).
- Banco de dados em arquivo (ex.: SQLite); a escolha final será discutida.
- Uso esporádico (cerca de 2 vezes por mês), então precisa ser simples de
  abrir e usar, sem manutenção.
- Deve ser fácil fazer backup (ex.: copiar um único arquivo).
- [Sistema operacional: windows]
- [Linguagens/tecnologias que eu já conheço ou prefiro: typescript, node, react]

## Decisões já tomadas
[Atualize esta seção conforme o projeto avança: stack escolhida, modelo de
dados, convenções, etc. Enquanto estiver vazia, nada foi decidido ainda.]

- 17/12/2026: Não escrever código antes de discutir e fechar o modelo de controle do dinheiro.
- 17/12/2026: Todos os arquivos do projeto ficam nesta pasta (`D:\dev\finance-duo`), que vai para o git.
- 17/12/2026: Regra do investimento mensal: R$ 2.000 + 50% do que a sobra passar de R$ 8.000 (sobra = renda − contas fixas). O restante é dividido em 3 partes iguais.
- 17/12/2026: Reserva de emergência com meta de 3 meses de contas fixas (3 × a média das contas fixas). Ao atingir a meta, o investimento mensal passa a ir para um investimento de longo prazo separado.
- 17/12/2026: Modelo de divisão: pote único. Depois das contas fixas e do investimento, o restante é dividido em 3 partes iguais (minha, dela e conjunta), cada uma em sua própria conta.
- 17/12/2026: Renda extra (PLR, restituição do IR, 13º, férias) não entra na sobra do mês: 50% vai para o investimento e 50% é dividido em 3 partes iguais.
- 17/12/2026: Gastos variáveis não são registrados por enquanto: o sistema registra só quanto foi para cada parte (minha, dela e conjunta). Pode ser revisto quando formos fazer a funcionalidade desejável de gastos por categoria.
- 17/12/2026: Contas que fecham depois do dia 5 (ex.: luz): o sistema sugere uma estimativa pela média dos últimos 3 meses; quando o valor real chega, a diferença (real − estimado) entra automaticamente no fechamento do mês seguinte.
- 17/12/2026: Stack: Bun (runtime) + Hono (API) + SQLite embutido do Bun (`bun:sqlite`) com Drizzle + Vite/React no front. Um comando (ou atalho .bat) sobe o servidor em localhost, serve o front compilado e abre o navegador. Hono escolhido por rodar nativo no Bun e permitir migrar para Node se preciso.
- 18/12/2026: Se a sobra for pequena, o investimento diminui para garantir um valor mínimo em cada uma das 3 partes (mínimo de R$ 1.500 por parte).
- 18/12/2026: O saldo da reserva e do longo prazo é informado manualmente (saldo real da conta, com rendimento), não calculado pelas transferências.
- 18/12/2026: Os dados históricos da planilha não serão importados. O sistema começa do zero (removido do escopo da v1).
- 18/12/2026: A meta da reserva (3 meses de contas fixas) usa a média das contas fixas dos últimos 3 meses.
- 18/12/2026: Todo o código (nomes de variáveis, funções, tabelas, arquivos e comentários) é escrito em inglês. Documentação e interface ficam em português.
- 19/12/2026: Front-end estilizado com Tailwind CSS.
- 19/12/2026: Front-end usa bibliotecas prontas: TanStack Query, shadcn/ui, react-hook-form + zod, React Router e axios.
- 19/12/2026: Caixinhas com metas (ex.: viagem, carro novo, piano), cada uma com valor da meta, data limite e prioridade. O valor que vai para elas é o investimento do mês (R$ 2.000 + 50% acima de R$ 8.000, com o piso de R$ 1.500 por parte): ele enche primeiro a reserva de emergência até a meta, e o que sobra vai para as caixinhas.
- 19/12/2026: As caixinhas recebem na ordem de prioridade: a primeira recebe o que precisa no mês, depois a próxima, e assim por diante. Se o dinheiro acabar, as de menor prioridade ficam sem receber naquele mês.
- 19/12/2026: O que uma caixinha precisa no mês = (valor da meta − saldo) ÷ meses até a data limite, contando o mês atual. Com a data vencida, precisa de tudo o que falta. Caixinha com a meta atingida não recebe.
- 19/12/2026: O que sobrar depois das caixinhas vai para o longo prazo, que funciona como uma caixinha sem data nem meta, sempre a última da fila. Ele não pode ser removido nem inativado enquanto for a única conta de longo prazo.
- 19/12/2026: Renda extra: a metade que vai para o investimento segue a mesma ordem (reserva, caixinhas, longo prazo), continuando de onde o investimento da sobra parou.
- 19/12/2026: O saldo das caixinhas é informado manualmente em Saldos, como o da reserva, com o mesmo aviso quando o saldo está desatualizado.
- 20/12/2026: Contas de destino sem ambiguidade: toda conta pessoal pertence a uma pessoa e cada pessoa tem só uma conta pessoal ativa (as partes 1 e 2 são a conta de cada pessoa, não "as duas primeiras da lista"). Só pode haver uma conta conjunta, uma reserva de emergência e um longo prazo ativos; para trocar de banco, inativa-se a conta antiga e cria-se a nova (o longo prazo é renomeado, pois não pode ficar sem). Se faltar alguma conta, a tela do mês avisa e não distribui.
- 20/12/2026: O longo prazo aparece só em Cadastros → Caixinhas (onde o nome é editável), não mais em Pessoas e contas.
- Histórico e alternativas descartadas: seção "Decisões" da análise da planilha (`docs/privado/analise-planilha.md`, documento privado, fora do git).
- 20/12/2026: O repositório no GitHub é público, então nada com valores reais vai para o git: os dados iniciais publicados são um exemplo fictício (Ana e Bruno) e os valores reais do casal ficam em `data/seed.json` e `docs/privado/`, que só existem neste computador.

## Como quero que você trabalhe
- Respeite as decisões já tomadas; se achar que alguma deve mudar,
  explique o motivo e pergunte antes de mudar.
- Faça perguntas quando algo não estiver claro, em vez de supor.
- Construa de forma incremental: primeiro o essencial funcionando, depois os extras.
- Explique as escolhas técnicas de forma breve e objetiva.
- Responda em português.
