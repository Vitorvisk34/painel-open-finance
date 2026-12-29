// Regras do painel. Funções puras, usadas pelo servidor, pela tela e pela verificação.
//
// O que evita contar dinheiro duas vezes:
//  · compra no cartão é gasto na data da compra; o pagamento da fatura não é;
//  · Pix/TED entre contas próprias não é gasto nem receita;
//  · aplicação e resgate não são gasto nem receita;
//  · parcela ou agendamento com data futura fica fora até a data chegar.

export const ESPECIAIS = { 'Entre minhas contas': 'entre_contas', 'Pagamento de fatura': 'fatura', Investimentos: 'investimento' }
export const CATEGORIAS = ['Mercado', 'Restaurantes e delivery', 'Transporte', 'Moradia', 'Contas da casa', 'Telefone e internet', 'Saúde', 'Educação',
  'Compras', 'Assinaturas', 'Publicidade', 'Viagem', 'Lazer', 'Seguros', 'Impostos e taxas', 'Tarifas e juros', 'Transferências a terceiros', 'Fatura de cartão não conectado',
  'Salário', 'Rendimentos', 'Transferências recebidas', 'Outras entradas', 'Outros', ...Object.keys(ESPECIAIS)]

// De que jeito o dinheiro saiu. "Fatura do cartão" é o pagamento único da fatura pela conta.
export const MEIOS = ['Fatura do cartão', 'Boleto', 'Pix', 'Débito automático', 'Cartão de débito', 'TED e transferência', 'Saque', 'Tarifa', 'Outros débitos', 'Cartão de crédito']

