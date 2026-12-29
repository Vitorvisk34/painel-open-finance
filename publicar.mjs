// Publica o painel no Vercel, protegido por senha. Pode rodar de novo: só refaz o que falta.
//   node publicar.mjs           primeira vez ou atualização do painel
//   node publicar.mjs --senha   troca a senha
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import { gerarHash } from './trava.mjs'
import { credenciais } from './pluggy.mjs'
import { lerEnv } from './env.mjs'

// A pasta de publicação fica fora daqui: a pasta de cima pode ser de outro projeto, com outro vínculo no Vercel.
const AQUI = path.dirname(fileURLToPath(import.meta.url)), PASTA = path.join(os.tmpdir(), 'painel-financas-publicar'), DADOS = path.join(AQUI, 'dados')
// Só isto sai deste PC como código. O .env e a pasta dados/ nunca entram aqui.
const ARQUIVOS = { 'nuvem/index.mjs': 'api/index.mjs', 'nuvem/vercel.json': 'vercel.json', 'nuvem/package.json': 'package.json' }
for (const f of ['app.mjs', 'calculo.mjs', 'saldos.mjs', 'pluggy.mjs', 'trava.mjs', 'cofre.mjs', ...fs.readdirSync(path.join(AQUI, 'painel')).map((f) => `painel/${f}`)]) ARQUIVOS[f] = f

const lerDado = (n) => { const f = path.join(DADOS, n); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null }
const dizer = (t) => console.log(`\n> ${t}`)

function montarPasta() {
  fs.rmSync(PASTA, { recursive: true, force: true })
  for (const [de, para] of Object.entries(ARQUIVOS)) { const f = path.join(PASTA, para); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(path.join(AQUI, de), f) }
  fs.mkdirSync(path.join(PASTA, 'public'))
  fs.writeFileSync(path.join(PASTA, 'public/robots.txt'), 'User-agent: *\nDisallow: /\n')
}

const TESTE = process.env.VERCEL_DE_TESTE   // ensaio: um programa no lugar do Vercel
// O programa do Vercel já instalado, se for recente; senão, a versão testada com este painel, baixada na hora.
const CLI = !TESTE && Number(/(\d+)\.\d+\.\d+/.exec(spawnSync('vercel --version', { shell: true, encoding: 'utf8' }).stdout || '')?.[1]) >= 56 ? 'vercel' : 'npx --yes vercel@56.3.0'
function vercel(args, { entrada, mostrar = true, podeFalhar = false } = {}) {
  // No Windows o vercel é um .cmd e precisa do shell. Os argumentos são fixos deste arquivo; segredo só vai por entrada.
  const [cmd, lista, shell] = TESTE ? [process.execPath, [TESTE, ...args], false] : [`${CLI} ${args.join(' ')}`, [], true]
  const r = spawnSync(cmd, lista, { cwd: fs.existsSync(PASTA) ? PASTA : AQUI, shell, input: entrada, encoding: 'utf8', stdio: [entrada == null ? 'inherit' : 'pipe', mostrar ? 'inherit' : 'pipe', mostrar ? 'inherit' : 'pipe'] })
  if (r.status !== 0 && !podeFalhar) throw new Error(`O Vercel não concluiu "${args.slice(0, 2).join(' ')}". ${(r.stderr || '').trim().split('\n').at(-1) || ''}`)
  return r
}

const linhas = process.stdin.isTTY ? null : fs.readFileSync(0, 'utf8').split(/\r?\n/)
function perguntarSenha(texto) {
  if (linhas) return Promise.resolve(linhas.shift() || '')
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    rl.question(texto, (r) => { rl.close(); console.log(); ok(r) })
    rl._writeToOutput = () => {}   // a senha não aparece na tela
  })
}
function perguntar(texto) { return new Promise((ok) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(texto, (r) => { rl.close(); ok(r.trim()) }) }) }
async function novaSenha() {
  for (;;) {
    const a = await perguntarSenha('Crie a senha do painel (10 letras ou mais; ela não aparece enquanto digita): ')
    if (a.length < 10) { console.log('Muito curta. Use 10 letras ou mais.'); if (linhas && !linhas.length) throw new Error('senha não informada'); continue }
    if (a === await perguntarSenha('Digite de novo: ')) return a
    console.log('As duas não ficaram iguais. Vamos de novo.')
  }
}
async function pedir(base, rota, corpo, cookie) {
  const r = await fetch(base + rota, { method: corpo ? 'POST' : 'GET', redirect: 'manual', headers: { 'X-Piloto': '1', ...(cookie ? { cookie } : {}) }, body: corpo && JSON.stringify(corpo), signal: AbortSignal.timeout(60_000) })
  return { st: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], corpo: await r.json().catch(() => ({})) }
}

