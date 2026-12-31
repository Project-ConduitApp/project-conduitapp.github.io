const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))
/** How far p has come between a and b, eased at both ends. */
const part = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t) }
const wide = () => innerWidth > 960
const svg = (name, attrs, parent) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  parent?.append(el)
  return el
}
const make = (name, cls, text) => { const el = document.createElement(name); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; return el }
const money = (n, digits = 2) => `$${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
/** Runs fn from 0 to 1. Returns a way to stop it. */
function tween(ms, fn) {
  if (!moving) { fn(1); return () => {} }
  const from = performance.now()
  let id = requestAnimationFrame(function step(now) {
    const t = clamp((now - from) / ms)
    fn(t)
    id = t < 1 ? requestAnimationFrame(step) : 0
  })
  return () => cancelAnimationFrame(id)
}
/** Changes the page, then slides everything in els from where it was. */
function slide(els, change, ms = 560) {
  const was = new Map(els.map((el) => [el, el.isConnected ? el.getBoundingClientRect() : null]))
  if (moving) for (const el of els) for (const a of el.getAnimations()) if (!(a instanceof CSSTransition)) a.cancel()
  change()
  if (!moving) return
  for (const [el, a] of was) {
    if (!el.isConnected) continue
    const b = el.getBoundingClientRect()
    if (!a) el.animate({ opacity: [0, 1], transform: ['translateY(14px)', 'none'] }, { duration: ms, easing: EASE })
    else if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) > 1) el.animate({ transform: [`translate(${a.left - b.left}px, ${a.top - b.top}px)`, 'none'] }, { duration: ms, easing: EASE })
  }
}
const press = (buttons, on) => buttons.forEach((b) => b.setAttribute('aria-pressed', b === on))
const roundTurn = (x1, y1, mid, x2, y2) => {
  const k = Math.min(12, Math.abs(y2 - y1) / 2) * Math.sign(y2 - y1 || 1)
  return `M${x1} ${y1}H${mid - 12}Q${mid} ${y1} ${mid} ${y1 + k}V${y2 - k}Q${mid} ${y2} ${mid + 12} ${y2}H${x2}`
}

/* ---- The copper conduit that runs down the page ---- */
const main = $('main'), pipe = $('#pipe'), plug = $('#plug')
let run = null, drawn = 0

/** Straight lengths and quarter bends, each knowing how long it is. */
function route(pts, bend) {
  const legs = []
  let at = pts[0]
  const add = (leg) => { leg.start = legs.length ? legs.at(-1).start + legs.at(-1).length : 0; legs.push(leg) }
  for (let i = 1; i < pts.length; i++) {
    const c = pts[i], n = pts[i + 1], len = Math.hypot(c[0] - at[0], c[1] - at[1])
    const ux = Math.sign(c[0] - at[0]), uy = Math.sign(c[1] - at[1])
    if (!n) { add({ a: at, b: c, length: len }); break }
    const far = Math.hypot(n[0] - c[0], n[1] - c[1]), r = Math.min(bend, len, far / 2)
    const a = [c[0] - ux * r, c[1] - uy * r], b = [c[0] + Math.sign(n[0] - c[0]) * r, c[1] + Math.sign(n[1] - c[1]) * r]
    add({ a: at, b: a, length: len - r })
    add({ a, b, r, o: [a[0] + b[0] - c[0], a[1] + b[1] - c[1]], length: r * Math.PI / 2, sweep: ux * Math.sign(n[1] - c[1]) - uy * Math.sign(n[0] - c[0]) > 0 ? 1 : 0 })
    at = b
  }
  return legs.filter((l) => l.length > .5)
}
function spot(legs, l) {
  const leg = legs.findLast((k) => k.start <= l) ?? legs[0], t = clamp((l - leg.start) / leg.length), { a, b, o } = leg
  if (!o) return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) }
  const c = Math.cos(t * Math.PI / 2), s = Math.sin(t * Math.PI / 2), u = [a[0] - o[0], a[1] - o[1]], v = [b[0] - o[0], b[1] - o[1]]
  return { x: o[0] + u[0] * c + v[0] * s, y: o[1] + u[1] * c + v[1] * s, turn: Math.atan2(-u[1] * s + v[1] * c, -u[0] * s + v[0] * c) }
}
/** The conduit never climbs, so a height finds the length that reaches it. */
function reach(y) {
  let lo = 0, hi = run.length
  if (spot(run.legs, hi).y <= y) return hi
  for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (spot(run.legs, mid).y <= y) lo = mid; else hi = mid }
  return lo
}

function layPipe() {
  const box = main.getBoundingClientRect(), w = box.width, small = !wide()
  const at = (el) => el.getBoundingClientRect().top - box.top
  const size = small ? 6 : 13, lane = small ? 13 : $('.hero .wrap').offsetLeft / 2, x = { left: lane, right: w - lane, end: w / 2 }
  const marks = $$('[data-pipe]'), top = $('.hero .wrap').offsetTop
  const above = small ? at(marks[0]) + 26 : Math.max(150, top + 26)
  const words = Math.max(...$$('h1 span').map((s) => { const r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect().right }))
  let cx = small ? w * .78 : Math.min(w - lane - 60, words + 74)
  const pts = [[w + 40, above], [cx, above]]
  for (const m of marks.slice(1)) { const y = at(m), to = x[m.dataset.pipe]; pts.push([cx, y], [to, y]); cx = to }
  pts.push([cx, at(plug) + 30])
  const key = pts.flat().map(Math.round).join()
  if (run?.key === key) return
  const legs = route(pts, small ? 18 : 58), length = legs.at(-1).start + legs.at(-1).length

  pipe.replaceChildren()
  const skin = [['#6f3013', size, 0], ['#b4562a', size * .82, 0], ['#dc8850', size * .42, -size * .14], ['#ffd9bd', size * .13, -size * .24]]
  for (const leg of legs) {
    const d = `M${leg.a}` + (leg.o ? `A${leg.r} ${leg.r} 0 0 ${leg.sweep} ${leg.b}` : `L${leg.b}`)
    leg.g = svg('g', { visibility: 'hidden' }, pipe)
    leg.shown = 0
    // One pixel more than the leg, so no gap shows between two of them.
    leg.tubes = skin.map(([stroke, width, off]) => svg('path', { d, stroke, 'stroke-width': width, transform: `translate(${off} ${off})`, 'stroke-dasharray': `${leg.length + 1} ${leg.length + 1}`, 'stroke-dashoffset': leg.length + 1 }, leg.g))
  }
  const joints = small ? [] : legs.filter((l) => l.o).flatMap((l) => [l.start, l.start + l.length]).map((l) => {
    const p = spot(legs, l), joint = svg('g', { class: 'joint loose', transform: `translate(${p.x} ${p.y}) rotate(${p.turn * 180 / Math.PI})` }, pipe), g = svg('g', {}, joint)
    svg('rect', { x: -9, y: -size * .72, width: 18, height: size * 1.44, rx: 2.5, fill: '#8a3f1b' }, g)
    svg('rect', { x: -9, y: -size * .5, width: 18, height: size * .62, rx: 2, fill: '#cf7a45' }, g)
    return { joint, l }
  })
  const glow = svg('radialGradient', { id: 'glow' }, svg('defs', {}, pipe))
  for (const [offset, color, alpha] of [[0, '#fff6ec', 1], [.25, '#ffc48f', .75], [1, '#ec9966', 0]]) svg('stop', { offset, 'stop-color': color, 'stop-opacity': alpha }, glow)
  const spark = svg('g', { visibility: 'hidden' }, pipe)
  svg('ellipse', { rx: size * 4.2, ry: size * 1.9, fill: 'url(#glow)' }, spark)
  const end = svg('g', {}, pipe)
  svg('ellipse', { rx: size * .24, ry: size * .5, fill: '#f3b48a' }, end)
  svg('ellipse', { rx: size * .15, ry: size * .34, fill: '#2a1207' }, end)
  run = { key, legs, length, joints, end, spark }
  drawn = Math.min(drawn, length)
}
const place = (el, p) => el.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.turn * 180 / Math.PI})`)

