// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: chart-line;
// Finanças: widgets para o aplicativo Scriptable (iPhone).
// Gerado pelo painel. O código abaixo só lê este resumo; gerar outro no painel invalida este.
// Cole num script novo e aperte executar uma vez: ele cria sozinho os scripts Finanças, Finanças Contas,
// Finanças Cartões, Finanças Gastos e Finanças Assinaturas. No widget, é só escolher um pelo nome.
// Depois disso ele se atualiza sozinho quando o painel muda.
const ENDERECO = '__ENDERECO__'
const CODIGO = '__CODIGO__'
const VERSAO = '__VERSAO__'

// Cores e letras do próprio iPhone: o widget acompanha o modo claro e o escuro.
const par = (claro, escuro) => Color.dynamic(new Color(claro), new Color(escuro))
const FUNDO = par('#ffffff', '#1c1c1e'), TEXTO = par('#000000', '#ffffff'), SUAVE = par('#6c6c70', '#aeaeb2'), AZUL = par('#007aff', '#0a84ff'), VERDE = par('#248a3d', '#30d158'), LARANJA = par('#c93400', '#ff9f0a'), ROXO = par('#5856d6', '#7d7aff')
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const dinheiro = (v) => { const [i, d] = Math.abs(v).toFixed(2).split('.'); return `${v < 0 ? '-' : ''}R$ ${i.replace(/\B(?=(\d{3})+$)/g, '.')},${d}` }

function texto(pai, t, tamanho, cor = TEXTO, peso = 'regular') {
  const x = pai.addText(t)
  x.font = peso === 'forte' ? Font.boldSystemFont(tamanho) : peso === 'medio' ? Font.semiboldSystemFont(tamanho) : Font.systemFont(tamanho)
  x.textColor = cor
  x.lineLimit = 1
  x.minimumScaleFactor = 0.6
  return x
}
function simbolo(pai, nome, tamanho, cor) {
  const x = pai.addImage(SFSymbol.named(nome).image)
  x.imageSize = new Size(tamanho, tamanho)
  x.tintColor = cor
  return x
}
function hora(iso) {
  const d = new Date(iso), f = new DateFormatter()
  f.dateFormat = d.toDateString() === new Date().toDateString() ? "'hoje,' HH:mm" : 'dd/MM, HH:mm'
  return f.string(d)
}
function comparacao(r) {
  if (r.variacao == null || !r.mesAnterior) return { frase: 'sem comparação', cor: SUAVE, resto: '', curto: '', seta: null }
  const mes = MESES[Number(r.mesAnterior.slice(5)) - 1], subiu = r.variacao > 0
  const frase = r.variacao === 0 ? 'igual' : `${Math.abs(r.variacao)}% a ${subiu ? 'mais' : 'menos'}`
  return { frase, cor: subiu ? LARANJA : VERDE, resto: `que em ${mes} até dia ${r.dia}`, curto: `que em ${mes.slice(0, 3)}.`, seta: r.variacao === 0 ? 'equal' : subiu ? 'arrow.up.right' : 'arrow.down.right' }
}

async function buscar() {
  const req = new Request(`${ENDERECO}/api/widget`)
  req.headers = { Authorization: `Bearer ${CODIGO}` }
  req.timeoutInterval = 20
  const r = await req.loadJSON()
  if (req.response.statusCode !== 200) throw new Error(r.erro || 'Painel fora do ar')
  return r
}

