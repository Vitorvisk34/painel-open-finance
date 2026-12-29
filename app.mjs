// O painel como um todo: rotas, leitura dos bancos e, quando publicado, a senha.
// Quem chama escolhe onde guardar: pasta dados/ neste PC (servidor.mjs) ou armazenamento cifrado (nuvem/index.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { baixarTudo, juntar } from './pluggy.mjs'
import { montar, carteira, investimentos, resgatesSemEntrada, resgatesPerdidos, nomeBanco, chaveRegra, CATEGORIAS, resumoMes, mesAnterior, proximaFatura, contasDoMes, assinaturas, apelido, dataBr } from './calculo.mjs'
import { registrarLeituras, registrarPosicoes, trocarIds, historico, gravarFechamentos } from './saldos.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const ARQ = {
  '/': ['painel/index.html', 'text/html; charset=utf-8'], '/painel.js': ['painel/painel.js', 'text/javascript; charset=utf-8'], '/painel.css': ['painel/painel.css', 'text/css; charset=utf-8'],
  '/calculo.mjs': ['calculo.mjs', 'text/javascript; charset=utf-8'], '/simbolo.svg': ['painel/simbolo.svg', 'image/svg+xml'], '/icone.png': ['painel/icone.png', 'image/png'], '/app.webmanifest': ['painel/app.webmanifest', 'application/manifest+json'],
}
const CABECALHOS = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'",
}
const hojeBr = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10)
const doBanco = (c) => c.item?.lastUpdatedAt || c.lidoEm
/** Hora do dado mais antigo entre os bancos: é a idade real do que está na tela. */
const lidoEm = (conexoes) => conexoes.filter((c) => !c.inativa).map(doBanco).filter(Boolean).sort()[0] || null
const montarHistorico = ({ conexoes, saldos }, lancs, hoje) => historico(saldos, lancs, hoje, { faltas: resgatesSemEntrada(conexoes, lancs), inativas: new Set(montar(conexoes).contas.filter((c) => c.inativa).map((c) => c.id)) })
/** Saldos gravados, completados com o que a leitura atual dos bancos traz. Repetir é inofensivo. */
function completarSaldos(s, conexoes, regras) {
  const saldos = trocarIds({ leituras: [], extratos: {}, fechamentos: {}, posicoes: {}, ...s }, conexoes)
  return { ...saldos, leituras: registrarLeituras(saldos.leituras, conexoes, montar(conexoes, regras).lancamentos), posicoes: registrarPosicoes(saldos.posicoes, investimentos(conexoes)) }
}
/** O código dos widgets. A versão muda junto com o arquivo: é por ela que o widget no iPhone sabe que precisa se atualizar. */
const WIDGET = fs.readFileSync(path.join(AQUI, 'painel/widget.js'), 'utf8'), VERSAO_WIDGET = createHash('sha256').update(WIDGET).digest('hex').slice(0, 12)
const textoWidget = (req, codigo) => WIDGET.replace('__ENDERECO__', `${/^(localhost|127\.0\.0\.1):/.test(req.headers.host) ? 'http' : 'https'}://${req.headers.host}`).replace('__CODIGO__', codigo).replace('__VERSAO__', VERSAO_WIDGET)
const PRECISA_ATENCAO = ['LOGIN_ERROR', 'OUTDATED', 'WAITING_USER_INPUT']
const somar = (ls, f) => ls.reduce((a, x) => a + Math.round(f(x) * 100), 0) / 100