function drawPipe() {
  const { legs, length, joints, end } = run
  const bottom = scrollY + innerHeight >= root.scrollHeight - 4
  const goal = !moving || bottom ? length : reach(scrollY + innerHeight * .74)
  const left = goal - drawn
  drawn = !moving || Math.abs(left) < .6 ? goal : drawn + left * .13
  for (const leg of legs) {
    const shown = clamp((drawn - leg.start) / leg.length)
    if (shown === leg.shown) continue
    leg.shown = shown
    leg.g.setAttribute('visibility', shown > 0 ? 'visible' : 'hidden')
    for (const t of leg.tubes) t.setAttribute('stroke-dashoffset', shown === 1 ? 0 : (leg.length + 1) - leg.length * shown)
  }
  for (const j of joints) j.joint.classList.toggle('loose', drawn < j.l + 6)
  place(end, spot(legs, drawn))
  plug.classList.toggle('live', drawn > length - 6)
  return drawn !== goal
}

/* Current runs through the conduit while someone is reading. */
let sparkAt = null, sparkId = 0, sparkLast = 0, sparkDue = 0, awake = 0
function current(now) {
  if (document.hidden || now - awake > 9000 || !run) { sparkId = 0; run?.spark.setAttribute('visibility', 'hidden'); sparkAt = null; root.classList.add('idle'); return }
  const dt = Math.min(50, now - sparkLast)
  sparkLast = now
  if (sparkAt === null && now > sparkDue) sparkAt = reach(scrollY - 60)
  if (sparkAt !== null) {
    sparkAt += dt * 1.15
    const gone = sparkAt > drawn
    run.spark.setAttribute('visibility', gone ? 'hidden' : 'visible')
    if (gone) { sparkAt = null; sparkDue = now + 1700 } else place(run.spark, spot(run.legs, sparkAt))
  }
  sparkId = requestAnimationFrame(current)
}
const stir = () => { awake = performance.now(); root.classList.remove('idle'); if (moving) sparkId ||= requestAnimationFrame(current) }

