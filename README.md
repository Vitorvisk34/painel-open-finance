# Painel Open Finance

Suas finanças pessoais num lugar só: contas, cartões e investimentos de todos os bancos, lidos pelo Open Finance. Abre no computador e no celular, com senha, e tem widgets para o iPhone. Só leitura: não movimenta dinheiro.

![Telas do painel no celular, com dados fictícios](guia/painel.png)

![Widgets do iPhone, com dados fictícios](guia/widgets.png)

*Imagens com dados fictícios. Os widgets são uma simulação do que aparece no iPhone.*

## Instalar com o Claude

1. Crie uma pasta vazia no computador, por exemplo **painel-open-finance**, em Documentos.
2. No aplicativo do Claude, abra **Code** e escolha essa pasta.
3. Copie o texto abaixo, cole e envie.

```text
Quero instalar o painel de finanças pessoais que está em https://github.com/Guidosn89/painel-open-finance

1. Baixe https://github.com/Guidosn89/painel-open-finance/archive/refs/heads/main.zip, descompacte e deixe os arquivos direto nesta pasta, sem subpasta. Se já existirem aqui a pasta "dados" ou o arquivo ".env", não mexa neles.
2. Leia CLAUDE.md, LEIA.md e PROMPT.txt e me conduza pelos passos 1 a 7 do PROMPT.txt, um por vez, em português simples.
3. Faça tudo o que puder. Peça a mim só o que só eu posso fazer: entrar nas minhas contas, autorizar os bancos e digitar códigos e senhas. Nunca me peça senha ou Client Secret nesta conversa.
```

O que fica com você: autorizar os bancos no aplicativo deles, colar os códigos na janela do configurador, criar a senha do painel e instalar os widgets no iPhone. Reserve umas duas horas, contando a espera da primeira leitura.

## Instalar sem o Claude

Clique em **Code**, **Download ZIP**, descompacte e abra o arquivo **COMECE-AQUI.html**.

## O que você precisa

- Computador com [Node.js](https://nodejs.org), versão LTS. Testado no Windows; no Mac, ainda não.
- Conta grátis no [Meu Pluggy](https://meu.pluggy.ai), que lê os bancos.
- Conta grátis no [Vercel](https://vercel.com), para usar no celular.
- [Scriptable](https://scriptable.app), grátis, para os widgets. No Android o painel funciona, mas sem widget.

## Segurança

- A autorização é feita no aplicativo do seu banco. A senha do banco nunca passa pelo painel.
- No computador, seus dados ficam na pasta `dados`, sem criptografia. Na nuvem, ficam cifrados e atrás da sua senha, num site só seu.
- Os arquivos `.env` e `dados` guardam seus códigos e extratos. Nunca publique nem envie para ninguém.

## Limites

- A Pluggy busca nos bancos uma vez por dia, e compra no cartão pode levar até dois dias para aparecer.
- O acesso grátis da Pluggy vale só para as suas próprias contas, sem uso comercial.
- É um projeto pessoal, sem vínculo com a Pluggy, os bancos ou o Vercel, e sem garantia. Confira os números com o aplicativo do banco.
- Pode usar e adaptar para as suas próprias finanças.