function cabecalho(w, icone = 'chart.pie.fill', titulo = 'Finanças', direita = '', atencao = false) {
  const c = w.addStack()
  c.centerAlignContent()
  simbolo(c, icone, 14, AZUL)
  c.addSpacer(5)
  texto(c, titulo, 13, AZUL, 'medio')
  if (direita || atencao) c.addSpacer()
  if (atencao) { simbolo(c, 'exclamationmark.triangle.fill', 12, LARANJA); if (direita) c.addSpacer(4) }
  if (direita) texto(c, direita, 12, SUAVE)
  return c
}
function tendencia(pai, c, tamanho) {
  const l = pai.addStack()
  l.centerAlignContent()
  if (c.seta) { simbolo(l, c.seta, tamanho - 2, c.cor); l.addSpacer(4) }
  texto(l, [c.frase, c.curto].filter(Boolean).join(' '), tamanho, c.cor, 'medio')
}
/** Linha do lado direito: ícone num círculo, nome e valor. Cada uma abre a tela dela. */
function linha(pai, icone, cor, nome, valor, tela) {
  const l = pai.addStack()
  l.centerAlignContent()
  l.url = `${ENDERECO}/#${tela}`
  const bola = l.addStack()
  bola.size = new Size(26, 26)
  bola.cornerRadius = 13
  bola.backgroundColor = cor
  bola.centerAlignContent()
  simbolo(bola, icone, 13, Color.white())
  l.addSpacer(8)
  const t = l.addStack()
  t.layoutVertically()
  texto(t, nome, 11, SUAVE)
  texto(t, valor, 14, TEXTO, 'medio')
}
function montar(r, tamanho) {
  const w = new ListWidget(), largo = tamanho !== 'small', c = comparacao(r)
  w.backgroundColor = FUNDO
  w.url = ENDERECO
  w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000)
  const rodape = (pai) => texto(pai, r.atencao ? 'Abra o painel: há um aviso' : `Dados de ${r.lidoEm ? hora(r.lidoEm) : 'nunca'}`, 10, r.atencao ? LARANJA : SUAVE)
  if (!r.valores) {
    cabecalho(w)
    w.addSpacer()
    texto(w, 'Saiu da conta no mês', 12, SUAVE)
    texto(w, c.frase, largo ? 28 : 21, c.cor, 'forte')
    texto(w, c.resto, 12, SUAVE)
    w.addSpacer()
    texto(w, 'Toque para abrir com senha', 11, SUAVE)
    rodape(w)
    return w
  }
  const quadro = largo ? w.addStack() : w, lado = largo ? quadro.addStack() : w
  if (largo) { quadro.centerAlignContent(); lado.layoutVertically() }
  cabecalho(lado)
  lado.addSpacer()
  texto(lado, 'Quanto tenho hoje', 12, SUAVE)
  texto(lado, dinheiro(r.total), largo ? 25 : 21, TEXTO, 'forte')
  lado.addSpacer(3)
  texto(lado, `Saiu ${dinheiro(r.saiu)} no mês`, 11, SUAVE)
  tendencia(lado, c, 11)
  lado.addSpacer()
  rodape(lado)
  if (!largo) return w
  quadro.addSpacer()
  const dir = quadro.addStack()
  dir.layoutVertically()
  linha(dir, 'building.columns.fill', AZUL, 'Em conta', dinheiro(r.conta), 'saldos')
  dir.addSpacer(9)
  linha(dir, 'chart.line.uptrend.xyaxis', VERDE, 'Investido', dinheiro(r.investido), 'investimentos')
  dir.addSpacer(9)
  linha(dir, 'creditcard.fill', r.vencida ? LARANJA : ROXO, r.vence ? `Fatura, ${r.vencida ? 'venceu' : 'vence'} ${r.vence.slice(8)}/${r.vence.slice(5, 7)}` : 'Próxima fatura', dinheiro(r.fatura), 'cartoes')
  return w
}
/** Traço fino entre as partes do widget grande. */
function traco(w) {
  w.addSpacer()
  const l = w.addStack()
  l.size = new Size(larguraUtil(), 1)
  l.backgroundColor = par('#d1d1d6', '#3a3a3c')
  w.addSpacer()
}
/** Tudo num widget só, no tamanho grande. Cada parte abre a tela dela. */
function tudo(r) {
  const w = base(r, 'resumo'), c = comparacao(r), k = r.contas, larg = larguraUtil(), meia = Math.floor((larg - 12) / 2)
  const parte = (pai, tela, largura) => { const p = pai.addStack(); p.url = `${ENDERECO}/#${tela}`; if (largura) p.size = new Size(largura, 0); return p }
  const contasDoMes = (pai, largura) => {
    const p = parte(pai, 'contas', largura), q = p.addStack(), falta = k.itens?.find((x) => x.situacao === 'falta')
    p.centerAlignContent()
    q.size = new Size(46, 46)
    q.centerAlignContent()
    q.backgroundImage = anel(k.total ? k.pagas / k.total : 0, 46, 5)
    texto(q, String(k.pagas), 14, TEXTO, 'forte')
    texto(q, `/${k.total}`, 10, SUAVE, 'medio')
    p.addSpacer(9)
    const t = p.addStack()
    t.layoutVertically()
    texto(t, 'Contas do mês', 11, SUAVE)
    texto(t, k.faltam ? (k.faltam === 1 && falta ? `Falta ${falta.nome}` : `Falta${k.faltam > 1 ? 'm' : ''} ${k.faltam}`) : k.total && k.pagas === k.total ? 'Tudo pago' : 'Nada atrasado', 13, k.faltam ? LARANJA : k.total && k.pagas === k.total ? VERDE : TEXTO, 'medio')
    p.addSpacer()
  }
  cabecalho(w, 'chart.pie.fill', 'Finanças', r.atencao ? 'Abra o painel: há um aviso' : `Dados de ${r.lidoEm ? hora(r.lidoEm) : 'nunca'}`, r.atencao).size = new Size(larg, 0)
  w.addSpacer()
  if (!r.valores) {
    texto(w, 'Saiu da conta no mês', 12, SUAVE)
    texto(w, c.frase, 30, c.cor, 'forte')
    texto(w, c.resto, 12, SUAVE)
    traco(w)
    contasDoMes(w)
    traco(w)
    texto(w, 'Toque para abrir com senha', 12, SUAVE)
    w.addSpacer()
    return w
  }
  const topo = w.addStack(), total = parte(topo, 'saldos', meia + 22), mes = parte(topo, 'gastos', larg - meia - 34)
  for (const x of [total, mes]) x.layoutVertically()
  texto(total, 'Quanto tenho hoje', 11, SUAVE)
  texto(total, dinheiro(r.total), 23, TEXTO, 'forte')
  texto(total, `Investido ${dinheiro(r.investido)}`, 11, SUAVE)
  topo.addSpacer(12)
  texto(mes, 'Saiu da conta no mês', 11, SUAVE)
  texto(mes, dinheiro(r.saiu), 17, TEXTO, 'medio')
  mes.addSpacer(3)
  tendencia(mes, c, 11)
  traco(w)
  const meio = w.addStack()
  meio.centerAlignContent()
  contasDoMes(meio, meia)
  meio.addSpacer(12)
  const f = parte(meio, 'cartoes', meia)
  f.layoutVertically()
  texto(f, r.vence ? `Fatura, ${r.vencida ? 'venceu' : 'vence'} ${diaMes(r.vence)}` : 'Próxima fatura', 11, r.vencida ? LARANJA : SUAVE)
  texto(f, dinheiro(r.fatura), 17, TEXTO, 'medio')
  traco(w)
  const g = parte(w, 'gastos')
  g.layoutVertically()
  const tg = g.addStack()
  tg.size = new Size(larg, 0)
  texto(tg, `Gastos de ${MESES[Number(r.gastos.mes.slice(5)) - 1]}`, 12, TEXTO, 'medio')
  tg.addSpacer()
  texto(tg, dinheiro(r.gastos.total), 12, SUAVE)
  if (r.gastos.itens.length) { g.addSpacer(6); partesDoGasto(g, r.gastos, larg, true) }
  traco(w)
  const a = r.assinaturas, s = parte(w, 'assinaturas'), nomes = [...a.itens.map((x) => x.nome), ...(a.outras?.nomes || [])].slice(0, 6), n = a.itens.length + (a.outras?.n || 0)
  s.centerAlignContent()
  s.size = new Size(larg, 0)
  const ts = s.addStack()
  ts.layoutVertically()
  texto(ts, n === 1 ? '1 assinatura' : `${n} assinaturas`, 11, SUAVE)
  texto(ts, `${dinheiro(a.total)} por mês`, 13, TEXTO, 'medio')
  s.addSpacer()
  nomes.forEach((x, i) => { if (i) s.addSpacer(5); logo(s, x, 23) })
  return w
}

