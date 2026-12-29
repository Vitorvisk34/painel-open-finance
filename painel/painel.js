import { resumoMes, mesAnterior, parcelasRestantes, pesoGasto, faturasAbertas, proximaFatura, itensDaFatura, semDetalhe, contasDoMes, assinaturas, rendimentoMedio, paradoNaConta, semAcento } from '/calculo.mjs'

const $ = (id) => document.getElementById(id)
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const curto = (v) => (v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : v.toLocaleString('pt-BR', { maximumFractionDigits: 0 }))
const dataPt = (d) => (d ? d.split('-').reverse().join('/') : '')
const mesPt = (m, tipo = 'long') => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-BR', { month: tipo, year: tipo === 'long' ? 'numeric' : '2-digit' })
const hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10)
// Texto do banco entra sempre por textContent, nunca como HTML.
function el(tag, props = {}, ...filhos) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v); e.append(...filhos.filter((x) => x != null)); return e }
function svg(tag, attrs, ...filhos) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...filhos); return e }


const somar = (ls, f = (x) => x) => ls.reduce((a, x) => a + Math.round(f(x) * 100), 0) / 100
// "CARTAO MODELO MC BLACK" vira "Cartao Modelo MC Black"; nome que já tem minúsculas fica como veio.
const bonito = (s) => (s !== s.toUpperCase() ? s : s.toLowerCase().replace(/[\p{L}\d]+/gu, (p, i) => (/^(de|da|do|das|dos|e)$/.test(p) && i ? p : p.length <= 3 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1))))
// "CDB - NU FINANCEIRA S.A. - SOCIEDADE DE CREDITO..." vira "CDB - NU Financeira"
const nomeInv = (n) => bonito(n.replace(/\s+S[./]?\s?A\.?(?=\s|$).*$/i, ''))

