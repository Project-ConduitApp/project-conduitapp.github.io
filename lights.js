// Used by every page. The names below are shared with site.js, which loads after this file.
const root = document.documentElement
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches
root.classList.toggle('motion', moving)
const EASE = 'cubic-bezier(.32, .72, 0, 1)'

/* ---- The light switch ---- */
const lights = $('#lights'), systemDark = matchMedia('(prefers-color-scheme: dark)')
const isDark = () => (root.dataset.theme ?? (systemDark.matches ? 'dark' : 'light')) === 'dark'
function showLights() {
  const dark = isDark()
  lights.setAttribute('aria-checked', !dark)
  lights.title = dark ? 'Turn the lights on' : 'Turn the lights off'
  if (root.dataset.theme) for (const m of $$('meta[name=theme-color]')) m.content = dark ? '#101012' : '#fbfbfd'
}
const readyPictures = () => { for (const i of $$('#hero-shot img')) { i.loading = 'eager'; i.decode?.().catch(() => {}) } }
lights.addEventListener('pointerenter', readyPictures, { once: true })
lights.addEventListener('focus', readyPictures, { once: true })
let turning = null
lights.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark'
  const apply = () => {
    root.dataset.theme = next
    try { localStorage.setItem('theme', next) } catch {}
    showLights()
  }
  if (!moving || !document.startViewTransition) return apply()
  const r = lights.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const now = turning = document.startViewTransition(apply)
  now.finished.finally(() => { if (turning === now) turning = null })
  now.ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
    { duration: 750, easing: EASE, pseudoElement: '::view-transition-new(root)' })).catch(() => {})
})
// While the light spreads, the browser swallows clicks. Finish it and pass the click on.
addEventListener('click', (e) => {
  if (!turning || e.target !== root) return
  turning.skipTransition()
  requestAnimationFrame(() => document.elementFromPoint(e.clientX, e.clientY)?.closest('button, a')?.click())
})
systemDark.addEventListener('change', showLights)
// Going back can bring up a kept copy of the page, from before the switch was used on another page.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return
  try { const t = localStorage.getItem('theme'); if (t === 'dark' || t === 'light') root.dataset.theme = t } catch {}
  showLights()
})
showLights()
