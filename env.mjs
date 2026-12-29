// Lê o arquivo .env desta pasta. É relido a cada uso: dá para preencher com o painel aberto.
import fs from 'node:fs'

const ARQUIVO = new URL('./.env', import.meta.url)
export function lerEnv() {
  const e = {}
  if (fs.existsSync(ARQUIVO)) for (const l of fs.readFileSync(ARQUIVO, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) e[m[1]] = m[2].replace(/^["']|["']$/g, '') }
  return e
}
