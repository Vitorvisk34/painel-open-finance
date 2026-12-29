# Minhas finanças: como o painel funciona

Painel só de leitura. Os dados ficam neste computador, na pasta `dados/`, sem criptografia. Publicado, uma cópia cifrada fica no Vercel. `dados/` e `.env` não vão para o git.

## Conectar as contas
1. Entre em https://meu.pluggy.ai e autorize seus bancos.
2. Abra **Acesso via API** (https://passport.pluggy.ai/acesso-api) e marque as conexões. Banco novo não entra sozinho: marque, espere "Disponível na API" e copie o itemId dali, não o da Carteira.
3. Dê dois cliques em `1 Configurar.cmd` (ou rode `node configurar.mjs`) e cole Client ID, Client Secret e um itemId por banco. Ele testa cada um e grava o `.env`. Para acrescentar um banco depois, abra de novo.
4. Dê dois cliques em `2 Abrir painel.cmd` (ou rode `node servidor.mjs` nesta pasta), abra http://localhost:4877. Na primeira vez ele busca os bancos sozinho; se der erro, clique em **Atualizar**. O painel fica no ar enquanto a janela do servidor estiver aberta.

Para ver com dados fictícios: `node servidor.mjs --demo` (http://localhost:4878).
Com a tela de senha, como fica publicado: `node servidor.mjs --demo --senha` (http://localhost:4879).
Para conferir os cálculos e a proteção: `node verificar.mjs`.

## Como o painel conta
- Há duas visões, no alto do Resumo e dos Gastos. **Saiu da conta** (a que abre primeiro) mostra o dinheiro que saiu do banco: a fatura do cartão entra num valor só, no dia em que foi paga. **Por compra** mostra cada compra do cartão na data dela, e o pagamento da fatura não conta de novo. Os totais das duas são diferentes, e isso é esperado.
- No widget, "Saiu da conta no mês" usa a primeira visão e "Gastos" usa a segunda.
- Pix e TED entre contas suas ficam fora de gastos e receitas. O painel reconhece pelo CPF; quando o banco não informa, pelo primeiro e último nome. Se errar, troque a categoria do lançamento para "Entre minhas contas". Aplicações e resgates também.
- Parcela ou agendamento futuro só conta quando a data chega.
- Pix para uma conta minha que não está conectada fica fora do gasto e aparece em "Saiu, mas não é gasto", com o nome do banco de destino quando ele é informado.
- A hora no topo é a do dado do banco, não a do toque em Atualizar. A Pluggy busca nos bancos uma vez por dia. Para trazer antes, toque em Atualizar no cartão do banco, na Carteira do Meu Pluggy, e depois no painel.
- **Usado, ainda sem detalhe:** o limite do cartão cai logo, mas a compra só vem um ou dois dias depois. O painel mostra a diferença; ela não entra nos gastos até a compra aparecer.
- Trocar a categoria de um lançamento vale para todos da mesma contraparte.
- **Contas de todo mês** (tela Resumo): o nome que apareceu em três dos quatro meses anteriores, uma vez por mês e num dia parecido. Mostra se já foi paga, se ainda vai vencer ou se devia ter aparecido e não apareceu, com folga de 3 dias. As faturas dos cartões entram pelo vencimento.

## Saldos
- O banco só informa o saldo do momento. Cada atualização grava uma leitura por conta e por dia, em `dados/saldos.json`.
- **Calculado:** saldo de dias antes da primeira leitura, contado para trás pelos lançamentos.
- **Conferido:** o dia ficou entre duas leituras que batem com os lançamentos. É a prova de saldo.
- **A conferir:** falta lançamento num mês mais recente. Informe um saldo do extrato para corrigir.
- O fechamento de cada mês fica gravado. Se o banco mudar o passado, o painel mostra o valor de antes.

- **Mês incompleto:** contas fixas que sumiram no meio, ou resgate de investimento que não entrou na conta.

## Investimentos
- Rendimento líquido é o que vale hoje, mais o que já foi resgatado, menos o que foi aplicado.
- Já resgatado: o Nubank informa o valor antes do imposto e cobra o imposto à parte na conta. O painel desconta. Se a cobrança não aparece, estima pela tabela do CDB e avisa.
- "Venceu e voltou sozinho" é resgate no dia do vencimento. "Virou outra aplicação" é troca pelo mesmo valor no mesmo dia.
- **Rendimento médio:** a taxa única ao ano que explica o valor líquido de hoje, pelas datas de cada aplicação. Com menos de 30 dias em média, não aparece.
- **Parado na conta:** o menor saldo dos últimos 30 dias em cada conta. É uma medida, não uma recomendação.
- O banco só informa a posição do momento. Cada leitura guarda o valor do dia, e o detalhe mostra a evolução.

## Publicar e usar no iPhone
1. Dê dois cliques em `3 Publicar no celular.cmd` e crie a senha. Ele cria um projeto só seu no Vercel.
2. No iPhone, abra o endereço no Safari, entre e use Compartilhar, Adicionar à Tela de Início.
3. Para os widgets, instale o Scriptable (gratuito). No painel publicado, no fim da tela Resumo, toque em Copiar widgets (no computador esse quadro não aparece). Copiar de novo desliga os widgets já instalados até você colar e apertar ▶ outra vez. Depois de copiar, toque em Abrir o Scriptable, cole e aperte ▶. Ele cria sozinho cinco scripts: Finanças, Finanças Contas, Finanças Cartões, Finanças Gastos e Finanças Assinaturas.
4. Na tela do iPhone, adicione um widget do Scriptable no tamanho grande, segure, toque em Editar Widget e escolha o script Finanças: ele mostra tudo num só.
- **Widgets separados:** escolha o script pelo nome. Contas e Cartões no pequeno; Gastos e Assinaturas no médio; Finanças no médio mostra o saldo. Quem já usava a palavra em Parameter pode continuar: ela vale mais que o nome do script.
- **Atualização:** quando o painel é publicado com widgets novos, cada script se troca sozinho na próxima atualização.
- **Assinaturas:** serviço conhecido (Netflix, Spotify, Wellhub, iCloud+...) conta desde a primeira cobrança; o resto da categoria Assinaturas, depois de repetir em dois meses. O valor é o da última cobrança, com o IOF. Mais de 38 dias sem cobrança é cancelada, e plano anual não entra. A Apple cobra tudo com o mesmo nome: só dá para dizer o serviço quando o preço é de um só.
- Os ícones vêm da App Store e ficam guardados no iPhone. Sem ícone, aparece a inicial.
- O painel publicado lê os bancos sozinho todo dia, entre 13h e 14h.
- A sessão vence em 15 minutos sem uso, e em 2 minutos fora do aplicativo. Cinco senhas erradas travam por 15 minutos. O aparelho que já entrou tem limite próprio: ninguém de fora consegue trancá-lo.
- Categorias e extratos informados depois de publicar valem só onde foram feitos: o PC e o iPhone não se sincronizam.

## Manutenção
- O Client Secret vence em 180 dias e a autorização de cada banco também tem prazo; o painel e o widget avisam quando a leitura falha.
- Segredo novo ou banco novo: abra `1 Configurar.cmd` (opção 2 ou 1) e rode o publicador. Não é preciso mexer no `.env`.
- **Esqueci a senha:** abra `3 Publicar no celular.cmd`, digite S e crie outra. A antiga não é pedida e nada se perde.
- **Versão nova do painel:** copie os arquivos por cima, na mesma pasta, e rode o publicador. A pasta `dados` e o arquivo `.env` guardam o vínculo com o seu site; numa pasta nova sem eles, o publicador cria outro site e o antigo continua no ar.
- **Trocar de computador:** leve a pasta inteira, com `dados` e `.env`. No Mac o `.env` fica escondido: Command + Shift + ponto mostra.
- **Cancelar tudo:** apague o projeto `financas-...` e o armazenamento dele no Vercel, use Revogar acesso e remova os bancos no Meu Pluggy, e apague a pasta. A autorização também pode ser cancelada no aplicativo de cada banco, em Open Finance.
- **Banco que não aparece na lista da Pluggy** não tem como entrar. Se está na Carteira mas não chega a "Disponível na API", espere a primeira leitura terminar, confira se ele está marcado e, depois de uma hora, escreva para meu-suporte@pluggy.ai.
- A Pluggy entrega até 12 meses. O painel guarda o que já leu, então o histórico cresce.