const cent = (v) => Math.round(v * 100)
const reais = (c) => c / 100
const limpa = (s) => String(s || '').replace(/\s+/g, ' ').trim()
export const semAcento = (s) => limpa(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const docValido = (d) => { const s = String(d || ''); if (/[*xX]/.test(s)) return null; const n = s.replace(/\D/g, ''); return n.length === 11 || n.length === 14 ? n : null }
const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5

/** Data no Brasil. Meia-noite UTC é data sem hora: não pode voltar um dia. */
export function dataBr(iso) {
  if (!iso) return null
  const s = String(iso)
  if (!s.includes('T') || /T00:00:00(\.0+)?(Z|\+00:00)?$/.test(s)) return s.slice(0, 10)
  return new Date(Date.parse(s) - 3 * 36e5).toISOString().slice(0, 10)
}

const REGRAS = [
  ['Publicidade', /\b(facebk|facebook|meta ads|google ads|linkedin ads|tiktok ads)\b/],
  ['Restaurantes e delivery', /\b(ifood|ifd|rappi|restaurante?|lanch|padaria|panificadora|pizza|burger|mcdonald|starbucks|cafe|cafeteria|churrascaria|sushi|bar|ze delivery|pastel\w*|panific\w*|empad\w*|sorvet\w*|gril\w*|rotisseria|keeta)\b/],
  ['Transporte', /\b(uber|99app|99 ?tecnologia|99pop|posto|shell|ipiranga|estacionamento|estapar|sem parar|veloe|conectcar|metro|cptm|pedagio|combustive\w*|autozone)\b/],
  ['Mercado', /\b(mercado(?! ?(livre|pago))|supermerc\w*|swift|carrefour|pao de acucar|assai|atacad\w*|hortifruti|sacolao|acougue|sam ?s)\b/],
  ['Assinaturas', /\b(netflix|spotify|disney|hbo|prime video|amazon prime|youtube|icloud|apple\.?com|google one|google workspace\w*|openai|chatgpt|claude|anthropic|globoplay|deezer|microsoft|adobe|supabase|vercel|blackmagic)\b/],
  ['Telefone e internet', /\b(vivo|claro|tim|telefonica|internet|oi fibra)\b/],
  ['Contas da casa', /\b(enel|eletropaulo|energisa|equatorial|celesc|cemig|copel|cpfl|energia|sabesp|copasa|sanepar|comgas|naturgy|saneamento)\b/],
  ['Moradia', /\b(aluguel|habitacao|condominio|parafuzo|imobiliaria|iptu|quinto ?andar)\b/],
  ['Saúde', /\b(farmacia|drogaria|droga\w*|raia|pague menos|hospital|clinica|laboratorio|odonto\w*|dentista|unimed|medic\w*|academia|smart ?fit|bluefit|gympass|wellhub)\b/],
  ['Educação', /\b(escola|colegio|faculdade|universidade|curso|udemy|alura|livraria)\b/],
  ['Viagem', /\b(latam|gol linhas|azul linhas|airbnb|booking|decolar|hotel\w*|pousada|cvc)\b/],
  ['Lazer', /\b(cinema|cinemark|ingresso|sympla|eventim|teatro|steam|playstation|xbox)\b/],
  ['Seguros', /\b(seguro|seguros|seguradora|porto seguro)\b/],
  ['Impostos e taxas', /\b(darf|receita federal|ipva|detran|licenciamento|gps|inss)\b/],
  ['Tarifas e juros', /\b(tarifa|juros|iof|anuidade|encargos?|cesta)\b/],
  ['Compras', /\b(mercado ?livre|mercadolivre|amazon|magalu|magazine|shopee|shein|aliexpress|americanas|casas bahia|renner|riachuelo|zara|leroy|decathlon|centauro|lojas)\b/],
]
// Código do ramo do estabelecimento (MCC), quando o banco informa.
function categoriaMcc(m) {
  const c = Number(m)
  if (!c) return null
  if ([5411, 5422, 5451, 5499].includes(c)) return 'Mercado'
  if ([5462, 5811, 5812, 5813, 5814].includes(c)) return 'Restaurantes e delivery'
  if ([4111, 4121, 4131, 4784, 5541, 5542, 7523].includes(c)) return 'Transporte'
  if ([4814, 4899].includes(c)) return 'Telefone e internet'
  if (c === 4900) return 'Contas da casa'
  if (c === 5912 || (c >= 8011 && c <= 8099)) return 'Saúde'
  if (c >= 8211 && c <= 8299) return 'Educação'
  if ((c >= 3000 && c <= 3999) || [4511, 4722, 7011].includes(c)) return 'Viagem'
  if ([5815, 5816, 5817, 5818].includes(c)) return 'Assinaturas'
  if (c >= 7832 && c <= 7999) return 'Lazer'
  if ((c >= 5200 && c <= 5399) || (c >= 5600 && c <= 5799) || (c >= 5940 && c <= 5999)) return 'Compras'
  return null
}
function meioDe(l) {
  if (l.cartao) return 'Cartão de crédito'
  if (l.natureza === 'fatura' || l.categoria === 'Fatura de cartão não conectado') return 'Fatura do cartão'
  if (l.op === 'BOLETO' || l.boleto) return 'Boleto'
  if (l.op === 'PIX' || /\bpix\b/.test(l.texto)) return 'Pix'
  if (l.op === 'CONVENIO_ARRECADACAO' || /\b(debito automatico|deb aut)\b/.test(l.texto)) return 'Débito automático'
  if (l.op === 'CARTAO' || /\bcompra (no |com )?(cartao de )?debito\b/.test(l.texto)) return 'Cartão de débito'
  if (['TED', 'DOC', 'TRANSFERENCIA_MESMA_INSTITUICAO'].includes(l.op) || l.transferencia) return 'TED e transferência'
  if (l.op === 'SAQUE' || /\bsaque\b/.test(l.texto)) return 'Saque'
  if (/^(TARIFA_SERVICOS_AVULSOS|PACOTE_TARIFA_SERVICOS|ENCARGOS_JUROS_CHEQUE_ESPECIAL)$/.test(l.op) || /\btarifa\b/.test(l.texto)) return 'Tarifa'
  if (/\bboleto\b/.test(l.texto)) return 'Boleto'
  return 'Outros débitos'
}
const TRANSF = /\b(pix|ted|doc|transferencia|transf)\b/
const DEB_AUT = /^d[ée]bito autom[áa]tico\s+(?:d[aeo]\s+)?/i
const CODIGO_FIM = /\s+[\d./-]{4,}$/   // código do convênio ou do contrato: muda e separaria o mesmo fornecedor
const PREFIXO = /^(pix|ted|doc|transf(?:er[êe]ncia)?|pagamento|pagto|compra)\b[\s:–-]*(pix\b)?[\s:–-]*(enviad[oa]|recebid[oa]|efetuad[oa]|realizad[oa]|no d[ée]bito|cart[ãa]o)?[\s:–-]*((?:para|de|a|p\/)\s+)?/i

// No cartão o banco cola nome, cidade e país: "LOJA MODELO SHOPPINGOSASCOBR". A cidade sai da lista abaixo
// e das que o próprio extrato traz em colunas alinhadas (23 letras de nome, 14 de cidade, "BR").
const CIDADES = ['SAO PAULO', 'ITAIM BIBI', 'OSASCO', 'BARUERI', 'COTIA', 'CARAPICUIBA', 'GUARULHOS', 'CAMPINAS', 'SANTO ANDRE', 'SANTOS', 'SAO BERNARDO DO CAMPO', 'RIBEIRAO PRETO', 'SOROCABA', 'NITEROI', 'UBERLANDIA', 'JOINVILLE', 'LONDRINA', 'MARINGA', 'CAXIAS DO SUL', 'NATAL', 'JOAO PESSOA', 'MACEIO', 'ARACAJU', 'TERESINA', 'SAO LUIS', 'BELEM', 'CUIABA', 'CAMPO GRANDE', 'IBIUNA', 'RIO DE JANEIRO', 'BELO HORIZONTE', 'BRASILIA', 'CURITIBA', 'PORTO ALEGRE', 'FLORIANOPOLIS', 'SALVADOR', 'RECIFE', 'FORTALEZA', 'GOIANIA', 'MANAUS', 'VITORIA']
const cidadesDe = (textos) => [...new Set([...CIDADES, ...textos.filter((s) => s.length === 39 && s.endsWith('BR')).map((s) => semAcento(s.slice(23, 37)).toUpperCase()).filter((c) => c.length > 3)])].sort((a, b) => b.length - a.length)
export function nomeLoja(bruto, cidades = CIDADES) {
  let s = String(bruto || '').trimEnd()
  if (/BRA?$/.test(s)) {
    const corpo = s.replace(/BRA?$/, '').trimEnd(), alto = semAcento(corpo).toUpperCase(), cidade = cidades.find((c) => alto.endsWith(c))
    if (cidade) s = corpo.slice(0, -cidade.length)
  }
  s = limpa(s.replace(/^(.{12})-CT\b.*$/, '$1'))   // compra por aproximação: o "-CT" entra por cima do nome
    .replace(/\s*\*\s*(?=[A-Z0-9]*\d[A-Z0-9]*\d)[A-Z0-9]{10}$/, '')   // código sorteado a cada cobrança ("FACEBK *1ABCD2EFG3"): separaria a mesma loja
  return s.length >= 3 ? s : limpa(bruto)
}

// No Meu Pluggy toda conexão se chama "MeuPluggy": o banco sai do código dele na conta.
const BANCOS = { '001': 'Banco do Brasil', '033': 'Santander', '077': 'Inter', '102': 'XP', 104: 'Caixa', 208: 'BTG Pactual', 212: 'Banco Original', 237: 'Bradesco', 260: 'Nubank', 290: 'PagBank', 323: 'Mercado Pago', 336: 'C6 Bank', 341: 'Itaú', 348: 'XP', 380: 'PicPay', 422: 'Safra', 748: 'Sicredi', 756: 'Sicoob' }
export function nomeBanco(cx) {
  const nome = cx.item?.connector?.name
  if (nome && !/^meu ?pluggy$/i.test(nome)) return nome
  for (const { conta } of cx.contas || []) { const b = BANCOS[String(conta.bankData?.transferNumber || '').split('/')[0].padStart(3, '0')]; if (b) return b }
  return nome || 'Banco'
}

const TIPO_INV = { FIXED_INCOME: 'Renda fixa', SECURITY: 'Previdência', MUTUAL_FUND: 'Fundo', EQUITY: 'Ações e FIIs', ETF: 'ETF', COE: 'COE' }
function taxaInv(i) {
  const n = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  const fixa = i.fixedAnnualRate ? `${n(i.fixedAnnualRate)}% ao ano` : null
  return [i.rateType && i.rate ? `${n(i.rate)}% do ${i.rateType}` : i.rateType, fixa].filter(Boolean).join(' + ') || null
}
/** Imposto do CDB pela tabela regressiva. Com menos de 30 dias entra também o IOF: aí não dá para afirmar. */
const aliquotaCdb = (d) => (d < 30 ? null : d <= 180 ? 0.225 : d <= 360 ? 0.2 : d <= 720 ? 0.175 : 0.15)
/**
 * Completa os já resgatados com o que o extrato da conta do mesmo banco mostra:
 *  · resgate sem valor informado: o crédito de resgate que sobrou na conta, se só houver um possível;
 *  · imposto cobrado à parte (o banco informa o resgate bruto): o débito do dia, no valor exato da tabela;
 *  · motivo: venceu, ou virou outra aplicação do mesmo valor no mesmo dia.
 */
function completarResgatados(cx, invs) {
  const tx = cx.contas.filter((c) => c.conta.type !== 'CREDIT').flatMap((c) => c.transacoes).map((t) => ({ data: dataBr(t.date), c: cent(Number(t.amount) || 0), texto: semAcento(`${t.description || ''} ${t.descriptionRaw || ''}`) }))
  const perto = (a, b) => Math.abs(a - b) <= 2, vendas = invs.flatMap((i) => i.movimentos.filter((m) => !m.aplicacao))
  const semValor = invs.filter((i) => !i.aberto && i.aplicado && i.movimentos.length && !i.resgatado)
  if (semValor.length === 1) {
    const [i] = semValor, livres = tx.filter((t) => t.c > 0 && /\bresgate\b/.test(t.texto) && t.data >= i.compra && t.c >= cent(i.aplicado) * 0.9 && t.c <= cent(i.aplicado) * 2 && !vendas.some((v) => perto(cent(v.valor), t.c) && dias(v.data, t.data) <= 4))
    if (livres.length === 1) {
      const valor = reais(livres[0].c)
      i.movimentos.unshift({ data: livres[0].data, aplicacao: false, valor, nota: 'valor visto no extrato da conta' })
      i.resgatado = valor; i.recebido = valor; i.fim = livres[0].data; i.rendeu = reais(cent(valor) - cent(i.aplicado))
    }
  }
  const candidatos = invs.filter((i) => !i.aberto && i.cdb && i.imposto == null && i.rendeu > 0 && i.movimentos.length === 2 && i.recebido == null)
  const descontar = (i, c, fonte) => { i.imposto = reais(c); i.impostoFonte = fonte; i.recebido = reais(cent(i.resgatado) - c); i.rendeu = reais(cent(i.rendeu) - c) }
  const esperado = (i) => { const a = aliquotaCdb(dias(i.compra, i.fim)); return a && Math.round(cent(i.rendeu) * a) }
  const faltam = candidatos.filter((i) => {
    const e = esperado(i), d = e && tx.find((t) => t.c < 0 && perto(-t.c, e) && dias(t.data, i.fim) <= 1 && /investimento|imposto|irrf|\bir\b/.test(t.texto))
    if (d) descontar(i, -d.c, 'extrato')
    return e && !d
  })
  // O resgate nem apareceu na conta: só estimo se este banco já mostrou que informa o valor antes do imposto.
  const informaBruto = invs.some((i) => i.impostoFonte === 'extrato')
  for (const i of faltam) if (informaBruto && !tx.some((t) => t.c > 0 && perto(t.c, cent(i.resgatado)) && dias(t.data, i.fim) <= 4)) descontar(i, esperado(i), 'estimado')
  for (const i of invs) if (i.fim) i.motivo = i.fim === i.vencimento ? 'venceu' : invs.some((o) => o !== i && o.movimentos.some((m) => m.aplicacao && m.data === i.fim && perto(cent(m.valor), cent(i.resgatado)))) ? 'trocou' : null
  return invs
}
/**
 * Todos os investimentos informados. aberto = ainda tem saldo; os outros já foram resgatados.
 * Rendimento líquido = o que vale hoje, mais o que já foi resgatado, menos o que foi aplicado.
 * Sem o registro da aplicação (compra anterior ao que o banco informa), o rendimento fica null.
 */
export function investimentos(conexoes) {
  return conexoes.filter((cx) => !cx.inativa).flatMap((cx) => completarResgatados(cx, (cx.investimentos || []).map((i) => {
    const movs = (i.movimentos || []).filter((m) => m.type === 'BUY' || m.type === 'SELL').map((m) => ({
      data: dataBr(m.tradeDate || m.date), aplicacao: m.type === 'BUY', valor: reais(cent(m.netAmount ?? m.amount ?? 0)), nota: limpa(m.description) || null,
    })).sort((a, b) => (a.data < b.data ? 1 : -1))
    const total = (aplicacao) => reais(movs.reduce((a, m) => a + (m.aplicacao === aplicacao ? cent(m.valor) : 0), 0))
    const aberto = i.status !== 'TOTAL_WITHDRAWAL' && !!Number(i.balance), liquido = reais(cent(i.balance || 0)), bruto = i.amount == null ? null : reais(cent(i.amount))
    const compra = dataBr(i.purchaseDate || i.issueDate), original = Number(i.amountOriginal) || null, primeira = movs.findLast((m) => m.aplicacao)?.data
    // Banco que só manda os movimentos recentes: a conta por eles inventaria rendimento. Vale o valor original, ou nada.
    const completo = !!primeira && !(compra && primeira > compra && dias(primeira, compra) > 5) && !(original && cent(original) > cent(total(true)) + 1)
    const resgatado = total(false), aplicado = completo ? total(true) : original
    const rendeu = !aplicado ? null : completo ? (aberto || resgatado ? reais(cent(liquido) + cent(resgatado) - cent(aplicado)) : null) : aberto ? reais(cent(liquido) - cent(aplicado)) : null
    const vendas = (i.movimentos || []).filter((m) => m.type === 'SELL' && m.amount != null && m.netAmount != null), retido = vendas.reduce((a, m) => a + cent(m.amount) - cent(m.netAmount), 0)
    return {
      cdb: /\b[cr]db\b/i.test(`${i.subtype || ''} ${i.name || ''}`), motivo: null, impostoFonte: !aberto && retido > 0 ? 'banco' : null, recebido: null,
      id: i.id, banco: nomeBanco(cx), nome: limpa(i.name) || 'Investimento', tipo: TIPO_INV[i.type] || 'Outros', taxa: taxaInv(i), moeda: i.currencyCode || 'BRL', aberto,
      liquido, bruto, imposto: aberto ? (bruto != null ? reais(cent(bruto) - cent(liquido)) : null) : retido > 0 ? reais(retido) : null, aplicado, resgatado, rendeu, movimentos: movs,
      compra: completo ? primeira : compra || primeira || null, fim: aberto ? null : movs.find((m) => !m.aplicacao)?.data || null,
      vencimento: dataBr(i.dueDate), sacarDesde: dataBr(i.gracePeriodDate), emissor: limpa(i.issuer) || null, codigo: limpa(i.code) || null, posicaoEm: dataBr(i.date),
    }
  }))).sort((a, b) => b.aberto - a.aberto || b.liquido - a.liquido || ((a.fim || '') < (b.fim || '') ? 1 : -1))
}
/** Posição de hoje: só o que ainda tem saldo. Valor líquido, já sem os impostos informados. */
export const carteira = (conexoes) => investimentos(conexoes).filter((i) => i.aberto)

/**
 * Resgates que o investimento registra e a conta do mesmo banco não: sinal de extrato incompleto.
 * Fica fora o que foi reaplicado no mesmo valor e o que é pago por fora (FGC).
 */
export function resgatesPerdidos(conexoes, lancs) {
  const out = []
  for (const cx of conexoes) {
    const contas = cx.contas.filter((c) => c.conta.type !== 'CREDIT' && c.transacoes.length), invs = investimentos([cx])
    if (contas.length !== 1) continue   // com mais de uma conta não dá para dizer em qual deveria entrar
    const id = contas[0].conta.id, ls = lancs.filter((l) => l.contaId === id), inicio = ls.reduce((m, l) => (l.data < m ? l.data : m), '9999')
    const perto = (a, b, n) => dias(a.data, b.data) <= n && Math.abs(cent(a.valor) - cent(b.valor)) <= 2
    const compras = invs.flatMap((i) => i.movimentos.filter((m) => m.aplicacao))
    for (const m of invs.flatMap((i) => i.movimentos.filter((x) => !x.aplicacao).map((x) => ({ ...x, id: i.id })))) {
      if (m.data < inicio || /fgc|liquidacao/.test(semAcento(m.nota)) || compras.some((c) => perto(c, m, 1)) || ls.some((l) => !l.saida && perto(l, m, 4))) continue
      out.push({ contaId: id, id: m.id, data: m.data, valor: m.valor })
    }
  }
  return out
}
/** Os mesmos resgates em texto: { contaId: { mes: [texto] } }. */
export function resgatesSemEntrada(conexoes, lancs) {
  const out = {}
  for (const m of resgatesPerdidos(conexoes, lancs)) ((out[m.contaId] ??= {})[m.data.slice(0, 7)] ??= []).push(`resgate de ${m.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} em ${m.data.slice(8)}/${m.data.slice(5, 7)}`)
  return out
}

function normalizar(conexoes) {
  const contas = [], lancs = [], vistas = new Set()
  let semConversao = 0
  const cidades = cidadesDe(conexoes.flatMap((cx) => cx.contas.filter((c) => c.conta.type === 'CREDIT').flatMap((c) => c.transacoes.map((t) => t.description || ''))))
  for (const cx of conexoes) for (const { conta: a, transacoes, faturas } of cx.contas) {
    const cartao = a.type === 'CREDIT', dono = docValido(a.taxNumber)
    // número mascarado vem com o mesmo valor em bancos diferentes: a instituição entra na chave
    const banco = nomeBanco(cx)
    contas.push({
      id: a.id, banco, nome: a.marketingName || a.name || (cartao ? 'Cartão' : 'Conta'), final: String(a.number || '').replace(/\D/g, '').slice(-4), cartao, moeda: a.currencyCode || 'BRL', inativa: !!(a.inativa || cx.inativa),
      saldo: Number(a.balance) || 0, limite: a.creditData?.creditLimit ?? null, disponivel: a.creditData?.availableCreditLimit ?? null,
      vencimento: dataBr(a.creditData?.balanceDueDate),
      faturas: (faturas || []).map((f) => ({ id: f.id, vencimento: dataBr(f.dueDate), total: f.totalAmount })).sort((x, y) => (x.vencimento < y.vencimento ? 1 : -1)),
    })
    for (const t of transacoes) {
      if (vistas.has(t.id)) continue
      vistas.add(t.id)
      const emReal = t.currencyCode && t.currencyCode !== 'BRL' && t.amountInAccountCurrency != null ? t.amountInAccountCurrency : t.amount
      const v = Number(emReal)
      if (!v) continue
      if (t.currencyCode && t.currencyCode !== 'BRL' && t.amountInAccountCurrency == null) { semConversao++; continue }
      const saida = cartao ? v > 0 : t.type ? t.type === 'DEBIT' : v < 0
      const p = t.paymentData || {}, outro = saida ? p.receiver : p.payer, m = t.creditCardMetadata || {}
      const descricao = limpa(t.description || t.descriptionRaw)
      const nomear = (d) => limpa(t.merchant?.name || outro?.name) || limpa(d.replace(DEB_AUT, '').replace(PREFIXO, '').replace(CODIGO_FIM, '')) || d || 'Sem descrição'
      const nomeAntigo = nomear(descricao), nome = cartao ? nomear(nomeLoja(t.description || t.descriptionRaw, cidades)) : nomeAntigo
      const texto = semAcento(`${descricao} ${t.descriptionRaw || ''} ${nome}`)
      const op = t.operationType || p.paymentMethod || ''
      lancs.push({
        id: t.id, contaId: a.id, cartao, data: dataBr(t.date), c: Math.abs(cent(v)), saida, descricao, contraparte: nome, nomeAntigo, texto, op, mcc: m.payeeMCC, boleto: !!p.boletoMetadata,
        aberta: cartao && t.status === 'PENDING' && !m.billId, faturaId: m.billId || null, pendente: !cartao && t.status === 'PENDING',
        parcela: m.totalInstallments > 1 ? `${m.installmentNumber || '?'}/${m.totalInstallments}` : null, compraEm: dataBr(m.purchaseDate),
        transferencia: !cartao && (['PIX', 'TED', 'DOC', 'TRANSFERENCIA_MESMA_INSTITUICAO'].includes(op) || (!op && TRANSF.test(texto))),
        titular: a.owner ? semAcento(a.owner) : null, bancoOutro: BANCOS[String(outro?.routingNumber || '').padStart(3, '0')] || null, doc: docValido(outro?.documentNumber?.value), docPag: docValido(p.payer?.documentNumber?.value), docRec: docValido(p.receiver?.documentNumber?.value), dono,
      })
    }
  }
  return { contas, lancs, semConversao }
}

/** Casa um a um os lançamentos de A com os de B: mesmo valor, data mais próxima primeiro. */
function casar(A, B, maxDias, aceita = () => true) {
  const porValor = new Map()
  for (const b of B) (porValor.get(b.c) || porValor.set(b.c, []).get(b.c)).push(b)
  const pares = []
  for (const a of A) for (const b of porValor.get(a.c) || []) { const d = dias(a.data, b.data); if (d <= maxDias && aceita(a, b)) pares.push([d, a, b]) }
  pares.sort((x, y) => x[0] - y[0])
  const usados = new Set(), out = []
  for (const [, a, b] of pares) if (!usados.has(a) && !usados.has(b)) { usados.add(a); usados.add(b); out.push([a, b]) }
  return out
}

const nomeGenerico = (nome) => !semAcento(nome).replace(/\b(pix|qr|code|pagamento|pagto|de|do|da|para|enviad[oa]|recebid[oa]|transferencia|transf|ted|doc|boleto|valor|compra|debito|credito|conta|no|sem|descricao|saida|entrada)\b/g, '').replace(/[^a-z0-9]/g, '')
/**
 * Chave da regra que a pessoa grava ao trocar a categoria: vale para a mesma contraparte e o mesmo sentido.
 * Sem nome de verdade ("Pix QR Code"), vale só para aquele lançamento.
 */
export const chaveRegra = (l) => (nomeGenerico(l.contraparte) ? `id|${l.id}` : `${l.saida ? 's' : 'e'}|${semAcento(l.contraparte)}`)

export function montar(conexoes, regras = {}) {
  const { contas, lancs, semConversao } = normalizar(conexoes)
  const donos = new Set(lancs.map((l) => l.dono).filter(Boolean))
  const nat = (l, natureza, categoria) => { l.natureza = natureza; l.categoria = categoria }

  for (const l of lancs) {
    if (l.cartao) {
      if (l.op === 'PAGAMENTO_FATURA' || (!l.saida && (l.op === 'PAGAMENTO' || /\b(pagamento|pagto|pgto)\b/.test(l.texto)))) nat(l, 'fatura', 'Pagamento de fatura')
    } else if (l.op === 'RENDIMENTO_APLIC_FINANCEIRA' || (!l.saida && /\b(rendimentos?|juros sobre capital|dividendos?)\b/.test(l.texto))) nat(l, 'receita', 'Rendimentos')
    else if (l.op === 'RESGATE_APLIC_FINANCEIRA' || /\b(aplicacao|resgate|cdb|rdb|lci|lca|tesouro direto|renda fixa|poupanca|(recebido de|transferido para) investimentos)\b/.test(l.texto)) nat(l, 'investimento', 'Investimentos')
    else if ((l.docPag && l.docPag === l.docRec) || (l.doc && donos.has(l.doc))) nat(l, 'entre_contas', 'Entre minhas contas')
  }
  // Transferência própria sem documento: mesmo valor saindo de uma conta e entrando em outra em até 1 dia.
  // Se o banco disse que a contraparte é outra pessoa, não casa.
  const titulares = [...new Set(lancs.map((l) => l.titular).filter(Boolean))]
  const souEu = (nome) => titulares.some((t) => { const n = semAcento(nome); return t.startsWith(n) || n.startsWith(t) || (n.split(' ')[0] === t.split(' ')[0] && n.split(' ').at(-1) === t.split(' ').at(-1)) })
  const outraPessoa = (l) => (l.doc ? !donos.has(l.doc) : titulares.length > 0 && !nomeGenerico(l.contraparte) && !souEu(l.contraparte))
  const livre = (l) => !l.cartao && !l.natureza && l.transferencia && !outraPessoa(l)
  for (const par of casar(lancs.filter((l) => livre(l) && l.saida), lancs.filter((l) => livre(l) && !l.saida), 1, (a, b) => a.contaId !== b.contaId)) for (const l of par) nat(l, 'entre_contas', 'Entre minhas contas')
  // Um banco disse que é transferência própria e o outro não identificou (ex.: Pix por QR Code):
  // primeiro os dois lados já identificados se casam entre si; o que sobrou procura o par sem identificação.
  const propria = (l) => l.natureza === 'entre_contas', outraConta = (a, b) => a.contaId !== b.contaId
  const lado = (f, s) => lancs.filter((l) => f(l) && l.saida === s), prontos = new Set(casar(lado(propria, true), lado(propria, false), 1, outraConta).flat())
  const solta = (l) => propria(l) && !prontos.has(l)
  for (const par of [...casar(lado(solta, true), lado(livre, false), 1, outraConta), ...casar(lado(livre, true), lado(solta, false), 1, outraConta)]) for (const l of par) nat(l, 'entre_contas', 'Entre minhas contas')
  // Pagamento da fatura visto pela conta: casa com o crédito recebido no cartão.
  const citaFatura = (l) => /\b(fatura|cartao)\b/.test(l.texto) && !/\bseguro\b/.test(l.texto)
  const saidas = lancs.filter((l) => !l.cartao && l.saida && !l.natureza), creditos = lancs.filter((l) => l.cartao && l.natureza === 'fatura')
  const feitos = new Set()
  for (const lado of [saidas.filter(citaFatura), saidas.filter((l) => !citaFatura(l))])
    for (const [a, b] of casar(lado, creditos.filter((c) => !feitos.has(c)), 5)) { feitos.add(b); nat(a, 'fatura', 'Pagamento de fatura') }
  // O débito aparece na conta antes de o cartão registrar o pagamento: vale o total de uma fatura de cartão conectado.
  const totais = contas.flatMap((c) => c.faturas.filter((f) => f.total > 0).map((f) => ({ c: cent(f.total), data: f.vencimento, id: f.id })))
  for (const [a, f] of casar(saidas.filter((l) => (!l.natureza || l.natureza === 'fatura') && citaFatura(l)), totais, 7)) { nat(a, 'fatura', 'Pagamento de fatura'); a.pagaFatura = f.id }
  // Pix ou TED para mim mesmo que não apareceu em nenhuma conta conectada.
  const minhas = lancs.filter((l) => l.natureza === 'entre_contas' && l.transferencia), comPar = new Set(casar(minhas.filter((l) => l.saida), minhas.filter((l) => !l.saida), 1, outraConta).flat())
  for (const l of minhas) l.semPar = l.saida && !comPar.has(l)

  for (const l of lancs) {
    if (!l.natureza) {
      const achada = REGRAS.find(([, rx]) => rx.test(l.texto))?.[0] || categoriaMcc(l.mcc)
      if (l.saida) {
        const fatura = !l.cartao && /\bfatura\b|cartao de credito/.test(l.texto)
        nat(l, 'gasto', fatura ? 'Fatura de cartão não conectado' : achada || (l.transferencia ? 'Transferências a terceiros' : 'Outros'))
      } else if (l.cartao || /\b(estorno|devolucao|devolvid[oa]|reembolso|cashback)\b/.test(l.texto)) nat(l, 'estorno', achada || 'Outros')
      else nat(l, 'receita', l.op === 'FOLHA_PAGAMENTO' || /\b(salario|folha|provento)\b/.test(l.texto) ? 'Salário' : l.transferencia ? 'Transferências recebidas' : 'Outras entradas')
    }
    const manual = regras[chaveRegra(l)] || regras[chaveRegra({ ...l, contraparte: l.nomeAntigo })]
    if (manual && CATEGORIAS.includes(manual)) nat(l, ESPECIAIS[manual] || (l.saida ? 'gasto' : l.cartao || l.natureza === 'estorno' ? 'estorno' : 'receita'), manual)
  }
  const saida = lancs.map((l) => ({
    id: l.id, contaId: l.contaId, cartao: l.cartao, data: l.data, valor: reais(l.c), saida: l.saida, descricao: l.descricao, contraparte: l.contraparte,
    parcela: l.parcela, compraEm: l.compraEm, transferencia: l.transferencia, natureza: l.natureza, categoria: l.categoria, meio: meioDe(l), semPar: !!l.semPar && l.natureza === 'entre_contas', bancoOutro: l.bancoOutro, aberta: l.aberta, faturaId: l.faturaId, pagaFatura: l.pagaFatura || null, pendente: l.pendente, regra: chaveRegra(l),
  })).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0))
  return { contas, lancamentos: saida, semConversao }
}

