import { getCurrentWindow } from '@tauri-apps/api/window'
import { t } from './i18n'
import './splash.css'

/*
 * Start-up sequence:  intro (logo animation) -> loading (progress bar)
 *                     -> pick (choose game folder + larxing.exe) -> done (launcher menu)
 *
 * main.ts drives it:  splashProgress() while it boots, then splashPicker().
 */

/** Minimum time the logo animation is shown before the loading bar appears. */
const INTRO_MS = 2600
/** The bar never fills faster than this, so the loading screen is never just a flash. */
const MIN_LOAD_MS = 1400

const started = performance.now()
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Stage = 'intro' | 'loading' | 'pick' | 'done'

export interface PickerRow {
  id: string
  title: string
  hint: string
  done: boolean
  error: boolean
  /** Label of the button on this row. */
  action: string
}

export interface PickerHooks {
  rows(): PickerRow[]
  /** Open the native picker for a row, then re-validate the paths. */
  pick(id: string): Promise<void>
}

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>('#splash ' + selector)
const root = () => document.getElementById('splash')
const appRoot = () => document.getElementById('app')

let stage: Stage = 'intro'
let shown = 0
let target = 0
let raf = 0
let lastTick = 0

function setStage(next: Stage): void {
  stage = next
  const el = root()
  if (el) el.dataset.stage = next
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, reduceMotion ? Math.min(ms, 80) : ms))
}

function paintBar(): void {
  const fill = $<HTMLElement>('.sp-bar i')
  const bar = $<HTMLElement>('.sp-bar')
  const pct = $<HTMLElement>('.sp-pct')
  const value = Math.min(100, Math.round(shown))
  if (fill) fill.style.width = shown.toFixed(1) + '%'
  if (bar) bar.setAttribute('aria-valuenow', String(value))
  if (pct) pct.textContent = value + '%'
}

function tick(now: number): void {
  const dt = Math.min(64, now - (lastTick || now))
  lastTick = now
  // Ease towards the real progress, but never faster than MIN_LOAD_MS for 0 -> 100.
  const maxStep = (100 / (reduceMotion ? 120 : MIN_LOAD_MS)) * dt
  const step = Math.min(maxStep, Math.max(0.05, (target - shown) * 0.12))
  if (shown < target) shown = Math.min(target, shown + step)
  paintBar()
  if (shown < 100) raf = requestAnimationFrame(tick)
  else raf = 0
}

function ensureTick(): void {
  if (!raf && stage !== 'done') {
    lastTick = 0
    raf = requestAnimationFrame(tick)
  }
}

function sparks(): void {
  const host = document.getElementById('sp-sparks')
  if (!host || reduceMotion) return
  for (let i = 0; i < 22; i++) {
    const s = document.createElement('i')
    s.style.left = Math.random() * 100 + '%'
    s.style.setProperty('--s', 2 + Math.random() * 3 + 'px')
    s.style.setProperty('--d', 6 + Math.random() * 8 + 's')
    s.style.setProperty('--delay', -Math.random() * 10 + 's')
    s.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px')
    host.append(s)
  }
}

function burst(): void {
  const host = $<HTMLElement>('.sp-logo-wrap')
  if (!host || reduceMotion) return
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('span')
    s.className = 'sp-burst'
    s.setAttribute('aria-hidden', 'true')
    s.style.setProperty('--a', i * (360 / 28) + Math.random() * 9 + 'deg')
    s.style.setProperty('--len', 14 + Math.random() * 34 + 'px')
    s.style.setProperty('--far', 150 + Math.random() * 150 + 'px')
    s.style.setProperty('--lag', Math.random() * 90 + 'ms')
    s.addEventListener('animationend', () => s.remove())
    host.append(s)
  }
}

// Keep the launcher out of reach (focus and screen readers) until the overlay leaves.
appRoot()?.setAttribute('inert', '')
sparks()
burst()

/** Wait for the logo animation, then show the loading bar. */
export async function splashLoading(): Promise<void> {
  const left = INTRO_MS - (performance.now() - started)
  if (left > 0) await wait(left)
  if (stage !== 'intro') return
  setStage('loading')
  ensureTick()
}

/** Report real start-up progress (0-100) and what is being done. */
export function splashProgress(percent: number, label?: string): void {
  target = Math.max(target, Math.min(100, percent))
  if (label) {
    const status = $<HTMLElement>('.sp-status')
    if (status) status.textContent = t(label)
  }
  if (stage === 'loading') ensureTick()
}

/** Fill the bar and leave the loading stage. */
export async function splashFinishLoading(): Promise<void> {
  await splashLoading()
  splashProgress(100, 'Ready')
  ensureTick()
  while (shown < 99.9 && stage === 'loading') await wait(40)
  await wait(380)
}

function renderPicker(hooks: PickerHooks, busy: string | null, onDone: () => void): void {
  const host = document.getElementById('sp-pick')
  if (!host) return
  const rows = hooks.rows()
  const firstTodo = rows.findIndex(row => !row.done)
  const allDone = firstTodo < 0
  host.hidden = false
  host.innerHTML = `
    <h2>${esc(t('Select your files'))}</h2>
    ${rows.map((row, i) => `
      <div class="sp-row ${row.done ? 'done' : i === firstTodo ? 'now' : ''}">
        <span class="sp-num">${row.done ? '✓' : i + 1}</span>
        <div class="sp-copy">
          <strong>${esc(row.title)}</strong>
          <small class="${row.error ? 'bad' : ''}" dir="auto" title="${esc(row.hint)}">${esc(row.hint)}</small>
        </div>
        <button type="button" class="sp-btn ${!row.done && i === firstTodo ? 'primary' : ''}" data-pick="${esc(row.id)}"${busy ? ' disabled' : ''}>${esc(row.action)}</button>
      </div>`).join('')}
    <button type="button" class="sp-btn primary sp-continue" id="sp-continue"${allDone && !busy ? '' : ' disabled'}>${esc(t('Continue'))}</button>
    <button type="button" class="sp-skip" id="sp-skip">${esc(t('Skip for now'))}</button>`

  host.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(button => {
    button.onclick = async () => {
      renderPicker(hooks, button.dataset.pick!, onDone)
      try {
        await hooks.pick(button.dataset.pick!)
      } finally {
        renderPicker(hooks, null, onDone)
      }
    }
  })
  host.querySelector<HTMLButtonElement>('#sp-continue')!.onclick = onDone
  host.querySelector<HTMLButtonElement>('#sp-skip')!.onclick = onDone
  // Put the keyboard on the next sensible control.
  if (!busy) host.querySelector<HTMLButtonElement>('.sp-btn.primary:not(:disabled)')?.focus({ preventScroll: true })
}

/** Show the "select your files" step. Resolves when the player continues (or skips). */
export function splashPicker(hooks: PickerHooks): Promise<void> {
  setStage('pick')
  return new Promise(resolve => {
    renderPicker(hooks, null, () => resolve())
  })
}

/** Hide the overlay and reveal the launcher menu. */
export async function splashDone(): Promise<void> {
  if (stage === 'done') return
  cancelAnimationFrame(raf)
  raf = 0
  const app = appRoot()
  app?.removeAttribute('inert')
  app?.classList.add('app-enter')
  setStage('done')
  await wait(560)
  root()?.remove()
  app?.addEventListener('animationend', () => app.classList.remove('app-enter'), { once: true })
}

/** Closing must still work while the overlay covers the window controls. */
document.addEventListener('keydown', event => {
  if (stage !== 'done' && event.altKey && event.key === 'F4') void getCurrentWindow().close()
})

function esc(value: string): string {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)
}