/* ---- Contracts: three emails, each turned into a job ---- */
const FACTS = [
  [['Address', '14 Sycamore Road, Mountainside'], ['Work', 'New service, new panel, kitchen circuits'], ['Phone', '(908) 555-0163'], ['Client', 'Tom Brennan']],
  [['Address', '230 Elm Street, Westfield'], ['Work', 'Medical office fit-out, 4,200 sq ft'], ['Bid due', 'January 11 by 2:00 PM'], ['Client', 'Dana Whitlock, Harbor Point Builders']],
  [['Address', '600 Maple Court, Roselle Park'], ['Work', 'Detectors, GFCIs and exterior lights, 24\u00a0units'], ['Budget', '$15,000'], ['Client', 'Alicia Romero, Crestline']]
]
const reading = $('.reading'), mails = $$('.mail'), rows = $$('[data-fact]'), mailTabs = $$('[data-mail]'), wires = $('.wires', reading)
let mail = 0, links = [], stopMail = () => {}
const contracts = { p: moving ? 0 : 1, touched: false }
function layWires() {
  wires.replaceChildren()
  // Measure the email where it ends up, not while it is still sliding in.
  mails[mail].getAnimations().forEach((a) => a.finish())
  const marks = $$('mark', mails[mail])
  links = rows.map((fact, i) => ({ fact, mark: marks[i], wire: null, flow: null }))
  if (moving && wide()) {
    const o = wires.getBoundingClientRect(), edge = mails[mail].getBoundingClientRect().right - o.left
    links.forEach((f, i) => {
      const r = [...f.mark.getClientRects()].at(-1), t = f.fact.getBoundingClientRect(), x2 = t.left - o.left - 12
      const d = roundTurn(r.right - o.left - 6, r.bottom - o.top + 1, edge + (x2 - edge) * (.3 + .14 * i), x2, t.top + t.height / 2 - o.top)
      f.wire = svg('path', { d, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, wires)
      f.flow = svg('path', { d, class: 'flow', style: `animation-delay: ${-i * .45}s` }, wires)
    })
  }
  showMail(contracts.p)
}
function showMail(p) {
  contracts.p = p
  links.forEach(({ mark, fact, wire, flow }, i) => {
    const a = .04 + i * .2
    mark.style.setProperty('--on', `${part(p, a, a + .1) * 100}%`)
    wire?.setAttribute('stroke-dashoffset', 1 - part(p, a + .06, a + .19))
    flow?.classList.toggle('live', p > a + .24)
    fact.style.setProperty('--in', part(p, a + .14, a + .24))
  })
}
mailTabs.forEach((tab, i) => tab.addEventListener('click', () => {
  stopMail()
  contracts.touched = true
  press(mailTabs, tab)
  mails.forEach((m, k) => m.classList.toggle('on', k === i))
  mail = i
  rows.forEach((row, k) => { $('dt', row).textContent = FACTS[i][k][0]; $('dd', row).textContent = FACTS[i][k][1] })
  contracts.p = moving ? 0 : 1
  layWires()
  if (moving) mails[i].animate({ opacity: [0, 1], transform: ['translateX(-46px) rotate(-2.4deg)', 'none'] }, { duration: 520, easing: EASE })
  stopMail = tween(2300, (t) => showMail(t))
}))
const lit = (n) => {
  reading.classList.toggle('sure', n !== null)
  links.forEach((f, i) => { for (const el of [f.fact, f.mark, f.wire, f.flow]) el?.classList.toggle('lit', i === n) })
}
reading.addEventListener('pointerover', (e) => {
  stir()
  const el = e.target.closest('[data-fact], mark')
  lit(el && contracts.p > .9 ? +(el.dataset.fact ?? el.dataset.to) : null)
})
reading.addEventListener('pointerleave', () => lit(null))

/* ---- Prices: one search, store by store. The app's own sample results. ---- */
const STORES = { hd: ['Home Depot', 'HD', '#ea5f13'], lo: ["Lowe's", 'Lo', '#1d4f97'], sh: ['SupplyHouse', 'SH', '#15796f'], az: ['Amazon', 'Az', '#3a4150'], zo: ['Zoro', 'Zo', '#c13b27'], gr: ['Grainger', 'Gr', '#b01f2c'] }
// Store, total with shipping, price of one, rating, days
const ITEMS = [
  { words: '12/2 NM-B cable', amount: '250 ft', unit: 'per ft', digits: 3, best: 'lo', low: 'sh', offers: [['lo', 182, .728, 4.8, 0], ['hd', 182.18, .729, 4.7, 0], ['sh', 177.35, .658, 4.6, 2], ['az', 254.91, .85, 4.7, 1], ['zo', 598, .598, 4.5, 4]] },
  { words: '20A GFCI receptacle', amount: '10', unit: 'each', digits: 2, best: 'az', low: 'az', offers: [['az', 161.94, 13.5, 4.7, 1], ['sh', 168.95, 15.6, 4.8, 2], ['hd', 201.33, 16.78, 4.7, 0], ['lo', 214.8, 21.48, 4.6, 0], ['zo', 254.45, 24.75, 4.5, 3]] },
  { words: '12 AWG THHN wire', amount: '500 ft', unit: 'per ft', digits: 3, best: 'hd', low: 'sh', offers: [['hd', 118, .236, 4.8, 0], ['lo', 121, .242, 4.8, 0], ['sh', 117.7, .21, 4.7, 2], ['az', 139.75, .28, 4.3, 1], ['zo', 489, .196, 4.6, 5]] },
  { words: '1/2 in EMT', amount: '100 ft', unit: 'per ft', digits: 3, best: 'hd', low: 'hd', offers: [['hd', 70.8, .708, 4.7, 0], ['lo', 79.8, .798, 4.7, 0], ['gr', 89.8, .898, null, 1], ['zo', 106.55, .68, 4.5, 4]] }
]
const list = $('.stores'), typed = $('#typed'), itemTabs = $$('#items button'), sortTabs = $$('#sorts button')
const when = (days) => days === 0 ? 'pickup today' : days === 1 ? 'tomorrow' : `in ${days} days`
const prices = { p: moving ? 0 : 1, item: ITEMS[0], by: 'value', touched: false, lis: [] }
let stopPrices = () => {}
function badge(id) { const b = make('b', 'badge', STORES[id][1]); b.style.setProperty('--c', STORES[id][2]); b.setAttribute('aria-hidden', 'true'); return b }
function sorted() {
  const by = { value: (o, i) => o[0] === prices.item.best ? -1 : i, total: (o) => o[1], rating: (o) => -(o[3] ?? 0), days: (o) => o[4] }[prices.by]
  return prices.item.offers.map((o, i) => ({ o, i, k: by(o, i) })).sort((a, b) => a.k - b.k || (prices.by === 'days' ? a.o[1] - b.o[1] : a.i - b.i)).map((x) => x.i)
}
function fillStores() {
  const { offers, unit, digits, best, low } = prices.item
  const each = offers.map((o) => o[2]), lo = Math.min(...each), hi = Math.max(...each)
  prices.lis = offers.map(([id, total, one, rating, days]) => {
    const li = make('li', id === best ? 'best' : '')
    li.style.setProperty('--bar-to', (.12 + (one - lo) / (hi - lo) * .78).toFixed(3))
    const name = make('span', 'name', STORES[id][0]), line = make('span', 'line'), price = make('span', 'price', money(total))
    name.append(make('small', '', `${rating ? `${rating} stars` : 'No rating'}, ${when(days)}`))
    line.append(make('i'), make('em', '', `${money(one, digits)} ${unit}`))
    if (id === best || id === low) price.append(make('small', '', id === best ? 'Best value' : 'Lowest price'))
    li.append(badge(id), name, line, price)
    return li
  })
  list.replaceChildren(...sorted().map((i) => prices.lis[i]))
}
function showPrices(p) {
  prices.p = p
  const words = prices.item.words
  typed.textContent = words.slice(0, Math.round(part(p, .02, .28) * words.length))
  ;[...list.children].forEach((li, i) => li.style.setProperty('--in', part(p, .28 + i * .07, .48 + i * .07)))
  list.classList.toggle('won', p > .8)
}
itemTabs.forEach((tab, i) => tab.addEventListener('click', () => {
  stopPrices()
  prices.touched = true
  press(itemTabs, tab)
  prices.item = ITEMS[i]
  $('#amount').textContent = prices.item.amount
  fillStores()
  stopPrices = tween(1900, showPrices)
}))
sortTabs.forEach((tab) => tab.addEventListener('click', () => {
  stopPrices()
  prices.touched = true
  press(sortTabs, tab)
  prices.by = tab.dataset.by
  slide(prices.lis, () => { list.append(...sorted().map((i) => prices.lis[i])); showPrices(1) })
}))
fillStores()
showPrices(prices.p)

/* ---- Buy list: the app's own plans for its sample list ---- */
const LIST = { emt: '1/2 in EMT', box: 'Square boxes', lever: 'Lever connectors', c12: '12/2 cable', c14: '14/2 cable', gfci: 'GFCI receptacles', tr: '15A receptacles', twist: 'Wire connectors', ev: 'EV charger', c6: '6/3 cable', b50: '50A breaker' }
const PLANS = [
  { total: 1613.55, say: 'Everything from Home Depot.', at: { hd: [1513.29, 'emt box lever c12 c14 gfci tr twist ev c6 b50'] } },
  { total: 1567.11, say: 'The second stop saves $46.44.', at: { hd: [1072.89, 'emt box lever tr twist ev c6 b50'], sh: [384.7, 'c12 c14 gfci'] } },
  { total: 1545.85, say: 'The third stop saves $21.26 more. Conduit stops here.', at: { lo: [723.92, 'lever ev c6 b50'], hd: [329.04, 'emt box tr twist'], sh: [384.7, 'c12 c14 gfci'] } },
  { total: 1534.14, say: 'The fourth stop saves only $11.71 more.', at: { lo: [650.48, 'ev c6 b50'], hd: [279.88, 'emt box twist'], sh: [384.7, 'c12 c14 gfci'], az: [111.61, 'lever tr'] } },
  { total: 1532.71, say: 'The fifth stop saves only $1.43 more.', at: { lo: [650.48, 'ev c6 b50'], hd: [279.88, 'emt box twist'], sh: [384.7, 'c12 c14 gfci'], az: [39.76, 'tr'], zo: [63.99, 'lever'] } }
]
const stops = $('#stops'), bins = $('#bins'), total = $('#total'), chips = {}, binOf = {}
let plan = -1, shownTotal = 1545.85, stopTotal = () => {}, buyTouched = false
for (const [id, name] of Object.entries(LIST)) chips[id] = make('span', 'chip', name)
for (const id of Object.keys(STORES)) { const el = binOf[id] = make('div', 'bin'); el.append(badge(id), make('b', '', STORES[id][0]), make('span'), make('div')) }
const fillRange = (r) => r.style.setProperty('--at', `${(r.value - r.min) / (r.max - r.min) * 100}%`)
function buyAt(n) {
  if (n === plan) return
  const first = plan < 0, { total: sum, say, at } = PLANS[n - 1]
  plan = n
  stops.value = n
  fillRange(stops)
  slide(first ? [] : [...Object.values(binOf), ...Object.values(chips)], () => {
    for (const [id, [cost, items]] of Object.entries(at)) {
      $(':scope > span', binOf[id]).textContent = money(cost)
      for (const i of items.split(' ')) {
        const chip = chips[i], home = $('div', binOf[id]), moved = !first && chip.parentElement !== home
        chip.classList.toggle('moved', moved)
        home.append(chip)
      }
    }
    bins.replaceChildren(...Object.keys(at).map((id) => binOf[id]))
  })
  stopTotal()
  const from = first ? sum : shownTotal
  stopTotal = tween(520, (t) => { shownTotal = from + (sum - from) * part(t, 0, 1); total.textContent = money(shownTotal) })
  $('#verdict').textContent = say
  stops.setAttribute('aria-valuetext', `${n} ${n === 1 ? 'store' : 'stores'}, ${money(sum)}. ${say}`)
}
stops.addEventListener('input', () => { buyTouched = true; buyAt(+stops.value) })
buyAt(moving ? 1 : 3)

/* ---- Job sites: a camera over one page ---- */
const lens = $('#lens'), views = $$('.stops li')
/** Left, top and width of what the camera shows, as parts of the picture's height. */
const WIDE = [[0, 0, 1.599], [.285, .2, 1.3], [.27, .42, .92], [.919, .44, .68]]
const TALL = [[.28, 0, 1.3], [.285, .24, .62], [.27, .24, .92], [1.17, .43, .42]]
// A phone held sideways is too short to pin the picture, so it scrolls with the page.
const flat = matchMedia('(max-width: 960px) and (max-height: 760px) and (orientation: landscape)')
let camera = 0, stopCamera = () => {}, jobsTouched = false
function look(n) {
  camera = n
  const i = Math.min(2, Math.floor(n)), t = part(n - i, .3, .7), box = lens.parentElement, V = wide() || flat.matches || box.clientWidth / box.clientHeight > 1.45 ? WIDE : TALL
  views.forEach((s, k) => { const on = k === Math.round(i + t); s.classList.toggle('on', on); $('button', s).setAttribute('aria-pressed', on) })
  const [x, y, w] = V[i].map((v, k) => v + (V[i + 1][k] - v) * t), h = box.clientWidth / 1.599, zoom = 1.599 / w
  lens.style.transform = `translate(${-Math.min(x, 1.599 - w) * h * zoom}px, ${-Math.max(0, Math.min(y, 1 - box.clientHeight / (h * zoom))) * h * zoom}px) scale(${zoom})`
}
views.forEach((li, k) => $('button', li).addEventListener('click', () => {
  const pin = $('#jobs .pin'), r = pin.getBoundingClientRect()
  if (held(pin)) scrollTo({ top: scrollY + r.top + (k + .35) / 4.1 * (r.height - innerHeight), behavior: moving ? 'smooth' : 'auto' })
  else if (moving && !wide() && !flat.matches) { const q = li.getBoundingClientRect(); scrollTo({ top: scrollY + q.top + q.height / 2 - innerHeight * .66, behavior: 'smooth' }) }
  else {
    const from = camera
    jobsTouched = true
    if (flat.matches) lens.parentElement.scrollIntoView({ block: 'center' })
    stopCamera()
    stopCamera = tween(700, (t) => look(from + (k - from) * t))
  }
}))

/* ---- Small things to try ---- */
const features = $$('.swap > ul > li'), toys = features.map((li) => $('.toy', li)), frameBox = $('.frame')
function placeToys() {
  const inFrame = moving && wide()
  toys.forEach((toy, i) => { const home = inFrame ? frameBox : features[i]; if (toy.parentElement !== home) home.append(toy) })
}
frameBox.addEventListener('focusin', (e) => {
  const i = toys.indexOf(e.target.closest('.toy'))
  if (i >= 0 && !toys[i].classList.contains('on')) features[i].scrollIntoView({ block: 'center' })
})

const slot = $('#slot'), send = $('#send'), times = $$('.reply .pick button'), sent = $('#sent')
times.forEach((b) => b.addEventListener('click', () => {
  press(times, b)
  slot.textContent = b.textContent
  slot.classList.add('filled')
  send.disabled = false
  sent.textContent = ''
  if (moving) slot.animate({ backgroundColor: ['#ec9966', 'transparent'] }, { duration: 900 })
}))
send.addEventListener('click', () => {
  send.disabled = true
  if (moving) $('.reply').animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(40px, -90px) rotate(5deg) scale(.86)', opacity: 0, offset: .45 }, { transform: 'translateY(30px) scale(.97)', opacity: 0, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: 1100, easing: EASE })
  press(times, null)
  slot.textContent = '[day and time]'
  slot.classList.remove('filled')
  sent.textContent = "Sent, because you pressed Send. This one is a sample, so it didn't really go out."
  times[0].focus({ preventScroll: true })
})

const PAST = [.612, .612, .636, .668, .692, .728, .728, .716, .728, .658], chart = $('#chart'), target = $('#target'), bell = $('#bell')
const cx = (i) => 6 + i * 54, cy = (v) => 14 + (.74 - v) / .14 * 200
const under = svg('rect', { class: 'under', x: 0, width: 520 }, chart), goalLine = svg('line', { class: 'goal', x1: 0, x2: 520 }, chart)
svg('path', { class: 'past', pathLength: 1, d: `M${PAST.map((v, i) => `${cx(i)} ${cy(v)}`).join('L')}` }, chart)
svg('circle', { class: 'now', cx: cx(9), cy: cy(.658), r: 8 }, chart)
function aim() {
  const v = +target.value, hit = v >= .6575, y = cy(v)
  fillRange(target)
  for (const k of ['y1', 'y2']) goalLine.setAttribute(k, y)
  under.setAttribute('y', y)
  under.setAttribute('height', Math.max(0, 222 - y))
  $('#target-text').textContent = money(v, 3)
  target.setAttribute('aria-valuetext', `${money(v, 3)} per foot`)
  if (hit !== bell.classList.contains('ring')) {
    bell.classList.toggle('ring', hit)
    $('#alert-text').textContent = hit ? 'SupplyHouse is at $0.658, so Conduit tells you.' : 'Waiting. The best price now is $0.658 at SupplyHouse.'
  }
}
target.addEventListener('input', aim)
const drag = (e) => { const r = chart.getBoundingClientRect(); target.value = .74 - ((e.clientY - r.top) / r.height * 230 - 14) / 200 * .14; aim() }
chart.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; e.preventDefault(); chart.setPointerCapture(e.pointerId); drag(e) })
chart.addEventListener('pointermove', (e) => { if (chart.hasPointerCapture(e.pointerId)) drag(e) })
aim()

