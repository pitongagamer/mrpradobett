# MR PRADO BETT — calendário real e palpites recreativos
Projeto gratuito, sem compra de pontos, apostas financeiras, depósitos, saques, prêmios, transferência ou conversão de pontos. Previsões gratuitas de placar permanecem neste dispositivo; 3 pontos pelo placar exato e 1 pelo resultado. As odds ilustrativas são meras estimativas e não alteram a pontuação nem implicam qualquer ganho, perda ou retorno financeiro.

## Fonte
Football-Data.org Free: 12 competições, entre elas Brasileirão Série A, Champions League, Premier League, La Liga, Bundesliga e Serie A. Placares e agendas podem ter atraso. [Cobertura](https://www.football-data.org/coverage), [planos](https://www.football-data.org/pricing), [termos](https://www.football-data.org/client/register). Atribuição visível no rodapé. Sem escudos/imagens do provedor, sem dados da VelvetSpin. A chave vale para um único aplicativo/domínio; não reutilizar em outros projetos. Não contratar add-ons.

## Deploy exclusivo no Cloudflare Pages
1. Gere uma base D1 exclusiva no plano gratuito, execute migrations/0001_sports_cache.sql e vincule em produção como SPORTS_DB. NÃO vincule o banco do Mr Prado Bet manual.
2. Adicione a chave Football-Data.org como secret FOOTBALL_DATA_TOKEN, exclusivamente no ambiente Production. Não a coloque em código, logs, query strings, arquivo de configuração ou ambiente de preview.
3. Build command: mkdir -p dist && cp index.html style.css main.js sports.mjs _headers _routes.json dist/
4. Diretório: dist. O handler fica em functions/api/football.js e o módulo football-data.mjs na raiz do repositório, compilados apenas no servidor. O arquivo worker.mjs anterior é legado de teste API-Football e não deve ser implantado. Sem Worker extra nem Cron externo.
5. O frontend consulta a API própria a cada 2 min (30 s enquanto aguarda dados); o servidor consulta a fonte quando a arena é acessada, no máximo a cada 15 min, usando cache D1 com trava atômica global. Sem visitantes, não realiza chamadas. Cada ciclo consulta a lista de partidas e até quatro classificações, abaixo de dez chamadas por minuto. Classificações têm cache de 12 horas; odds são estimativas simples baseadas em pontos e saldo por jogo, com fallback neutro quando indisponível. Não são cotações, previsões calibradas ou recomendações de aposta.
6. Jogos de hoje e amanhã filtrados por dia em America/Sao_Paulo; resultados arquivados 14 dias. Fonte com erro ou desatualizada impede novos palpites. Sem binding/chave, demo claramente separada. Com configuração e cache ainda vazio, exibe indisponível até a primeira atualização. Nenhuma chave, resposta bruta ou tabela interna é servida ao navegador.
7. Se um dia a conta for cancelada, remova o cache e desabilite a fonte; dados do provedor não podem continuar sendo publicados após cancelamento.

## Testes
node --test sports-test.mjs football-data-test.mjs

## Arena recreativa com conta e boletins
Migração separada e aditiva `migrations/0002_recreational_accounts.sql`: cria tabelas de contas por apelido, códigos aleatórios de acesso (128 bits), sessões, limites de autenticação, boletins e recuperação de créditos. Configure secret independente `ARENA_AUTH_SECRET` de 32 bytes aleatórios **somente** em produção. Não reutilize a chave de dados esportivos; não guarde secretos em Git. Sem e-mail, CPF, pagamento, depósitos, compra, saque, transferência ou prêmio.
- 1.000 créditos fictícios por conta. Cada seleção 1/X/2 é recreativa, simples ou múltipla de até 8 jogos agendados; servidor valida a estimativa e a disponibilidade, deduz créditos virtualmente e encerra pelo resultado oficial do cache. Limites: 1–500 créditos por boletim, multiplicador combinado máximo 1.000, crédito de retorno fictício limitado a 100.000. Não há valor monetário. Anulações retornam a parte simulada conforme regra de seleção neutra. Ranking por desempenho líquido em boletins encerrados; bônus e saldo inicial não entram.
- Recuperação apenas com saldo zero: anúncio **demonstrativo do próprio app**, 15 segundos, 200 créditos uma vez por dia no horário de Brasília. Sem rede de publicidade, receita ou integração paga. A espera e a emissão são verificadas pelo servidor. Nenhum saldo pode ser convertido ou comprado.
- O código de acesso privado é exibido uma vez; a conta não tem recuperação por e-mail. O apelido e desempenho são públicos no ranking. O código é aleatório, com hash protegido por secret; cookies HttpOnly, Secure, SameSite e verificação de origem. Registros antigos no navegador ficam separados do ranking.
- Testes: `node --test sports-test.mjs football-data-test.mjs arena-play-test.mjs`