const CURTAS = { 'Restaurantes e delivery': 'Restaurantes', 'Telefone e internet': 'Telefone', 'Transferências a terceiros': 'Pix e TED', 'Impostos e taxas': 'Impostos', 'Tarifas e juros': 'Tarifas', 'Fatura de cartão não conectado': 'Outro cartão' }
/** O que o widget recebe. Sem "valores", nenhum número em reais nem nome de conta sai do servidor. */
export function resumoWidget(conexoes, regras, hoje, valores, falha = null) {
  const { contas, lancamentos } = montar(conexoes, regras), mes = hoje.slice(0, 7), lido = lidoEm(conexoes), corte = lido ? dataBr(lido) : hoje
  const r = resumoMes(lancamentos, mes, hoje, 'conta'), ant = mesAnterior(lancamentos, mes, hoje, 'conta', corte)
  const atencao = !!falha || conexoes.some((c) => !c.inativa && (c.erro || PRECISA_ATENCAO.includes(c.item?.status))) || (!!lido && Date.parse(hoje) - Date.parse(corte) > 2 * 864e5)
  const out = { valores, lidoEm: lido, atencao, dia: ant?.ateDia || Number(corte.slice(8)), mesAnterior: ant?.mes || null, variacao: ant?.gastos > 0 ? Math.round((r.gastos / ant.gastos - 1) * 100) : null }
  const cs = contasDoMes(lancamentos, contas, hoje), pagas = cs.filter((c) => c.situacao === 'paga').length
  if (!valores) return { ...out, contas: { total: cs.length, pagas, faltam: cs.filter((c) => c.situacao === 'falta').length } }
  const conta = somar(contas.filter((c) => !c.cartao && !c.inativa && c.moeda === 'BRL'), (c) => c.saldo), investido = somar(carteira(conexoes).filter((i) => i.moeda === 'BRL'), (i) => i.liquido)
  const f = proximaFatura(lancamentos, contas, hoje), cartoes = contas.filter((c) => c.cartao && !c.inativa)
  // Gastos por compra: na visão da conta, tudo o que foi no cartão viraria uma linha só, a da fatura.
  const g = resumoMes(lancamentos, mes, hoje), cats = g.categorias.filter((c) => c.valor > 0), topo = cats.slice(0, cats.length > 4 ? 3 : 4), resto = somar([g.gastos, ...topo.map((c) => -c.valor)], (v) => v)
  const ass = assinaturas(lancamentos, hoje), mostrar = ass.slice(0, ass.length > 6 ? 5 : 6), ocultas = ass.slice(mostrar.length)
  return { ...out, total: somar([conta, investido], (v) => v), conta, investido, saiu: r.gastos, fatura: f.valor, vence: f.vence, vencida: f.vencida,
    contas: { total: cs.length, pagas, faltam: cs.filter((c) => c.situacao === 'falta').length, itens: cs.slice(0, 3).map((c) => ({ nome: c.faturaId ? `Fatura ${contas.find((x) => x.id === c.contaId).banco}` : apelido(c.nome), situacao: c.situacao, data: c.data, valor: c.valor })) },
    cartoes: { n: cartoes.length, bancos: [...new Set(cartoes.map((c) => c.banco))].slice(0, 4) },
    gastos: { mes, total: g.gastos, itens: [...topo.map((c) => ({ nome: CURTAS[c.nome] || c.nome, valor: c.valor })), ...(resto > 0 ? [{ nome: 'Outros', valor: resto }] : [])] },
    assinaturas: { total: somar(ass, (a) => a.valor), itens: mostrar.map(({ nome, valor }) => ({ nome, valor })), outras: ocultas.length ? { n: ocultas.length, nomes: ocultas.slice(0, 4).map((a) => a.nome), valor: somar(ocultas, (a) => a.valor) } : null } }
}

/**
 * guardar: { ler(nome, padrao), gravar(nome, valor), alterar(nome, padrao, fn) }, assíncronos (cofre.mjs).
 * trava: null no PC (só esta máquina acessa) ou o resultado de criarTrava() quando publicado.
 */