const STOCK = [{ name: '14/2 NM-B', at: 'Shop, rack A', n: 180, unit: 'ft', low: 250, by: 50 }, { name: '20A GFCI receptacle', at: 'Van 1', n: 3, unit: '', low: 6, by: 1 }, { name: 'Wire connectors, red', at: 'Van 1', n: 75, unit: '', low: 100, by: 25 }, { name: '12/2 NM-B', at: 'Shop, rack A', n: 320, unit: 'ft', low: 250, by: 50 }]
for (const s of STOCK) {
  const li = make('li'), label = make('div'), step = make('div', 'step'), out = make('output')
  label.append(make('b', '', s.name), make('small', '', `${s.at}. Reorder at ${s.low}`))
  const show = () => { out.textContent = `${s.n}${s.unit && ` ${s.unit}`}`; li.classList.toggle('short', s.n <= s.low) }
  const change = (sign) => {
    const b = make('button', '', sign < 0 ? '−' : '+')
    b.type = 'button'
    b.setAttribute('aria-label', `${sign < 0 ? 'Take' : 'Add'} ${s.by}${s.unit && ` ${s.unit}`}, ${s.name}`)
    b.addEventListener('click', () => {
      s.n = Math.max(0, s.n + sign * s.by)
      show()
      const low = STOCK.filter((x) => x.n <= x.low).length
      $('#low').textContent = low ? `${low} running low` : 'All stocked'
      if (moving) out.animate({ transform: [`translateY(${sign * 9}px)`, 'none'], opacity: [.2, 1] }, { duration: 260, easing: EASE })
    })
    return b
  }
  step.append(change(-1), out, change(1))
  li.append(label, step)
  $('#shelf').append(li)
  show()
}