/**
 * Quanto o lançamento pesa no gasto: 1 soma, -1 abate (estorno), 0 fica fora.
 *  · visão 'compra': cada compra do cartão na data dela; a fatura paga fica fora;
 *  · visão 'conta': só o que saiu da conta; o cartão entra como a fatura paga, num valor só.
 */
export function pesoGasto(l, visao = 'compra') {
  if (visao === 'conta') {
    if (l.cartao) return 0
    if (l.natureza === 'fatura') return l.saida ? 1 : -1
  }
  return l.natureza === 'gasto' ? 1 : l.natureza === 'estorno' ? -1 : 0
}

/** Compras já lançadas que ainda não entraram em fatura fechada, por cartão. */
export function faturasAbertas(lancs, contas, hoje) {
  // Sem histórico de faturas do banco não dá para saber o que já foi pago: fica sem estimativa.
  return contas.filter((c) => c.cartao && !c.inativa && c.faturas.length).map((c) => { const { itens, soma } = itensDaFatura(lancs, c.id, null, hoje); return { contaId: c.id, n: itens.length, valor: soma } }).filter((f) => f.n)
}

/** Lançamentos que formam uma fatura; sem faturaId, os que estão em aberto. O pagamento da fatura anterior fica fora. */
export function itensDaFatura(lancs, contaId, faturaId, hoje) {
  const itens = lancs.filter((l) => l.contaId === contaId && l.natureza !== 'fatura' && (faturaId ? l.faturaId === faturaId : l.aberta && l.data <= hoje))
  return { itens, soma: reais(itens.reduce((a, l) => a + (l.saida ? 1 : -1) * cent(l.valor), 0)) }
}