const moeda = (v, m) => v.toLocaleString('pt-BR', { style: 'currency', currency: m })
const reaisC = (c) => brl(c / 100)
const contaDe = (h) => E.contas.find((c) => c.id === h.contaId)
const bancoDe = (h) => contaDe(h)?.banco || 'Conta'
// "18.234,56" ou "18234.56" vira número; qualquer outra coisa, null.
function lerValor(t) { const s = t.replace(/[R$\s]/g, ''), n = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /\.\d{3}(\.|$)/.test(s) ? s.replace(/\./g, '') : s; return n && /^-?\d+(\.\d{1,2})?$/.test(n) ? Number(n) : null }
const contas = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
// Razão social comprida vira o começo do nome.
const nomeCurto = (n) => bonito(n.replace(/\s+(S[./]?A\b\.?|LTDA\b|- ).*$/i, '')).slice(0, 42).trim()
const ORIGENS = {
  lido: ['conferido', 'Duas leituras do banco, uma antes e outra depois, batem com os lançamentos.'],
  extrato: ['do extrato', 'Valor que você copiou do extrato do banco.'],
  calculado: ['calculado', 'Conta para trás a partir da leitura do banco e dos lançamentos.'],
  aberto: ['até a última leitura', 'O dia ainda não foi fechado por uma leitura seguinte.'],
  divergente: ['não bate', 'As leituras do banco não batem com os lançamentos deste período.'],
}
const VISOES = {
  conta: ['Saiu da conta', 'Boletos, Pix, débitos e a fatura do cartão num valor só, no dia em que foi paga.'],
  compra: ['Por compra', 'Cada compra do cartão na data em que foi feita. O pagamento da fatura não conta de novo.'],
}
const ABAS = {
  resumo: ['Resumo', 'M3 11l9-8 9 8v10h-6v-7H9v7H3z'], gastos: ['Gastos', 'M4 20V10M10 20V4M16 20v-8M22 20H2'], cartoes: ['Cartões', 'M2 6h20v13H2zM2 10h20M6 15h4'],
  saldos: ['Saldos', 'M4 4h16v17H4zM4 9h16M8 2v4M16 2v4M8 14l3 3 5-5'], investimentos: ['Investir', 'M3 17l6-6 4 4 8-9M15 6h6v6'], extrato: ['Extrato', 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6'],
}
// filtro: { campo: 'categoria' | 'meio', valor }
let E = null, mes = null, aba = ABAS[location.hash.slice(1)] ? location.hash.slice(1) : 'resumo', tipo = 'Tudo', filtro = null, contaSel = '', busca = '', visao = localStorage.getItem('visao') === 'compra' ? 'compra' : 'conta', diaSaldo = '', detalhe = history.state?.detalhe || null, catDetalhe = null
const TIPOS = {
  Tudo: () => true,
  Gastos: (l) => pesoGasto(l, visao) !== 0,
  Cartão: (l) => l.cartao && l.natureza !== 'fatura',
  Transferências: (l) => l.transferencia || l.natureza === 'entre_contas',
  Receitas: (l) => l.natureza === 'receita',
  Investimentos: (l) => l.natureza === 'investimento',
}
function motivoFora(l) {
  if (l.natureza === 'entre_contas' || l.natureza === 'investimento') return 'não entra no gasto'
  if (visao === 'conta') return l.cartao ? (l.natureza === 'fatura' ? 'já aparece na conta' : 'entra quando a fatura for paga') : null
  return l.natureza === 'fatura' ? 'compras já contadas no cartão' : null
}

let turno = 0   // muda a cada trava: resposta pedida antes dela é descartada
async function api(rota, corpo) {
  const meu = turno
  const r = await fetch(rota, corpo === undefined ? {} : { method: 'POST', headers: { 'X-Piloto': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(() => { throw new Error('Sem conexão com o painel. Tente de novo.') })
  const j = await r.json().catch(() => ({}))
  if (meu !== turno) { if (E === null && r.ok) sair(); throw new Error('O painel foi travado.') }
  if (r.status === 401) travar()
  if (!r.ok) throw new Error(j.erro || 'O painel não respondeu. Tente de novo.')
  return j
}
const TRAVADO = () => !$('trava').hidden
function travar() {
  E = null
  turno++
  $('trava').hidden = false
  $('app').hidden = true
  $('tela').replaceChildren(); $('avisos').replaceChildren(); $('dica').hidden = true
}
function avisar(erro, recado) {
  const a = []
  if (recado) a.push(el('div', { className: 'aviso recado' }, recado))
  if (erro) a.push(el('div', { className: 'aviso' }, `⚠ ${erro}`))
  if (E?.demo) a.push(el('div', { className: 'aviso' }, 'Dados fictícios, só para mostrar o painel. Nenhum banco está conectado.'))
  for (const h of E?.saldos || []) {
    const p = h.provas.at(-1)
    if (p?.tipo === 'divergente') a.push(el('div', { className: 'aviso' }, `⚠ ${bancoDe(h)}: o saldo mudou ${reaisC(Math.abs(p.dif))} além dos lançamentos recebidos entre ${dataPt(p.de)} e ${dataPt(p.ate)}. Falta algum lançamento; veja em Saldos.`))
  }
  if (E?.falha) a.push(el('div', { className: 'aviso' }, `⚠ A última leitura dos bancos falhou em ${quando(E.falha.em)}: ${E.falha.erro} Os números são de ${E.lidoEm ? quando(E.lidoEm) : 'antes'}.`))
  else if (E?.corte && !E.demo && Date.parse(hoje) - Date.parse(E.corte) > 2 * 864e5) a.push(el('div', { className: 'aviso' }, `⚠ Os dados estão parados desde ${dataPt(E.corte)}. Toque em Atualizar; se não mudar, confira a conexão no Meu Pluggy.`))
  if (E?.semConversao) a.push(el('div', { className: 'aviso recado' }, `${contas(E.semConversao, 'compra', 'compras')} em moeda estrangeira ainda sem valor em reais. Fica fora das somas até o banco converter.`))
  if (E && !E.configurado) a.push(el('div', { className: 'aviso' }, el('strong', {}, 'Falta conectar suas contas'), el('ol', {},
    ...['Entre em meu.pluggy.ai e conecte seus bancos.', 'Abra "Acesso via API", crie o acesso e marque os bancos.', 'Na pasta do painel, abra o Configurar e cole os códigos que ele pedir.', 'Volte aqui e recarregue a página.'].map((t) => el('li', {}, t)))))
  for (const c of E?.conexoes || []) {
    if (c.erro) a.push(el('div', { className: 'aviso' }, `⚠ ${c.banco}: ${c.erro}`))
    else if (['LOGIN_ERROR', 'OUTDATED', 'WAITING_USER_INPUT'].includes(c.status)) a.push(el('div', { className: 'aviso' }, `⚠ ${c.banco}: a conexão precisa de atenção no Meu Pluggy (${c.status}). Os dados podem estar desatualizados.`))
    if (c.investimentosFalhou) a.push(el('div', { className: 'aviso' }, `⚠ ${c.banco}: não consegui ler os investimentos agora. A posição pode estar desatualizada.`))
    const faltam = c.autorizadoAte ? Math.ceil((Date.parse(c.autorizadoAte) - Date.now()) / 864e5) : null
    if (faltam != null && faltam <= 30) a.push(el('div', { className: 'aviso' }, `⚠ ${c.banco}: a autorização ${faltam <= 0 ? 'venceu' : `vence em ${faltam} dia(s)`}. Renove no Meu Pluggy.`))
  }
  $('avisos').replaceChildren(...a)
}
function dica(alvo, texto) {
  const d = $('dica')
  const mostrar = (x, y) => { d.textContent = texto; d.hidden = false; d.style.left = `${Math.max(8, Math.min(x + 12, innerWidth - d.offsetWidth - 8))}px`; d.style.top = `${Math.max(8, y - d.offsetHeight - 10)}px` }
  alvo.addEventListener('pointermove', (e) => mostrar(e.clientX, e.clientY))
  alvo.addEventListener('focus', () => { const r = alvo.getBoundingClientRect(); mostrar(r.left, r.top + 30) })
  for (const ev of ['pointerleave', 'blur']) alvo.addEventListener(ev, () => { d.hidden = true })
}


const meses = () => [...new Set(E.lancamentos.map((l) => l.data.slice(0, 7)))].filter((m) => m <= hoje.slice(0, 7)).sort()

function evolucao(dados) {
  const L = innerWidth < 640 ? 330 : 520, A = 220, x0 = 46, base = 190, topo = 12, max = Math.max(1, ...dados.flatMap((d) => [d.receitas, d.gastos]))
  const bruto = max / 4, pot = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 2.5, 5, 10].find((k) => k * pot >= bruto) * pot
  const teto = Math.ceil(max / passo) * passo, y = (v) => base - (Math.max(0, v) / teto) * (base - topo)
  const g = svg('svg', { viewBox: `0 0 ${L} ${A}`, class: 'graf', role: 'group', 'aria-label': 'Receitas e gastos por mês' })
  for (let v = 0; v <= teto + 1e-6; v += passo) {
    const t = svg('text', { x: x0 - 6, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = curto(v)
    g.append(svg('line', { x1: x0, x2: L, y1: y(v), y2: y(v), class: v ? 'grade' : 'eixo' }), t)
  }
  const passoX = (L - x0) / dados.length, larg = Math.min(22, passoX * 0.32)
  const barra = (x, v, cl) => { const h = base - y(v), r = Math.min(4, h); return svg('path', { class: cl, d: h <= 0 ? '' : `M${x},${base}v${-(h - r)}q0,${-r} ${r},${-r}h${larg - 2 * r}q${r},0 ${r},${r}v${h - r}z` }) }
  dados.forEach((d, i) => {
    const cx = x0 + passoX * (i + 0.5), t = svg('text', { x: cx, y: base + 18, 'text-anchor': 'middle' }); t.textContent = mesPt(d.mes, 'short').replace('. de ', '/').replace(' de ', '/')
    const alvo = svg('rect', { x: cx - passoX / 2, y: 0, width: passoX, height: A, class: `alvo${d.mes === mes ? ' sel' : ''}`, tabindex: 0, role: 'button', 'aria-label': `${mesPt(d.mes)}: receitas ${brl(d.receitas)}, gastos ${brl(d.gastos)}` })
    dica(alvo, `${mesPt(d.mes)}\nReceitas: ${brl(d.receitas)}\nGastos: ${brl(d.gastos)}\nSobra: ${brl(d.sobra)}`)
    const ir = () => { $('dica').hidden = true; mes = d.mes; filtro = null; desenhar() }
    alvo.addEventListener('click', ir); alvo.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir() })
    g.append(barra(cx - larg - 1, d.receitas, 'f1'), barra(cx + 1, d.gastos, 'f2'), t, alvo)
  })
  const tab = el('table')
  const linha = (tag, cs) => el('tr', {}, ...cs.map((c, i) => el(tag, { className: i ? 'num' : '' }, c)))
  tab.replaceChildren(linha('th', ['Mês', 'Receitas', 'Gastos', 'Sobra']), ...dados.map((d) => linha('td', [mesPt(d.mes), brl(d.receitas), brl(d.gastos), brl(d.sobra)])))
  return [g, el('details', {}, el('summary', {}, 'Ver em tabela'), el('div', { className: 'rolar' }, tab))]
}

const card = (titulo, sub, ...f) => el('section', { className: 'card' }, titulo ? el('h2', {}, titulo) : null, sub ? el('p', { className: 'sec' }, sub) : null, ...f)
const sec = (t) => el('p', { className: 'sec' }, t)
// Cada tela aberta entra no histórico: o gesto de voltar do iPhone funciona. O detalhe fica no estado, fora do endereço.
/** Quadro do Resumo que o widget abre direto: #contas e #assinaturas. */
const quadro = (id, ...x) => Object.assign(card(...x), { id: `quadro-${id}` })
function pular() { const q = document.getElementById(`quadro-${location.hash.slice(1)}`); scrollTo(0, q ? q.getBoundingClientRect().top + scrollY - 12 : 0) }
function ir(nova, det = null) { aba = nova; detalhe = det; catDetalhe = null; history.pushState({ detalhe }, '', `#${nova}`); desenhar(); scrollTo(0, 0) }
function abrirExtrato({ t = 'Tudo', conta = '', f = null, m = mes } = {}) { tipo = t; contaSel = conta; filtro = f; busca = ''; mes = m; ir('extrato') }
/** Faz um quadro inteiro responder ao toque e ao teclado. */
function tocavel(e, fn) {
  e.classList.add('toca'); e.tabIndex = 0; e.setAttribute('role', 'button')
  e.addEventListener('click', fn)
  e.addEventListener('keydown', (x) => { if (x.key === 'Enter' || x.key === ' ') { x.preventDefault(); fn() } })
  return e
}
const nomeMes = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' })
const comparado = (ant) => `${nomeMes(ant.mes)}${ant.ateDia ? ` até dia ${ant.ateDia}` : ''}`
/** "R$ 120,00 a mais que em novembro"; subirEhBom só escolhe a cor. */
function variacao(agora, ant, valorAnt, subirEhBom) {
  if (!ant) return sec('sem mês anterior para comparar')
  const d = somar([agora, -valorAnt])
  if (!d) return sec(`igual a ${comparado(ant)}`)
  return el('p', { className: `sec ${d > 0 === subirEhBom ? 'bom' : 'ruim'}` }, `${brl(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'} que em ${comparado(ant)}`)
}
function barras(campo, itens, total, ant, max = itens.length, aoTocar = (nome) => abrirExtrato({ f: { campo, valor: nome } })) {
  const maior = Math.max(1, ...itens.map((c) => c.valor)), antes = ant && new Map(ant[campo === 'meio' ? 'meios' : 'categorias'].map((c) => [c.nome, c.valor]))
  if (!itens.length) return [sec('Nenhum gasto neste mês.')]
  return itens.slice(0, max).map((c) => {
    const barra = el('i'); barra.style.width = `${Math.max(0, (c.valor / maior) * 100)}%`
    const d = antes ? somar([c.valor, -(antes.get(c.nome) || 0)]) : null
    const b = el('button', { className: 'cat', type: 'button', title: 'Ver os lançamentos' }, el('span', { className: 'linha' }, el('span', {}, c.nome), el('b', { className: 'num' }, brl(c.valor))), el('span', { className: 'trilho' }, barra),
      el('span', { className: 'linha sec' }, el('span', {}, total > 0 ? `${c.valor > 0 && c.valor / total < 0.01 ? 'menos de 1' : ((c.valor / total) * 100).toFixed(0)}% do total` : ''), el('span', {}, d ? `${brl(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'}` : d === 0 ? 'igual' : '')))
    b.addEventListener('click', () => aoTocar(c.nome))
    return b
  })
}
const botao = (texto, fn) => { const b = el('button', { className: 'link', type: 'button' }, texto); b.addEventListener('click', fn); return b }

function cardWidget() {
  const msg = el('p', { className: 'sec', role: 'status' })
  const gerar = (valores) => async () => {
    try {
      // O iPhone só deixa copiar dentro do toque: a cópia recebe a promessa, não o texto pronto.
      const texto = api('/api/widget-codigo', { valores }).then((r) => r.texto)
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': texto.then((t) => new Blob([t], { type: 'text/plain' })) })])
      msg.textContent = 'Copiado. Agora toque em Abrir o Scriptable, cole e aperte ▶. Se você já tinha os widgets, eles voltam a funcionar depois do ▶.'
    } catch (e) { msg.textContent = `Não consegui copiar: ${e.message}` }
  }
  const passo = (...x) => el('li', {}, ...x)
  return card('Widgets do iPhone', 'Precisa do aplicativo Scriptable, gratuito na App Store.',
    el('ol', { className: 'passos' },
      passo('Copie os widgets:', el('div', { className: 'filtros' }, botao('Copiar widgets', gerar(true)), botao('Copiar sem valores', gerar(false))), msg),
      passo(el('a', { href: 'scriptable:///add', className: 'link' }, 'Abrir o Scriptable'), 'Ele abre um script novo: cole e aperte ▶. Os widgets se instalam e depois se atualizam sozinhos.'),
      passo('Na tela do iPhone, adicione um widget do Scriptable no tamanho grande, segure nele, toque em Editar Widget e escolha o script Finanças. Ele mostra tudo num só.')),
    sec('Prefere separados? Escolha Finanças Contas ou Finanças Cartões no pequeno, Finanças Gastos ou Finanças Assinaturas no médio.'),
    sec('O widget abre este painel, que pede a senha. Quem pega o iPhone desbloqueado vê o que estiver no widget.'))
}

/** Pix meu que não chegou em conta conectada: diz em que banco está, quando o banco de origem informa. */
const paraOnde = (b) => (!b ? 'não apareceu em outra conta conectada' : E.contas.some((c) => !c.cartao && c.banco === b) ? `foi para o ${b}, mas não apareceu no extrato de lá` : `foi para sua conta no ${b}, que não está conectada`)
/** Lançamentos agrupados por dia, com a troca de categoria. Sem nomes: detalhe de um cartão só, onde tudo conta. */
function porDia(ls, nomes) {
  const partes = []
  let dia = null
  for (const l of ls) {
    if (l.data !== dia) { dia = l.data; partes.push(el('h3', { className: 'dia' }, new Date(`${dia}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', ...(dia.slice(0, 4) === hoje.slice(0, 4) ? {} : { year: 'numeric' }) }))) }
    const sel = el('select', { 'aria-label': `Categoria de ${l.contraparte}` }, ...E.categorias.map((c) => el('option', { value: c }, c))); sel.value = l.categoria
    sel.addEventListener('change', async () => { try { E = await api('/api/categoria', { id: l.id, categoria: sel.value }); avisar(); desenhar() } catch (e) { avisar(e.message); sel.value = l.categoria } })
    const fora = nomes ? motivoFora(l) : null, futuro = l.data > hoje, nota = [nomes?.get(l.contaId), l.saida && !l.cartao ? l.meio : null, !l.cartao && !semAcento(l.descricao).includes(semAcento(l.contraparte)) ? l.descricao : null, l.parcela ? `parcela ${l.parcela}` : null, futuro ? 'futuro, ainda não contado' : null, fora, l.semPar ? paraOnde(l.bancoOutro) : null].filter(Boolean).join(' · ')
    partes.push(el('div', { className: `lanc${fora || futuro ? ' fora' : ''}` }, el('div', {}, el('div', { className: 'nome' }, bonito(l.contraparte)), nota ? sec(nota) : null), el('label', {}, sel), el('div', { className: `num${l.saida || fora ? '' : ' bom'}` }, `${l.saida ? '−' : '+'} ${brl(l.valor)}`)))
  }
  return partes
}
const FIM = { venceu: 'venceu e voltou sozinho em', trocou: 'virou outra aplicação em' }
/** Dinheiro que saiu das contas no mês e não é gasto: para não parecer que sumiu. */
function foraDoGasto() {
  const ls = E.lancamentos.filter((l) => !l.cartao && l.saida && l.data.slice(0, 7) === mes && l.data <= hoje), linhas = []
  const por = (t, nota, x, campo, valor) => { const v = somar(x, (l) => l.valor); if (v) linhas.push(linhaAbre(t, nota, v, () => abrirExtrato({ f: { campo, valor, livre: true, nome: t } }))) }
  const meus = ls.filter((l) => l.semPar), bancos = [...new Set(meus.map((l) => l.bancoOutro))]
  por('Para outra conta minha', bancos.length === 1 ? paraOnde(bancos[0]) : 'não apareceu em nenhuma conta conectada', meus, 'semPar', true)
  por('Aplicado em investimentos', 'continua sendo seu', ls.filter((l) => l.natureza === 'investimento'), 'natureza', 'investimento')
  return linhas.length ? [card('Saiu, mas não é gasto', null, ...linhas)] : []
}
const linhaAbre = (t, nota, v, fn) => tocavel(el('div', { className: 'item linha' }, el('div', {}, el('b', {}, t), sec(nota)), el('b', { className: 'num' }, brl(v))), fn)
const situacao = (f) => (f.vencida ? `Venceu em ${dataPt(f.vence)} e o pagamento ainda não apareceu.` : `Vence em ${dataPt(f.vence)}${f.agendada ? ', com débito automático agendado' : ''}.`)
/** A fatura fechada mais próxima; sem nenhuma, a que está em aberto. Com mais de um cartão em aberto, a lista de cartões. */
/** Contas de todo mês, com o que já foi pago e o que ainda não apareceu. Só no mês corrente. */
function cardContasDoMes() {
  const cs = mes === hoje.slice(0, 7) ? contasDoMes(E.lancamentos, E.contas, hoje) : []
  if (!cs.length) return null
  const n = (s) => cs.filter((c) => c.situacao === s).length, dia = (d) => d.slice(8) + '/' + d.slice(5, 7)
  const resumo = [n('paga') && contas(n('paga'), 'paga', 'pagas'), n('vence') && `${n('vence')} para vencer`, n('falta') && contas(n('falta'), 'ainda não apareceu', 'ainda não apareceram')].filter(Boolean).join(' · ')
  const texto = { paga: (c) => `✓ paga em ${dia(c.data)}`, vence: (c) => (c.faturaId ? `vence em ${dia(c.data)}` : `costuma vir no dia ${Number(c.data.slice(8))}`), falta: (c) => (c.faturaId ? `venceu em ${dia(c.data)} e o pagamento não apareceu` : `costuma vir no dia ${Number(c.data.slice(8))} e não apareceu`) }
  return quadro('contas', 'Contas de todo mês', resumo, ...cs.map((c) => tocavel(el('div', { className: 'item linha' }, el('div', {}, el('b', {}, bonito(c.nome)), el('p', { className: `sec ${{ paga: 'bom', falta: 'ruim' }[c.situacao] || ''}` }, texto[c.situacao](c))), el('b', { className: 'num' }, `${c.situacao === 'paga' || c.faturaId ? '' : '≈ '}${brl(c.valor)}`)),
    () => (c.faturaId ? ir('cartoes', { tipo: 'fatura', contaId: c.contaId, id: c.faturaId }) : abrirExtrato({ f: { campo: 'contraparte', valor: c.nome, livre: true, nome: bonito(c.nome) } })))))
}
/** Assinaturas ativas pela última cobrança. Só no mês corrente. */
function cardAssinaturas() {
  const as = mes === hoje.slice(0, 7) ? assinaturas(E.lancamentos, hoje) : []
  if (!as.length) return null
  const total = somar(as, (a) => a.valor), dia = (d) => d.slice(8) + '/' + d.slice(5, 7)
  return quadro('assinaturas', 'Assinaturas', `${brl(total)} por mês · ${brl(total * 12)} em um ano`, ...as.map((a) => tocavel(el('div', { className: 'item linha' }, el('div', {}, el('b', {}, a.nome), sec(`última cobrança em ${dia(a.data)}`)), el('b', { className: 'num' }, brl(a.valor))),
    () => abrirExtrato({ f: { ids: a.ids, livre: true, nome: a.nome }, m: a.data.slice(0, 7) }))))
}
function abrirProxima(f) {
  const alvo = f.fechadas[0] || (f.abertas.length === 1 ? { contaId: f.abertas[0].contaId, id: null } : null)
  ir('cartoes', alvo ? { tipo: 'fatura', contaId: alvo.contaId, id: alvo.id } : null)
}
/** Tela com os lançamentos que formam o número tocado. Devolve null se ele não existe mais. */
function telaDetalhe(d) {
  const voltar = el('button', { type: 'button', className: 'link voltar' }, '‹ Voltar')
  voltar.addEventListener('click', () => history.back())
  if (d.tipo === 'parcela') {
    const ls = E.lancamentos.filter((l) => d.ids.includes(l.id)), pagas = ls.filter((l) => l.data <= hoje)
    if (!pagas.length) return null
    const [n, total] = pagas[0].parcela.split('/').map(Number)
    return [voltar, el('section', { className: 'hero' }, el('h3', {}, bonito(pagas[0].contraparte)), el('div', { className: 'grande num' }, brl(somar([pagas[0].valor * (total - n)]))), sec(`faltam ${total - n} de ${total} parcelas de ${brl(pagas[0].valor)}`)), card('Parcelas já lançadas', null, ...porDia(ls))]
  }
  if (d.tipo === 'investimento') {
    const i = E.investimentos.find((x) => x.id === d.id)
    if (!i) return null
    const $$ = (v) => moeda(v, i.moeda), preso = i.sacarDesde > hoje, fato = (t, v, cl = '') => (v == null ? null : el('div', { className: 'item linha' }, el('span', {}, t), el('b', { className: `num ${cl}` }, v)))
    const taxa = i.rendeu != null ? ` (${((i.rendeu / i.aplicado) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)` : ''
    return [voltar,
      el('section', { className: 'hero' }, el('h3', {}, nomeInv(i.nome)), el('div', { className: 'grande num' }, i.aberto ? $$(i.liquido) : i.resgatado ? $$(i.recebido ?? i.resgatado) : '—'), sec(i.aberto ? (preso ? `vale hoje, já sem o imposto. Só pode sacar a partir de ${dataPt(i.sacarDesde)}` : 'o que você receberia hoje, já sem o imposto') : i.fim ? `${FIM[i.motivo] || 'resgatado em'} ${dataPt(i.fim)}${i.impostoFonte ? ', já sem o imposto' : ''}` : 'já encerrado; o banco não informou o valor do resgate')),
      i.naoEntrou ? el('div', { className: 'aviso' }, `⚠ O banco registra este resgate, mas ele não apareceu no extrato da conta. Confira no aplicativo do banco para onde foi o dinheiro.`) : null,
      card('Rendimento', null, fato('Aplicado', i.aplicado == null ? null : $$(i.aplicado)), i.aberto && i.resgatado ? fato('Já resgatado', $$(i.resgatado)) : null, i.aberto && i.bruto != null ? fato('Valor bruto hoje', $$(i.bruto)) : null, !i.aberto && i.recebido != null && i.impostoFonte ? fato('Resgate antes do imposto', $$(i.resgatado)) : null, i.imposto ? fato(!i.aberto ? (i.impostoFonte === 'estimado' ? 'Imposto, estimado pela tabela' : 'Imposto descontado') : preso ? 'Imposto até agora' : 'Imposto se sacar hoje', `− ${$$(i.imposto)}`) : null,
        i.rendeu == null ? sec('O banco não informou o suficiente para calcular o rendimento.') : fato('Rendeu, líquido', $$(i.rendeu) + taxa, i.rendeu < 0 ? 'ruim' : 'bom')),
      card('Condições', null, fato('Taxa', i.taxa), fato('Aplicado em', i.compra && dataPt(i.compra)), i.aberto ? fato('Quando posso sacar', preso ? `a partir de ${dataPt(i.sacarDesde)}` : 'qualquer dia') : null, fato('Vencimento', i.vencimento && dataPt(i.vencimento)), fato('Tipo', i.tipo), fato('Banco', i.banco), i.emissor ? fato('Emissor', nomeInv(i.emissor)) : null, fato('Código', i.codigo), i.aberto ? fato('Valor informado em', i.posicaoEm && dataPt(i.posicaoEm)) : null),
      i.posicoes.length > 1 ? card('Dia a dia', 'Valor líquido em cada leitura do banco.', ...i.posicoes.map(([dia, liq], k, t) => fato(dataPt(dia), `${$$(liq / 100)}${k ? ` (${liq >= t[k - 1][1] ? '+' : '−'}${$$(Math.abs(liq - t[k - 1][1]) / 100)})` : ''}`)).reverse()) : null,
      card('Movimentos', i.movimentos.length ? null : 'O banco não informou os movimentos.', ...i.movimentos.map((m) => el('div', { className: 'item linha' }, el('div', {}, el('b', {}, m.aplicacao ? 'Aplicação' : 'Resgate'), sec([dataPt(m.data), m.nota].filter(Boolean).join(' · '))), el('b', { className: `num ${m.aplicacao ? '' : 'bom'}` }, `${m.aplicacao ? '−' : '+'} ${$$(m.valor)}`))))]
  }
  const c = E.contas.find((x) => x.id === d.contaId)
  if (d.tipo === 'oculta') {
    const x = c && semDetalhe(E.lancamentos, E.contas, hoje).find((y) => y.contaId === c.id)
    if (!x) return null
    const parte = (t, v) => (v ? el('div', { className: 'item linha' }, el('span', {}, t), el('b', { className: 'num' }, `− ${brl(v)}`)) : null)
    return [voltar, el('section', { className: 'hero' }, el('h3', {}, `${bonito(c.nome)} final ${c.final}`), el('div', { className: 'grande num' }, brl(x.valor)), sec('usado no cartão e ainda sem detalhe')),
      card('De onde sai este valor', 'O banco desconta a compra do limite logo, mas só manda o nome da loja um ou dois dias depois.', el('div', { className: 'item linha' }, el('span', {}, 'Limite usado'), el('b', { className: 'num' }, brl(x.usado))), parte('Fatura fechada', x.fatura), parte('Compras em aberto já listadas', x.aberto), parte('Parcelas e lançamentos futuros', x.porVir),
        el('div', { className: 'item linha' }, el('b', {}, 'Ainda sem detalhe'), el('b', { className: 'num' }, brl(x.valor)))), sec('Pode incluir reserva de posto, hotel ou aplicativo que ainda vai mudar de valor. Não entra nos gastos até a compra aparecer.')]
  }
  if (d.tipo === 'cartao') {
    if (!c) return null
    const fs = c.faturas.filter((f) => f.total)
    return [voltar, el('section', { className: 'hero' }, el('h3', {}, `${bonito(c.nome)} final ${c.final}`), el('div', { className: 'grande num' }, c.disponivel == null ? '—' : brl(c.disponivel)), sec(c.limite == null ? 'o banco não informou o limite' : `livres de um limite de ${brl(c.limite)}`)),
      card('Todas as faturas', fs.length ? 'Toque para ver as compras.' : 'Nenhuma fatura com valor nos últimos 12 meses.', ...fs.map((f) => linhaAbre(`${f.vencimento >= hoje ? 'Vence' : 'Venceu'} em ${dataPt(f.vencimento)}`, contas(itensDaFatura(E.lancamentos, c.id, f.id, hoje).itens.length, 'lançamento', 'lançamentos'), f.total, () => ir('cartoes', { tipo: 'fatura', contaId: c.id, id: f.id }))))]
  }
  const fat = d.id && c?.faturas.find((f) => f.id === d.id)
  if (!c || (d.id && !fat)) return null
  const { itens, soma } = itensDaFatura(E.lancamentos, c.id, d.id, hoje), total = fat ? fat.total : soma, falta = somar([total, -soma])
  const cats = new Map()
  for (const l of itens) cats.set(l.categoria, [...(cats.get(l.categoria) || []), l.saida ? l.valor : -l.valor])
  const porCat = [...cats].map(([nome, vs]) => ({ nome, valor: somar(vs) })).sort((a, b) => b.valor - a.valor)
  if (!cats.has(catDetalhe)) catDetalhe = null
  const limpar = catDetalhe ? el('button', { className: 'ativo', type: 'button', 'aria-label': `Remover filtro ${catDetalhe}` }, `Só ${catDetalhe} ✕`) : null
  limpar?.addEventListener('click', () => { catDetalhe = null; desenhar() })
  const lista = card('Compras', catDetalhe ? null : 'Da mais recente para a mais antiga.', limpar, ...porDia(itens.filter((l) => !catDetalhe || l.categoria === catDetalhe)))
  lista.id = 'lista'
  return [voltar,
    el('section', { className: 'hero' }, el('h3', {}, fat ? `Fatura que ${fat.vencimento >= hoje ? 'vence' : 'venceu'} em ${dataPt(fat.vencimento)}` : 'Compras em aberto'), el('div', { className: 'grande num' }, brl(total)),
      sec(`${bonito(c.nome)} final ${c.final} · ${contas(itens.length, 'lançamento', 'lançamentos')}`), falta ? sec(`O banco mandou lançamentos que somam ${brl(soma)}. ${falta > 0 ? 'Faltam' : 'Sobram'} ${brl(Math.abs(falta))}.`) : null),
    ...(itens.length ? [card('Por categoria', 'Toque para ver só as compras dela.', ...barras('categoria', porCat, soma, null, porCat.length, (nome) => { catDetalhe = catDetalhe === nome ? null : nome; desenhar(); document.getElementById('lista')?.scrollIntoView({ behavior: 'smooth' }) })), lista] : [card(null, 'O banco não mandou os lançamentos desta fatura.')])]
}

const TELAS = {
  resumo(r, ant) {
    const emConta = E.contas.filter((c) => !c.cartao && !c.inativa && c.moeda === 'BRL'), inv = E.investimentos.filter((i) => i.aberto && i.moeda === 'BRL')
    const totConta = somar(emConta, (c) => c.saldo), totInv = somar(inv, (i) => i.liquido)
    const porBanco = (ls, f) => [...new Set(ls.map((x) => x.banco))].map((b) => `${b} ${brl(somar(ls.filter((x) => x.banco === b), f))}`).join(' · ')
    const parte = (t, v, nota, destino) => tocavel(el('div', {}, el('h3', {}, t), el('b', { className: 'num' }, brl(v)), sec(nota)), () => ir(destino))
    const f = proximaFatura(E.lancamentos, E.contas, hoje), n = somar(f.abertas, (x) => x.n), ocultas = semDetalhe(E.lancamentos, E.contas, hoje)
    const tile = (t, v, nota, fn, cl = '') => tocavel(el('div', { className: 'tile' }, el('h3', {}, t), el('b', { className: `num ${cl}` }, brl(v)), nota), fn)
    return [
      el('section', { className: 'hero' }, el('h3', {}, 'Quanto tenho hoje'), el('div', { className: 'grande num' }, brl(somar([totConta, totInv]))), sec('conta + investimentos, sem descontar os cartões'),
        el('div', { className: 'partes' }, parte('Em conta', totConta, porBanco(emConta, (c) => c.saldo), 'saldos'), parte('Investido', totInv, inv.length ? porBanco(inv, (i) => i.liquido) : 'nenhum informado', 'investimentos'))),
      el('section', { className: 'tiles' }, tile('Entrou', r.receitas, variacao(r.receitas, ant, ant?.receitas, true), () => abrirExtrato({ t: 'Receitas' })), tile(visao === 'conta' ? 'Saiu da conta' : 'Gastei', r.gastos, variacao(r.gastos, ant, ant?.gastos, false), () => ir('gastos')),
        tile('Sobrou', r.sobra, sec('entrou menos saiu'), () => abrirExtrato(), r.sobra < 0 ? 'ruim' : 'bom'), tile('Próxima fatura', f.valor, f.vence ? el('p', { className: `sec ${f.vencida ? 'ruim' : ''}` }, `${situacao(f)}${f.depois ? ` Outras fechadas: ${brl(f.depois)}.` : ''}`) : sec(n ? `${n} lançamentos em aberto hoje` : 'nada em aberto hoje'), () => abrirProxima(f))),
      ocultas.length ? card(null, null, linhaAbre('Usado no cartão, ainda sem detalhe', 'já saiu do limite; a compra aparece em até dois dias', somar(ocultas, (x) => x.valor), () => ir('cartoes', ocultas.length === 1 ? { tipo: 'oculta', contaId: ocultas[0].contaId } : null))) : null,
      cardContasDoMes(),
      cardAssinaturas(),
      el('div', { className: 'duas' },
        card('Mês a mês', null, el('p', { className: 'leg' }, el('i', { className: 's1' }), 'Entrou', el('i', { className: 's2' }), visao === 'conta' ? 'Saiu' : 'Gastei'), ...evolucao(meses().slice(innerWidth < 640 ? -6 : -12).map((m) => resumoMes(E.lancamentos, m, hoje, visao)))),
        card('Onde mais gastei', null, ...barras('categoria', r.categorias, r.gastos, ant, 5), botao('Ver todos os gastos', () => ir('gastos')))),
      E.publicado ? cardWidget() : null,
    ].filter(Boolean)
  },
  gastos(r, ant) {
    const sub = ant ? `Comparado com ${comparado(ant)}. Toque para ver os lançamentos.` : 'Toque para ver os lançamentos.'
    return [
      tocavel(el('section', { className: 'card' }, el('h3', {}, `Total em ${nomeMes(mes)}`), el('div', { className: 'linha' }, el('b', { className: 'valor num' }, brl(r.gastos))), variacao(r.gastos, ant, ant?.gastos, false),
        r.futuro ? sec(`Mais ${brl(r.futuro)} já lançados para os próximos dias.`) : null), () => abrirExtrato({ t: 'Gastos' })),
      ...foraDoGasto(),
      el('div', { className: 'duas' }, card('Como foi pago', sub, ...barras('meio', r.meios, r.gastos, ant)), card('Categorias', sub, ...barras('categoria', r.categorias, r.gastos, ant))),
    ]
  },
  cartoes() {
    const todos = E.contas.filter((c) => c.cartao && !c.inativa), abertas = new Map(faturasAbertas(E.lancamentos, E.contas, hoje).map((f) => [f.contaId, f]))
    if (!todos.length) return [card('Cartões', 'Nenhum cartão conectado.')]
    const emUso = todos.filter((c) => c.saldo || abertas.has(c.id) || c.faturas.slice(0, 3).some((f) => f.total)), parados = todos.filter((c) => !emUso.includes(c))
    const parc = parcelasRestantes(E.lancamentos, hoje), nomes = new Map(todos.map((c) => [c.id, `${bonito(c.nome)} ${c.final}`]))
    const prox = proximaFatura(E.lancamentos, E.contas, hoje), pagar = new Map(prox.fechadas.map((f) => [f.contaId, f])), ocultas = semDetalhe(E.lancamentos, E.contas, hoje)
    return [
      tocavel(el('section', { className: 'hero' }, el('h3', {}, prox.vence ? 'Fatura fechada para pagar' : 'Próxima fatura até agora'), el('div', { className: 'grande num' }, brl(prox.valor)),
        sec(prox.vence ? `${situacao(prox)}${prox.depois ? ` Outras fechadas: ${brl(prox.depois)}.` : ''} Mais ${brl(prox.aberto)} em compras para a fatura seguinte.` : 'compras já lançadas que ainda não entraram em fatura fechada')), () => abrirProxima(prox)),
      el('div', { className: 'cartoes' }, ...emUso.map((c) => {
        const f = abertas.get(c.id), p = pagar.get(c.id), antigas = c.faturas.filter((x) => x.total && x.id !== p?.id).slice(0, 12), usado = c.limite && c.disponivel != null ? Math.min(1, Math.max(0, (c.limite - c.disponivel) / c.limite)) : null
        const barra = el('i'); if (usado != null) barra.style.width = `${usado * 100}%`
        return el('section', { className: 'card' }, tocavel(el('div', { className: 'linha titulo' }, el('h2', {}, bonito(c.nome)), el('span', { className: 'sec num' }, `final ${c.final}`)), () => ir('cartoes', { tipo: 'cartao', contaId: c.id })), sec(c.banco),
          p ? linhaAbre(p.valor < p.total ? 'Falta pagar da fatura' : 'Fatura fechada', situacao({ vence: p.vencimento, vencida: p.vencida, agendada: p.agendada }), p.valor, () => ir('cartoes', { tipo: 'fatura', contaId: c.id, id: p.id })) : null,
          f ? linhaAbre('Em aberto', `${contas(f.n, 'lançamento', 'lançamentos')} para a fatura seguinte`, f.valor, () => ir('cartoes', { tipo: 'fatura', contaId: c.id, id: null })) : sec('Nada em aberto.'),
          ...ocultas.filter((x) => x.contaId === c.id).map((x) => linhaAbre('Usado, ainda sem detalhe', 'já saiu do limite; a compra aparece em até dois dias', x.valor, () => ir('cartoes', { tipo: 'oculta', contaId: c.id }))),
          ...(usado != null ? [el('span', { className: 'trilho' }, barra), el('div', { className: 'linha sec' }, el('span', {}, `${(usado * 100).toFixed(0)}% do limite usado`), el('span', { className: 'num' }, `${brl(c.disponivel)} livres`))] : []),
          antigas.length ? el('div', { className: 'faturas', role: 'group', 'aria-label': 'Faturas anteriores' }, ...antigas.map((x) => { const b = el('button', { type: 'button' }, `${x.vencimento > hoje ? 'vence' : 'venceu'} ${dataPt(x.vencimento)}`, el('b', { className: 'num' }, brl(x.total))); b.addEventListener('click', () => ir('cartoes', { tipo: 'fatura', contaId: c.id, id: x.id })); return b })) : null)
      })),
      card('Parcelas que ainda vêm', parc.length ? `Faltam ${brl(somar(parc, (p) => p.restante))} no total, calculados pela última parcela lançada.` : 'Nenhuma compra parcelada com parcelas por vir.',
        ...parc.map((p) => tocavel(el('div', { className: 'item linha' }, el('div', {}, el('b', {}, bonito(p.nome)), sec(`parcela ${p.n} de ${p.total} · ${nomes.get(p.contaId)}`)), el('div', { className: 'num' }, el('b', {}, brl(p.restante)), sec(`${p.faltam} × ${brl(p.valor)}`))), () => ir('cartoes', { tipo: 'parcela', ids: p.ids })))),
      parados.length ? card('Cartões sem uso', null, ...parados.map((c) => tocavel(el('div', { className: 'item linha' }, el('span', {}, `${bonito(c.nome)} · final ${c.final}`), el('span', { className: 'sec num' }, c.limite != null ? `limite ${brl(c.limite)}` : '')), () => ir('cartoes', { tipo: 'cartao', contaId: c.id })))) : null,
    ].filter(Boolean)
  },
  saldos() {
    const hs = E.saldos
    if (!hs.length) return [card('Saldos', 'Ainda não há leitura de saldo. Clique em Atualizar.')]
    const min = hs.map((h) => h.inicio).sort()[0]
    if (!diaSaldo) { const [a, m] = hoje.split('-').map(Number); diaSaldo = new Date(Date.UTC(a, m - 1, 0)).toISOString().slice(0, 10) }
    const selo = (x) => { const [t, dica] = x.duvida ? ['a conferir', 'Falta lançamento num mês mais recente; este saldo pode estar errado.'] : ORIGENS[x.origem]; return el('span', { className: `selo ${x.duvida ? 'duvida' : x.origem}`, title: dica }, t) }
    const quando = el('input', { type: 'date', min, max: hoje, value: diaSaldo, 'aria-label': 'Dia do saldo' }), resposta = el('div')
    const responder = () => {
      const achados = hs.map((h) => [h, h.diario[diaSaldo]]).filter(([, x]) => x)
      resposta.replaceChildren(...(achados.length ? [el('div', { className: 'grande num' }, reaisC(achados.reduce((a, [, x]) => a + x.saldo, 0))), el('div', { className: 'partes' }, ...achados.map(([h, x]) => el('div', {}, el('h3', {}, bancoDe(h)), el('b', { className: 'num' }, reaisC(x.saldo)), selo(x))))] : [sec(`Escolha um dia entre ${dataPt(min)} e hoje.`)]))
    }
    quando.addEventListener('change', () => { diaSaldo = quando.value; responder() })
    responder()
    return [
      el('section', { className: 'hero' }, el('div', { className: 'linha quando' }, el('h3', {}, 'Saldo em conta no fim do dia'), quando), resposta),
      ...hs.map((h) => {
        const p = h.provas.at(-1), ruins = h.provas.filter((x) => x.tipo === 'divergente'), rend = h.provas.filter((x) => x.tipo === 'rendimento').reduce((a, x) => a + x.dif, 0)
        const prova = !p ? `Primeira leitura em ${dataPt(h.primeiraLeitura)}. A prova de saldo começa na próxima.`
          : ruins.length ? `Não bate em ${ruins.length} de ${contas(h.provas.length, 'conferência', 'conferências')}. A última diferença é de ${reaisC(ruins.at(-1).dif)}, entre ${dataPt(ruins.at(-1).de)} e ${dataPt(ruins.at(-1).ate)}.`
            : `Prova de saldo em dia: ${contas(h.provas.length, 'conferência', 'conferências')}, a última em ${dataPt(p.ate)}.${rend ? ` Inclui ${reaisC(rend)} de rendimento que o banco não lança.` : ''}`
        const informados = Object.entries(h.diario).filter(([, x]) => x.origem === 'extrato')
        const mesLinha = (m) => {
          const falta = m.saldo - (m.inicial + m.entradas - m.saidas)
          return tocavel(el('div', { className: 'item linha' }, el('div', {}, el('b', {}, mesPt(m.mes)), ' ', selo(m), sec(`começou com ${reaisC(m.inicial)} · entrou ${reaisC(m.entradas)} · saiu ${reaisC(m.saidas)}`),
            m.faltam ? el('p', { className: 'sec ruim' }, `Mês incompleto. Não vieram: ${m.faltam.slice(0, 5).map(nomeCurto).join(', ')}${m.faltam.length > 5 ? ` e mais ${m.faltam.length - 5}` : ''}.`) : null,
            !falta ? null : falta > 0 && !ruins.length && !informados.length ? sec(`Inclui ${reaisC(falta)} de rendimento que o banco não lança.`) : el('p', { className: 'sec ruim' }, `Os lançamentos não explicam ${reaisC(falta)}.`),
            m.antes != null ? sec(`Mudou em ${dataPt(m.mudouEm)}. Antes estava ${reaisC(m.antes)}.`) : null), el('b', { className: 'num' }, reaisC(m.saldo))), () => abrirExtrato({ conta: h.contaId, m: m.mes }))
        }
        const buraco = h.meses.find((m) => m.faltam)
        const dia = el('input', { type: 'date', min: h.inicio, max: h.primeiraLeitura, 'aria-label': 'Dia do extrato', required: true }), valor = el('input', { type: 'text', inputMode: 'decimal', placeholder: 'Saldo no extrato', 'aria-label': 'Saldo no extrato', required: true }), msg = el('p', { className: 'sec ruim', role: 'status' })
        const mandar = async (d, v) => { try { E = await api('/api/extrato', { contaId: h.contaId, dia: d, saldo: v }); avisar(); desenhar() } catch (e) { msg.textContent = e.message } }
        const form = el('form', { className: 'filtros' }, dia, valor, el('button', { type: 'submit' }, 'Gravar'))
        form.addEventListener('submit', (e) => { e.preventDefault(); const v = lerValor(valor.value); if (v == null) { msg.textContent = 'Escreva o valor como 1.234,56.'; return } mandar(dia.value, v) })
        return card(`${bancoDe(h)}, conta final ${contaDe(h)?.final}${contaDe(h)?.inativa ? ' (não vem mais do banco)' : ''}`, null, el('p', { className: `sec ${ruins.length ? 'ruim' : p ? 'bom' : ''}` }, prova), ...h.meses.map(mesLinha),
          el('details', { open: !!buraco && !informados.length }, el('summary', {}, 'Conferir com o extrato do banco'), sec(buraco ? `Copie do aplicativo do banco o saldo do último dia antes de ${mesPt(buraco.mes)}. Os meses anteriores passam a ser contados a partir dele.` : 'Copie um saldo do aplicativo do banco. Os meses anteriores passam a ser contados a partir dele.'), form, msg,
            ...informados.map(([d, x]) => el('div', { className: 'item linha' }, el('div', {}, dataPt(d), sec(x.diferenca ? `${reaisC(Math.abs(x.diferenca))} de diferença para os lançamentos recebidos` : 'bate com os lançamentos')), el('div', { className: 'num' }, el('b', {}, reaisC(x.saldo)), ' ', botao('Remover', () => mandar(d, null)))))))
      }),
    ]
  },
  investimentos() {
    const inv = E.investimentos.filter((i) => i.aberto), fim = E.investimentos.filter((i) => !i.aberto), br = inv.filter((i) => i.moeda === 'BRL')
    if (!E.investimentos.length) return [card('Investimentos', 'Os bancos conectados não informaram nenhum investimento.')]
    const com = br.filter((i) => i.rendeu != null), livre = br.filter((i) => !i.sacarDesde || i.sacarDesde <= hoje), preso = br.filter((i) => !livre.includes(i))
    const parte = (t, v, nota) => el('div', {}, el('h3', {}, t), el('b', { className: 'num' }, brl(v)), sec(nota))
    const linha = (i) => tocavel(el('div', { className: 'item linha' }, el('div', {}, el('b', {}, nomeInv(i.nome)), sec([i.banco, i.taxa, i.compra ? `aplicado em ${dataPt(i.compra)}` : null, i.fim ? `${FIM[i.motivo] || 'resgatado em'} ${dataPt(i.fim)}` : i.aberto && i.sacarDesde > hoje ? `preso até ${dataPt(i.sacarDesde)}` : null].filter(Boolean).join(' · '))),
      el('div', { className: 'num' }, el('b', {}, i.aberto || i.resgatado ? moeda(i.aberto ? i.liquido : i.recebido ?? i.resgatado, i.moeda) : '—'), i.rendeu != null ? el('p', { className: `sec ${i.rendeu < 0 ? 'ruim' : 'bom'}` }, `${i.rendeu < 0 ? 'perdeu' : 'rendeu'} ${moeda(Math.abs(i.rendeu), i.moeda)}`) : null)), () => ir('investimentos', { tipo: 'investimento', id: i.id }))
    const media = rendimentoMedio(E.investimentos, hoje), parado = paradoNaConta(E.saldos, hoje)
    const rendeuFim = fim.filter((i) => i.rendeu != null && i.moeda === 'BRL')
    return [
      el('section', { className: 'hero' }, el('h3', {}, 'Investido hoje'), el('div', { className: 'grande num' }, brl(somar(br, (i) => i.liquido))),
        sec(`valor líquido, já sem o imposto${com.length ? `. Você aplicou ${brl(somar(com, (i) => i.aplicado))} e rendeu ${brl(somar(com, (i) => i.rendeu))}` : ''}${br.length < inv.length ? '. Não soma o que está em outra moeda' : ''}.`),
        media ? sec(`Rendimento médio de ${(media.taxa * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% ao ano, já sem o imposto${media.coberto < 0.99 ? `, calculado sobre ${Math.round(media.coberto * 100)}% do total` : ''}.`) : null,
        br.length ? el('div', { className: 'partes' }, parte('Posso sacar hoje', somar(livre, (i) => i.liquido), contas(livre.length, 'aplicação', 'aplicações')), parte('Preso até a data', somar(preso, (i) => i.liquido), preso.length ? `a primeira libera em ${dataPt(preso.map((i) => i.sacarDesde).sort()[0])}` : 'nada preso')) : null),
      parado.length ? card('Parado na conta', 'O menor saldo dos últimos 30 dias: ficou lá o tempo todo, sem ser usado.', ...parado.map((x) => { const c = E.contas.find((y) => y.id === x.contaId); return tocavel(el('div', { className: 'item linha' }, el('div', {}, el('b', {}, c?.banco || 'Conta'), sec(`conta final ${c?.final || ''}`)), el('b', { className: 'num' }, brl(x.valor))), () => ir('saldos')) })) : null,
      inv.length ? card('Aplicado agora', 'Toque para ver rendimento, imposto e prazo.', ...inv.map(linha)) : card('Aplicado agora', 'Nenhum investimento com saldo.'),
      fim.length ? card('Já resgatados', rendeuFim.length ? `Renderam ${brl(somar(rendeuFim, (i) => i.rendeu))} no total, já sem o imposto.` : null, ...fim.map(linha)) : null,
    ]
  },
  extrato() {
    const nomes = new Map(E.contas.map((c) => [c.id, [c.banco, c.cartao ? bonito(c.nome) : 'conta', c.final, c.inativa ? '(não vem mais)' : null].filter(Boolean).join(' ')]))
    const chips = el('div', { className: 'chips', role: 'group', 'aria-label': 'Tipo' }, ...Object.keys(TIPOS).map((t) => { const b = el('button', { type: 'button', 'aria-pressed': String(t === tipo) }, t); b.addEventListener('click', () => { tipo = t; desenhar() }); return b }))
    const conta = el('select', { 'aria-label': 'Conta' }, el('option', { value: '' }, 'Todas as contas e cartões'), ...[...nomes].map(([v, n]) => el('option', { value: v }, n))); conta.value = contaSel
    const campo = el('input', { type: 'search', placeholder: 'Buscar por nome ou categoria', 'aria-label': 'Buscar', value: busca }), saida = el('div')
    const listar = () => {
      const alvo = busca.trim().toLowerCase()
      const ls = E.lancamentos.filter((l) => l.data.slice(0, 7) === mes && TIPOS[tipo](l) && (!contaSel || l.contaId === contaSel) && (!filtro || ((filtro.ids ? filtro.ids.includes(l.id) : l[filtro.campo] === filtro.valor) && (filtro.livre || TIPOS.Gastos(l)))) && (!alvo || `${l.contraparte} ${l.descricao} ${l.categoria} ${l.meio}`.toLowerCase().includes(alvo)))
      // Uma conta ou um tipo escolhido: tudo que está na lista. Tudo junto: só o que conta, para não somar a fatura e as compras dela.
      const bruto = contaSel || filtro?.livre || tipo !== 'Tudo', soma = (s) => somar(ls.filter((l) => l.saida === s && l.data <= hoje && (bruto || !motivoFora(l))), (l) => l.valor)
      const partes = [sec(`${contas(ls.length, 'lançamento', 'lançamentos')} · saiu ${brl(soma(true))} · entrou ${brl(soma(false))}${!bruto && ls.some(motivoFora) ? ' · sem os itens em cinza' : ''}`)]
      partes.push(...porDia(ls, nomes))
      if (!ls.length) partes.push(sec('Nada encontrado. Troque o mês ou limpe os filtros.'))
      saida.replaceChildren(...partes)
    }
    conta.addEventListener('change', () => { contaSel = conta.value; listar() }); campo.addEventListener('input', () => { busca = campo.value; listar() })
    const limpar = filtro ? el('button', { className: 'ativo', type: 'button', 'aria-label': `Remover filtro ${filtro.nome || filtro.valor}` }, `Só ${filtro.nome || filtro.valor} ✕`) : null
    limpar?.addEventListener('click', () => { filtro = null; desenhar() })
    listar()
    return [card(null, null, el('div', { className: 'filtros' }, chips, limpar), el('div', { className: 'filtros' }, conta, campo), saida)]
  },
}

/** Hora do dado do banco; se um banco foi lido em outra hora, a de cada um. */
const idades = () => {
  const cs = E.conexoes.map((c) => [c.banco, c.atualizadoEm || c.lidoEm]).filter(([, d]) => d), ts = cs.map(([, d]) => Date.parse(d))
  return Math.max(...ts) - Math.min(...ts) > 36e5 ? cs.map(([b, d]) => `${b} ${quando(d)}`).join(' · ') : `Dados dos bancos de ${quando(E.lidoEm)}`
}
const quando = (iso) => { const d = new Date(iso), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `hoje, ${h}` : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${h}` }
function desenhar() {
  if (!E) return
  $('dica').hidden = true
  const ms = meses()
  $('conteudo').hidden = $('abas').hidden = !ms.length
  $('sync').hidden = E.demo
  $('sub').textContent = E.lidoEm ? idades() : 'Nenhuma leitura ainda'
  if (!ms.length) return
  if (!ms.includes(mes)) mes = ms.at(-1)
  $('abas').replaceChildren(...Object.entries(ABAS).map(([k, [nome, d]]) => { const b = el('button', { type: 'button', ...(k === aba ? { 'aria-current': 'page' } : {}) }, svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d })), nome); b.addEventListener('click', () => { filtro = null; ir(k); document.querySelector('#abas [aria-current]').focus({ preventScroll: true }) }); return b }))
  // Estas três telas não dependem do mês escolhido.
  $('barraMes').hidden = ['cartoes', 'saldos', 'investimentos'].includes(aba)
  $('mes').replaceChildren(...[...ms].reverse().map((m) => el('option', { value: m }, mesPt(m)))); $('mes').value = mes
  $('mesAntes').disabled = mes === ms[0]; $('mesDepois').disabled = mes === ms.at(-1)
  $('visoes').replaceChildren(...Object.entries(VISOES).map(([v, [nome]]) => { const b = el('button', { type: 'button', 'aria-pressed': String(v === visao) }, nome); b.addEventListener('click', () => { visao = v; filtro = null; localStorage.setItem('visao', v); desenhar() }); return b }))
  $('explica').textContent = VISOES[visao][1]
  const aberto = detalhe && telaDetalhe(detalhe)
  if (!aberto) detalhe = null
  $('tela').replaceChildren(...(aberto || TELAS[aba](resumoMes(E.lancamentos, mes, hoje, visao), mesAnterior(E.lancamentos, mes, hoje, visao, E.corte))).filter(Boolean))
}

$('mes').addEventListener('change', (e) => { mes = e.target.value; desenhar() })
for (const [id, passo] of [['mesAntes', -1], ['mesDepois', 1]]) $(id).addEventListener('click', () => { const ms = meses(); mes = ms[ms.indexOf(mes) + passo] || mes; desenhar() })
addEventListener('popstate', (e) => { const h = location.hash.slice(1); aba = ABAS[h] ? h : 'resumo'; detalhe = e.state?.detalhe || null; catDetalhe = null; if (['contas', 'assinaturas'].includes(h)) mes = null; if (E) { desenhar(); pular() } })
$('sync').addEventListener('click', async () => {
  $('sync').disabled = true; $('sync').textContent = 'Lendo os bancos…'
  const horas = () => E?.conexoes.map((c) => c.atualizadoEm || c.lidoEm).join(), antes = horas()
  let erro, recado
  try { E = await api('/api/sincronizar', {}); if (antes && horas() === antes) recado = `Nada novo desde ${quando(E.lidoEm)}. A Pluggy busca nos bancos uma vez por dia. Para trazer antes, toque em Atualizar no banco, na Carteira do Meu Pluggy.` } catch (e) { erro = e.message; if (E) E = await api('/api/estado').catch(() => E) }
  $('sync').disabled = false; $('sync').textContent = 'Atualizar'; avisar(erro, recado); desenhar()
})

async function abrir() {
  E = await api('/api/estado'); $('trava').hidden = true; $('app').hidden = false; avisar(); desenhar()
  if (!detalhe) pular()
  if (E.configurado && !E.demo && !E.conexoes.length && !E.falha) $('sync').click()   // primeira vez: já busca nos bancos
}
// A senha vai por envio comum de formulário, com troca de página: é assim que o iPhone oferece guardar.
const recusa = { senha: 'Senha incorreta.', espera: 'Muitas tentativas. Espere 15 minutos.' }[new URLSearchParams(location.search).get('erro')]
if (recusa) { $('erroSenha').textContent = recusa; history.replaceState(null, '', `/${location.hash}`) }
// Quem entrou pelo widget numa tela específica cai nela depois da senha.
$('entrar').addEventListener('submit', () => { localStorage.removeItem('saiuEm'); $('entrar').action = `/api/entrar${location.hash}` })
// Publicado, o painel some da tela ao trocar de aplicativo e volta a pedir a senha depois de 2 minutos fora.
// A hora da saída fica no aparelho: fechar o aplicativo e abrir de novo não escapa do prazo.
const venceu = () => { const em = Number(localStorage.getItem('saiuEm')); return em > 0 && Date.now() - em >= 12e4 }
const sair = () => fetch('/api/sair', { method: 'POST', headers: { 'X-Piloto': '1' } }).then((r) => r.ok, () => false)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (E?.publicado) { localStorage.setItem('saiuEm', Date.now()); $('app').hidden = true } return }
  if (E?.publicado && venceu()) { travar(); sair(); return }
  // A página passou a noite aberta: recarrega para o dia certo.
  if (hoje !== new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10)) { location.reload(); return }
  if (E) { localStorage.removeItem('saiuEm'); $('app').hidden = false }
})
if (venceu() && !(await sair())) travar()   // não deu para encerrar a sessão: fica travado
else try { await abrir(); localStorage.removeItem('saiuEm') } catch (e) { if (!TRAVADO()) { $('app').hidden = false; avisar(e.message) } }