// ---- contas, cartões, gastos e assinaturas ----
const LOJA = 'https://is1-ssl.mzstatic.com/image/thumb/', FIM = '/120x120bb.jpg'
// Ícones públicos da App Store. Sem ícone, ou sem internet, entra a inicial do nome.
const ICONES = {
  Netflix: 'Purple221/v4/e0/ae/ba/e0aebafc-ce8d-c03a-24e2-4170b869db28/AppIcon-0-0-1x_U007epad-0-1-0-sRGB-0-85-220.png',
  Spotify: 'Purple221/v4/b6/7e/e9/b67ee97c-2d08-5e8d-b010-730e05436421/AppIcon-0-0-1x_U007epad-0-1-0-0-85-220.png',
  'YouTube Premium': 'Purple221/v4/cf/ba/d3/cfbad38b-4063-8c53-7905-955799cb51fa/logo_youtube_2024_q4_color-0-0-1x_U007emarketing-0-0-0-7-0-0-0-85-220.png',
  'Apple TV': 'Purple211/v4/a2/74/61/a274610a-1537-0429-df1b-afacfad5a478/tvCalistoga-0-0-1x_U007epad-0-1-0-sRGB-85-220.png',
  'Amazon Prime': 'Purple221/v4/59/0a/6d/590a6d18-0257-618a-2ef8-cf4e30ae57fc/AppIcon-0-0-1x_U007epad-0-1-0-0-85-220.png',
  Wellhub: 'Purple211/v4/74/a7/f6/74a7f65d-f7b9-80d4-284e-e49120eafd27/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png',
  Claude: 'Purple211/v4/c5/0b/08/c50b0874-fc39-c053-d8b2-746cdf69d982/AppIcon-0-0-1x_U007epad-0-0-0-1-0-0-85-220.png',
  Itaú: 'Purple221/v4/28/04/27/28042738-3ba7-980a-e3dd-e2741c39157e/Varejo-AppIcon-0-0-1x_U007epad-0-1-0-0-85-220.png',
  Nubank: 'Purple211/v4/1f/33/53/1f3353c9-ebc1-8246-ea27-555aa485ddac/AppIcon-0-0-1x_U007emarketing-0-7-0-85-220.png',
  'C6 Bank': 'Purple211/v4/52/3c/a8/523ca853-83f2-6194-128d-55913ca1f71e/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.jpeg',
  Claro: 'Purple211/v4/1c/f8/56/1cf856c4-1169-5f69-f0d0-fe147eb7cb57/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png',
  Enel: 'Purple211/v4/27/64/4f/27644f3f-cc10-f591-f6bb-a3662529a224/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png',
  Sabesp: 'Purple221/v4/04/48/7a/04487a27-433c-3828-a703-0b1aa1e21f4e/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.jpeg',
  'Caixa Habitação': 'Purple211/v4/1e/24/a4/1e24a410-1cfd-283b-7532-b92ebf3e6b7b/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png',
}
const logos = {}, semFatura = (n) => n.replace(/^Fatura /, '')
/** Guarda o ícone no iPhone: baixa uma vez e não atrasa as próximas atualizações. */
async function baixarLogos(nomes) {
  const fm = FileManager.local()
  await Promise.all([...new Set(nomes.map(semFatura))].filter((n) => ICONES[n]).map(async (n) => {
    try {
      const arq = fm.joinPath(fm.cacheDirectory(), `financas-${n.replace(/\W/g, '')}.png`)
      if (fm.fileExists(arq)) { logos[n] = fm.readImage(arq); if (logos[n]) return }
      const req = new Request(LOJA + ICONES[n] + FIM)
      req.timeoutInterval = 8
      logos[n] = await req.loadImage()
      fm.writeImage(arq, logos[n])
    } catch { delete logos[n] }
  }))
}
function logo(pai, n, t) {
  const nome = semFatura(n)
  if (logos[nome]) {
    const x = pai.addImage(logos[nome])
    x.imageSize = new Size(t, t)
    x.cornerRadius = t * 0.24
    return
  }
  const q = pai.addStack()
  q.size = new Size(t, t)
  q.cornerRadius = t * 0.24
  q.centerAlignContent()
  if (nome === 'iCloud+') { q.backgroundColor = par('#e9eef6', '#ffffff'); simbolo(q, 'icloud.fill', t * 0.66, new Color('#3b9bff')); return }
  q.backgroundColor = par('#8e8e93', '#636366')
  texto(q, nome.slice(0, 1).toUpperCase(), t * 0.5, Color.white(), 'medio')
}
/** Pastinha com até quatro ícones pequenos, para as assinaturas que não couberam. */
function pasta(pai, nomes, t) {
  const q = pai.addStack(), m = Math.floor(t * 0.37)
  q.size = new Size(t, t)
  q.cornerRadius = t * 0.24
  q.backgroundColor = par('#d1d1d6', '#48484a')
  q.layoutVertically()
  q.setPadding(3, 3, 3, 3)
  for (let i = 0; i < nomes.length; i += 2) {
    if (i) q.addSpacer(1)
    const l = q.addStack()
    nomes.slice(i, i + 2).forEach((n, k) => { if (k) l.addSpacer(1); logo(l, n, m) })
    l.addSpacer()
  }
  q.addSpacer()
}
/** Largura útil do widget médio, com folga: cada iPhone tem a sua. */
function larguraUtil() {
  const t = Device.screenSize()
  return Math.floor(Math.min(t.width, t.height) * 0.84) - 34
}
function base(r, tela) {
  const w = new ListWidget()
  w.backgroundColor = FUNDO
  w.url = `${ENDERECO}/#${tela}`
  w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000)
  w.setPadding(15, 16, 15, 16)
  return w
}
const diaMes = (d) => `${d.slice(8)}/${d.slice(5, 7)}`
function anel(parte, t, esp) {
  const e = 3, d = new DrawContext(), c = (t * e) / 2, r = c - (esp * e) / 2, n = 240
  d.size = new Size(t * e, t * e)
  d.opaque = false
  d.respectScreenScale = false
  d.setStrokeColor(new Color('#8e8e93', 0.3))
  d.setLineWidth(esp * e)
  d.strokeEllipse(new Rect(c - r, c - r, 2 * r, 2 * r))
  d.setFillColor(new Color('#34c759'))
  for (let i = 0; parte > 0 && i <= n * parte; i++) {
    const a = (i / n) * 2 * Math.PI
    d.fillEllipse(new Rect(c + r * Math.sin(a) - (esp * e) / 2, c - r * Math.cos(a) - (esp * e) / 2, esp * e, esp * e))
  }
  return d.getImage()
}
function contas(r, largo) {
  const c = r.contas, w = base(r, 'contas'), falta = c.itens?.find((x) => x.situacao === 'falta'), vence = c.itens?.find((x) => x.situacao === 'vence')
  if (largo && c.itens?.length) {
    cabecalho(w, 'checkmark.circle.fill', 'Contas do mês', `${c.pagas} de ${c.total} pagas`, r.atencao)
    for (const x of c.itens) {
      w.addSpacer()
      const l = w.addStack()
      l.centerAlignContent()
      logo(l, x.nome, 27)
      l.addSpacer(9)
      const t = l.addStack()
      t.layoutVertically()
      texto(t, x.nome, 13, TEXTO, 'medio')
      texto(t, x.situacao === 'paga' ? `Paga em ${diaMes(x.data)}` : x.situacao === 'falta' ? `Era dia ${Number(x.data.slice(8))} e não apareceu` : `Esperada no dia ${Number(x.data.slice(8))}`, 11, x.situacao === 'paga' ? VERDE : x.situacao === 'falta' ? LARANJA : SUAVE)
      l.addSpacer()
      texto(l, `${x.situacao === 'paga' || x.nome.startsWith('Fatura ') ? '' : '≈ '}${dinheiro(x.valor)}`, 13, SUAVE)
    }
    return w
  }
  cabecalho(w, 'checkmark.circle.fill', 'Contas', '', r.atencao)
  w.addSpacer()
  const meio = w.addStack()
  meio.addSpacer()
  const q = meio.addStack()
  q.size = new Size(74, 74)
  q.centerAlignContent()
  q.backgroundImage = anel(c.total ? c.pagas / c.total : 0, 74, 8)
  texto(q, String(c.pagas), 21, TEXTO, 'forte')
  texto(q, `/${c.total}`, 14, SUAVE, 'medio')
  meio.addSpacer()
  w.addSpacer()
  const pe = w.addStack()
  pe.addSpacer()
  if (c.faltam) texto(pe, c.faltam === 1 && falta ? `Falta ${falta.nome}` : c.faltam === 1 ? 'Falta 1' : `Faltam ${c.faltam}`, 11, LARANJA, 'medio')
  else if (c.pagas < c.total) texto(pe, vence ? `Vem aí: ${vence.nome}` : 'Nada atrasado', 11, SUAVE, 'medio')
  else texto(pe, c.total ? 'Tudo pago' : 'Sem contas ainda', 11, c.total ? VERDE : SUAVE, 'medio')
  pe.addSpacer()
  return w
}
function cartoes(r) {
  const w = base(r, 'cartoes')
  cabecalho(w, 'creditcard.fill', 'Cartões', '', r.atencao)
  w.addSpacer()
  texto(w, r.vence ? `Fatura, ${r.vencida ? 'venceu' : 'vence'} ${diaMes(r.vence)}` : 'Próxima fatura', 12, r.vencida ? LARANJA : SUAVE)
  texto(w, dinheiro(r.fatura), 21, TEXTO, 'forte')
  w.addSpacer()
  const l = w.addStack()
  l.centerAlignContent()
  for (const b of r.cartoes.bancos.slice(0, 3)) { logo(l, b, 22); l.addSpacer(6) }
  texto(l, r.cartoes.n === 1 ? '1 cartão' : `${r.cartoes.n} cartões`, 11, SUAVE)
  return w
}
const CORES = ['#007aff', '#34c759', '#ff9500', '#af52de'], CINZA = '#aeaeb2'
function gastos(r, largo) {
  const g = r.gastos, w = base(r, 'gastos')
  cabecalho(w, 'chart.bar.fill', largo ? `Gastos de ${MESES[Number(g.mes.slice(5)) - 1]}` : 'Gastos', '', r.atencao)
  w.addSpacer()
  texto(w, dinheiro(g.total), largo ? 25 : 20, TEXTO, 'forte')
  if (!g.itens.length) { w.addSpacer(); texto(w, 'Nenhum gasto ainda neste mês', 12, SUAVE); return w }
  w.addSpacer(largo ? 7 : 6)
  partesDoGasto(w, g, largo ? larguraUtil() : 124, largo)
  return w
}
/** A barra dividida por categoria e a legenda dela. */
function partesDoGasto(w, g, larg, largo) {
  const cor = (x, i) => new Color(x.nome === 'Outros' ? CINZA : CORES[i]), total = g.itens.reduce((a, x) => a + x.valor, 0)
  const e = 3, d = new DrawContext(), alt = largo ? 13 : 10, vao = 1.5
  d.size = new Size(larg * e, alt * e)
  d.opaque = false
  d.respectScreenScale = false
  let x = 0
  g.itens.forEach((it, i) => {
    const l = (it.valor / total) * (larg - vao * (g.itens.length - 1))
    d.setFillColor(cor(it, i))
    d.fillRect(new Rect(x * e, 0, l * e, alt * e))
    x += l + vao
  })
  const barra = w.addImage(d.getImage())
  barra.imageSize = new Size(larg, alt)
  barra.cornerRadius = alt * 0.36
  w.addSpacer(largo ? 9 : 7)
  const quadro = w.addStack(), nota = (pai, it, i) => {
    const l = pai.addStack()
    l.centerAlignContent()
    const p = l.addStack()
    p.size = new Size(8, 8)
    p.cornerRadius = 4
    p.backgroundColor = cor(it, i)
    l.addSpacer(6)
    texto(l, it.nome, largo ? 12 : 11)
    l.addSpacer()
    texto(l, dinheiro(it.valor).replace('R$ ', ''), largo ? 12 : 11, SUAVE)
  }
  // Duas colunas no médio: 1º e 3º à esquerda, 2º e 4º à direita. No pequeno, só os dois maiores.
  const colunas = largo ? [[0, 2], [1, 3]] : [[0, 1]]
  colunas.forEach((ks, k) => {
    if (k) quadro.addSpacer(16)
    const col = quadro.addStack()
    col.layoutVertically()
    col.size = new Size(largo ? (larg - 16) / 2 : larg, 0)
    ks.filter((n) => g.itens[n]).forEach((n, z) => { if (z) col.addSpacer(5); nota(col, g.itens[n], n) })
  })
}
function assinaturas(r, largo) {
  const a = r.assinaturas, w = base(r, 'assinaturas'), escondidas = largo ? a.outras : null, n = a.itens.length + (a.outras?.n || 0)
  cabecalho(w, 'arrow.triangle.2.circlepath', 'Assinaturas', largo ? `${dinheiro(a.total)} por mês` : '', r.atencao)
  if (!n) { w.addSpacer(); texto(w, 'Nenhuma cobrança recente', 12, SUAVE); w.addSpacer(); return w }
  const celula = (pai, nome, valor, ts, dentro) => {
    const l = pai.addStack()
    l.centerAlignContent()
    if (dentro) pasta(l, dentro, ts)
    else logo(l, nome, ts)
    l.addSpacer(8)
    const t = l.addStack()
    t.layoutVertically()
    texto(t, nome, 11, SUAVE)
    texto(t, dinheiro(valor), largo ? 14 : 13, TEXTO, 'medio')
    l.addSpacer()
  }
  if (!largo) {
    for (const x of a.itens.slice(0, 2)) { w.addSpacer(); celula(w, x.nome, x.valor, 26) }
    w.addSpacer()
    texto(w, `${n === 1 ? '1 assinatura' : `${n} no total`}, ${dinheiro(a.total)}`, 10, SUAVE)
    return w
  }
  const itens = [...a.itens, ...(escondidas ? [{ nome: 'Outras assinaturas', valor: escondidas.valor, dentro: escondidas.nomes }] : [])], larg = (larguraUtil() - 10) / 2
  for (let i = 0; i < itens.length; i += 2) {
    w.addSpacer()
    const l = w.addStack()
    for (const [k, x] of itens.slice(i, i + 2).entries()) {
      if (k) l.addSpacer(10)
      const c = l.addStack()
      c.size = new Size(larg, 0)
      celula(c, x.nome, x.valor, 27, x.dentro)
    }
  }
  return w
}
function semValores(r, icone, titulo, tela) {
  const w = base(r, tela)
  cabecalho(w, icone, titulo, '', r.atencao)
  w.addSpacer()
  texto(w, 'Valores escondidos', 14, TEXTO, 'medio')
  texto(w, 'Toque para abrir', 11, SUAVE)
  w.addSpacer()
  return w
}
/** Sem um tipo conhecido, mostra o saldo; no tamanho grande, tudo junto. */
async function escolher(r, tipo, tamanho) {
  const largo = tamanho !== 'small'
  if (!NOMES[tipo] && tamanho === 'large' && r.contas) {
    if (r.valores) await baixarLogos([...r.assinaturas.itens.map((x) => x.nome), ...(r.assinaturas.outras?.nomes || [])])
    return tudo(r)
  }
  if (!NOMES[tipo]) return montar(r, tamanho)
  if (!r.contas) throw new Error('Publique o painel de novo para usar este widget.')
  if (tipo === 'contas') { await baixarLogos((largo && r.contas.itens || []).map((x) => x.nome)); return contas(r, largo) }
  if (!r.valores) return semValores(r, ...{ cartoes: ['creditcard.fill', 'Cartões', 'cartoes'], gastos: ['chart.bar.fill', 'Gastos', 'gastos'], assinaturas: ['arrow.triangle.2.circlepath', 'Assinaturas', 'assinaturas'] }[tipo])
  if (tipo === 'gastos') return gastos(r, largo)
  await baixarLogos(tipo === 'cartoes' ? r.cartoes.bancos : [...r.assinaturas.itens.map((x) => x.nome), ...(r.assinaturas.outras?.nomes || [])])
  return tipo === 'cartoes' ? cartoes(r) : assinaturas(r, largo)
}
function falha(e) {
  const w = new ListWidget()
  w.backgroundColor = FUNDO
  w.url = ENDERECO
  cabecalho(w)
  w.addSpacer(4)
  const t = texto(w, `Não consegui atualizar. ${e.message}`, 12, SUAVE)
  t.lineLimit = 4
  return w
}