/** Quanto já foi pago de cada fatura de um cartão: { id: centavos }. Aceita pagamento em partes e o débito visto só na conta. */
function pagamentos(lancs, c, hoje) {
  const pago = new Map(), fats = c.faturas.filter((f) => f.total > 0).map((f) => ({ ...f, c: cent(f.total), data: f.vencimento }))
  const creditos = lancs.filter((l) => l.contaId === c.id && l.natureza === 'fatura' && !l.saida && l.data <= hoje).map((l) => ({ c: cent(l.valor), data: l.data }))
  const exatos = casar(creditos, fats, 20)
  for (const [, f] of exatos) pago.set(f.id, f.c)
  // O que não bate com um total é pagamento em partes ou a mais: vai para a fatura de vencimento mais próximo ainda sem par.
  const usados = new Set(exatos.map(([p]) => p))
  for (const p of creditos.filter((x) => !usados.has(x))) {
    const f = fats.filter((x) => !exatos.some(([, y]) => y === x) && dias(x.data, p.data) <= 20).sort((x, y) => dias(x.data, p.data) - dias(y.data, p.data))[0]
    if (f) pago.set(f.id, (pago.get(f.id) || 0) + p.c)
  }
  for (const l of lancs) if (l.pagaFatura && !l.pendente && l.data <= hoje && fats.some((f) => f.id === l.pagaFatura)) pago.set(l.pagaFatura, Math.max(pago.get(l.pagaFatura) || 0, cent(l.valor)))
  return pago
}

