// Leitura da API da Pluggy (só leitura: este piloto não movimenta dinheiro).
const BASE = 'https://api.pluggy.ai'

async function chamar(caminho, opcoes = {}, prazo, tentativa = 0) {
  let r
  // Cada pedido tem 15 s; a leitura toda tem um prazo. Um banco parado não pode derrubar os outros.
  try { r = await fetch(BASE + caminho, { ...opcoes, signal: AbortSignal.any([AbortSignal.timeout(15_000), prazo]) }) } catch (e) { throw new Error(e.name === 'TimeoutError' ? 'A Pluggy demorou demais para responder.' : 'Não consegui falar com a Pluggy.') }
  if ((r.status === 429 || r.status >= 500) && tentativa < 3) {
    const espera = Number(r.headers.get('retry-after')) || 2 ** tentativa
    await new Promise((ok) => setTimeout(ok, Math.min(espera, 5) * 1000))
    return chamar(caminho, opcoes, prazo, tentativa + 1)
  }
  const corpo = await r.json().catch(() => ({}))
  if (!r.ok) {
    const cod = corpo.codeDescription || corpo.message || ''
    if (cod === 'CLIENT_SECRET_EXPIRED') throw new Error('O Client Secret venceu. Gere outro no Meu Pluggy, abra o Configurar, opção 2, e cole.')
    if (caminho === '/auth') throw new Error(`A Pluggy recusou as credenciais (${r.status}). Confira o Client ID e o Client Secret e abra o Configurar de novo.`)
    throw new Error(`Pluggy respondeu ${r.status} em ${caminho.split('?')[0]} ${cod}`.trim())
  }
  return corpo
}

export async function baixarTudo({ clientId, clientSecret, itemIds }, antigas = [], prazoMs = 50_000) {
  const prazo = AbortSignal.timeout(prazoMs)
  // Aplicação encerrada não muda mais: os movimentos já lidos servem.
  const prontos = new Map(antigas.flatMap((c) => c.investimentos || []).filter((i) => i.status === 'TOTAL_WITHDRAWAL' && i.movimentos?.some((m) => m.type === 'SELL')).map((i) => [i.id, i.movimentos]))
  const { apiKey } = await chamar('/auth', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, clientSecret }),
  }, prazo)
  const get = (c) => chamar(c, { headers: { 'X-API-KEY': apiKey } }, prazo)
  const paginado = async (caminho) => {
    const out = []
    for (let page = 1; ; page++) {
      const r = await get(`${caminho}&page=${page}&pageSize=500`)
      out.push(...(r.results || []))
      if (page >= (r.totalPages || 1)) return out
    }
  }
  // Um banco com problema não derruba os outros: o erro fica registrado nele.
  return Promise.all(itemIds.map(async (itemId) => {
    const id = encodeURIComponent(itemId)
    try {
      const item = await get(`/items/${id}`)
      const contas = []
      for (const conta of await paginado(`/accounts?itemId=${id}`)) {
        const cid = encodeURIComponent(conta.id)
        const transacoes = []
        let prox = `?accountId=${cid}`
        while (prox) {
          const r = await get(`/v2/transactions${prox}`)
          transacoes.push(...(r.results || []))
          prox = r.next || null
        }
        let faturas = []
        // fatura é complemento: nem todo banco entrega
        if (conta.type === 'CREDIT') faturas = await paginado(`/bills?accountId=${cid}`).catch(() => [])
        contas.push({ conta, transacoes, faturas })
      }
      // null = não deu para ler agora; a junção mantém a posição anterior
      const investimentos = await paginado(`/investments?itemId=${id}`).catch(() => null)
      // aplicações e resgates de cada investimento; também null se não der para ler agora
      const fila = [...(investimentos || [])]
      await Promise.all([1, 2, 3, 4].map(async () => { for (let i; (i = fila.shift());) i.movimentos = (i.status === 'TOTAL_WITHDRAWAL' && prontos.get(i.id)) || await paginado(`/investments/${encodeURIComponent(i.id)}/transactions?`).catch(() => null) }))
      return { itemId, item, contas, investimentos }
    } catch (e) { return { itemId, erro: e.message, contas: [] } }
  }))
}