// ---- instalação e atualização ----
const NOMES = { contas: 'Finanças Contas', cartoes: 'Finanças Cartões', gastos: 'Finanças Gastos', assinaturas: 'Finanças Assinaturas' }
const simples = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
const ehMeu = (t) => /Finanças: widgets? para o aplicativo Scriptable/.test(t)
/**
 * A pasta onde o Scriptable guarda os scripts, no iCloud ou só no iPhone. Script recém-colado ainda não existe em disco:
 * perguntar por ele ao iPhone dá erro, então vale o caminho; sem ele, a pasta que já tem scripts.
 */
function lugar() {
  const opcoes = [], limpo = (c) => String(c || '').replace(/^\/private/, ''), meu = limpo(module.filename)
  for (const abrir of [() => FileManager.iCloud(), () => FileManager.local()]) try { const fm = abrir(); opcoes.push({ fm, dir: fm.documentsDirectory() }) } catch { /* iCloud desligado */ }
  const temScripts = ({ fm, dir }) => { try { return fm.listContents(dir).some((n) => /\.js(\.icloud)?$/.test(n)) } catch { return false } }
  return opcoes.find((o) => meu.startsWith(limpo(o.dir))) || opcoes.find(temScripts) || opcoes[0]
}
/** O código mais novo, já com o endereço e o código de leitura deste iPhone. */
async function codigoNovo() {
  const req = new Request(`${ENDERECO}/api/widget-script`)
  req.headers = { Authorization: `Bearer ${CODIGO}` }
  req.timeoutInterval = 20
  const t = await req.loadString()
  if (req.response.statusCode !== 200 || !ehMeu(t) || !t.includes(CODIGO)) throw new Error('O painel não mandou o código dos widgets. Copie de novo no fim da tela Resumo.')
  return t
}
/** Cria um script para cada widget: no iPhone basta escolher pelo nome. Script seu com o mesmo nome não é apagado. */
async function instalar() {
  const { fm, dir } = lugar(), codigo = await codigoNovo(), pulados = []
  for (const nome of ['Finanças', ...Object.values(NOMES)]) {
    const arq = fm.joinPath(dir, `${nome}.js`)
    if (fm.fileExists(arq)) {
      try { await fm.downloadFileFromiCloud(arq) } catch { /* já está no iPhone */ }
      let antigo = ''
      try { antigo = fm.readString(arq) } catch { /* não deu para ler: não arrisco apagar */ }
      if (!ehMeu(antigo)) { pulados.push(nome); continue }
    }
    fm.writeString(arq, codigo)
  }
  return pulados
}
/** O painel mudou: este script se troca pelo novo, que vale na próxima atualização do widget. */
async function atualizar(r) {
  if (!r?.versao || r.versao === VERSAO) return
  try { const novo = await codigoNovo(); lugar().fm.writeString(module.filename, novo) } catch { /* fica o atual, que continua funcionando */ }
}