/**
 * O que vem para pagar nos cartões. Fatura fechada e ainda não paga vem primeiro, inclusive a vencida
 * há até 30 dias, se o banco costuma mandar os pagamentos deste cartão;
 * o que está em aberto é da fatura seguinte. Sem fatura fechada, a próxima é a que está se formando.
 * valor é o do primeiro vencimento; as outras fechadas ficam em depois.
 */
export function proximaFatura(lancs, contas, hoje) {
  const fechadas = contas.filter((c) => c.cartao && !c.inativa).flatMap((c) => {
    const pago = pagamentos(lancs, c, hoje)
    return c.faturas.filter((f) => f.total > 0 && (f.vencimento >= hoje || (pago.size && dias(f.vencimento, hoje) <= 30))).map((f) => ({ contaId: c.id, id: f.id, vencimento: f.vencimento, total: f.total, valor: reais(cent(f.total) - (pago.get(f.id) || 0)),
      vencida: f.vencimento < hoje, agendada: lancs.find((l) => l.pagaFatura === f.id && (l.pendente || l.data > hoje))?.data || null }))
  }).filter((f) => f.valor > 0).sort((a, b) => (a.vencimento < b.vencimento ? -1 : 1))
  const abertas = faturasAbertas(lancs, contas, hoje), soma = (ls) => reais(ls.reduce((a, f) => a + cent(f.valor), 0)), vence = fechadas[0]?.vencimento || null
  const primeiras = fechadas.filter((f) => f.vencimento === vence)
  return { fechadas, abertas, aberto: soma(abertas), valor: soma(vence ? primeiras : abertas), vence, vencida: !!fechadas[0]?.vencida, agendada: primeiras.length > 0 && primeiras.every((f) => f.agendada), depois: soma(fechadas.slice(primeiras.length)) }
}

