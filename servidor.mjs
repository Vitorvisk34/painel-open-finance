// Servidor local do piloto. Só atende esta máquina (127.0.0.1).
//   node servidor.mjs                 contas reais (precisa do .env)
//   node servidor.mjs --demo          dados fictícios
//   node servidor.mjs --demo --senha  dados fictícios com a tela de senha, como fica publicado (senha: demonstracao)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { criarApp } from './app.mjs'
import { comAlterar } from './cofre.mjs'
import { lerEnv } from './env.mjs'
import { criarTrava, gerarHash } from './trava.mjs'
import { credenciais } from './pluggy.mjs'
import { conexoesDemo, saldosDemo, memoria } from './demo.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url)), DADOS = path.join(AQUI, 'dados')
const DEMO = process.argv.includes('--demo'), SENHA = DEMO && process.argv.includes('--senha')
const PORTA = SENHA ? 4879 : DEMO ? 4878 : 4877

const pasta = comAlterar({
  async ler(nome, padrao) { const f = path.join(DADOS, nome); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : padrao },
  async gravar(nome, valor) {
    fs.mkdirSync(DADOS, { recursive: true })
    const f = path.join(DADOS, nome)
    fs.writeFileSync(f + '.tmp', JSON.stringify(valor))
    fs.renameSync(f + '.tmp', f)
  },
})

const conexoes = DEMO ? conexoesDemo() : null, guardar = DEMO ? memoria({ 'conexoes.json': conexoes, 'saldos.json': saldosDemo(conexoes) }) : pasta
const trava = SENHA ? criarTrava({ senhaHash: gerarHash('demonstracao'), segredo: 'demo', guardar }) : null
http.createServer(criarApp({ guardar, credenciais: () => credenciais(lerEnv()), demo: DEMO, trava, hosts: new Set([`localhost:${PORTA}`, `127.0.0.1:${PORTA}`]) }))
  .on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `O painel já está aberto: http://localhost:${PORTA}` : e.message); process.exit(1) })
  .listen(PORTA, '127.0.0.1', () => console.log(`Painel em http://localhost:${PORTA}${DEMO ? ' (dados fictícios)' : ''}`))
