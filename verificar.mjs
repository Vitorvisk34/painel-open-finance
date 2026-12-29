// node verificar.mjs — confere as regras de cálculo com dados fictícios.
import test from 'node:test'
import assert from 'node:assert/strict'
import { montar, mesAnterior, parcelasRestantes, carteira, investimentos, resgatesSemEntrada, resgatesPerdidos, nomeBanco, resumoMes, faturasAbertas, proximaFatura, itensDaFatura, semDetalhe, nomeLoja, dataBr, chaveRegra, contasDoMes, assinaturas, apelido, rendimentoMedio, paradoNaConta } from './calculo.mjs'
import { juntar, baixarTudo } from './pluggy.mjs'
import { conexoesDemo, saldosDemo, memoria } from './demo.mjs'
import { criarCofre, Conflito } from './cofre.mjs'
import { randomBytes } from 'node:crypto'
import http from 'node:http'
import fs from 'node:fs'
import { registrarLeituras, registrarPosicoes, trocarIds, historico, gravarFechamentos } from './saldos.mjs'
import { criarApp, resumoWidget } from './app.mjs'
import { criarTrava, gerarHash } from './trava.mjs'

let n = 0
const t = (date, description, amount, x = {}) => ({ id: `t${++n}`, date: `${date}T00:00:00.000Z`, description, amount, currencyCode: 'BRL', type: amount < 0 ? 'DEBIT' : 'CREDIT', ...x })
const conta = (id, transacoes, x = {}) => ({ conta: { id, type: 'BANK', number: id, balance: 0, ...x }, transacoes, faturas: [] })
const cx = (...contas) => [{ itemId: 'i', item: { connector: { name: 'B' } }, contas }]
const mes = (c, regras) => resumoMes(montar(c, regras).lancamentos, '2026-12', '2026-12-23')
const pix = { operationType: 'PIX' }

test('data: meia-noite UTC não volta um dia; hora real vira horário de Brasília', () => {
  assert.equal(dataBr('2026-12-01T00:00:00.000Z'), '2026-12-01')
  assert.equal(dataBr('2026-12-01T01:30:00.000Z'), '2026-11-30')
})
test('compra no cartão conta uma vez; pagamento da fatura não é gasto', () => {
  const r = mes(cx(conta('a', [t('2026-12-10', 'PAG BOLETO', -500)]), conta('k', [t('2026-12-02', 'LOJA', 500), t('2026-12-11', 'Pagamento recebido', -500)], { type: 'CREDIT' })))
  assert.deepEqual([r.gastos, r.gastosCartao, r.gastosConta], [500, 500, 0])
})
test('fatura de cartão que não está conectado continua sendo gasto', () => {
  const r = mes(cx(conta('a', [t('2026-12-10', 'PAGAMENTO FATURA CARTAO', -500)])))
  assert.equal(r.categorias[0].nome, 'Fatura de cartão não conectado')
  assert.equal(r.gastos, 500)
})
test('Pix entre contas próprias não é gasto nem receita', () => {
  const r = mes(cx(conta('a', [t('2026-12-10', 'Pix enviado', -300, pix)]), conta('b', [t('2026-12-10', 'Pix recebido', 300, pix)])))
  assert.deepEqual([r.gastos, r.receitas, r.entreContas], [0, 0, 300])
})
test('mesmo valor no mesmo dia, mas para outra pessoa, não vira transferência própria', () => {
  const pd = { paymentData: { receiver: { name: 'Ana', documentNumber: { value: '529.982.247-25' } } } }
  const r = mes(cx(conta('a', [t('2026-12-10', 'Pix enviado', -300, { ...pix, ...pd })], { taxNumber: '111.444.777-35' }), conta('b', [t('2026-12-10', 'Pix recebido', 300, pix)])))
  assert.deepEqual([r.gastos, r.receitas], [300, 300])
})
test('CPF mascarado não identifica conta própria', () => {
  const m = { documentNumber: { value: '***.444.777-**' } }
  assert.equal(mes(cx(conta('a', [t('2026-12-10', 'Pix enviado', -10, { ...pix, paymentData: { payer: m, receiver: m } })]))).gastos, 10)
})
test('estorno reduz o gasto, aplicação fica fora e parcela futura espera', () => {
  const r = mes(cx(conta('a', [t('2026-12-05', 'APLICACAO CDB', -1000)]), conta('k', [t('2026-12-02', 'AMAZON', 200), t('2026-12-03', 'ESTORNO AMAZON', -50), t('2026-12-28', 'LOJA', 90)], { type: 'CREDIT' })))
  assert.deepEqual([r.gastos, r.investido, r.futuro], [150, 1000, 90])
})
test('compra em dólar usa o valor em reais', () => {
  assert.equal(mes(cx(conta('k', [t('2026-12-02', 'SITE', 10, { currencyCode: 'USD', amountInAccountCurrency: 55.5 })], { type: 'CREDIT' }))).gastos, 55.5)
})
test('troca de categoria vale para a mesma contraparte e pode tirar do gasto', () => {
  const c = cx(conta('a', [t('2026-12-02', 'Pix enviado para Ana', -10, pix), t('2026-12-03', 'Pix enviado para Ana', -20, pix)]))
  const k = chaveRegra(montar(c).lancamentos[0])
  assert.deepEqual(mes(c, { [k]: 'Lazer' }).categorias, [{ nome: 'Lazer', valor: 30 }])
  assert.equal(mes(c, { [k]: 'Entre minhas contas' }).gastos, 0)
})
test('junção guarda o histórico antigo e não apaga nada quando o banco falha', () => {
  const velho = cx(conta('a', [t('2025-01-02', 'X', -1), t('2026-12-02', 'Y', -2)])), novo = cx(conta('a', [t('2026-06-01', 'Z', -3)]))
  assert.deepEqual(juntar(velho, novo)[0].contas[0].transacoes.map((x) => x.description), ['X', 'Z'])
  assert.equal(juntar(velho, [{ itemId: 'i', erro: 'fora do ar', contas: [] }])[0].contas[0].transacoes.length, 2)
  assert.equal(juntar(velho, [{ itemId: 'i', item: {}, contas: [] }])[0].contas.length, 1)
})
test('visão da conta: a fatura entra num valor só e as compras do cartão ficam fora', () => {
  const c = cx(conta('a', [t('2026-12-10', 'DEB AUT CARTAO', -500), t('2026-12-05', 'Pagamento de boleto X', -200, { operationType: 'BOLETO' }), t('2026-12-06', 'Pix enviado para Ana', -30, pix), t('2026-12-07', 'Débito automático DA ELETROPAULO 12345678', -90, { operationType: 'CONVENIO_ARRECADACAO' })]),
    conta('k', [t('2026-12-02', 'LOJA', 700), t('2026-12-11', 'Pagamento recebido', -500)], { type: 'CREDIT' }))
  const r = resumoMes(montar(c).lancamentos, '2026-12', '2026-12-23', 'conta')
  assert.deepEqual([r.gastos, r.faturaPaga, r.gastosCartao], [820, 500, 0])
  assert.deepEqual(r.meios.map((m) => [m.nome, m.valor]), [['Fatura do cartão', 500], ['Boleto', 200], ['Débito automático', 90], ['Pix', 30]])
  assert.equal(mes(c).gastos, 1020)
})
test('código no fim do nome não separa o mesmo fornecedor', () => {
  const ls = montar(cx(conta('a', [t('2026-12-07', 'Débito automático DA ELETROPAULO 12345678', -90), t('2026-11-07', 'Débito automático DA ELETROPAULO 9999', -80)]))).lancamentos
  assert.deepEqual([...new Set(ls.map((l) => l.contraparte))], ['ELETROPAULO'])
  assert.equal(ls[0].categoria, 'Contas da casa')
})
test('próxima fatura: só o que está em aberto até hoje, com estorno abatido', () => {
  const p = { status: 'PENDING' }, c = cx(conta('k', [t('2026-12-02', 'LOJA', 100, p), t('2026-12-03', 'ESTORNO LOJA', -20, p), t('2026-12-28', 'LOJA', 70, p), t('2026-11-02', 'LOJA', 50, { creditCardMetadata: { billId: 'f' } })], { type: 'CREDIT' }))
  assert.deepEqual(faturasAbertas(montar(c).lancamentos, montar(c).contas, '2026-12-23'), [])
  c[0].contas[0].faturas = [{ id: 'f', dueDate: '2026-12-01T00:00:00.000Z', totalAmount: 50 }]
  const m = montar(c)
  assert.deepEqual(faturasAbertas(m.lancamentos, m.contas, '2026-12-23'), [{ contaId: 'k', n: 2, valor: 80 }])
})
test('fatura fechada e não paga aparece como a próxima; depois de paga, sai', () => {
  const p = { status: 'PENDING' }, c = cx(conta('k', [t('2026-12-20', 'LOJA', 100, p)], { type: 'CREDIT' }))
  c[0].contas[0].faturas = [{ id: 'f', dueDate: '2027-01-04T00:00:00.000Z', totalAmount: 250 }, { id: 'g', dueDate: '2026-12-01T00:00:00.000Z', totalAmount: 50 }]
  const ver = (hoje) => { const m = montar(c), f = proximaFatura(m.lancamentos, m.contas, hoje); return [f.valor, f.vence, f.aberto] }
  assert.deepEqual(ver('2026-12-27'), [250, '2027-01-04', 100])
  c[0].contas[0].transacoes.push(t('2027-01-02', 'Pagamento recebido', -250))
  assert.deepEqual(ver('2027-01-03'), [100, null, 100])
})
test('Pix próprio que só um dos bancos identifica não vira gasto', () => {
  const eu = { documentNumber: { value: '111.444.777-35' } }, p = { operationType: 'PIX' }
  const c = cx(conta('a', [t('2026-12-10', 'Pagamento de Pix QR Code', -550, p), t('2026-12-20', 'Pagamento de Pix QR Code', -70, p)]),
    conta('b', [t('2026-12-10', 'Transferência Recebida', 550, { ...p, paymentData: { payer: eu, receiver: eu } })]))
  const r = resumoMes(montar(c).lancamentos, '2026-12', '2026-12-23')
  assert.deepEqual([r.gastos, r.receitas], [70, 0])
})
test('dinheiro que vai e volta dos investimentos do Nubank não é gasto nem receita', () => {
  const r = mes(cx(conta('a', [t('2026-12-01', 'Valor recebido de Investimentos', 500), t('2026-12-02', 'Valor transferido para Investimentos', -40)])))
  assert.deepEqual([r.gastos, r.receitas], [0, 0])
})
test('carteira: só posição com saldo; banco vem do código da conta; falha mantém a anterior', () => {
  const i = { id: 'x', type: 'FIXED_INCOME', name: 'CDB', rate: 100, rateType: 'CDI', dueDate: '2028-06-22T03:00:00.000Z', amount: 110, balance: 105, status: 'ACTIVE' }
  const c = { itemId: 'i', item: { connector: { name: 'MeuPluggy' } }, contas: [{ conta: { id: 'a', bankData: { transferNumber: '260/0001/1' } }, transacoes: [], faturas: [] }], investimentos: [i, { ...i, id: 'y', balance: 0, status: 'TOTAL_WITHDRAWAL' }] }
  assert.deepEqual(carteira([c]).map((x) => [x.banco, x.liquido, x.taxa, x.vencimento]), [['Nubank', 105, '100% do CDI', '2028-06-22']])
  assert.equal(nomeBanco({ item: { connector: { name: 'Itaú' } }, contas: [] }), 'Itaú')
  const j = juntar([c], [{ ...c, investimentos: null }])[0]
  assert.equal(j.investimentos.length, 2); assert.equal(j.investimentosFalhou, true)
})
test('mês em curso compara com o anterior até o mesmo dia', () => {
  const ls = montar(cx(conta('a', [t('2026-11-05', 'X', -10), t('2026-11-28', 'X', -90), t('2026-12-05', 'X', -30), t('2026-10-05', 'X', -7)]))).lancamentos
  assert.deepEqual([mesAnterior(ls, '2026-12', '2026-12-23').gastos, mesAnterior(ls, '2026-11', '2026-12-23').gastos, mesAnterior(ls, '2026-10', '2026-12-23')], [10, 7, null])
})
test('parcelas: conta as que faltam e ignora compra parada ou encerrada', () => {
  const p = (d, nome, n, tot) => t(d, nome, 100, { creditCardMetadata: { installmentNumber: n, totalInstallments: tot } })
  const ls = montar(cx(conta('k', [p('2026-11-20', 'SOFA', 2, 5), p('2026-12-20', 'SOFA', 3, 5), p('2027-01-20', 'SOFA', 4, 5), p('2026-05-20', 'TV', 2, 10), p('2026-12-01', 'FIM', 3, 3)], { type: 'CREDIT' }))).lancamentos
  assert.deepEqual(parcelasRestantes(ls, '2026-12-23').map((x) => [x.nome, x.n, x.faltam, x.restante]), [['SOFA', 3, 2, 200]])
})
test('demo: conta fechada na mão', () => {
  const r = resumoMes(montar(conexoesDemo(new Date('2026-12-23T12:00:00Z'))).lancamentos, '2026-12', '2026-12-23')
  // entradas 9800+90+18; conta 2200+210+150; cartão 640+180+95+44,90+120+260+300
  assert.deepEqual([r.receitas, r.gastosConta, r.gastosCartao, r.entreContas], [9908, 2560, 1639.9, 2500])
})