// O widget sai do nome do script. A palavra em Parameter, para quem já usa, vale mais.
const nomeDoScript = simples(Script.name())
let tipo = simples(args.widgetParameter) || Object.keys(NOMES).find((k) => nomeDoScript.includes(k)) || '', tamanho = config.widgetFamily || 'medium'
if (!config.runsInWidget) {
  // Aberto dentro do Scriptable: instala os widgets e mostra uma prévia.
  const TIPOS = [['Tudo num só (grande)', '', 'large'], ['Saldo', '', 'medium'], ['Contas', 'contas', 'small'], ['Cartões', 'cartoes', 'small'], ['Gastos', 'gastos', 'medium'], ['Assinaturas', 'assinaturas', 'medium']], a = new Alert()
  try {
    const pulados = await instalar()
    a.title = 'Widgets instalados'
    a.message = `Na tela do iPhone, adicione um widget do Scriptable, segure nele, toque em Editar Widget e escolha o script Finanças. No tamanho grande, ele mostra tudo.${pulados.length ? ` Já havia outro script chamado ${pulados.join(' e ')}: não mexi nele.` : ''} Quer ver uma prévia?`
  } catch (e) {
    a.title = 'Não consegui instalar'
    a.message = `${e.message} Os widgets funcionam mesmo assim: dê o nome Finanças a este script e escolha-o no widget.`
  }
  for (const [nome] of TIPOS) a.addAction(nome)
  a.addCancelAction('Fechar')
  const n = await a.presentSheet()
  tipo = n < 0 ? null : TIPOS[n][1]
  tamanho = n < 0 ? tamanho : TIPOS[n][2]
}
if (tipo !== null) {
  let widget, r
  try { r = await buscar(); widget = await escolher(r, tipo, tamanho) } catch (e) { widget = falha(e) }
  if (config.runsInWidget) { Script.setWidget(widget); await atualizar(r) } else await (tamanho === 'small' ? widget.presentSmall() : tamanho === 'large' ? widget.presentLarge() : widget.presentMedium())
}
Script.complete()
