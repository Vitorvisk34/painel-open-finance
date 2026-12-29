// Entrada do painel publicado no Vercel. O publicar.mjs copia este arquivo para api/index.mjs.
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob'
import { criarApp } from '../app.mjs'
import { criarCofre, Conflito } from '../cofre.mjs'
import { criarTrava } from '../trava.mjs'
import { credenciais } from '../pluggy.mjs'

const E = process.env
const guardar = criarCofre(E.PAINEL_CHAVE, {
  async baixar(nome, comVersao) {
    // A versão vem de head(): a que acompanha get() não serve para gravar arquivos maiores. Pedida antes do conteúdo,
    // uma gravação no meio do caminho só causa nova tentativa, nunca perda.
    const versao = comVersao ? await head(`painel/${nome}.bin`).then((h) => h.etag, (e) => { if (e instanceof BlobNotFoundError) return null; throw e }) : undefined
    if (versao === null) return null
    const r = await get(`painel/${nome}.bin`, { access: 'private', useCache: false })
    return r ? { corpo: Buffer.from(await new Response(r.stream).arrayBuffer()), versao } : null
  },
  async subir(nome, corpo, versao) {
    const condicao = versao ? { ifMatch: versao } : { allowOverwrite: versao === undefined }
    try { await put(`painel/${nome}.bin`, corpo, { access: 'private', cacheControlMaxAge: 60, contentType: 'application/octet-stream', ...condicao }) } catch (e) {
      // Gravação "só se não existe": se o arquivo já está lá, outra gravação chegou antes.
      if (e instanceof BlobPreconditionFailedError || (versao === null && await get(`painel/${nome}.bin`, { access: 'private', useCache: false }))) throw new Conflito(nome)
      throw e
    }
  },
})
export default criarApp({
  guardar, credenciais: () => credenciais(E), segredoCron: E.CRON_SECRET,
  trava: criarTrava({ senhaHash: E.PAINEL_SENHA_HASH, segredo: E.PAINEL_CHAVE, guardar }),
  hosts: new Set([E.VERCEL_PROJECT_PRODUCTION_URL, E.VERCEL_URL].filter(Boolean)),
})