async function publicar() {
  const env = lerEnv(), cred = credenciais(env)
  if (!cred.ok) throw new Error('Conecte antes os bancos: abra o Configurar e cole os códigos da Pluggy.')
  const st = lerDado('publicacao.json') || {}
  const guardarEstado = () => { fs.mkdirSync(DADOS, { recursive: true }); fs.writeFileSync(path.join(DADOS, 'publicacao.json'), JSON.stringify(st)) }

  const trocar = process.argv.includes('--senha') || (st.endereco && process.stdin.isTTY && /^s/i.test(await perguntar('Aperte Enter para atualizar o painel, ou digite S e Enter para criar outra senha: ')))
  dizer('Falando com o Vercel. Na primeira vez pode levar um ou dois minutos, sem nada na tela')
  if (vercel(['whoami'], { mostrar: false, podeFalhar: true }).status !== 0) { dizer('Entre na sua conta do Vercel no navegador que vai abrir. Se ele mostrar um código, confira se é o mesmo daqui e confirme. As mensagens são em inglês; se pedir, aperte Enter'); vercel(['login']) }
  const nova = !st.configurado || trocar
  // endereco só é gravado no fim de uma publicação completa: serve para as feitas antes de existir o campo importado.
  const importado = st.importado || !!st.endereco
  const senha = nova ? await novaSenha() : importado ? null : await perguntarSenha('Digite a senha que você já criou para o painel (é para terminar a publicação anterior): ')
  // O .env mudou desde a última publicação (segredo renovado, banco novo)?
  const marca = createHash('sha256').update(JSON.stringify([cred.clientId, cred.clientSecret, cred.itemIds])).digest('hex')

  dizer('Separando os arquivos do painel (sem o .env e sem os seus dados)')
  montarPasta()
  if (!st.projeto) { st.projeto = `financas-${randomBytes(4).toString('hex')}`; st.chave = randomBytes(32).toString('base64'); st.cron = randomBytes(32).toString('base64url'); guardarEstado() }
  if (!st.criado) { dizer(`Criando o projeto ${st.projeto}`); vercel(['project', 'add', st.projeto]); st.criado = true; guardarEstado() }
  vercel(['link', '--yes', '--project', st.projeto])
  const elo = path.join(PASTA, '.vercel/project.json'), ligado = fs.existsSync(elo) ? JSON.parse(fs.readFileSync(elo, 'utf8')).projectName : null
  if (ligado !== st.projeto) throw new Error(`A pasta ficou vinculada a "${ligado}" e não a "${st.projeto}". Nada foi publicado.`)
  if (!st.armazem) { dizer('Criando o armazenamento privado em São Paulo'); vercel(['blob', 'create-store', `${st.projeto}-dados`, '--access', 'private', '--region', 'gru1', '--yes']); st.armazem = true; guardarEstado() }
  const segredos = {
    ...(nova ? { PAINEL_SENHA_HASH: gerarHash(senha), PAINEL_CHAVE: st.chave, CRON_SECRET: st.cron } : {}),
    ...(nova || st.marca !== marca ? { PLUGGY_CLIENT_ID: cred.clientId, PLUGGY_CLIENT_SECRET: cred.clientSecret, PLUGGY_ITEM_IDS: cred.itemIds.join(',') } : {}),
  }
  if (Object.keys(segredos).length) {
    dizer(nova ? 'Gravando a senha embaralhada e as chaves no Vercel, em modo secreto' : 'O arquivo .env mudou: atualizando as chaves da Pluggy no Vercel')
    for (const [nome, valor] of Object.entries(segredos)) vercel(['env', 'add', nome, 'production', '--sensitive', '--force', '--yes'], { entrada: valor, mostrar: false })
    st.configurado = true; st.marca = marca; guardarEstado()
  }
  dizer('Publicando')
  vercel(['deploy', '--prod', '--yes'])

  const base = process.env.ENDERECO_DE_TESTE || `https://${st.projeto}.vercel.app`
  dizer('Conferindo se o painel no ar exige a senha')
  let r = {}
  for (let i = 0; i < 10; i++) { r = await pedir(base, '/api/estado').catch((e) => ({ erro: e.message })); if (r.st === 401 && r.corpo.erro) break; await new Promise((ok) => setTimeout(ok, 3000)) }
  if (r.st !== 401 || !r.corpo.erro) throw new Error(`O painel foi publicado, mas ${base} respondeu ${r.st || r.erro} em vez de pedir a senha. Não use ainda; mostre esta mensagem ao Claude.`)
  if (senha) {
    const e = await pedir(base, '/api/entrar', { senha })
    if (e.st !== 200) throw new Error(`A senha não foi aceita no painel publicado (${e.corpo.erro || e.st}).`)
    const conexoes = lerDado('conexoes.json')
    if (conexoes?.length && !importado) { const i = await pedir(base, '/api/importar', { conexoes, regras: lerDado('regras.json'), saldos: lerDado('saldos.json') }, e.cookie); if (i.st === 200) dizer('Histórico deste PC levado para o painel, cifrado'); else if (i.st !== 409) throw new Error(`Não consegui levar o histórico (${i.corpo.erro || i.st}).`) }
  }
  st.importado = true; st.endereco = base; guardarEstado()
  console.log(`\nPronto. Seu painel: ${base}\n\nNo iPhone, abra esse endereço no Safari, entre com a senha, toque em Compartilhar e em "Adicionar à Tela de Início".\nO widget fica no fim da tela Resumo.`)
}

try { await publicar() } catch (e) { console.error(`\nParou: ${e.message}\nPode abrir de novo: ele continua de onde parou, sem duplicar nada.`); process.exitCode = 1 }
// O Vercel deixa nesta pasta uma chave de acesso ao armazenamento: não pode ficar aqui.
finally {
  fs.rmSync(path.join(PASTA, '.env.local'), { force: true })
  // O Vercel às vezes segura a pasta por alguns segundos; vazia ou só com código, ela pode ficar.
  try { fs.rmSync(PASTA, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }) } catch { /* a próxima publicação apaga */ }
}