/**
 * Mês anterior até o mesmo dia, quando o mês escolhido ainda está correndo; inteiro nos demais.
 * corte: dia do dado do banco. Comparar até hoje com dado de ontem faria o mês parecer mais barato.
 */
export function mesAnterior(lancs, mes, hoje, visao, corte = hoje) {
  const [a, m] = mes.split('-').map(Number), ant = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
  if (!lancs.some((l) => l.data.slice(0, 7) === ant)) return null
  if (mes !== hoje.slice(0, 7)) return { ...resumoMes(lancs, ant, hoje, visao), ateDia: null }
  if (corte.slice(0, 7) !== mes) return null   // o mês virou e o banco ainda não mandou nada dele
  const dia = Math.min(Number(corte.slice(8)), new Date(Date.UTC(a, m - 1, 0)).getUTCDate())
  return { ...resumoMes(lancs, ant, `${ant}-${String(dia).padStart(2, '0')}`, visao), ateDia: dia }
}

/**
 * Cartão já usado cuja compra ainda não veio: o banco desconta do limite logo, mas manda o lançamento um ou dois dias depois.
 * É o limite usado menos tudo que já está na tela. Só vale para banco que informa como saldo do cartão o limite usado.
 */
export function semDetalhe(lancs, contas, hoje) {
  const { fechadas } = proximaFatura(lancs, contas, hoje), abertas = faturasAbertas(lancs, contas, hoje), parcelas = parcelasRestantes(lancs, hoje)
  const soma = (ls, campo) => ls.reduce((a, x) => a + cent(x[campo]), 0)
  return contas.filter((c) => c.cartao && !c.inativa && c.faturas.length && c.limite != null && c.disponivel != null && c.saldo > 0 && Math.abs(cent(c.limite) - cent(c.disponivel) - cent(c.saldo)) <= 1).map((c) => {
    const meu = (x) => x.contaId === c.id, futuros = lancs.filter((l) => meu(l) && l.aberta && l.data > hoje && !l.parcela && l.natureza !== 'fatura' && l.saida)
    const fatura = soma(fechadas.filter(meu), 'valor'), aberto = soma(abertas.filter(meu), 'valor'), porVir = soma(parcelas.filter(meu), 'restante') + soma(futuros, 'valor')
    return { contaId: c.id, usado: c.saldo, fatura: reais(fatura), aberto: reais(aberto), porVir: reais(porVir), valor: reais(cent(c.saldo) - fatura - aberto - porVir) }
  }).filter((x) => x.valor > 0)
}