// ---- saldos ----
/** Lê a conta "a" várias vezes. leituras: [dia, saldo, lançamentos conhecidos naquele dia] */
const ler = (...vezes) => vezes.reduce((ls, [dia, balance, tx]) => { const c = [{ ...cx(conta('a', tx, { balance }))[0], lidoEm: `${dia}T15:00:00.000Z` }]; return registrarLeituras(ls, c, montar(c).lancamentos) }, [])
const hist = (leituras, tx, hoje, extratos) => historico({ leituras, extratos: extratos ? { a: extratos } : {} }, montar(cx(conta('a', tx))).lancamentos, hoje)[0]

test('saldo de um dia passado: conta para trás, sem agendado', () => {
  const tx = [t('2026-11-20', 'X', 100), t('2026-12-05', 'Y', -30), t('2027-01-05', 'Z', -99, { status: 'PENDING' })], h = hist(ler(['2026-12-24', 500, tx]), tx, '2026-12-24')
  assert.deepEqual([h.diario['2026-11-30'].saldo, h.diario['2026-11-19'].saldo, h.diario['2026-12-24'].saldo, h.diario['2026-11-30'].origem], [53000, 43000, 50000, 'calculado'])
  assert.deepEqual(h.meses.map((m) => [m.mes, m.inicial, m.entradas, m.saidas, m.saldo]), [['2026-12', 53000, 0, 3000, 50000], ['2026-11', 43000, 10000, 0, 53000]])
})
test('prova de saldo: duas leituras que batem confirmam o fim do mês', () => {
  const a = [t('2026-12-20', 'X', 100)], b = [...a, t('2026-12-31', 'Y', -30), t('2027-01-02', 'Z', 5)], h = hist(ler(['2026-12-30', 500, a], ['2027-01-02', 475, b]), b, '2027-01-02')
  assert.deepEqual([h.provas[0].tipo, h.diario['2026-12-31'].saldo, h.diario['2026-12-31'].origem, h.diario['2027-01-02'].origem], ['ok', 47000, 'lido', 'aberto'])
})
test('prova de saldo: lançamento que não veio aparece como diferença e some quando chega', () => {
  const a = [t('2026-12-20', 'X', 100)], y = t('2026-12-28', 'Y', -30), furo = ler(['2026-12-27', 500, a], ['2026-12-29', 470, a])
  let h = hist(furo, a, '2026-12-29')
  assert.deepEqual([h.provas[0].tipo, h.provas[0].dif, h.diario['2026-12-28'].origem], ['divergente', -3000, 'divergente'])
  const c = [{ ...cx(conta('a', [...a, y], { balance: 470 }))[0], lidoEm: '2026-12-30T15:00:00.000Z' }]
  h = hist(registrarLeituras(furo, c, montar(c).lancamentos), [...a, y], '2026-12-30')
  assert.deepEqual([h.provas.map((p) => p.tipo), h.diario['2026-12-28'].saldo, h.diario['2026-12-27'].saldo], [['ok', 'ok'], 47000, 50000])
})
test('lançamento atrasado, com data antes da leitura, não vira diferença', () => {
  const a = [t('2026-12-20', 'X', 100)], b = [...a, t('2026-12-26', 'Y', -30)], h = hist(ler(['2026-12-27', 500, a], ['2026-12-28', 470, b]), b, '2026-12-28')
  assert.deepEqual([h.provas[0].tipo, h.diario['2026-12-26'].saldo], ['ok', 47000])
})
test('centavos de rendimento que o banco não lança não são erro; dinheiro sumindo é', () => {
  const p = (depois) => hist(ler(['2026-12-23', 523.89, []], ['2026-12-24', depois, []]), [], '2026-12-24').provas[0].tipo
  assert.deepEqual([p(524.09), p(523.69), p(560)], ['rendimento', 'divergente', 'divergente'])
})
test('uma leitura por dia, conexão com erro não gera leitura e repetir não duplica', () => {
  const c = cx(conta('a', [], { balance: 10 })).map((x) => ({ ...x, lidoEm: '2026-12-24T12:00:00.000Z' })), um = registrarLeituras([], c, [])
  assert.equal(registrarLeituras(um, c, []).length, 1)
  const tarde = registrarLeituras(um, [{ ...c[0], lidoEm: '2026-12-24T20:00:00.000Z' }], [])
  assert.deepEqual([tarde.length, tarde[0].em], [1, '2026-12-24T20:00:00.000Z'])
  assert.equal(registrarLeituras(um, [{ ...c[0], erro: 'x', lidoEm: '2026-12-25T20:00:00.000Z' }], []).length, 1)
})
test('mês incompleto é apontado, põe dúvida só no que vem antes, e o extrato corrige', () => {
  const nomes = ['LUZ SA', 'AGUA SA', 'GAS SA', 'NET SA'], tx = ['01', '02', '03', '04', '05'].flatMap((m) => (m === '03' ? nomes.slice(0, 1) : nomes).map((n) => t(`2026-${m}-10`, n, -10)))
  const leit = ler(['2026-05-20', 100, tx]), h = hist(leit, tx, '2026-05-20'), mesDe = (x, m) => x.meses.find((y) => y.mes === m)
  assert.deepEqual([mesDe(h, '2026-03').faltam, mesDe(h, '2026-04').faltam], [['AGUA SA', 'GAS SA', 'NET SA'], null])
  assert.deepEqual([h.diario['2026-02-28'].duvida, h.diario['2026-03-31'].duvida, h.diario['2026-02-28'].saldo], ['2026-03', null, 19000])
  const k = hist(leit, tx, '2026-05-20', { '2026-02-28': 22000 })
  assert.deepEqual([k.diario['2026-02-28'].origem, k.diario['2026-02-28'].diferenca, k.diario['2026-01-31'].saldo, k.diario['2026-01-31'].duvida, k.diario['2026-03-31'].saldo], ['extrato', 3000, 26000, null, 18000])
})
test('fechamento gravado: se o mês mudar depois, o valor de antes fica registrado', () => {
  const h = (saldo) => [{ contaId: 'a', meses: [{ mes: '2026-11', saldo, origem: 'calculado' }, { mes: '2026-12', saldo: 1, origem: 'aberto' }] }]
  const g = gravarFechamentos({}, h(100), '2026-12-24')
  assert.deepEqual(g, { a: { '2026-11': { saldo: 100, origem: 'calculado', em: '2026-12-24' } } })
  assert.deepEqual(gravarFechamentos(g, h(90), '2026-12-26').a['2026-11'], { saldo: 90, origem: 'calculado', em: '2026-12-26', antes: 100 })
  assert.deepEqual(gravarFechamentos(g, h(90), '2026-12-26', false).a['2026-11'], { saldo: 90, origem: 'calculado', em: '2026-12-26' })
})
test('demo: a prova de saldo fecha', () => {
  const d = new Date('2026-12-23T12:00:00Z'), c = conexoesDemo(d), h = historico(saldosDemo(c, d), montar(c).lancamentos, '2026-12-23')
  assert.deepEqual([h.length, h.flatMap((x) => x.provas).every((p) => p.tipo === 'ok')], [2, true])
  for (const x of h) for (const m of x.meses) assert.equal(m.inicial + m.entradas - m.saidas, m.saldo)
})