const JOBS = [
  { name: 'Patel kitchen remodel', who: 'Anita Patel', where: '118 Birchwood Avenue, Cranford', stage: 'In progress', mail: [['Anita Patel', 'Confirms Tuesday at 5 and asks about a pantry outlet']] },
  { name: '25 Main Street service upgrade', who: 'Karen Doyle', where: '25 Main Street, Westfield', stage: 'Inspection', mail: [['Karen Doyle', 'Asks what the inspector needs and how long the power will be off'], ['Westfield Construction Office', 'Final service inspection, 9 to 12']] },
  { name: 'Garwood Family Dental fit-out', who: 'Oakline Construction', where: '412 North Avenue, Garwood', stage: 'In progress', mail: [['Priya Nair', 'Change order 3 to sign, for $2,350'], ['Steve Marino', 'Supplier quote for $3,146.65']] },
  { name: 'Lindqvist EV charger', who: 'Greg Lindqvist', where: '7 Overlook Terrace, Summit', stage: 'Bidding', mail: [['Greg Lindqvist', 'Says go ahead and wants the charger in by January 15']] },
  { name: '9 Linden Place rewire', who: 'Marcus Webb', where: '9 Linden Place, Scotch Plains', stage: 'Done', mail: [['Marcus Webb', 'Mailed the final $4,725']] }
]
const ask = $('#ask'), answer = $('#answer')
let shownJob = '', stopTyping = () => {}
function find() {
  const q = ask.value.trim().toLowerCase()
  const hits = q ? JOBS.filter((j) => `${j.name} ${j.who} ${j.where} ${j.mail.map((m) => m[0]).join(' ')}`.toLowerCase().includes(q)) : []
  const key = q ? hits.map((j) => j.name).join() || 'none' : ''
  if (key === shownJob) return
  shownJob = key
  answer.replaceChildren()
  if (!q) return void answer.append(make('p', '', 'The job and its emails show up here.'))
  if (!hits.length) return void answer.append(make('p', '', 'Nothing in the sample jobs matches that. Try a street, a client or a company.'))
  const ul = make('ul')
  if (hits.length === 1) {
    const [j] = hits
    answer.append(make('h4', '', j.name), make('p', '', `${j.who}, ${j.where}. ${j.stage}.`))
    for (const [from, what] of j.mail) { const li = make('li'); li.append(make('b', '', from), what); ul.append(li) }
  } else {
    answer.append(make('h4', '', `${hits.length} jobs match`))
    for (const j of hits.slice(0, 3)) { const li = make('li'); li.append(make('b', '', j.name), j.where); ul.append(li) }
  }
  answer.append(ul)
  if (moving) [...answer.children, ...ul.children].forEach((el, i) => el.animate({ opacity: [0, 1], transform: ['translateY(12px)', 'none'] }, { duration: 380, delay: i * 45, easing: EASE, fill: 'backwards' }))
}
ask.addEventListener('input', () => { stopTyping(); find() })
$$('#hints button').forEach((b) => b.addEventListener('click', () => {
  stopTyping()
  const words = b.textContent
  stopTyping = tween(words.length * 45, (t) => { ask.value = words.slice(0, Math.ceil(t * words.length)); if (t === 1) find() })
}))
ask.value = 'Birchwood'
find()