/** Compras parceladas que ainda têm parcela por vir, pela última parcela já lançada. */
export function parcelasRestantes(lancs, hoje) {
  const grupos = []
  for (const l of lancs) {
    const [n, total] = (l.parcela || '').split('/').map(Number)
    if (!l.cartao || l.natureza !== 'gasto' || !n || !total || l.data > hoje) continue
    // Sem a data da compra, o valor identifica; a última parcela às vezes difere em centavos.
    let g = grupos.find((x) => x.contaId === l.contaId && x.nome === l.contraparte && x.total === total && x.compraEm === l.compraEm && (l.compraEm || Math.abs(cent(x.valor) - cent(l.valor)) <= 5))
    if (!g) grupos.push((g = { ids: [], contaId: l.contaId, nome: l.contraparte, total, compraEm: l.compraEm, n: 0 }))
    g.ids.push(l.id)
    if (n > g.n) Object.assign(g, { n, valor: l.valor, data: l.data })
  }
  // Mais de dois meses sem parcela nova: foi quitada ou cancelada.
  return grupos.filter((g) => g.n < g.total && dias(g.data, hoje) <= 65)
    .map((g) => ({ ...g, faltam: g.total - g.n, restante: reais(cent(g.valor) * (g.total - g.n)) })).sort((x, y) => y.restante - x.restante)
}

// Gasto que muda de loja e de valor o tempo todo: só é conta fixa se vier sempre igual.
const VARIAVEIS = new Set(['Mercado', 'Restaurantes e delivery', 'Compras', 'Transporte', 'Lazer', 'Viagem', 'Saúde', 'Outros', 'Publicidade'])
const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
/**
 * Contas de todo mês e se já foram pagas neste. Entra o nome que apareceu em pelo menos três dos quatro
 * meses anteriores, uma vez por mês e num dia parecido; juros e impostos ficam fora. As faturas dos cartões entram pelo vencimento.
 * situacao: 'paga'; 'vence', o dia de costume ainda não passou; 'falta', já devia ter aparecido.
 * A folga de 3 dias cobre fim de semana e a compra no cartão, que chega com até dois dias de atraso.
 */
export function contasDoMes(lancs, contas, hoje) {
  const atual = hoje.slice(0, 7), [ano, mes] = atual.split('-').map(Number), diaDe = (d) => Number(d.slice(8)), ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const antes = [1, 2, 3, 4].map((n) => new Date(Date.UTC(ano, mes - 1 - n, 1)).toISOString().slice(0, 7)), grupos = new Map()
  for (const l of lancs) {
    if (l.natureza !== 'gasto' || l.parcela || l.data > hoje || ['Tarifas e juros', 'Impostos e taxas'].includes(l.categoria) || nomeGenerico(l.contraparte)) continue
    const k = semAcento(l.contraparte)
    ;(grupos.get(k) || grupos.set(k, []).get(k)).push(l)
  }
  const out = []
  for (const ls of grupos.values()) {
    const meses = antes.map((m) => ls.filter((l) => l.data.slice(0, 7) === m)).filter((x) => x.length)
    if (meses.length < 3 || meses.flat().length > meses.length * 1.3) continue
    const um = meses.map((x) => x.at(-1)), dia = mediana(um.map((l) => diaDe(l.data))), valor = mediana(um.map((l) => l.valor))
    if (um.some((l) => { const d = Math.abs(diaDe(l.data) - dia); return Math.min(d, 30 - d) > 6 })) continue
    if (VARIAVEIS.has(ls[0].categoria) && um.some((l) => Math.abs(l.valor - valor) > valor * 0.03)) continue
    const paga = ls.filter((l) => l.data.slice(0, 7) === atual).at(-1), previsto = `${atual}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`
    out.push({ nome: ls[0].contraparte, categoria: ls[0].categoria, contaId: ls[0].contaId, valor: paga?.valor ?? valor, data: paga?.data || previsto, situacao: paga ? 'paga' : previsto >= hoje || dias(previsto, hoje) <= 3 ? 'vence' : 'falta' })
  }
  for (const c of contas) {
    if (!c.cartao || c.inativa) continue
    const pago = pagamentos(lancs, c, hoje)
    for (const f of c.faturas) {
      if (!(f.total > 0) || f.vencimento?.slice(0, 7) !== atual) continue
      const quitada = (pago.get(f.id) || 0) >= cent(f.total)
      // Banco que nunca manda o pagamento do cartão: não dá para dizer que falta pagar.
      if (quitada || f.vencimento >= hoje || pago.size) out.push({ nome: `Fatura ${c.nome}`, categoria: 'Fatura de cartão', contaId: c.id, faturaId: f.id, valor: f.total, data: f.vencimento, situacao: quitada ? 'paga' : f.vencimento >= hoje ? 'vence' : 'falta' })
    }
  }
  const ordem = { falta: 0, vence: 1, paga: 2 }
  return out.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || (a.data < b.data ? -1 : 1))
}

// Serviços cobrados todo mês, pelo nome que aparece no cartão. Os que também vendem avulso só contam quando repetem.
const SERVICOS = [
  ['Netflix', /netflix/], ['Spotify', /spotify/], ['YouTube Premium', /youtube/], ['Disney+', /disney/], ['HBO Max', /\bhbo/], ['Globoplay', /globoplay/], ['Deezer', /deezer/], ['Paramount+', /paramount/], ['Crunchyroll', /crunchyroll/],
  ['Amazon Prime', /amazon ?prime|prime ?video/], ['Google One', /google one/], ['Google Workspace', /google workspace/], ['ChatGPT', /openai|chatgpt/], ['Claude', /claude|anthropic/],
  ['Wellhub', /wellhub|gympass/], ['TotalPass', /total ?pass/], ['Smart Fit', /smart ?fit/], ['Bluefit', /bluefit/], ['Canva', /\bcanva\b/], ['Supabase', /supabase/], ['Vercel', /vercel/],
]
// A Apple cobra tudo como APPLE.COM/BILL: quando o preço é de um serviço só, dá para dizer qual é.
const APPLE = { 590: 'iCloud+', 6690: 'iCloud+', 19990: 'iCloud+', 39990: 'iCloud+', 3490: 'Apple TV' }
const servico = (t) => SERVICOS.find(([, rx]) => rx.test(t))?.[0]
const CONHECIDOS = [['Enel', /eletropaulo|\benel\b/], ['Sabesp', /sabesp|saneamento basico do estado de sao paulo/], ['Comgás', /comgas/], ['Claro', /\bclaro\b/], ['Vivo', /\bvivo\b|telefonica/], ['TIM', /\btim\b/], ['Caixa Habitação', /habitacao/], ['Condomínio', /condominio/], ['Apple', /apple\.com/]]
/** Nome curto para caber no widget. */
export function apelido(nome) {
  const t = semAcento(nome), achado = servico(t) || CONHECIDOS.find(([, rx]) => rx.test(t))?.[0]
  if (achado) return achado
  const p = limpa(nome).replace(/\s+(S[./]?A\b\.?|LTDA\b|ME\b|EIRELI\b|- ).*$/i, '').split(' ').slice(0, 2).map((x) => (x === x.toUpperCase() && x.length > 3 ? x[0] + x.slice(1).toLowerCase() : x)).join(' ')
  return p.length > 18 ? `${p.slice(0, 17).trim()}…` : p
}
/**
 * Assinaturas ativas, com o valor da última cobrança. O IOF de serviço em dólar vem em linha separada e entra na soma.
 * Serviço conhecido vale desde a primeira cobrança; o resto da categoria Assinaturas, só depois de repetir em dois meses.
 * Sem cobrança há mais de 38 dias (um mês e a folga do cartão), foi cancelada. Plano anual não entra.
 */