/** Armazenamento de mentira com versão por arquivo, como o do Vercel. */
function blob() {
  const m = new Map(); let v = 0
  return { m, armazem: { baixar: async (n) => m.get(n) || null, subir: async (n, corpo, versao) => { const atual = m.get(n)?.versao; if (versao !== undefined && (versao ?? undefined) !== atual) throw new Conflito(n); m.set(n, { corpo, versao: `v${++v}` }) } } }
}
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---- publicado: senha, sessão e widget ----
async function publicado(corpo, opcoes = {}) {
  let relogio = Date.now()
  const guardar = memoria({ 'conexoes.json': conexoesDemo() }), hosts = new Set()
  const trava = criarTrava({ senhaHash: gerarHash('uma senha boa'), segredo: 's', guardar, agora: () => relogio })
  const srv = http.createServer(criarApp({ guardar, credenciais: () => ({ ok: true }), demo: true, trava, segredoCron: 'cron', hosts, ...opcoes }))
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const base = `127.0.0.1:${srv.address().port}`
  hosts.add(base)
  const pedir = async (rota, corpo, headers = {}) => { const r = await fetch(`http://${base}${rota}`, corpo === undefined ? { headers } : { method: 'POST', headers: { 'X-Piloto': '1', ...headers }, body: JSON.stringify(corpo) }); return { st: r.status, cookie: r.headers.get('set-cookie'), txt: await r.text() } }
  try { await corpo({ base, pedir, guardar, passar: (min) => { relogio += min * 6e4 } }) } finally { srv.close(); srv.closeAllConnections() }
}
test('publicado: sem senha nenhum dado sai, e a sessão vence', () => publicado(async ({ pedir, passar }) => {
  for (const r of ['/api/estado', '/api/cron', '/api/widget', '/api/qualquer']) assert.equal((await pedir(r)).st, 401, r)
  for (const r of ['/api/sincronizar', '/api/categoria', '/api/extrato', '/api/widget-codigo']) assert.equal((await pedir(r, {})).st, 401, r)
  assert.equal((await pedir('/', undefined)).st, 200)
  const e = await pedir('/api/entrar', { senha: 'uma senha boa' }), cookie = e.cookie.split(';')[0]
  assert.match(e.cookie, /^__Host-painel=.*HttpOnly; Secure; SameSite=Strict/)
  assert.equal((await pedir('/api/estado', undefined, { cookie })).st, 200)
  assert.equal((await pedir('/api/estado', undefined, { cookie: cookie.slice(0, -2) + 'xx' })).st, 401)
  passar(16)
  assert.equal((await pedir('/api/estado', undefined, { cookie })).st, 401)
  assert.equal((await pedir('/api/cron', undefined, { authorization: 'Bearer errado' })).st, 401)
  assert.equal((await pedir('/api/cron', undefined, { authorization: 'Bearer cron' })).st, 200)
}))
test('publicado: cinco senhas erradas travam por 15 minutos, até para a senha certa', () => publicado(async ({ pedir, passar }) => {
  for (let i = 0; i < 5; i++) assert.equal((await pedir('/api/entrar', { senha: 'x' })).st, 401)
  assert.equal((await pedir('/api/entrar', { senha: 'uma senha boa' })).st, 429)
  passar(16)
  assert.equal((await pedir('/api/entrar', { senha: 'uma senha boa' })).st, 200)
}))
test('widget: sem valores não manda nenhum real; código novo derruba o antigo e não abre o painel', () => publicado(async ({ pedir, guardar }) => {
  const cookie = (await pedir('/api/entrar', { senha: 'uma senha boa' })).cookie.split(';')[0]
  const gerar = async (valores) => /CODIGO = '([\w-]{43})'/.exec(JSON.parse((await pedir('/api/widget-codigo', { valores }, { cookie })).txt).texto)[1]
  const um = await gerar(false), r = await pedir('/api/widget', undefined, { authorization: `Bearer ${um}` })
  assert.deepEqual(Object.keys(JSON.parse(r.txt)).sort(), ['atencao', 'contas', 'dia', 'lidoEm', 'mesAnterior', 'valores', 'variacao', 'versao'])
  assert.deepEqual(Object.keys(JSON.parse(r.txt).contas).sort(), ['faltam', 'pagas', 'total'])
  assert.ok(!JSON.stringify(await guardar.ler('widget.json')).includes(um))
  assert.equal((await pedir('/api/estado', undefined, { authorization: `Bearer ${um}` })).st, 401)
  const dois = await gerar(true)
  assert.equal((await pedir('/api/widget', undefined, { authorization: `Bearer ${um}` })).st, 401)
  assert.equal(typeof JSON.parse((await pedir('/api/widget', undefined, { authorization: `Bearer ${dois}` })).txt).total, 'number')
}))
test('widget: o código do Scriptable monta os dois tamanhos, com e sem valores, e avisa quando falha', async () => {
  const fonte = fs.readFileSync(new URL('./painel/widget.js', import.meta.url), 'utf8')
  let ultimo = null
  const rodar = async (tamanho, dados, status = 200, parametro = null, semInternet = false, nome = 'Finanças') => {
    const textos = [], endereco = []
    const pilha = () => ({ addText: (x) => { assert.equal(typeof x, 'string'); textos.push(x); return {} }, addImage: (x) => { assert.ok(x); return {} }, addSpacer() {}, addStack: pilha, layoutVertically() {}, centerAlignContent() {}, setPadding(...p) { assert.equal(p.length, 4) } })
    class Cor { static white() { return new Cor() } static dynamic(a, b) { assert.ok(a && b); return new Cor() } }
    class Pedido { constructor(u) { this.u = u } response = { statusCode: status }; async loadJSON() { return dados } async loadImage() { endereco.push(this.u); if (semInternet) throw new Error('sem internet'); return { loja: true } } }
    class Formato { string() { return 'hoje, 12:00' } }
    class Desenho { setFillColor(c) { assert.ok(c instanceof Cor) } setStrokeColor() {} setLineWidth() {} fillEllipse() {} strokeEllipse() {} fillRect(r) { assert.ok(r.v.every(Number.isFinite) && r.v[2] > 0) } getImage() { return { desenho: true } } }
    let pronto = null
    const globais = { Color: Cor, Font: { boldSystemFont() {}, semiboldSystemFont() {}, systemFont() {} }, ListWidget: class { constructor() { Object.assign(this, pilha()) } }, Request: Pedido, DateFormatter: Formato, config: { widgetFamily: tamanho, runsInWidget: true }, module: { filename: `/scripts/${nome}.js` }, Script: { name: () => nome, setWidget: (w) => { pronto = w }, complete() {} },
      SFSymbol: { named: (n) => { assert.equal(typeof n, 'string'); return { image: {} } } }, Size: class { constructor(...v) { assert.ok(v.every(Number.isFinite)) } }, args: { widgetParameter: parametro }, FileManager: { local: () => ({ cacheDirectory: () => '/c', joinPath: (a, b) => `${a}/${b}`, fileExists: () => false, writeImage() {} }) },
      DrawContext: Desenho, Rect: class { constructor(...v) { this.v = v } }, Device: { screenSize: () => ({ width: 393, height: 852 }) }, Alert: class {} }
    await new (async () => {}).constructor(...Object.keys(globais), fonte)(...Object.values(globais))
    assert.ok(pronto)
    ultimo = { endereco, url: pronto.url }
    return textos.join(' | ')
  }
  const c = conexoesDemo(new Date('2026-12-23T12:00:00Z'))
  for (const tam of ['small', 'medium']) {
    assert.doesNotMatch(await rodar(tam, resumoWidget(c, {}, '2026-12-23', false)), /R\$/)
    assert.match(await rodar(tam, resumoWidget(c, {}, '2026-12-23', true)), /Quanto tenho hoje \| R\$ 35\.721,10/)
  }
  const cheio = { ...resumoWidget(c, {}, '2026-12-23', true), contas: { total: 8, pagas: 6, faltam: 1, itens: [{ nome: 'Sabesp', situacao: 'falta', data: '2026-12-20', valor: 92.4 }, { nome: 'Condomínio', situacao: 'vence', data: '2026-12-30', valor: 780 }, { nome: 'Fatura Itaú', situacao: 'paga', data: '2026-12-10', valor: 1689.4 }] },
    cartoes: { n: 4, bancos: ['Itaú', 'Nubank'] }, assinaturas: { total: 314.3, itens: ['Wellhub', 'iCloud+', 'Netflix', 'Apple TV', 'Claude'].map((nome) => ({ nome, valor: 50 })), outras: { n: 2, nomes: ['Spotify', 'Desconhecido'], valor: 64.3 } } }
  const contas = await rodar('small', cheio, 200, 'Contas')
  assert.match(contas, /^Contas \| 6 \| \/8 \| Falta Sabesp$/)
  assert.match(await rodar('medium', cheio, 200, 'contas'), /6 de 8 pagas \| Sabesp \| Era dia 20 e não apareceu \| ≈ R\$ 92,40 \| .*Esperada no dia 30 \| ≈ R\$ 780,00 \| Fatura Itaú \| Paga em 10\/12 \| R\$ 1\.689,40/)
  const cartao = await rodar('small', cheio, 200, ' CARTÕES ')
  assert.match(cartao, /^Cartões \| .*fatura.* \| R\$ [\d.,]+ \| 4 cartões$/i)
  assert.match(ultimo.url, /#cartoes$/)
  assert.match(await rodar('medium', cheio, 200, 'gastos'), /^Gastos de dezembro \| R\$ [\d.,]+ \| /)
  const ass = await rodar('medium', cheio, 200, 'assinaturas')
  assert.match(ultimo.url, /#assinaturas$/)
  assert.match(ass, /^Assinaturas \| R\$ 314,30 por mês \| .*Outras assinaturas \| R\$ 64,30$/)
  assert.ok(ultimo.endereco.length === 5 && ultimo.endereco.every((u) => /^https:\/\/is1-ssl\.mzstatic\.com\//.test(u)), 'só ícones da App Store, um por serviço conhecido')
  assert.match(await rodar('medium', cheio, 200, 'assinaturas', true), /N \| Netflix/, 'sem internet entra a inicial')
  assert.match(await rodar('medium', cheio, 200, 'outra coisa'), /Quanto tenho hoje/)
  for (const p of ['contas', 'cartoes', 'gastos', 'assinaturas']) for (const tam of ['small', 'medium']) {
    assert.doesNotMatch(await rodar(tam, resumoWidget(c, {}, '2026-12-23', false), 200, p), /R\$|ENEL|Enel|Netflix/i, `${p} sem valores`)
    await rodar(tam, resumoWidget(c, {}, '2026-12-23', true), 200, p)
    await rodar(tam, resumoWidget([], {}, '2026-12-23', true), 200, p)
  }
  // O nome do script escolhe o widget, com ou sem acento separado, e a palavra em Parameter vale mais.
  assert.match(await rodar('small', cheio, 200, null, false, 'Finanças Contas'), /^Contas \| 6/)
  assert.match(await rodar('small', cheio, 200, null, false, 'Finanças Cartões'.normalize('NFD')), /^Cartões/)
  assert.match(await rodar('medium', cheio, 200, 'gastos', false, 'Finanças Contas'), /^Gastos de dezembro/)
  const grande = await rodar('large', cheio)
  assert.match(grande, /^Finanças \| Dados de hoje, 12:00 \| Quanto tenho hoje \| R\$ 35\.721,10 \| Investido .* Saiu da conta no mês \| .*Contas do mês \| Falta Sabesp \| .*atura.*Gastos de dezembro \| .*7 assinaturas \| R\$ 314,30 por mês/)
  assert.doesNotMatch(await rodar('large', resumoWidget(c, {}, '2026-12-23', false)), /R\$|Enel|Netflix/i)
  await rodar('large', resumoWidget([], {}, '2026-12-23', true))
  const { contas: _, ...antigo } = cheio
  assert.match(await rodar('small', antigo, 200, 'contas'), /Publique o painel de novo/)
  assert.match(await rodar('small', { erro: 'código do widget inválido' }, 401), /Não consegui atualizar\. código do widget inválido/)
})
test('widget: um toque instala os cinco, não apaga script alheio e se atualiza quando o painel muda', () => publicado(async ({ pedir }) => {
  const cookie = (await pedir('/api/entrar', { senha: 'uma senha boa' })).cookie.split(';')[0], { texto } = JSON.parse((await pedir('/api/widget-codigo', { valores: true }, { cookie })).txt), codigo = /CODIGO = '([\w-]{43})'/.exec(texto)[1]
  assert.equal((await pedir('/api/widget-script')).st, 401)
  assert.equal((await pedir('/api/widget-script', undefined, { authorization: `Bearer ${codigo}` })).txt, texto)
  const arquivos = new Map([['/icloud/Finanças Gastos.js', '// script de outra pessoa']]), alertas = []
  const rodar = async (nome, fonte, noWidget, { pasta = '/icloud', semNuvem = false, caminho = `/private${pasta}/${nome}.js` } = {}) => {
    const pilha = () => ({ addText: () => ({}), addImage: () => ({}), addSpacer() {}, addStack: pilha, layoutVertically() {}, centerAlignContent() {}, setPadding() {} }), Cor = class { static white() {} static dynamic() {} }
    class Pedido { response = {}; constructor(u) { this.rota = new URL(u).pathname } async ler() { const r = await pedir(this.rota, undefined, { authorization: this.headers.Authorization }); this.response = { statusCode: r.st }; return r.txt } async loadJSON() { return JSON.parse(await this.ler()) } loadString() { return this.ler() } }
    // Como no iPhone: perguntar por arquivo que ainda não foi salvo é erro.
    const fm = (dir) => ({ isFileStoredIniCloud() { throw new Error('Failed determining if the file is ubiquitous.') }, documentsDirectory: () => dir, listContents: () => [...arquivos.keys()].filter((a) => a.startsWith(`${dir}/`)).map((a) => a.split('/').pop()), joinPath: (a, b) => `${a}/${b}`, fileExists: (a) => arquivos.has(a), readString: (a) => arquivos.get(a),
      writeString: (a, x) => arquivos.set(a.replace(/^\/private/, ''), x), async downloadFileFromiCloud() { throw new Error('não está no iCloud') } })
    const globais = { module: { filename: caminho }, Color: Cor, Font: { boldSystemFont() {}, semiboldSystemFont() {}, systemFont() {} }, ListWidget: class { constructor() { Object.assign(this, pilha()) } }, Request: Pedido, DateFormatter: class { string() { return '' } }, config: { widgetFamily: 'medium', runsInWidget: noWidget }, Script: { name: () => nome, setWidget() {}, complete() {} },
      SFSymbol: { named: () => ({ image: {} }) }, Size: class {}, args: {}, FileManager: { local: () => fm('/local'), iCloud() { if (semNuvem) throw new Error('iCloud desligado'); return fm('/icloud') } }, Alert: class { addAction() {} addCancelAction() {} async presentSheet() { alertas.push(`${this.title}: ${this.message}`); return -1 } } }
    await new (async () => {}).constructor(...Object.keys(globais), fonte)(...Object.values(globais))
  }
  await rodar('Sem título', texto, false)
  assert.deepEqual([...arquivos.keys()].sort(), ['Finanças', 'Finanças Assinaturas', 'Finanças Cartões', 'Finanças Contas', 'Finanças Gastos'].map((n) => `/icloud/${n}.js`).sort())
  assert.equal(arquivos.get('/icloud/Finanças Contas.js'), texto); assert.equal(arquivos.get('/icloud/Finanças Gastos.js'), '// script de outra pessoa')
  assert.match(alertas[0], /^Widgets instalados: .*Finanças Gastos: não mexi nele/)
  // Sem iCloud, com o Scriptable usando só o iPhone, e com um caminho que não diz nada.
  await rodar('Sem título', texto, false, { pasta: '/local', semNuvem: true })
  assert.equal([...arquivos.keys()].filter((a) => a.startsWith('/local/')).length, 5)
  arquivos.clear(); arquivos.set('/local/Outro.js', '//'); await rodar('Sem título', texto, false, { caminho: '/tmp/x' })
  assert.ok(arquivos.has('/local/Finanças.js') && !arquivos.has('/icloud/Finanças.js'))
  const velho = texto.replace(/VERSAO = '\w+'/, "VERSAO = 'antiga'")
  arquivos.set('/icloud/Finanças.js', velho); await rodar('Finanças', velho, true)
  assert.equal(arquivos.get('/icloud/Finanças.js'), texto, 'o widget se troca pela versão nova')
  const derrubado = JSON.parse((await pedir('/api/widget-codigo', { valores: true }, { cookie })).txt).texto
  assert.notEqual(derrubado, texto); await rodar('Finanças', texto, false)
  assert.match(alertas.at(-1), /^Não consegui instalar: .*Copie de novo.*dê o nome Finanças/)
}))
test('cofre: guarda cifrado, devolve igual e para com erro se a chave ou o arquivo não conferem', async () => {
  const { m, armazem } = blob(), chave = randomBytes(32).toString('base64')
  const c = criarCofre(chave, armazem), valor = { conta: 'SEGREDO', saldo: 12.3 }
  assert.equal(await c.ler('a', 'vazio'), 'vazio')
  await c.gravar('a', valor)
  assert.deepEqual(await c.ler('a'), valor)
  assert.ok(!m.get('a').corpo.toString('latin1').includes('SEGREDO'))
  await assert.rejects(criarCofre(randomBytes(32).toString('base64'), armazem).ler('a', []))
  m.set('b', m.get('a')); await assert.rejects(c.ler('b', []))
  assert.throws(() => criarCofre('curta', armazem))
})
test('importar: só com sessão e só com o painel publicado ainda vazio', () => publicado(async ({ pedir, guardar }) => {
  const corpo = { conexoes: conexoesDemo(), saldos: { leituras: [], extratos: {}, fechamentos: {} } }
  assert.equal((await pedir('/api/importar', corpo)).st, 401)
  const cookie = (await pedir('/api/entrar', { senha: 'uma senha boa' })).cookie.split(';')[0]
  assert.equal((await pedir('/api/importar', corpo, { cookie })).st, 409)
  await guardar.gravar('conexoes.json', [])
  assert.equal((await pedir('/api/importar', corpo, { cookie })).st, 200)
  assert.equal(JSON.parse((await pedir('/api/estado', undefined, { cookie })).txt).conexoes.length, 2)
}))
test('formulário de senha: entra, recusa senha errada e não aceita envio vindo de outro site', () => publicado(async ({ base, pedir }) => {
  const enviar = async (senha, origin) => { const r = await fetch(`http://${base}/api/entrar`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(origin ? { origin } : {}) }, body: new URLSearchParams({ username: 'painel', password: senha }) }); return [r.status, r.headers.get('location'), r.headers.get('set-cookie')] }
  const certo = `http://${base}`
  assert.deepEqual(await enviar('errada', certo), [303, '/?erro=senha', null])
  for (const o of ['https://outro.com', 'null', undefined]) assert.equal((await enviar('uma senha boa', o))[0], 403)
  const [st, para, cookie] = await enviar('uma senha boa', certo)
  assert.deepEqual([st, para], [303, '/'])
  assert.equal((await pedir('/api/estado', undefined, { cookie: cookie.split(';')[0] })).st, 200)
}))
test('detalhe da fatura: soma as compras dela, abate estorno e deixa fora o pagamento da anterior', () => {
  const f = (id) => ({ creditCardMetadata: { billId: id } }), c = cx(conta('k', [t('2026-12-02', 'LOJA', 100, f('f')), t('2026-12-03', 'ESTORNO LOJA', -20, f('f')), t('2026-12-04', 'Pagamento recebido', -50, f('f')), t('2026-11-02', 'LOJA', 50, f('g')), t('2026-12-20', 'LOJA', 7, { status: 'PENDING' }), t('2026-12-29', 'LOJA', 9, { status: 'PENDING' })], { type: 'CREDIT' }))
  const ls = montar(c).lancamentos, ver = (id) => { const r = itensDaFatura(ls, 'k', id, '2026-12-27'); return [r.itens.length, r.soma] }
  assert.deepEqual([ver('f'), ver('g'), ver(null)], [[2, 80], [1, 50], [1, 7]])
})
test('nome da loja: tira cidade e país colados, e regra gravada com o nome antigo continua valendo', () => {
  assert.deepEqual(['LOJA MODELO SHOPPINGOSASCOBR', 'Kee*LANCHES MODELOOsascoBRA', 'LOJAS EXEMPL-CT        SAO PAULO     BR', 'NETFLIX.COM', 'LOJA QUALQUER XYZBR', 'OSASCOBR'].map((s) => nomeLoja(s)),
    ['LOJA MODELO SHOPPING', 'Kee*LANCHES MODELO', 'LOJAS EXEMPL', 'NETFLIX.COM', 'LOJA QUALQUER XYZBR', 'OSASCOBR'])
  const c = cx(conta('k', [t('2026-12-02', 'LOJA NOVAOSASCOBR', 10), t('2026-12-03', 'OUTRA LOJA NOVA        EMBU          BR', 5), t('2026-12-04', 'BAZAR AZULEMBUBR', 7)], { type: 'CREDIT' }))
  const ls = montar(c, { 's|loja novaosascobr': 'Lazer' }).lancamentos
  assert.deepEqual(ls.map((l) => [l.contraparte, l.categoria]), [['BAZAR AZUL', 'Outros'], ['OUTRA LOJA NOVA', 'Outros'], ['LOJA NOVA', 'Lazer']])
})

test('investimento: rendimento com resgate parcial, encerrado e sem registro da aplicação', () => {
  const m = (type, d, netAmount, x = {}) => ({ type, tradeDate: `${d}T00:00:00.000Z`, netAmount, ...x }), b = { type: 'FIXED_INCOME', rate: 100, rateType: 'CDI', name: 'CDB' }
  const c = { ...cx(conta('a', []))[0], investimentos: [
    { ...b, id: '1', status: 'ACTIVE', balance: 1050, amount: 1060, gracePeriodDate: '2028-01-01T03:00:00.000Z', movimentos: [m('BUY', '2026-01-05', 2000), m('SELL', '2026-06-05', 1100)] },
    { ...b, id: '2', status: 'TOTAL_WITHDRAWAL', balance: 0, movimentos: [m('BUY', '2026-01-05', 500), m('SELL', '2026-03-05', 520.5)] },
    { ...b, id: '3', status: 'TOTAL_WITHDRAWAL', balance: 0, movimentos: [m('BUY', '2026-01-05', 500)] },
    { ...b, id: '4', status: 'ACTIVE', balance: 110, amount: 112, amountOriginal: 100 }] }
  assert.deepEqual(investimentos([c]).map((i) => [i.id, i.aberto, i.aplicado, i.rendeu, i.imposto, i.fim]), [['1', true, 2000, 150, 10, null], ['4', true, 100, 10, 2, null], ['2', false, 500, 20.5, null, '2026-03-05'], ['3', false, 500, null, null, null]])
})
test('resgate que não entrou na conta denuncia extrato incompleto; reaplicado e pago pelo FGC, não', () => {
  const m = (type, d, netAmount, x = {}) => ({ type, tradeDate: `${d}T00:00:00.000Z`, netAmount, ...x })
  const c = { ...cx(conta('a', [t('2026-06-01', 'Pix recebido', 10), t('2026-08-07', 'Valor recebido de Investimentos', 300)]))[0], investimentos: [{ id: '1', status: 'TOTAL_WITHDRAWAL', movimentos: [m('SELL', '2026-08-07', 300), m('SELL', '2026-09-01', 50), m('BUY', '2026-09-01', 50), m('SELL', '2026-10-01', 700), m('SELL', '2026-10-02', 9, { description: 'Liquidação extrajudicial - FGC' })] }] }
  assert.deepEqual(resgatesSemEntrada([c], montar([c]).lancamentos).a, { '2026-10': ['resgate de R$\u00a0700,00 em 01/10'] })
})
test('resgatado: imposto cobrado à parte, vencimento, troca de aplicação e valor que só está no extrato', () => {
  const m = (type, d, amount, netAmount = amount) => ({ type, tradeDate: `${d}T00:00:00.000Z`, amount, netAmount }), b = { type: 'FIXED_INCOME', subtype: 'CDB', name: 'CDB', status: 'TOTAL_WITHDRAWAL', balance: 0 }
  const inv = [
    { ...b, id: 'venceu', dueDate: '2026-08-07T00:00:00.000Z', movimentos: [m('BUY', '2026-07-02', 1000), m('SELL', '2026-08-07', 1016)] },
    { ...b, id: 'sumiu', dueDate: '2026-10-01T00:00:00.000Z', movimentos: [m('BUY', '2026-07-02', 2000), m('SELL', '2026-10-01', 2080)] },
    { ...b, id: 'trocou', dueDate: '2028-06-28T00:00:00.000Z', movimentos: [m('BUY', '2026-06-29', 4000), m('SELL', '2026-09-01', 4112, 4086.8)] },
    { ...b, id: 'nova', status: 'ACTIVE', balance: 4200, amount: 4230, movimentos: [m('BUY', '2026-09-01', 4086.8)] },
    { ...b, id: 'semvalor', movimentos: [m('BUY', '2026-08-12', 2500)] }]
  const tx = [t('2026-07-01', 'Aplicação em CDB', -1000), t('2026-08-07', 'Valor recebido de Investimentos', 1016), t('2026-08-07', 'Valor transferido para Investimentos', -3.6), t('2026-11-10', 'Resgate COFRINHOS', 2560)]
  const c = { ...cx(conta('a', tx))[0], investimentos: inv }, r = Object.fromEntries(investimentos([c]).map((i) => [i.id, [i.motivo, i.recebido, i.rendeu, i.imposto, i.impostoFonte, i.fim]]))
  assert.deepEqual(r, {
    venceu: ['venceu', 1012.4, 12.4, 3.6, 'extrato', '2026-08-07'], sumiu: ['venceu', 2062, 62, 18, 'estimado', '2026-10-01'], trocou: ['trocou', null, 86.8, 25.2, 'banco', '2026-09-01'],
    nova: [null, null, 113.2, 30, null, null], semvalor: [null, 2560, 60, null, null, '2026-11-10'] })
  assert.deepEqual(resgatesPerdidos([c], montar([c]).lancamentos).map((x) => [x.id, x.valor]), [['sumiu', 2080]])
  // Sem a prova de que o banco informa o valor bruto, não há estimativa; com dois resgates possíveis, não adivinho.
  const so = { ...c, contas: cx(conta('a', [...tx.slice(3), t('2026-11-12', 'Resgate', 2570)]))[0].contas }
  assert.deepEqual(investimentos([so]).filter((i) => ['sumiu', 'semvalor'].includes(i.id)).map((i) => [i.id, i.imposto, i.rendeu]).sort(), [['semvalor', null, null], ['sumiu', null, 80]])
})
test('cartão usado e ainda sem lançamento sai do limite, e some quando a compra chega', () => {
  const card = (saldo, tx, credito = { creditLimit: 6000, availableCreditLimit: 6000 - saldo }) => { const c = cx(conta('k', tx, { type: 'CREDIT', balance: saldo, creditData: credito })); c[0].contas[0].faturas = [{ id: 'f1', dueDate: '2027-01-04T00:00:00.000Z', totalAmount: 1500 }]; return montar(c) }
  const tx = [t('2026-12-25', 'LOJA A', 400, { status: 'PENDING' })], ver = (m) => semDetalhe(m.lancamentos, m.contas, '2026-12-28').map((x) => [x.usado, x.fatura, x.aberto, x.porVir, x.valor])
  assert.deepEqual(ver(card(2020.5, tx)), [[2020.5, 1500, 400, 0, 120.5]])
  assert.deepEqual(ver(card(2020.5, [...tx, t('2026-12-26', 'LOJA B', 120.5, { status: 'PENDING' })])), [])
  // Parcela por vir e lançamento futuro já ocupam o limite: não são compra nova.
  assert.deepEqual(ver(card(1500 + 300 + 50 + 10, [t('2026-12-20', 'LOJA C', 100, { status: 'PENDING', creditCardMetadata: { installmentNumber: 1, totalInstallments: 3 } }), t('2026-12-30', 'CURSO', 50, { status: 'PENDING' })])), [[1860, 1500, 100, 250, 10]])
  // Banco que não informa o limite usado como saldo fica de fora.
  assert.deepEqual(ver(card(2020.5, tx, { creditLimit: 9000, availableCreditLimit: 3000 })), [])
})
test('anúncio no cartão: código que muda a cada cobrança não separa a loja, e vai para Publicidade', () => {
  assert.deepEqual(['FACEBK *1ABCD2EFG3     SAO PAULO     BRA', 'FACEBK* XY4ZW5KLM6     ITAIM BIBI    BRA', 'FACEBK* QRSTU7VWX8', 'TagBanco*PESSOAMODELO', 'MERCADOLIVRE*3PRODUTOS'].map((x) => nomeLoja(x)), ['FACEBK', 'FACEBK', 'FACEBK', 'TagBanco*PESSOAMODELO', 'MERCADOLIVRE*3PRODUTOS'])
  const ls = montar(cx(conta('k', [t('2026-12-01', 'FACEBK *1ABCD2EFG3     SAO PAULO     BRA', 75), t('2026-12-02', 'FACEBK* QRSTU7VWX8', 20)], { type: 'CREDIT' }))).lancamentos
  assert.deepEqual([...new Set(ls.map((l) => l.categoria + l.regra))].length, 1); assert.equal(ls[0].categoria, 'Publicidade')
})
test('Pix para mim mesmo diz em qual banco está a outra conta', () => {
  const eu = (banco) => ({ paymentData: { payer: { documentNumber: { value: '111.444.777-35' } }, receiver: { documentNumber: { value: '111.444.777-35' }, routingNumber: banco } } })
  const ls = montar(cx(conta('a', [t('2026-10-23', 'Pix enviado', -2000, { ...pix, ...eu('336') }), t('2026-10-24', 'Pix enviado', -50, { ...pix, ...eu('999') })]))).lancamentos
  assert.deepEqual(ls.map((l) => [l.valor, l.semPar, l.bancoOutro]), [[50, true, null], [2000, true, 'C6 Bank']])
})
test('fatura agendada na conta é pagamento de fatura mesmo antes de o cartão registrar', () => {
  const c = cx(conta('a', [t('2027-01-04', 'Débito automático FATURA CARTAO', -250, { status: 'PENDING' }), t('2026-12-10', 'PAGAMENTO FATURA CARTAO', -77)]), conta('k', [t('2026-12-20', 'LOJA', 250)], { type: 'CREDIT' }))
  c[0].contas[1].faturas = [{ id: 'f', dueDate: '2027-01-04T00:00:00.000Z', totalAmount: 250 }]
  assert.deepEqual(montar(c).lancamentos.filter((l) => !l.cartao).map((l) => [l.valor, l.categoria]), [[250, 'Pagamento de fatura'], [77, 'Fatura de cartão não conectado']])
})
test('Pix para mim mesmo sem chegada em conta conectada é apontado', () => {
  const eu = { paymentData: { payer: { documentNumber: { value: '111.444.777-35' } }, receiver: { documentNumber: { value: '111.444.777-35' } } } }
  const ls = montar(cx(conta('a', [t('2026-12-10', 'Pix enviado', -300, { ...pix, ...eu }), t('2026-12-12', 'Pix enviado', -900, { ...pix, ...eu })]), conta('b', [t('2026-12-10', 'Pix recebido', 300, { ...pix, ...eu })]))).lancamentos
  assert.deepEqual(ls.filter((l) => l.semPar).map((l) => l.valor), [900])
})
test('posição do investimento: uma por dia, em ordem', () => {
  const i = (dia, liquido) => [{ id: 'x', aberto: true, posicaoEm: dia, liquido, bruto: null }]
  assert.deepEqual(registrarPosicoes(registrarPosicoes(registrarPosicoes({}, i('2026-12-26', 10)), i('2026-12-24', 9)), i('2026-12-26', 11)), { x: [['2026-12-24', 900, null], ['2026-12-26', 1100, null]] })
})

// ---- defeitos achados na revisão de 27/12/2026 ----
const cartaoCom = (faturas, tx, outras = []) => { const c = cx(...outras, conta('k', tx, { type: 'CREDIT' })); c[0].contas.at(-1).faturas = faturas.map(([id, dia, totalAmount]) => ({ id, dueDate: `${dia}T00:00:00.000Z`, totalAmount })); return c }
const proxima = (c, hoje) => { const m = montar(c); return proximaFatura(m.lancamentos, m.contas, hoje) }
test('fatura vencida e não paga continua na tela; paga em partes ou a mais, desconta', () => {
  const pago = t('2026-11-26', 'Pagamento recebido', -80), fs2 = [['a', '2026-11-26', 80], ['b', '2026-12-26', 2500]], ver = (...p) => { const r = proxima(cartaoCom(fs2, [pago, ...p]), '2026-12-28'); return [r.valor, r.vence, r.vencida] }
  assert.deepEqual(ver(), [2500, '2026-12-26', true])
  assert.deepEqual(ver(t('2026-12-26', 'Pagamento recebido', -1000)), [1500, '2026-12-26', true])
  assert.deepEqual(ver(t('2026-12-25', 'Pagamento recebido', -1000), t('2026-12-27', 'Pagamento recebido', -1500)), [0, null, false])
  assert.deepEqual(ver(t('2026-12-26', 'Pagamento recebido', -2600)), [0, null, false])
})
test('débito da fatura visto só na conta já quita; agendado, não', () => {
  const c = (x) => cartaoCom([['b', '2026-12-26', 2500]], [], [conta('a', [t('2026-12-26', 'Débito automático FATURA CARTAO', -2500, x)])])
  assert.equal(proxima(c({}), '2026-12-26').valor, 0)
  const r = proxima(c({ status: 'PENDING' }), '2026-12-26'); assert.deepEqual([r.valor, r.agendada], [2500, true])
})
test('duas faturas: mostra a do primeiro vencimento e separa a outra', () => {
  const c = cartaoCom([['a', '2026-12-30', 300]], []); c[0].contas.push(...cartaoCom([['b', '2027-01-10', 4000]], []).at(0).contas.map((x) => ({ ...x, conta: { ...x.conta, id: 'z' } })))
  const r = proxima(c, '2026-12-28'); assert.deepEqual([r.valor, r.vence, r.depois], [300, '2026-12-30', 4000])
})
test('tirar uma compra do gasto não tira ela da fatura', () => {
  const p = { status: 'PENDING' }, c = cartaoCom([['a', '2026-11-26', 80]], [t('2026-12-20', 'LOJA UM', 100, p), t('2026-12-21', 'LOJA DOIS', 900, p)])
  const m = montar(c, { 's|loja dois': 'Investimentos' }); assert.deepEqual(faturasAbertas(m.lancamentos, m.contas, '2026-12-28'), [{ contaId: 'k', n: 2, valor: 1000 }])
})
test('comparação do mês para no dia do dado do banco, e nunca passa do fim do mês anterior', () => {
  const ls = montar(cx(conta('a', [t('2026-11-05', 'X', -100), t('2026-11-27', 'Y', -4000), t('2026-12-05', 'X', -100)]))).lancamentos, ver = (hoje, corte) => { const r = mesAnterior(ls, '2026-12', hoje, 'conta', corte); return r && [r.gastos, r.ateDia] }
  assert.deepEqual([ver('2026-12-27', '2026-12-26'), ver('2026-12-27'), ver('2026-12-31'), ver('2026-12-01', '2026-11-30')], [[100, 26], [4100, 27], [4100, 30], null])
})
test('trocar a categoria de um Pix sem nome muda só ele', () => {
  const c = cx(conta('a', [t('2026-12-02', 'Pagamento de Pix QR Code', -50, pix), t('2026-12-03', 'Pagamento de Pix QR Code', -3000, pix)])), alvo = montar(c).lancamentos.find((l) => l.valor === 50)
  assert.equal(mes(c, { [chaveRegra(alvo)]: 'Entre minhas contas' }).gastos, 3000)
})
test('Pix de pessoas diferentes com CPF mascarado não vira transferência própria', () => {
  const eu = { owner: 'CARLOS DA SILVA' }, r = (a, b) => { const x = mes(cx(conta('a', [t('2026-12-10', a, -100, pix)], eu), conta('b', [t('2026-12-11', b, 100, pix)], eu))); return [x.gastos, x.receitas] }
  assert.deepEqual([r('Pix enviado para Ana Souza', 'Pix recebido de Bruno Lima'), r('Pix enviado para Carlos Silva', 'Pix recebido')], [[100, 100], [0, 0]])
})
test('investimento com movimentos cortados usa o valor original, sem inventar rendimento', () => {
  const c = { ...cx(conta('a', []))[0], investimentos: [{ id: '1', type: 'MUTUAL_FUND', status: 'ACTIVE', balance: 11800, amount: 11800, amountOriginal: 11000, purchaseDate: '2023-01-10T00:00:00.000Z', movimentos: [{ type: 'BUY', tradeDate: '2026-10-01T00:00:00.000Z', netAmount: 1000 }] }] }
  assert.deepEqual(investimentos([c]).map((i) => [i.aplicado, i.rendeu, i.compra]), [[11000, 800, '2023-01-10']])
})
test('parcela com um centavo de diferença não conta em dobro; dólar sem conversão fica fora e é contado', () => {
  const p = (d, n, v) => t(d, 'SOFA', v, { creditCardMetadata: { installmentNumber: n, totalInstallments: 3 } })
  assert.deepEqual(parcelasRestantes(montar(cx(conta('k', [p('2026-11-20', 1, 33.33), p('2026-12-20', 2, 33.34)], { type: 'CREDIT' }))).lancamentos, '2026-12-23').map((x) => [x.n, x.faltam, x.ids.length]), [[2, 1, 2]])
  const m = montar(cx(conta('k', [t('2026-12-02', 'SITE', 10, { currencyCode: 'USD' })], { type: 'CREDIT' }))); assert.deepEqual([m.lancamentos.length, m.semConversao], [0, 1])
})

test('duas instâncias gravando ao mesmo tempo: nenhuma troca se perde', async () => {
  const { armazem } = blob(), chave = randomBytes(32).toString('base64'), a = criarCofre(chave, armazem), b = criarCofre(chave, armazem)
  await Promise.all([1, 2, 3].flatMap((n) => [a.alterar('r', {}, async (r) => { await espera(5); return { ...r, [`a${n}`]: 1 } }), b.alterar('r', {}, async (r) => { await espera(5); return { ...r, [`b${n}`]: 1 } })]))
  assert.deepEqual(Object.keys(await a.ler('r', {})).sort(), ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'])
})
test('extrato informado durante a leitura dos bancos não se perde; falha fica registrada e aparece', async (ctx) => {
  ctx.mock.method(console, 'error', () => {})   // a falha é de propósito: o aviso dela assustaria
  let soltar, quebra = false
  const pronta = () => conexoesDemo().map((c) => ({ ...c, item: { ...c.item, lastUpdatedAt: new Date().toISOString() } }))
  await publicado(async ({ pedir, guardar }) => {
    const cookie = (await pedir('/api/entrar', { senha: 'uma senha boa' })).cookie.split(';')[0], ler = pedir('/api/sincronizar', {}, { cookie })
    await espera(80)
    const dia = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10)
    assert.equal((await pedir('/api/extrato', { contaId: 'cc', dia, saldo: 12.34 }, { cookie })).st, 200)
    soltar(pronta())
    assert.equal((await ler).st, 200)
    assert.equal((await guardar.ler('saldos.json', {})).extratos.cc[dia], 1234)
    quebra = true
    assert.equal((await pedir('/api/cron', undefined, { authorization: 'Bearer cron' })).st, 500)
    assert.match(JSON.parse((await pedir('/api/estado', undefined, { cookie })).txt).falha.erro, /segredo venceu/)
    const codigo = /CODIGO = '([\w-]{43})'/.exec(JSON.parse((await pedir('/api/widget-codigo', { valores: false }, { cookie })).txt).texto)[1]
    assert.equal(JSON.parse((await pedir('/api/widget', undefined, { authorization: `Bearer ${codigo}` })).txt).atencao, true)
    quebra = false
    const outra = pedir('/api/cron', undefined, { authorization: 'Bearer cron' }); await espera(80); soltar(pronta())
    assert.equal((await outra).st, 200)
    assert.equal(JSON.parse((await pedir('/api/estado', undefined, { cookie })).txt).falha, null)
  }, { demo: false, baixar: () => (quebra ? Promise.reject(new Error('o segredo venceu')) : new Promise((ok) => { soltar = ok })) })
})
test('senhas erradas em paralelo não furam o limite; ataque de fora não tranca o aparelho conhecido', () => publicado(async ({ pedir, passar }) => {
  const e = await pedir('/api/entrar', { senha: 'uma senha boa' }), aparelho = /__Host-aparelho=[\w.-]+/.exec(e.cookie)[0]
  const st = await Promise.all(Array.from({ length: 12 }, () => pedir('/api/entrar', { senha: 'x' }, { 'x-real-ip': '1.1.1.1' }).then((r) => r.st)))
  assert.deepEqual([st.filter((s) => s === 401).length, st.filter((s) => s === 429).length], [5, 7])
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) await pedir('/api/entrar', { senha: 'x' }, { 'x-real-ip': `2.2.2.${i}` })
  assert.equal((await pedir('/api/entrar', { senha: 'uma senha boa' }, { 'x-real-ip': '9.9.9.9' })).st, 429)
  assert.equal((await pedir('/api/entrar', { senha: 'uma senha boa' }, { 'x-real-ip': '9.9.9.9', cookie: aparelho })).st, 200)
  assert.equal((await pedir('/api/entrar', { senha: 'uma senha boa' }, { 'x-real-ip': '9.9.9.9', cookie: aparelho.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')) })).st, 429)
  passar(25 * 60)
  assert.equal((await pedir('/api/entrar', { senha: 'uma senha boa' }, { 'x-real-ip': '9.9.9.9' })).st, 200)
}))
test('banco reconectado com ids novos: histórico continua e nada conta em dobro', () => {
  const num = { bankData: { transferNumber: '341/1/1' } }, dia = (c, em) => ({ ...c[0], lidoEm: em })
  const v = [dia(cx(conta('a', [t('2025-02-01', 'ANTIGO', -5), t('2026-12-01', 'X', -10)], { ...num, balance: 100 })), '2026-12-20T12:00:00.000Z')]
  const n = [{ ...cx(conta('b', [t('2026-01-05', 'Y', 1), t('2026-12-01', 'X', -10)], { ...num, balance: 100 }))[0], itemId: 'novo' }], j = juntar(v, n, '2026-12-22T12:00:00.000Z')
  assert.deepEqual([j.length, j[0].contas[0].transacoes.map((x) => x.description), j[0].contas[0].idsAntigos], [1, ['ANTIGO', 'Y', 'X'], ['a']])
  const s = trocarIds({ leituras: registrarLeituras([], v, montar(v).lancamentos), extratos: { a: { '2026-01-31': 5 } }, fechamentos: {} }, j)
  assert.deepEqual([s.leituras.map((l) => l.contaId), s.extratos], [['b'], { b: { '2026-01-31': 5 } }])
})
test('conta que deixou de vir fica guardada, sai das somas e volta quando o banco mandar', () => {
  const v = cx(conta('a', [t('2026-12-01', 'X', -10)], { balance: 100 }), conta('k', [t('2026-12-02', 'LOJA', 5)], { type: 'CREDIT' })), j = juntar(v, cx(conta('k', [t('2026-12-02', 'LOJA', 5)], { type: 'CREDIT' })))
  assert.deepEqual(montar(j).contas.map((c) => [c.id, c.inativa]), [['k', false], ['a', true]])
  assert.equal(resumoWidget(j, {}, '2026-12-23', true).conta, 0)
  assert.deepEqual(montar(juntar(j, v)).contas.map((c) => [c.id, c.inativa]), [['a', false], ['k', false]])
})
test('lançamento avulso muito antigo não apaga o histórico guardado', () => {
  const v = cx(conta('a', [t('2025-03-01', 'GUARDADO', -1), t('2026-06-01', 'X', -2)])), n = cx(conta('a', [t('2019-01-01', 'AVULSO', -3), t('2026-06-01', 'X', -2)]))
  assert.deepEqual(juntar(v, n, '2026-12-22T12:00:00.000Z')[0].contas[0].transacoes.map((x) => x.description), ['GUARDADO', 'AVULSO', 'X'])
})
test('um banco sem resposta não derruba a leitura do outro', async () => {
  const real = globalThis.fetch
  globalThis.fetch = async (url, o) => {
    const u = String(url), ok = (x) => new Response(JSON.stringify(x), { status: 200 })
    if (u.endsWith('/auth')) return ok({ apiKey: 'k' })
    if (u.includes('parado')) return new Promise((_, nao) => o.signal.addEventListener('abort', () => nao(o.signal.reason)))
    if (u.includes('/items/')) return ok({ id: 'bom' })
    return ok({ results: [], totalPages: 1 })
  }
  try {
    const r = await baixarTudo({ clientId: 'a', clientSecret: 'b', itemIds: ['parado', 'bom'] }, [], 300)
    assert.deepEqual(r.map((c) => [c.itemId, c.erro || null]), [['parado', 'A Pluggy demorou demais para responder.'], ['bom', null]])
  } finally { globalThis.fetch = real }
})
test('contas de todo mês: paga, a vencer, em falta; ignora o que varia, juros e parcela', () => {
  const todo = (dia, nome, v, meses, x = {}) => meses.map((m) => t(`${m}-${dia}`, nome, -v, x)), quatro = ['2026-08', '2026-09', '2026-10', '2026-11'], tres = quatro.slice(1)
  const tx = [...todo('05', 'ALUGUEL MODELO', 2000, [...quatro, '2026-12']), ...todo('10', 'ENERGIA MODELO', 200, tres), ...todo('26', 'ESCOLA MODELO', 900, quatro), ...todo('21', 'SEGURO MODELO', 80, quatro),
    ...quatro.flatMap((m, i) => [t(`${m}-0${i + 2}`, 'SUPERMERCADO MODELO', -(300 + i * 90))]), ...todo('03', 'JUROS LIMITE DA CONTA', 9, quatro), ...todo('15', 'VEIO DUAS VEZES', 50, quatro.slice(2)), ...quatro.map((m, i) => t(`${m}-${['02', '12', '22', '28'][i]}`, 'DENTISTA MODELO', -100))]
  const m = montar(cx(conta('a', tx)))
  assert.deepEqual(contasDoMes(m.lancamentos, m.contas, '2026-12-23').map((c) => [c.nome, c.situacao, c.data, c.valor]), [['ENERGIA MODELO', 'falta', '2026-12-10', 200], ['SEGURO MODELO', 'vence', '2026-12-21', 80], ['ESCOLA MODELO', 'vence', '2026-12-26', 900], ['ALUGUEL MODELO', 'paga', '2026-12-05', 2000]])
})
test('contas de todo mês: fatura do cartão entra pelo vencimento e só falta se o banco manda os pagamentos', () => {
  const c = cartaoCom([['f1', '2026-11-10', 100], ['f2', '2026-12-10', 150]], [t('2026-11-10', 'Pagamento recebido', -100, { operationType: 'PAGAMENTO_FATURA' })]), ver = (x, hoje) => { const m = montar(x); return contasDoMes(m.lancamentos, m.contas, hoje).map((y) => [y.faturaId, y.situacao]) }
  assert.deepEqual([ver(c, '2026-12-05'), ver(c, '2026-12-20')], [[['f2', 'vence']], [['f2', 'falta']]])
  c[0].contas.at(-1).transacoes.push(t('2026-12-10', 'Pagamento recebido', -150, { operationType: 'PAGAMENTO_FATURA' }))
  assert.deepEqual(ver(c, '2026-12-20'), [['f2', 'paga']])
  assert.deepEqual(ver(cartaoCom([['f2', '2026-12-10', 150]], []), '2026-12-20'), [])
})
test('rendimento médio: taxa única ao ano, com aportes em datas diferentes; pouco tempo não dá conta', () => {
  const inv = (movs, liquido, x = {}) => ({ aberto: true, moeda: 'BRL', liquido, rendeu: 1, aplicado: movs.filter((m) => m[2]).reduce((a, m) => a + m[1], 0), resgatado: 0, compra: movs[0][0], posicaoEm: '2026-12-31', movimentos: movs.map(([data, valor, aplicacao]) => ({ data, valor, aplicacao })), ...x })
  const pct = (r) => Math.round(r.taxa * 1000) / 10
  assert.equal(pct(rendimentoMedio([inv([['2025-12-31', 1000, true]], 1100)], '2026-12-31')), 10)
  const meio = Math.round((1000 * 1.1 + 1000 * 1.1 ** (184 / 365)) * 100) / 100
  assert.equal(pct(rendimentoMedio([inv([['2025-12-31', 1000, true], ['2026-06-30', 1000, true]], meio)], '2026-12-31')), 10)
  const saque = Math.round((1000 * 1.1 - 400 * 1.1 ** (184 / 365)) * 100) / 100
  assert.equal(pct(rendimentoMedio([inv([['2025-12-31', 1000, true], ['2026-06-30', 400, false]], saque, { resgatado: 400 })], '2026-12-31')), 10)
  assert.equal(rendimentoMedio([inv([['2026-12-20', 1000, true]], 1003)], '2026-12-31'), null)
  assert.equal(rendimentoMedio([], '2026-12-31'), null)
  assert.equal(rendimentoMedio([inv([['2025-12-31', 1000, true]], 1100), inv([['2025-12-31', 1000, true]], 1100, { rendeu: null })], '2026-12-31').coberto, 0.5)
})
test('parado na conta: menor saldo de 30 dias; saldo em dúvida ou histórico curto fica fora', () => {
  const dias = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [new Date(Date.UTC(2026, 11, 23 - i)).toISOString().slice(0, 10), f(i)]))
  const h = [{ contaId: 'a', diario: dias(40, (i) => ({ saldo: i === 12 ? 50000 : i === 35 ? 100 : 90000, origem: 'lido' })) }, { contaId: 'b', diario: dias(30, (i) => ({ saldo: 7000, origem: i === 3 ? 'divergente' : 'lido' })) }, { contaId: 'c', diario: dias(10, () => ({ saldo: 7000, origem: 'lido' })) }, { contaId: 'd', diario: dias(30, () => ({ saldo: 0, origem: 'lido' })) }]
  assert.deepEqual(paradoNaConta(h, '2026-12-23'), [{ contaId: 'a', valor: 500 }])
})
test('assinaturas: junta nomes diferentes do mesmo serviço, soma o IOF e descarta avulso e cancelado', () => {
  const card = (...ts) => { const c = cx(conta('c', ts.map(([d, n, v]) => t(d, n, v, { type: 'DEBIT' })))); c[0].contas[0].conta.type = 'CREDIT'; return montar(c).lancamentos }
  const ls = card(['2026-10-27', 'NETFLIX.COM', 30], ['2026-11-27', 'NETFLIX ENTRETENIMENTO', 35], ['2026-12-15', 'SUPABASE', 130], ['2026-12-15', 'SUPABASE', 4.55], ['2026-11-15', 'SUPABASE', 128],
    ['2026-11-09', 'AmazonPrimeBR', 19.9], ['2026-12-10', 'AMAZON SERVICOS DE VAR', 19.9], ['2026-12-11', 'AMAZON SERVICOS DE VAR', 75], ['2026-12-18', 'AMAZON BR', 160],
    ['2026-12-03', 'APPLE.COM/BILL', 66.9], ['2026-11-26', 'APPLE.COM/BILL', 79], ['2026-12-09', 'Wellhub Pessoa Modelo', 90], ['2026-10-02', 'SPOTIFY', 20], ['2026-12-06', 'BLACKMAGIC CLOUD', 150])
  assert.deepEqual(assinaturas(ls, '2026-12-29').map((a) => [a.nome, a.valor, a.data, a.ids.length]), [['Supabase', 134.55, '2026-12-15', 3], ['Wellhub', 90, '2026-12-09', 1], ['iCloud+', 66.9, '2026-12-03', 1], ['Netflix', 35, '2026-11-27', 2], ['Amazon Prime', 19.9, '2026-12-10', 2]])
  assert.deepEqual(assinaturas([], '2026-12-29'), [])
})
test('nome curto: concessionária e serviço pelo nome conhecido, o resto sem razão social', () => {
  assert.deepEqual(['ELETROPAULO METROPOLITANA ELETRICIDADE DE SAO PAULO S.A.', 'CLARO S.A.', 'NETFLIX ENTRETENIMENTO', 'PADARIA MODELO LTDA', 'CAIXA HABITAÇÃO'].map(apelido), ['Enel', 'Claro', 'Netflix', 'Padaria Modelo', 'Caixa Habitação'])
})
test('widget: gastos mostram os maiores e o resto fecha com o total', () => {
  const g = resumoWidget(conexoesDemo(new Date('2026-12-23T12:00:00Z')), {}, '2026-12-23', true).gastos
  assert.ok(g.itens.length <= 4)
  assert.equal(Math.round(g.itens.reduce((a, x) => a + x.valor, 0) * 100), Math.round(g.total * 100))
})
