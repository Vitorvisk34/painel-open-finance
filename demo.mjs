// Dados FICTÍCIOS no formato da API, para abrir o painel sem conectar banco.
import { montar, dataBr } from './calculo.mjs'
import { registrarLeituras } from './saldos.mjs'
import { comAlterar } from './cofre.mjs'
export function conexoesDemo(hoje = new Date()) {
  const DOC = '111.444.777-35', tx = { cc: [], dig: [], card: [] }
  let n = 0
  const dia = (m, d) => new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, d)).toISOString()
  const add = (k, m, d, description, amount, extra = {}) => tx[k].push({ id: `demo-${++n}`, date: dia(m, d), description, amount, currencyCode: 'BRL', type: amount < 0 ? 'DEBIT' : 'CREDIT', status: 'POSTED', ...extra })
  const card = (m, d, desc, v, extra = {}) => add('card', m, d, desc, v, { type: v > 0 ? 'DEBIT' : 'CREDIT', ...(m === 0 ? { status: 'PENDING' } : {}), ...extra })
  const eu = { name: 'Pessoa Exemplo', documentNumber: { type: 'CPF', value: DOC } }
  for (let m = 5; m >= 0; m--) {
    const k = 1 + ((m * 7) % 5) / 20, r = (v) => Math.round(v * k * 100) / 100
    add('cc', m, 5, 'SALARIO EMPRESA EXEMPLO', 9800, { operationType: 'FOLHA_PAGAMENTO' })
    add('cc', m, 6, 'Pix enviado', -2500, { operationType: 'PIX', paymentData: { payer: eu, receiver: eu } })
    add('dig', m, 6, 'Pix recebido', 2500, { operationType: 'PIX', paymentData: { payer: eu, receiver: eu } })
    add('cc', m, 7, 'Pix enviado para Imobiliaria Modelo aluguel', -2200, { operationType: 'PIX' })
    add('cc', m, 9, 'ENEL ENERGIA', -r(210), { operationType: 'CONVENIO_ARRECADACAO' })
    add('dig', m, 8, 'APLICACAO CDB', -1000)
    add('dig', m, 12, 'Pix enviado para Ana Modelo', -r(150), { operationType: 'PIX' })
    add('dig', m, 14, 'Pix recebido de Bruno Modelo', r(90), { operationType: 'PIX' })
    add('dig', m, 15, 'RENDIMENTO CONTA', r(18), { operationType: 'RENDIMENTO_APLIC_FINANCEIRA' })
    card(m, 3, 'SUPERMERCADO MODELO', r(640)); card(m, 11, 'IFOOD *RESTAURANTE', r(180)); card(m, 13, 'UBER *TRIP', r(95))
    card(m, 4, 'NETFLIX.COM', 44.9); card(m, 16, 'DROGARIA MODELO', r(120)); card(m, 18, 'AMAZON BR', r(260))
    card(m, 20, 'LOJA DE MOVEIS', 300, { creditCardMetadata: { installmentNumber: 6 - m, totalInstallments: 10, payeeMCC: 5712 } })
  }
  card(1, 19, 'ESTORNO AMAZON BR', -80, { operationType: 'ESTORNO' })
  card(-1, 20, 'LOJA DE MOVEIS', 300, { status: 'PENDING', creditCardMetadata: { installmentNumber: 7, totalInstallments: 10, payeeMCC: 5712 } })
  // A fatura que vence no dia 10 junta as compras do mês anterior e é paga no dia.
  const faturas = []
  for (let m = 4; m >= 0; m--) {
    const compras = tx.card.filter((t) => t.date.slice(0, 7) === dia(m + 1, 1).slice(0, 7)), id = `fatura-${m}`
    const total = Math.round(compras.reduce((a, t) => a + t.amount, 0) * 100) / 100
    for (const t of compras) t.creditCardMetadata = { ...t.creditCardMetadata, billId: id }
    faturas.push({ id, dueDate: dia(m, 10), totalAmount: total })
  }
  for (const [m, f] of faturas.map((f, i) => [4 - i, f])) {
    add('cc', m, 10, 'PAGAMENTO FATURA CARTAO', -f.totalAmount, { operationType: 'BOLETO' })
    card(m, 10, 'Pagamento recebido', -f.totalAmount, { operationType: 'PAGAMENTO_FATURA', status: 'POSTED' })
  }
  const mov = (type, m, d, netAmount) => ({ type, tradeDate: dia(m, d), netAmount })
  const banco = (id, nome, contas) => ({ itemId: id, item: { connector: { name: nome }, status: 'UPDATED' }, contas, lidoEm: hoje.toISOString() })
  return [
    banco('demo-a', 'Banco Exemplo', [
      { conta: { id: 'cc', type: 'BANK', name: 'Conta Corrente', number: '0001/12345-6', balance: 4210.35, taxNumber: DOC }, transacoes: tx.cc, faturas: [] },
      { conta: { id: 'card', type: 'CREDIT', name: 'Cartão Exemplo', number: '4321', balance: 1534.9, creditData: { creditLimit: 12000, availableCreditLimit: 10465.1, balanceDueDate: dia(-1, 10) } }, transacoes: tx.card, faturas },
    ]),
    banco('demo-b', 'Banco Digital Exemplo', [{ conta: { id: 'dig', type: 'BANK', name: 'Conta Digital', number: '98765-4', balance: 6120.1, taxNumber: DOC }, transacoes: tx.dig, faturas: [] }]),
  ].map((c, i) => (i ? { ...c, investimentos: [
    { id: 'i1', name: 'CDB - Banco Digital Exemplo', type: 'FIXED_INCOME', rate: 100, rateType: 'CDI', dueDate: dia(-20, 10), gracePeriodDate: dia(-20, 10), amount: 18400, balance: 18210.4, status: 'ACTIVE', issuer: 'BANCO DIGITAL EXEMPLO S.A.', code: 'CDB0001', date: hoje.toISOString(), movimentos: [mov('BUY', 5, 8, 17500)] },
    { id: 'i2', name: 'Fundo Multimercado Modelo', type: 'MUTUAL_FUND', amount: 7300, balance: 7180.25, status: 'ACTIVE', date: hoje.toISOString(), movimentos: [mov('BUY', 4, 8, 8000), mov('SELL', 2, 8, 1000)] },
    { id: 'i3', name: 'CDB - BANCO MODELO S/A', type: 'FIXED_INCOME', rate: 110, rateType: 'CDI', amount: 0, balance: 0, status: 'TOTAL_WITHDRAWAL', movimentos: [mov('BUY', 5, 9, 3000), mov('SELL', 1, 9, 3120.5)] },
  ] } : c))
}

