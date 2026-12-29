// Senha, sessão e código do widget. Só é usado quando o painel está publicado.
import { scryptSync, timingSafeEqual, createHmac, createHash, randomBytes } from 'node:crypto'

const SESSAO_MIN = 15, JANELA_MIN = 15, POR_ORIGEM = 5, DESCONHECIDOS_POR_DIA = 40
const NOME = '__Host-painel', APARELHO = '__Host-aparelho', ATRIBUTOS = 'Path=/; HttpOnly; Secure; SameSite=Strict'
const CUSTO = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 }
const sha = (s) => createHash('sha256').update(String(s)).digest('hex')
const igual = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest())

export function gerarHash(senha) {
  const sal = randomBytes(16)
  return `${sal.toString('hex')}:${scryptSync(senha.normalize('NFC'), sal, 32, CUSTO).toString('hex')}`
}
function confere(senha, guardado) {
  const [sal, hash] = guardado.split(':')
  return timingSafeEqual(scryptSync(String(senha).slice(0, 200).normalize('NFC'), Buffer.from(sal, 'hex'), 32, CUSTO), Buffer.from(hash, 'hex'))
}

export function criarTrava({ senhaHash, segredo, guardar, agora = Date.now }) {
  if (!/^[0-9a-f]{32}:[0-9a-f]{64}$/.test(senhaHash || '') || !segredo) throw new Error('Falta configurar a senha do painel.')
  // A senha entra na assinatura: trocar a senha derruba as sessões abertas.
  const assinar = (s, uso = 'sessao') => createHmac('sha256', `${segredo}|${senhaHash}`).update(`${uso}|${s}`).digest('base64url')
  const cookie = (req, nome) => new RegExp(`(?:^|;\\s*)${nome}=([\\w-]+)\\.([\\w-]+)`).exec(req.headers.cookie || '')
  /** Aparelho que já entrou com a senha: tem limite próprio, e ninguém de fora consegue trancá-lo. */
  const aparelhoDe = (req) => { const m = cookie(req, APARELHO); return m && igual(m[2], assinar(m[1], 'aparelho')) ? m[1] : null }
  const cookieNovo = () => { const ate = String(agora() + SESSAO_MIN * 6e4); return `${NOME}=${ate}.${assinar(ate)}; ${ATRIBUTOS}; Max-Age=${SESSAO_MIN * 60}` }
  return {
    igual, cookieNovo, cookieFim: `${NOME}=; ${ATRIBUTOS}; Max-Age=0`,
    sessaoValida(req) {
      const m = cookie(req, NOME)
      return !!m && igual(m[2], assinar(m[1])) && Number(m[1]) > agora()
    },
    async entrar(req, senha) {
      const conhecido = aparelhoDe(req), quem = conhecido || sha(req.headers['x-real-ip'] || req.socket?.remoteAddress || '').slice(0, 16)
      const espera = { status: 429, erro: `Muitas tentativas. Espere ${JANELA_MIN} minutos.` }, BARRADO = Symbol('barrado')
      // A tentativa é registrada antes de conferir a senha: pedidos em paralelo não escapam do limite.
      try {
        await guardar.alterar('tentativas.json', [], (es) => {
          const dia = es.filter((e) => e.em > agora() - 864e5), minhas = dia.filter((e) => e.quem === quem && e.em > agora() - JANELA_MIN * 6e4)
          if (minhas.length >= POR_ORIGEM || (!conhecido && dia.filter((e) => !e.conhecido).length >= DESCONHECIDOS_POR_DIA)) throw BARRADO
          return [...dia, { quem, em: agora(), conhecido: !!conhecido }]
        })
      } catch (e) { if (e === BARRADO) return espera; throw e }
      if (typeof senha !== 'string' || !confere(senha, senhaHash)) return { status: 401, erro: 'Senha incorreta.' }
      await guardar.alterar('tentativas.json', [], (es) => es.filter((e) => e.quem !== quem))
      const id = conhecido || randomBytes(16).toString('hex')
      return { cookies: [cookieNovo(), `${APARELHO}=${id}.${assinar(id, 'aparelho')}; ${ATRIBUTOS}; Max-Age=${365 * 86400}`] }
    },
    /** Código que só lê o resumo do widget. Gerar outro invalida o anterior; só a impressão digital dele fica guardada. */
    async novoWidget(valores) {
      const codigo = randomBytes(32).toString('base64url')
      await guardar.gravar('widget.json', { hash: sha(codigo), valores })
      return codigo
    },
    async widget(req) {
      const w = await guardar.ler('widget.json', null), codigo = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1]
      return w && codigo && igual(sha(codigo), w.hash) ? w : null
    },
  }
}