export function assinaturas(lancs, hoje) {
  const ls = lancs.filter((l) => l.natureza === 'gasto' && l.saida && !l.parcela && l.data <= hoje && dias(l.data, hoje) <= 125), grupos = new Map()
  const texto = (l) => semAcento(`${l.contraparte} ${l.descricao}`), prime = new Set(ls.filter((l) => servico(texto(l)) === 'Amazon Prime').map((l) => cent(l.valor)))
  for (const l of ls) {
    const t = texto(l), c = cent(l.valor)
    let nome = servico(t), certo = !!nome, k = nome
    if (/apple\.com/.test(t)) { nome = APPLE[c] || 'Apple'; certo = !!APPLE[c]; k = `apple ${c}` }
    // Em alguns meses o Prime chega só como AMAZON SERVICOS: o valor igual identifica.
    else if (!nome && /^amazon servicos/.test(t) && prime.has(c)) { nome = k = 'Amazon Prime'; certo = true }
    else if (!nome && l.categoria === 'Assinaturas') { nome = apelido(l.contraparte); k = semAcento(l.contraparte) }
    if (!nome) continue
    const g = grupos.get(k) || grupos.set(k, { nome, certo, ls: [] }).get(k)
    g.ls.push(l)
  }
  const out = []
  for (const { nome, certo, ls: x } of grupos.values()) {
    const datas = [...new Set(x.map((l) => l.data))].sort(), meses = new Set(datas.map((d) => d.slice(0, 7))).size, data = datas.at(-1)
    if (dias(data, hoje) > 38 || (!certo && (meses < 2 || datas.length > meses + 1))) continue
    const ultima = x.filter((l) => dias(l.data, data) <= 3)
    out.push({ nome, valor: reais(ultima.reduce((a, l) => a + cent(l.valor), 0)), data, contaId: x.at(-1).contaId, ids: x.map((l) => l.id) })
  }
  return out.sort((a, b) => b.valor - a.valor || (a.nome < b.nome ? -1 : 1))
}

/**
 * Rendimento médio ao ano do que está aplicado hoje, já sem o imposto: a taxa única que levaria cada aplicação,
 * da data em que foi feita, ao valor líquido de agora. Com menos de 30 dias em média, a conta ao ano engana: null.
 */
export function rendimentoMedio(invs, hoje) {
  const fluxos = []
  let liquido = 0, total = 0
  for (const i of invs) {
    if (!i.aberto || i.moeda !== 'BRL') continue
    total += cent(i.liquido)
    if (i.rendeu == null || !i.aplicado || !i.compra) continue
    const ate = i.posicaoEm || hoje, compras = i.movimentos.filter((m) => m.aplicacao), completo = compras.reduce((a, m) => a + cent(m.valor), 0) === cent(i.aplicado)
    if (!completo && i.resgatado) continue
    liquido += cent(i.liquido)
    for (const m of completo ? i.movimentos : [{ data: i.compra, valor: i.aplicado, aplicacao: true }]) fluxos.push([(m.aplicacao ? 1 : -1) * cent(m.valor), dias(m.data, ate) / 365])
  }
  const capital = fluxos.reduce((a, [c]) => a + Math.max(0, c), 0), anos = fluxos.reduce((a, [c, n]) => a + Math.max(0, c) * n, 0) / capital
  if (!capital || anos * 365 < 30) return null
  let de = -0.99, ate = 10
  for (let k = 0; k < 80; k++) { const r = (de + ate) / 2; fluxos.reduce((a, [c, n]) => a + c * (1 + r) ** n, 0) > liquido ? (ate = r) : (de = r) }
  return { taxa: de, coberto: liquido / total }
}

/** Dinheiro que ficou na conta sem ser usado: o menor saldo dos últimos 30 dias, por conta. Conta com saldo em dúvida fica fora. */
export function paradoNaConta(saldos, hoje) {
  const de = new Date(Date.parse(hoje) - 29 * 864e5).toISOString().slice(0, 10)
  return saldos.map((h) => {
    const d = Object.entries(h.diario).filter(([dia]) => dia >= de && dia <= hoje).map(([, x]) => x)
    return { contaId: h.contaId, valor: d.length === 30 && !d.some((x) => x.duvida || x.origem === 'divergente') ? reais(Math.min(...d.map((x) => x.saldo))) : 0 }
  }).filter((x) => x.valor > 0)
}

export function resumoMes(lancs, mes, hoje, visao = 'compra') {
  const s = { mes, receitas: 0, gastos: 0, gastosCartao: 0, gastosConta: 0, enviadas: 0, recebidas: 0, entreContas: 0, investido: 0, futuro: 0, faturaPaga: 0 }
  const cats = new Map(), meios = new Map()
  for (const l of lancs) {
    if (l.data.slice(0, 7) !== mes) continue
    const c = cent(l.valor), n = l.natureza, peso = pesoGasto(l, visao)
    if (l.data > hoje) { if (peso > 0) s.futuro += c; continue }
    if (n === 'receita') s.receitas += c
    if (n === 'fatura' && !l.cartao) s.faturaPaga += l.saida ? c : -c
    if (peso) {
      const e = peso * c
      s.gastos += e
      s[l.cartao ? 'gastosCartao' : 'gastosConta'] += e
      cats.set(l.categoria, (cats.get(l.categoria) || 0) + e)
      meios.set(l.meio, (meios.get(l.meio) || 0) + e)
    }
    if (n === 'investimento') s.investido += l.saida ? c : -c
    if (n === 'entre_contas' && l.saida) s.entreContas += c
    if (l.transferencia && n !== 'entre_contas' && n !== 'investimento' && n !== 'fatura') s[l.saida ? 'enviadas' : 'recebidas'] += c
  }
  for (const k of Object.keys(s)) if (k !== 'mes') s[k] = reais(s[k])
  s.sobra = reais(cent(s.receitas) - cent(s.gastos))
  const ordenar = (m) => [...m].map(([nome, c]) => ({ nome, valor: reais(c) })).sort((a, b) => b.valor - a.valor)
  s.categorias = ordenar(cats)
  s.meios = ordenar(meios)
  return s
}