/** Leituras fictícias de oito dias atrás até hoje, para a prova de saldo ter o que mostrar. */
export function saldosDemo(conexoes, hoje = new Date()) {
  const { lancamentos } = montar(conexoes)
  let leituras = []
  for (let n = 8; n >= 0; n -= 2) {
    const em = new Date(hoje.getTime() - n * 864e5).toISOString(), dia = dataBr(em)
    const ate = lancamentos.filter((l) => l.data <= dia)
    // saldo do dia = saldo de hoje menos o que ainda viria depois
    const naquele = conexoes.map((c) => ({ ...c, lidoEm: em, contas: c.contas.map((x) => ({ ...x, conta: { ...x.conta, balance: x.conta.balance - lancamentos.filter((l) => l.contaId === x.conta.id && l.data > dia && l.data <= dataBr(hoje.toISOString())).reduce((a, l) => a + (l.saida ? -l.valor : l.valor), 0) } })) }))
    leituras = registrarLeituras(leituras, naquele, ate)
  }
  return { leituras, extratos: {}, fechamentos: {} }
}

/** Guarda só na memória: demonstração e testes. */
export function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial))
  return comAlterar({ async ler(nome, padrao) { return structuredClone(m.has(nome) ? m.get(nome) : padrao) }, async gravar(nome, valor) { m.set(nome, structuredClone(valor)) } })
}