/* ---- Privacy: what leaves the computer ---- */
const circuit = $('.circuit'), cords = $('.wires', circuit), outlets = $$('.outlets li')
function layCords() {
  if (!wide()) return cords.replaceChildren()
  if (!cords.firstChild) for (const li of outlets) li.cord = null
  const o = cords.getBoundingClientRect(), h = $('.home').getBoundingClientRect()
  outlets.forEach((li, i) => {
    const r = $('.rocker', li).getBoundingClientRect(), x1 = h.right - o.left, x2 = r.left - o.left - 10
    const d = roundTurn(x1, h.top - o.top + h.height * (.3 + i * .2), x1 + (x2 - x1) * (i === 1 ? .5 : .62 - i * .06), x2, r.top + r.height / 2 - o.top)
    if (li.cord) { for (const c of [li.ghost, li.cord, li.flow]) c.setAttribute('d', d); return }
    li.ghost = svg('path', { d, class: 'ghost' }, cords)
    li.cord = svg('path', { d, pathLength: 1, 'stroke-dasharray': '1 1' }, cords)
    li.flow = svg('path', { d, class: 'flow', style: `animation-delay: ${-i * .6}s` }, cords)
    showCord(li)
  })
}
function showCord(li) {
  const on = li.classList.contains('on')
  li.cord?.setAttribute('stroke-dashoffset', on ? 0 : 1)
  li.flow?.classList.toggle('live', on)
}
for (const li of outlets) {
  const b = $('button', li), p = $('p', li)
  if (!b) continue
  p.textContent = p.dataset.off
  p.setAttribute('aria-live', 'polite')
  b.addEventListener('click', () => {
    const on = li.classList.toggle('on')
    b.setAttribute('aria-checked', on)
    p.textContent = on ? p.dataset.on : p.dataset.off
    if (moving) p.animate({ opacity: [0, 1] }, { duration: 350 })
    showCord(li)
  })
}

