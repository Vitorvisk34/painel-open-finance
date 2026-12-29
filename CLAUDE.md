# Painel de finanças pessoais

Lê contas, cartões e investimentos do dono pela Pluggy (Open Finance), só leitura. Roda no computador e, publicado, no Vercel com senha. O passo a passo do dono está em `COMECE-AQUI.html`; as regras de cálculo, em `LEIA.md`.

## Segurança: não negociável
- Não peça, não leia e não mostre o conteúdo de `.env`. Client Secret, senha do painel e códigos são digitados pelo dono em `configurar.mjs` e `publicar.mjs`.
- `dados/` guarda extratos reais, sem criptografia. Leia só o necessário para resolver um problema, não copie para outro lugar e nunca envie para fora.
- `.env` e `dados/` não vão para git, ZIP, nuvem nem print.
- Quem roda `publicar.mjs` é o dono. Não publique por outro caminho nem dentro de outro projeto do Vercel.
- O painel só lê: não acrescente nada que movimente dinheiro.
- É para as contas do próprio dono. O acesso grátis da Pluggy não permite contas de outras pessoas nem uso comercial.

## Manutenção: o que responder
- Banco novo ou Client Secret vencido: Configurar, opção 1 ou 2, e publicar de novo. Nunca editar o `.env` à mão.
- Senha esquecida: Publicar, digitar S e criar outra. Nada se perde.
- Versão nova ou outro computador: manter `dados/` e `.env` na pasta. Sem eles, o publicador cria outro site.
- `publicar.mjs` e `configurar.mjs` podem ser abertos de novo depois de uma falha.
- "Saiu da conta" e "Por compra" dão totais diferentes de propósito. Está explicado no `LEIA.md`.

## Mapa
- `pluggy.mjs`: leitura da API. `calculo.mjs`: regras (o que é gasto, fatura, assinatura). `saldos.mjs`: histórico de saldo.
- `app.mjs`: rotas. `servidor.mjs`: uso local (4877 real, 4878 com `--demo`). `nuvem/`: entrada no Vercel.
- `trava.mjs`: senha, sessão e código do widget. `cofre.mjs`: dados cifrados na nuvem.
- `painel/`: a tela. `painel/widget.js`: os widgets do Scriptable; o painel preenche endereço e código ao copiar.

## Ao mudar algo
- Sem dependências locais: só Node 20 ou mais novo. Mantenha assim.
- Rode `node verificar.mjs` antes e depois. Regra nova pede teste novo, com dados inventados.
- Confira a tela em largura de celular, no claro e no escuro.
- Mudou `painel/widget.js`? Depois de publicado, os widgets do iPhone se atualizam sozinhos.
- A Pluggy busca nos bancos uma vez por dia. Compra no cartão pode levar até dois dias para aparecer.
