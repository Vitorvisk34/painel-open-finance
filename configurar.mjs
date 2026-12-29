// Conecta os bancos: pergunta os códigos da Pluggy, testa cada um e grava o arquivo .env. Pode rodar de novo para acrescentar banco.
//   node configurar.mjs
import fs from 'node:fs'
import readline from 'node:readline'
import { baixarTudo, credenciais } from './pluggy.mjs'
import { nomeBanco } from './calculo.mjs'
import { lerEnv } from './env.mjs'

const ARQUIVO = new URL('./.env', import.meta.url), TELA = 'https://passport.pluggy.ai/acesso-api'
const linhas = process.stdin.isTTY ? null : fs.readFileSync(0, 'utf8').split(/\r?\n/)
function perguntar(texto, escondido = false) {
  if (linhas) { if (!linhas.length) throw new Error('faltou uma resposta'); return Promise.resolve(linhas.shift().trim()) }
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    rl.question(texto, (r) => { rl.close(); if (escondido) console.log(); ok(r.trim()) })
    if (escondido) rl._writeToOutput = () => {}   // o segredo não aparece na tela
  })
}
const ehCodigo = (s) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s)
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

/** Só entra na Pluggy, sem ler banco. Recusada, sai como erro. */
const conferirChaves = (clientId, clientSecret) => baixarTudo({ clientId, clientSecret, itemIds: [] })
/** Lê o banco de verdade, sem guardar nada. Credencial recusada sai como erro; código errado volta explicado. */
async function testar(clientId, clientSecret, itemId) {
  const [c] = await baixarTudo({ clientId, clientSecret, itemIds: [itemId] })
  if (c.erro) return { erro: /respondeu 40[034]/.test(c.erro) ? 'A Pluggy não reconheceu este código. Use o que aparece em "Conexões na API", embaixo de "Disponível na API". O código da Carteira é outro e não serve.' : c.erro }
  if (!c.contas.length) return { erro: 'Este banco ainda não trouxe nenhuma conta. A primeira leitura leva até 30 minutos: espere e tente de novo.' }
  const cartoes = c.contas.filter((x) => x.conta.type === 'CREDIT').length, contas = c.contas.length - cartoes
  return { texto: `${nomeBanco(c)}: ${quantos(contas, 'conta', 'contas')}, ${quantos(cartoes, 'cartão', 'cartões')} e ${quantos(c.contas.reduce((a, x) => a + x.transacoes.length, 0), 'lançamento', 'lançamentos')}` }
}
function gravar(id, segredo, itens) {
  fs.writeFileSync(ARQUIVO, `# Códigos da Pluggy. Não mande este arquivo para ninguém.\nPLUGGY_CLIENT_ID=${id}\nPLUGGY_CLIENT_SECRET=${segredo}\nPLUGGY_ITEM_IDS=${itens.join(',')}\n`, { mode: 0o600 })
}

async function configurar() {
  const antes = credenciais(lerEnv())
  let { clientId, clientSecret } = antes, itens = [...antes.itemIds], comecar = !clientId || !clientSecret
  if (!comecar && !itens.length) console.log('Suas chaves já estão guardadas. Falta só o banco.')
  else if (!comecar) {
    console.log(`Já há ${quantos(itens.length, 'banco conectado', 'bancos conectados')}.\n  1  Acrescentar um banco\n  2  Trocar o Client Secret, que vence em 180 dias\n  3  Começar de novo\n`)
    const o = await perguntar('Escolha 1, 2 ou 3 e aperte Enter: ')
    if (o === '2') { clientSecret = await perguntar('Cole o Client Secret novo (ele não aparece na tela): ', true); await conferirChaves(clientId, clientSecret); gravar(clientId, clientSecret, itens); return itens.length }
    if (o === '3') { comecar = true; itens = [] } else if (o !== '1') throw new Error('opção não reconhecida. Abra de novo e digite 1, 2 ou 3.')
  }
  console.log(`\nAbra ${TELA} no navegador. Os códigos estão lá.\nPara colar nesta janela, ${process.platform === 'darwin' ? 'use Command + V' : 'clique com o botão direito do mouse'}.\n`)
  while (comecar) {
    while (!ehCodigo(clientId = await perguntar('Client ID: '))) console.log('Não parece um Client ID. Ele tem letras e números separados por traços.')
    while (!(clientSecret = await perguntar('Client Secret (ele não aparece na tela): ', true))) console.log('Cole o Client Secret e aperte Enter.')
    console.log('Conferindo as chaves...')
    try { await conferirChaves(clientId, clientSecret); break } catch (e) { if (!/recusou/.test(e.message)) throw e; console.log('A Pluggy recusou. Confira se copiou os dois inteiros e cole de novo.\n') }
  }
  // Guardadas antes do banco: o Client Secret só aparece uma vez, e o banco pode ainda não estar pronto.
  if (comecar) { gravar(clientId, clientSecret, itens); console.log('Chaves certas e guardadas. Se um banco ainda não estiver pronto, pode fechar esta janela e abrir de novo depois.') }
  for (;;) {
    const novos = itens.length - (comecar ? 0 : antes.itemIds.length), id = await perguntar(novos ? '\nitemId de outro banco, ou só Enter para terminar: ' : '\nitemId do banco: ')
    if (!id) { if (novos) break; console.log('Cole pelo menos um itemId.'); continue }
    if (!ehCodigo(id)) { console.log('Não parece um itemId. Use o botão Copiar, ao lado do código.'); continue }
    if (itens.includes(id)) { console.log('Este banco já está na lista.'); continue }
    console.log('Testando...')
    const r = await testar(clientId, clientSecret, id)
    if (r.erro) { console.log(`Não deu: ${r.erro}`); continue }
    itens.push(id); gravar(clientId, clientSecret, itens)
    console.log(`Funcionou. ${r.texto}.`)
  }
  return itens.length
}
try {
  const n = await configurar()
  console.log(`\nPronto: ${quantos(n, 'banco conectado', 'bancos conectados')}. Agora abra o painel.\nSe ele já está publicado no celular, publique de novo para levar a mudança.`)
} catch (e) { console.error(`\nParou: ${e.message}`); process.exitCode = 1 }