/* ---- Scrolling ---- */
const held = (pin) => getComputedStyle(pin.firstElementChild).position === 'sticky'
const buyStops = [.4, .55]
const play = {
  contracts: (p) => { if (!contracts.touched) showMail(p) },
  prices: (p) => { if (!prices.touched) showPrices(p) },
  buy: (p) => { if (!buyTouched) buyAt(p < buyStops[0] ? 1 : p < buyStops[1] ? 2 : 3) },
  jobs: (p) => { if (wide() && (!jobsTouched || held($('#jobs .pin')))) look(clamp(p * 4.1 - .35, 0, 3)) }
}
const scenes = $$('[data-scene]').map((el) => ({ el, pin: $('.pin', el), name: el.dataset.scene, p: 0 }))
const bar = $('.bar'), night = $('.dark'), hero = $('#hero-shot'), stage = $('.stage')
const sections = $$('main > section')
const here = $$('.bar nav a').map((a) => ({ a, el: $(a.getAttribute('href')) }))
const lean = { x: 0, y: 0, tx: 0, ty: 0 }
// The heights at which more scenes hold still: Job sites from 640, the others from 760.
const tall = [640, 760].map((h) => matchMedia(`(min-width: 961px) and (min-height: ${h}px)`)), pins = () => tall.filter((m) => m.matches).length
/** What decides the length of the page. A phone's address bar changes only the height, which does not count. */
const shape = () => `${pins()} ${wide() || root.clientWidth}`
let waiting = 0, shaped = shape(), spotAt = null

