// Saldo de qualquer dia, prova de saldo e fechamento mensal. Funções puras, em centavos.
//
// O banco só informa o saldo do momento. Por isso cada leitura fica gravada, e o resto sai dela:
//  · base = saldo lido menos os lançamentos desde uma data fixa (o marco). Se a lista de lançamentos
//    está completa, a base não muda de uma leitura para a outra: essa é a prova de saldo;
//  · fechamento de um dia = base + lançamentos do marco até o dia (ou menos, se for antes do marco).
import { dataBr } from './calculo.mjs'

const cent = (v) => Math.round(Number(v) * 100)
const maisDias = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const maisMeses = (m, n) => { const [a, b] = m.split('-').map(Number); return new Date(Date.UTC(a, b - 1 + n, 1)).toISOString().slice(0, 7) }
export const fimDoMes = (m) => maisDias(`${maisMeses(m, 1)}-01`, -1)
const intervalo = (de, ate) => (Date.parse(ate) - Date.parse(de)) / 864e5

/** Movimento por dia de cada conta. Agendado (pendente) ainda não mexeu no saldo. */
function movimentos(lancs) {
  const m = new Map()
  for (const l of lancs) {
    if (l.cartao || l.pendente) continue
    const dias = m.get(l.contaId) || m.set(l.contaId, new Map()).get(l.contaId)
    dias.set(l.data, (dias.get(l.data) || 0) + (l.saida ? -1 : 1) * cent(l.valor))
  }
  return m
}
const soma = (dias, de, ate = '9999') => { let s = 0; for (const [d, c] of dias) if (d >= de && d <= ate) s += c; return s }

/** Acrescenta a leitura de agora, uma por conta e por dia (a última do dia vale). Conexão com erro não gera leitura. */
export function registrarLeituras(leituras, conexoes, lancs) {
  const mov = movimentos(lancs)
  let out = [...leituras]
  for (const cx of conexoes) {
    const em = cx.item?.lastUpdatedAt || cx.lidoEm
    if (cx.erro || !em) continue
    for (const { conta } of cx.contas) {
      if (conta.type === 'CREDIT' || conta.balance == null) continue
      const minhas = out.filter((l) => l.contaId === conta.id), ult = minhas.at(-1)
      if (ult && em <= ult.em) continue
      // o marco recua 10 dias porque o banco às vezes lança hoje com data de dias atrás
      const dia = dataBr(em), marco = minhas[0]?.marco || maisDias(dia, -10), saldo = cent(conta.balance)
      if (ult?.dia === dia) out = out.filter((l) => l !== ult)
      out.push({ contaId: conta.id, dia, em, marco, saldo, base: saldo - soma(mov.get(conta.id) || new Map(), marco) })
    }
  }
  return out
}

/**
 * Meses com cara de incompletos: dos nomes que aparecem no mês anterior e no seguinte, pelo menos
 * três, e a metade deles, somem no meio. Devolve { mes: [nomes que faltam] } de uma conta.
 */
export function mesesIncompletos(lancs, contaId, hoje) {
  const porMes = new Map()
  for (const l of lancs) {
    if (l.contaId !== contaId || l.pendente || l.data > hoje) continue
    const m = l.data.slice(0, 7), nome = l.natureza === 'fatura' ? 'fatura do cartão' : ['Salário', 'Rendimentos'].includes(l.categoria) ? l.categoria.toLowerCase() : l.contraparte
    ;(porMes.get(m) || porMes.set(m, new Set()).get(m)).add(nome)
  }
  const out = {}
  for (const [m, nomes] of porMes) {
    const antes = porMes.get(maisMeses(m, -1)), depois = porMes.get(maisMeses(m, 1))
    if (!antes || !depois || maisMeses(m, 1) >= hoje.slice(0, 7)) continue
    const fixos = [...antes].filter((n) => depois.has(n)), faltam = fixos.filter((n) => !nomes.has(n))
    if (faltam.length >= 3 && faltam.length >= fixos.length / 2) out[m] = faltam
  }
  return out
}

/** Quando a Pluggy troca o id de uma conta, o que foi gravado com o antigo passa para o novo. */
export function trocarIds(saldos, conexoes) {
  const novo = new Map(conexoes.flatMap((c) => c.contas).flatMap((c) => (c.idsAntigos || []).map((id) => [id, c.conta.id])))
  if (!novo.size) return saldos
  const mudar = (o = {}) => { const out = {}; for (const [k, v] of Object.entries(o)) { const id = novo.get(k) || k; out[id] = { ...v, ...out[id] } } return out }
  const leituras = saldos.leituras.map((l) => (novo.has(l.contaId) ? { ...l, contaId: novo.get(l.contaId) } : l)).sort((a, b) => (a.em < b.em ? -1 : 1))
  return { ...saldos, leituras: leituras.filter((l, i) => !leituras.slice(i + 1).some((x) => x.contaId === l.contaId && x.dia === l.dia)), extratos: mudar(saldos.extratos), fechamentos: mudar(saldos.fechamentos) }
}

/** Guarda a posição de cada investimento em aberto, uma por dia, em centavos: { id: [[dia, líquido, bruto]] }. */
export function registrarPosicoes(posicoes = {}, invs) {
  const out = { ...posicoes }
  for (const i of invs) {
    if (!i.aberto || !i.posicaoEm) continue
    const linhas = (out[i.id] || []).filter(([d]) => d !== i.posicaoEm)
    out[i.id] = [...linhas, [i.posicaoEm, cent(i.liquido), i.bruto == null ? null : cent(i.bruto)]].sort((a, b) => (a[0] < b[0] ? -1 : 1))
  }
  return out
}