export function criarApp({ guardar, credenciais, hosts, baixar = baixarTudo, demo = false, trava = null, segredoCron = null }) {
  let sincronizando = null

  async function carregar() {
    const [conexoes, regras, s, falha] = await Promise.all([guardar.ler('conexoes.json', []), guardar.ler('regras.json', {}), guardar.ler('saldos.json', {}), guardar.ler('falha.json', null)])
    return { conexoes, regras, saldos: completarSaldos(s, conexoes, regras), falha }
  }
  function estado({ conexoes, regras, saldos, falha }) {
    const { contas, lancamentos, semConversao } = montar(conexoes, regras), hoje = hojeBr(), lido = lidoEm(conexoes), perdidos = new Set(resgatesPerdidos(conexoes, lancamentos).map((r) => r.id))
    return {
      demo, publicado: !!trava, configurado: demo || credenciais().ok, categorias: CATEGORIAS, contas, lancamentos, semConversao, falha, lidoEm: lido, corte: lido ? dataBr(lido) : hoje,
      investimentos: investimentos(conexoes).map((i) => ({ ...i, naoEntrou: perdidos.has(i.id), posicoes: saldos.posicoes[i.id] || [] })),
      saldos: montarHistorico({ conexoes, saldos }, lancamentos, hoje).map((h) => ({ ...h, meses: h.meses.map((m) => ({ ...m, antes: saldos.fechamentos[h.contaId]?.[m.mes]?.antes ?? null, mudouEm: saldos.fechamentos[h.contaId]?.[m.mes]?.em ?? null })) })),
      conexoes: conexoes.filter((c) => !c.inativa).map((c) => ({ banco: nomeBanco(c), investimentosFalhou: !!c.investimentosFalhou, status: c.item?.status || null, erro: c.erro || null, lidoEm: c.lidoEm || null, atualizadoEm: c.item?.lastUpdatedAt || null, autorizadoAte: c.item?.consentExpiresAt || null })),
    }
  }
  /** Relê os saldos na hora de gravar: um extrato informado durante a leitura dos bancos não se perde. */
  const alterarSaldos = (conexoes, regras, { peloBanco = false, antes = null, mudar = (s) => s }) => guardar.alterar('saldos.json', {}, (s) => {
    // antes: a leitura que já estava guardada entra no histórico primeiro, para a prova de saldo ter de onde partir.
    const saldos = mudar(completarSaldos(antes ? completarSaldos(s, antes, regras) : s, conexoes, regras)), hoje = hojeBr()
    return { ...saldos, fechamentos: gravarFechamentos(saldos.fechamentos, montarHistorico({ conexoes, saldos }, montar(conexoes, regras).lancamentos, hoje), hoje, peloBanco) }
  })
  async function sincronizar() {
    if (demo) return
    const cred = credenciais()
    if (!cred.ok) throw new Error('Falta conectar os bancos: abra o Configurar e cole os códigos da Pluggy.')
    try {
      const antes = await carregar()
      const novas = await baixar(cred, antes.conexoes), agora = new Date().toISOString()
      const conexoes = await guardar.alterar('conexoes.json', [], (v) => juntar(v, novas, agora))
      await alterarSaldos(conexoes, antes.regras, { peloBanco: true, antes: antes.conexoes })
      if (antes.falha) await guardar.gravar('falha.json', null)
    } catch (e) {
      // Sem isto, a leitura diária poderia falhar por semanas sem ninguém saber.
      await guardar.gravar('falha.json', { em: new Date().toISOString(), erro: e.message }).catch(() => {})
      throw e
    }
  }
  const sincronizarUmaVez = () => (sincronizando ??= sincronizar().finally(() => { sincronizando = null }))

  return async function atender(req, res) {
    const enviar = (st, tipo, c, extra = {}) => { res.writeHead(st, { 'Content-Type': tipo, ...CABECALHOS, ...extra }); res.end(c) }
    const json = (st, o, extra) => enviar(st, 'application/json; charset=utf-8', JSON.stringify(o), extra)
    const texto = async (limite) => {
      let s = ''
      for await (const p of req) { s += p; if (s.length > limite) throw new Error('pedido grande demais') }
      return s
    }
    const corpo = async (limite = 1e5) => JSON.parse(await texto(limite) || '{}')
    try {
      // Outro site aberto no navegador não pode ler nem acionar este servidor.
      if (!hosts.has(req.headers.host)) return json(403, { erro: 'origem não permitida' })
      const rota = req.url.split('?')[0], get = req.method === 'GET'
      if (get && ARQ[rota]) return enviar(200, ARQ[rota][1], fs.readFileSync(path.join(AQUI, ARQ[rota][0])))
      // Rotas com chave própria, sem sessão: a leitura diária e o widget.
      if (trava && get && rota === '/api/cron') {
        if (!segredoCron || !trava.igual(req.headers.authorization || '', `Bearer ${segredoCron}`)) return json(401, { erro: 'não autorizado' })
        await sincronizarUmaVez()
        return json(200, { ok: true })
      }
      if (trava && get && (rota === '/api/widget' || rota === '/api/widget-script')) {
        const w = await trava.widget(req)
        if (!w) return json(401, { erro: 'código do widget inválido' })
        // O próprio widget busca a versão nova: devolve o código com a mesma chave que ele apresentou.
        if (rota === '/api/widget-script') return enviar(200, 'text/plain; charset=utf-8', textoWidget(req, req.headers.authorization.slice(7)))
        const d = await carregar()
        return json(200, { ...resumoWidget(d.conexoes, d.regras, hojeBr(), w.valores, d.falha), versao: VERSAO_WIDGET })
      }
      // Tela de senha: formulário comum, só aceito se partiu desta mesma página.
      if (trava && req.method === 'POST' && rota === '/api/entrar' && /^application\/x-www-form-urlencoded/.test(req.headers['content-type'] || '')) {
        if (!/^https?:\/\//.test(req.headers.origin || '') || new URL(req.headers.origin).host !== req.headers.host) return json(403, { erro: 'pedido não permitido' })
        const r = await trava.entrar(req, new URLSearchParams(await texto(1e4)).get('password'))
        return enviar(303, 'text/plain; charset=utf-8', '', r.erro ? { Location: `/?erro=${r.status === 429 ? 'espera' : 'senha'}` } : { Location: '/', 'Set-Cookie': r.cookies })
      }
      if (!get && (req.method !== 'POST' || req.headers['x-piloto'] !== '1')) return json(403, { erro: 'pedido não permitido' })
      if (trava && !get && rota === '/api/entrar') {
        const r = await trava.entrar(req, (await corpo()).senha)
        return r.erro ? json(r.status, { erro: r.erro }) : json(200, { ok: true }, { 'Set-Cookie': r.cookies })
      }
      if (trava && !get && rota === '/api/sair') return json(200, { ok: true }, { 'Set-Cookie': trava.cookieFim })
      // Daqui para baixo, só com sessão aberta. Cada uso renova o prazo.
      if (trava && !trava.sessaoValida(req)) return json(401, { erro: 'Digite a senha.' })
      const sessao = trava ? { 'Set-Cookie': trava.cookieNovo() } : {}

      if (get && rota === '/api/estado') return json(200, estado(await carregar()), sessao)
      if (get) return json(404, { erro: 'não encontrado' })
      if (rota === '/api/sincronizar') { await sincronizarUmaVez(); return json(200, estado(await carregar()), sessao) }
      if (rota === '/api/categoria') {
        const { id, categoria } = await corpo(), d = await carregar()
        const l = montar(d.conexoes, d.regras).lancamentos.find((x) => x.id === id)
        if (!l || !CATEGORIAS.includes(categoria)) return json(400, { erro: 'lançamento ou categoria inválidos' })
        d.regras = await guardar.alterar('regras.json', {}, (r) => ({ ...r, [chaveRegra(l)]: categoria }))
        return json(200, estado(d), sessao)
      }
      if (rota === '/api/extrato') {
        const { contaId, dia, saldo } = await corpo(), d = await carregar()
        const h = montarHistorico(d, montar(d.conexoes, d.regras).lancamentos, hojeBr()).find((x) => x.contaId === contaId)
        if (!h || !Object.hasOwn(h.diario, dia) || dia >= h.ultimaLeitura) return json(400, { erro: 'Escolha um dia anterior à última leitura do banco, dentro dos últimos 12 meses.' })
        if (saldo !== null && !Number.isFinite(saldo)) return json(400, { erro: 'Saldo inválido.' })
        d.saldos = await alterarSaldos(d.conexoes, d.regras, { mudar: (s) => {
          const meus = { ...s.extratos[contaId] }
          if (saldo === null) delete meus[dia]; else meus[dia] = Math.round(saldo * 100)
          return { ...s, extratos: { ...s.extratos, [contaId]: meus } }
        } })
        return json(200, estado(d), sessao)
      }
      // Leva o histórico deste PC para o painel publicado. Só entra se lá ainda estiver vazio.
      if (trava && rota === '/api/importar') {
        if ((await guardar.ler('conexoes.json', [])).length) return json(409, { erro: 'O painel publicado já tem dados.' })
        const { conexoes, regras, saldos } = await corpo(4e6)
        if (!Array.isArray(conexoes) || !conexoes.length) return json(400, { erro: 'nada para importar' })
        await guardar.gravar('conexoes.json', conexoes)
        if (regras) await guardar.gravar('regras.json', regras)
        if (saldos) await guardar.gravar('saldos.json', saldos)
        return json(200, { ok: true }, sessao)
      }
      if (trava && rota === '/api/widget-codigo') {
        const codigo = await trava.novoWidget(!!(await corpo()).valores)
        return json(200, { texto: textoWidget(req, codigo) }, sessao)
      }
      return json(404, { erro: 'não encontrado' })
    } catch (e) {
      if (trava) console.error(`${req.url.split('?')[0]}: ${e.name} ${e.message}`)   // só o motivo; nenhum dado da pessoa
      return json(500, { erro: e.message })
    }
  }
}
