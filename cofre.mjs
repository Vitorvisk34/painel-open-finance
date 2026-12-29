// Guarda dos arquivos do painel. Quem usa enxerga três operações: ler, gravar e alterar.
// alterar lê, muda e grava sem perder o que outra gravação fez no meio do caminho.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'

/** O arquivo mudou entre a leitura e a gravação. */
export class Conflito extends Error {}

/** Uma alteração por vez em cada arquivo, dentro deste processo. */
function criarFila() {
  const filas = new Map()
  return (nome, fn) => { const vez = (filas.get(nome) || Promise.resolve()).catch(() => {}).then(fn); filas.set(nome, vez); return vez }
}
/** Para guardas de um processo só (pasta do PC, memória): a fila basta. */
export function comAlterar(base) {
  const fila = criarFila()
  return { ...base, gravar: (nome, valor) => fila(nome, () => base.gravar(nome, valor)), alterar: (nome, padrao, fn) => fila(nome, async () => { const novo = await fn(await base.ler(nome, padrao)); await base.gravar(nome, novo); return novo }) }
}

/**
 * Guarda na nuvem: tudo vai comprimido e cifrado (AES-256-GCM). Quem hospeda o arquivo não consegue ler.
 * armazem: { baixar(nome, comVersao) -> { corpo, versao } ou null, subir(nome, corpo, versao) }
 *   versao: undefined grava de qualquer jeito; null só se o arquivo ainda não existe; outra, só se ainda for ela (senão, Conflito).
 * O nome entra na cifra: um arquivo não passa por outro.
 */
export function criarCofre(chaveBase64, armazem) {
  const mestra = Buffer.from(chaveBase64 || '', 'base64')
  if (mestra.length !== 32) throw new Error('Falta configurar a chave do cofre.')
  const chave = Buffer.from(hkdfSync('sha256', mestra, '', 'painel-dados', 32)), fila = criarFila()
  // Chave errada ou arquivo alterado: para com erro. Tratar como vazio apagaria o histórico na próxima gravação.
  const abrir = (nome, b) => {
    const d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(nome)).setAuthTag(b.subarray(12, 28))
    return JSON.parse(gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()])))
  }
  const fechar = (nome, valor) => {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chave, iv, { authTagLength: 16 }).setAAD(Buffer.from(nome))
    const corpo = Buffer.concat([c.update(gzipSync(JSON.stringify(valor))), c.final()])
    return Buffer.concat([iv, c.getAuthTag(), corpo])
  }
  return {
    async ler(nome, padrao) { const b = await armazem.baixar(nome); return b ? abrir(nome, b.corpo) : padrao },
    gravar: (nome, valor) => fila(nome, () => armazem.subir(nome, fechar(nome, valor))),
    alterar: (nome, padrao, fn) => fila(nome, async () => {
      for (let i = 0; i < 6; i++) {
        const b = await armazem.baixar(nome, true), novo = await fn(b ? abrir(nome, b.corpo) : structuredClone(padrao))
        try { await armazem.subir(nome, fechar(nome, novo), b ? b.versao : null); return novo } catch (e) { if (!(e instanceof Conflito)) throw e }
        await new Promise((ok) => setTimeout(ok, 40 * 2 ** i + Math.random() * 60))
      }
      throw new Error('Outra gravação está em andamento. Tente de novo em instantes.')
    }),
  }
}