function daConta(contaId, leituras, dias, extratos, incompletos, hoje) {
  // Diferença que some numa leitura seguinte era só lançamento atrasado: vale a base de antes dela.
  const bases = leituras.map((l) => l.base)
  for (let i = 1; i < bases.length; i++) if (bases.indexOf(bases[i - 1], i) > 0) bases[i] = bases[i - 1]
  const provas = leituras.slice(1).map((l, k) => {
    const de = leituras[k], dif = bases[k + 1] - bases[k]
    // Conta que rende todo dia (Nubank) sobe centavos sem mandar lançamento: até 0,07% ao dia é rendimento.
    const teto = Math.max(de.saldo, l.saldo) * 0.0007 * (intervalo(de.dia, l.dia) + 1) + 1
    return { de: de.dia, ate: l.dia, dif, tipo: dif === 0 ? 'ok' : dif > 0 && dif <= teto ? 'rendimento' : 'divergente' }
  })
  const primeira = leituras[0], ultima = leituras.at(-1), { marco } = primeira
  const inicio = maisDias(primeira.dia, -365)
  const pelaLeitura = (d) => {
    const i = leituras.findIndex((l) => l.dia > d), b = bases.at(i)   // sem leitura depois: a última
    return d >= marco ? b + soma(dias, marco, d) : b - soma(dias, maisDias(d, 1), maisDias(marco, -1))
  }
  const oficiais = Object.keys(extratos).sort()
  const semExtrato = (d) => {
    if (d >= ultima.dia) return { saldo: pelaLeitura(d), origem: 'aberto' }
    if (d >= primeira.dia) return { saldo: pelaLeitura(d), origem: provas.find((p) => p.de <= d && d < p.ate).tipo === 'divergente' ? 'divergente' : 'lido' }
    // Antes da primeira leitura: conta para trás a partir do extrato informado mais próximo, ou da leitura.
    const ancora = oficiais.find((x) => x > d && x < primeira.dia)
    const duvida = Object.keys(incompletos).filter((m) => d < fimDoMes(m) && (ancora || primeira.dia) > `${m}-01`).sort().at(-1) || null
    return { saldo: ancora ? extratos[ancora] - soma(dias, maisDias(d, 1), ancora) : pelaLeitura(d), origem: 'calculado', duvida }
  }
  const fechar = (d) => (extratos[d] == null ? semExtrato(d) : { saldo: extratos[d], origem: 'extrato', diferenca: extratos[d] - semExtrato(d).saldo })

  const diario = {}
  for (let d = inicio; d <= hoje; d = maisDias(d, 1)) diario[d] = fechar(d)
  const meses = [], primeiroMov = [...dias.keys()].sort()[0]
  for (let m = maisMeses(inicio.slice(0, 7), 1); m <= hoje.slice(0, 7); m = maisMeses(m, 1)) {
    if (!primeiroMov || primeiroMov > fimDoMes(m)) continue
    meses.push({ mes: m, inicial: fechar(maisDias(`${m}-01`, -1)).saldo, ...fechar(fimDoMes(m) < hoje ? fimDoMes(m) : hoje), faltam: incompletos[m] || null })
  }
  return { contaId, inicio, primeiraLeitura: primeira.dia, ultimaLeitura: ultima.dia, leituras: leituras.map(({ dia, em, saldo }) => ({ dia, em, saldo })), provas, diario, meses: meses.reverse() }
}

/**
 * Histórico de cada conta que já teve leitura e tem saldo ou movimento.
 * extratos: { contaId: { dia: centavos } }; faltas: { contaId: { mes: [texto] } }, buracos achados por fora;
 * inativas: contas que deixaram de vir, cujo histórico para na última leitura.
 */
export function historico({ leituras, extratos = {} }, lancs, hoje, { faltas = {}, inativas = new Set() } = {}) {
  const mov = movimentos(lancs)
  return [...new Set(leituras.map((l) => l.contaId))].map((id) => {
    const minhas = leituras.filter((l) => l.contaId === id), dias = mov.get(id) || new Map()
    if (!dias.size && minhas.every((l) => !l.saldo)) return null
    const incompletos = mesesIncompletos(lancs, id, hoje)
    for (const [m, fs] of Object.entries(faltas[id] || {})) incompletos[m] = [...(incompletos[m] || []), ...fs]
    const h = daConta(id, minhas, dias, extratos[id] || {}, incompletos, inativas.has(id) ? minhas.at(-1).dia : hoje)
    for (const m of h.meses) {
      const ls = lancs.filter((l) => l.contaId === id && !l.pendente && l.data.slice(0, 7) === m.mes && l.data <= hoje)
      m.entradas = ls.reduce((a, l) => a + (l.saida ? 0 : cent(l.valor)), 0)
      m.saidas = ls.reduce((a, l) => a + (l.saida ? cent(l.valor) : 0), 0)
    }
    return h
  }).filter(Boolean)
}

/**
 * Grava o fechamento de cada mês encerrado. Se o banco mudar um mês já gravado, guarda o valor de antes
 * e o dia da mudança. Quando a mudança é um extrato que a própria pessoa informou, só troca o valor.
 */
export function gravarFechamentos(gravados = {}, hist, hoje, peloBanco = true) {
  const out = structuredClone(gravados)
  for (const h of hist) for (const m of h.meses) {
    if (m.mes >= hoje.slice(0, 7) || m.origem === 'aberto') continue
    const conta = (out[h.contaId] ??= {}), g = conta[m.mes]
    if (!g) conta[m.mes] = { saldo: m.saldo, origem: m.origem, em: hoje }
    else if (g.saldo !== m.saldo) conta[m.mes] = { saldo: m.saldo, origem: m.origem, em: hoje, ...(peloBanco ? { antes: g.saldo } : {}) }
    else g.origem = m.origem
  }
  return out
}