function frame() {
  const vh = innerHeight
  let busy = false
  bar.classList.toggle('scrolled', scrollY > 10)
  const n = night.getBoundingClientRect()
  bar.classList.toggle('night', n.top < 30 && n.bottom > 30)
  const now = here.findLast(({ el }) => el.getBoundingClientRect().top < vh * .45)
  const inside = now && now.el.getBoundingClientRect().bottom > vh * .45
  for (const h of here) if (h === now && inside) h.a.setAttribute('aria-current', 'true'); else h.a.removeAttribute('aria-current')
  if (moving) {
    hero.style.setProperty('--p', part(1 - (stage.getBoundingClientRect().top - 90) / (vh * .62), 0, 1))
    for (const k of ['x', 'y']) { const d = lean[`t${k}`] - lean[k]; if (Math.abs(d) > .002) { lean[k] += d * .1; busy = true } hero.style.setProperty(`--t${k}`, lean[k].toFixed(3)) }
    for (const s of scenes) {
      const r = (s.pin ?? s.el).getBoundingClientRect()
      const goal = s.pin && held(s.pin) ? clamp(-r.top / (r.height - vh)) 
        : s.name === 'buy' ? clamp(1 - total.getBoundingClientRect().top / vh)
        : s.name === 'jobs' ? clamp((vh * .43 - r.top) / (vh * .57)) : clamp((vh * .82 - r.top) / (s.pin && wide() ? vh * .72 : r.height * .95))
      const left = goal - s.p
      s.p = Math.abs(left) < .0008 ? goal : s.p + left * .16
      if (s.p !== goal) busy = true
      if (s.seen !== s.p) play[s.name](s.seen = s.p)
    }
    if (!wide() && !flat.matches) {
      const mid = views.map((li) => { const r = li.getBoundingClientRect(); return r.top + r.height / 2 }), f = vh * .72
      const i = mid.findLastIndex((m) => m <= f)
      look(i < 0 ? 0 : i > 2 ? 3 : i + (f - mid[i]) / (mid[i + 1] - mid[i]))
    } else if (wide()) {
      let near = 0, best = Infinity
      features.forEach((li, i) => { const r = li.getBoundingClientRect(), off = Math.abs(r.top + r.height / 2 - vh / 2); if (off < best) { best = off; near = i } })
      toys.forEach((t, i) => t.classList.toggle('on', i === near))
    }
  }
  for (const el of sections) { const r = el.getBoundingClientRect(); if (r.top <= vh / 2 && r.bottom > vh / 2) spotAt = { el, part: (vh / 2 - r.top) / r.height } }
  if (drawPipe()) busy = true
  waiting = busy ? requestAnimationFrame(frame) : 0
}
const wake = () => { waiting ||= requestAnimationFrame(frame) }
function keepPlace() {
  if (shaped === shape()) return
  shaped = shape()
  if (!moving || !spotAt || scrollY < 10) return
  const r = spotAt.el.getBoundingClientRect()
  scrollTo({ top: scrollY + r.top + spotAt.part * r.height - innerHeight / 2, behavior: 'instant' })
}
const lay = () => { placeToys(); keepPlace(); layPipe(); layWires(); layCords(); look(camera); wake() }

if (moving) {
  // Headlines and steps wait below the fold, then come in once.
  const inView = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) { e.target.classList.replace('wait', 'seen'); inView.unobserve(e.target) } }, { threshold: .2, rootMargin: '0px 0px -8% 0px' })
  $$('.setup li').forEach((li, i) => li.style.setProperty('--i', i))
  for (const el of $$('h2, .setup li')) { el.classList.add('wait'); inView.observe(el) }
  const resting = new IntersectionObserver((all) => { for (const e of all) e.target.classList.toggle('rest', !e.isIntersecting) })
  resting.observe(reading)
  resting.observe(circuit)
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('up')))
  if (matchMedia('(hover: hover)').matches) {
    $('.hero').addEventListener('pointermove', (e) => { lean.tx = e.clientX / innerWidth * 2 - 1; lean.ty = e.clientY / innerHeight * 2 - 1; wake(); stir() })
    $('.hero').addEventListener('pointerleave', () => { lean.tx = lean.ty = 0; wake() })
  }
  addEventListener('pointerdown', stir)
  addEventListener('keydown', stir)
  document.addEventListener('visibilitychange', stir)
}
addEventListener('scroll', () => { wake(); stir() }, { passive: true })
new ResizeObserver(lay).observe(main)
addEventListener('resize', lay)
document.fonts?.ready.then(lay)
lay()
stir()