/** Mesma conta no banco, ainda que a Pluggy tenha trocado o id (acontece ao reconectar o banco). */
const identidade = ({ conta: a }) => { const n = a.bankData?.transferNumber || a.number; return n ? [a.type, a.subtype, n, a.type === 'CREDIT' ? a.name : '', a.taxNumber].join('|') : null }

/**
 * Junta a leitura nova com a guardada. A Pluggy entrega até 12 meses: o que é
 * mais antigo que a leitura nova fica preservado. Conexão que falhou, ou que
 * voltou sem contas (autorização vencida), mantém o que já havia.
 * Conta ou banco que deixou de vir fica guardado como inativo: sai das somas, mas não perde o histórico.
 */
export function juntar(antigas = [], novas, agora = new Date().toISOString()) {
  const velha = new Map(antigas.map((c) => [c.itemId, c])), limite = new Date(Date.parse(agora) - 366 * 864e5).toISOString()
  const falhou = (n) => n.erro || (!n.contas.length && velha.get(n.itemId)?.contas?.length)
  const vivos = new Set(novas.flatMap((n) => (falhou(n) ? velha.get(n.itemId)?.contas || [] : n.contas).map((c) => c.conta.id)))
  const orfas = new Map(antigas.flatMap((c) => c.contas).filter((c) => !vivos.has(c.conta.id)).map((c) => [c.conta.id, c]))
  const out = novas.map((n) => {
    const v = velha.get(n.itemId)
    if (falhou(n)) return { ...(v || { itemId: n.itemId, contas: [] }), inativa: false, item: n.item || v?.item, erro: n.erro || 'O banco não devolveu contas. Pode ser preciso renovar a autorização no Meu Pluggy.' }
    const contas = n.contas.map((c) => {
      let ant = v?.contas.find((x) => x.conta.id === c.conta.id)
      if (!ant && identidade(c)) { ant = [...orfas.values()].find((x) => identidade(x) === identidade(c)); if (ant) orfas.delete(ant.conta.id) }
      if (!ant) return c
      const idsAntigos = [...new Set([...(ant.idsAntigos || []), ant.conta.id])].filter((id) => id !== c.conta.id), comIds = idsAntigos.length ? { idsAntigos } : {}
      const novos = new Set(c.transacoes.map((t) => t.id)), inicio = c.transacoes.reduce((m, t) => (t.date < m ? t.date : m), '9999')
      // Um lançamento avulso muito antigo não pode apagar o histórico que veio depois dele.
      const corte = inicio > limite ? inicio : limite, primeira = c.faturas.reduce((m, f) => (f.dueDate < m ? f.dueDate : m), '9999')
      return {
        ...c, ...comIds,
        transacoes: c.transacoes.length ? [...ant.transacoes.filter((t) => t.date < corte && !novos.has(t.id)), ...c.transacoes] : ant.transacoes,
        faturas: [...ant.faturas.filter((f) => f.dueDate < primeira), ...c.faturas],
      }
    })
    for (const x of v?.contas || []) if (orfas.has(x.conta.id)) contas.push({ ...x, conta: { ...x.conta, inativa: true } })
    const investimentos = (n.investimentos ?? v?.investimentos ?? []).map((i) => (i.movimentos ? i : { ...i, movimentos: v?.investimentos?.find((x) => x.id === i.id)?.movimentos || [] }))
    return { itemId: n.itemId, item: n.item, contas, investimentos, investimentosFalhou: n.investimentos === null, lidoEm: agora }
  })
  const ids = new Set(novas.map((n) => n.itemId))
  for (const c of antigas) if (!ids.has(c.itemId)) { const contas = c.contas.filter((x) => orfas.has(x.conta.id)); if (contas.length) out.push({ ...c, contas, inativa: true, erro: null }) }
  return out
}

export function credenciais(e) {
  const itemIds = [...new Set((e.PLUGGY_ITEM_IDS || '').split(',').map((s) => s.trim()).filter(Boolean))]
  return { clientId: e.PLUGGY_CLIENT_ID, clientSecret: e.PLUGGY_CLIENT_SECRET, itemIds, ok: !!(e.PLUGGY_CLIENT_ID && e.PLUGGY_CLIENT_SECRET && itemIds.length) }
}
