import logoUrl from './assets/larxing-logo.png'
import { t } from './i18n'

/*
 * Player Card: a shareable neon image of the player's rig and Larxing setup.
 * It is drawn on a canvas, so "Copy image" / "Save image" produce a real PNG
 * the player can post anywhere. Everything stays on this PC.
 */

export const CARD_LABEL = 'Player Card'

export const CARD_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.7-1.5 1.9-2.2 3.2-2.2s2.5.7 3.2 2.2"/><path d="M15 9.5h3.5M15 12.5h3.5"/></svg>'

export interface CardInfo {
  gpu: string | null
  vramBytes: number | null
  cores: number
  os: string
  upscaler: string
  frameGen: string
  version: string
}

interface Theme {
  id: string
  name: string
  a: string
  b: string
  bg: [string, string]
  hue: number
}

const THEMES: Theme[] = [
  { id: 'glacier', name: 'Glacier', a: '#22d3ee', b: '#2a7bff', bg: ['#050b1c', '#0b1f4a'], hue: 0 },
  { id: 'aurora', name: 'Aurora', a: '#c084fc', b: '#f472b6', bg: ['#12071f', '#3b0f55'], hue: 62 },
  { id: 'inferno', name: 'Inferno', a: '#fbbf24', b: '#f43f5e', bg: ['#1a0807', '#4a1410'], hue: 165 },
  { id: 'matrix', name: 'Matrix', a: '#4ade80', b: '#22d3ee', bg: ['#03110a', '#0a3a22'], hue: -85 },
]

const TIERS: [number, string][] = [
  [25, 'FROST'],
  [45, 'GLACIER'],
  [65, 'NEON'],
  [85, 'AURORA'],
  [101, 'SUPERNOVA'],
]

const W = 1200
const H = 675
const CHOICE: Record<string, string> = {
  default: 'Auto', off: 'Off', on: 'On', dlss: 'DLSS', fsr: 'FSR', xess: 'XeSS',
  '2x': '2×', '3x': '3×', '4x': '4×',
}

let nick = ''
let themeIndex = 0
let info: CardInfo | undefined
let logo: Promise<HTMLImageElement> | undefined

function store(key: string, value?: string): string | null {
  try {
    if (value !== undefined) localStorage.setItem('larxing.' + key, value)
    return localStorage.getItem('larxing.' + key)
  } catch {
    return null
  }
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)
}

function loadLogo(): Promise<HTMLImageElement> {
  logo ??= new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = logoUrl
  })
  return logo
}

/** Days since the launcher was first opened on this PC (day 1 = today). */
function dayCount(): number {
  let first = Number(store('firstSeen'))
  if (!first) {
    first = Date.now()
    store('firstSeen', String(first))
  }
  return Math.max(1, Math.floor((Date.now() - first) / 86_400_000) + 1)
}

/** A for-fun 1-99 rating. It rewards VRAM, CPU threads and modern upscaling, nothing more. */
function score(c: CardInfo): number {
  const vram = c.vramBytes ? c.vramBytes / 2 ** 30 : 6
  let points = Math.min(55, vram * 4.6) + Math.min(25, c.cores * 1.25)
  if (['dlss', 'fsr', 'xess'].includes(c.upscaler)) points += 6
  if (!['default', 'off', ''].includes(c.frameGen)) points += 8
  return Math.max(1, Math.min(99, Math.round(points)))
}

function tier(points: number): string {
  return TIERS.find(([limit]) => points < limit)![1]
}

function label(value: string): string {
  return CHOICE[value] ?? value
}

function gpuName(c: CardInfo): string {
  return (c.gpu ?? t('Unknown GPU')).replace(/\(R\)|\(TM\)|NVIDIA |AMD /g, '').trim()
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let out = text
  while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) out = out.slice(0, -1)
  return out.trimEnd() + '…'
}

async function draw(canvas: HTMLCanvasElement, c: CardInfo): Promise<void> {
  const ctx = canvas.getContext('2d')!
  const theme = THEMES[themeIndex]
  const img = await loadLogo()
  await document.fonts?.ready
  const font = '"Archivo", system-ui, "Segoe UI", sans-serif'
  const points = score(c)
  ctx.clearRect(0, 0, W, H)

  // Background
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, theme.bg[0])
  bg.addColorStop(1, theme.bg[1])
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'
  ctx.lineWidth = 1
  for (let x = 0; x <= W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke() }
  for (let y = 0; y <= H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
  ctx.save()
  ctx.globalAlpha = 0.12
  ctx.fillStyle = theme.a
  for (const [x, w] of [[420, 30], [490, 10], [880, 46]]) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w - 260, H); ctx.lineTo(x - 260, H); ctx.closePath(); ctx.fill()
  }
  ctx.restore()

  // Glow and logo
  const glow = ctx.createRadialGradient(300, 300, 20, 300, 300, 330)
  glow.addColorStop(0, theme.b + '88')
  glow.addColorStop(1, 'transparent')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 640, 640)
  ctx.save()
  ctx.filter = `hue-rotate(${theme.hue}deg)`
  ctx.shadowColor = theme.b
  ctx.shadowBlur = 36
  ctx.drawImage(img, 70, 90, 460, 373)
  ctx.restore()

  // Nickname and tier
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 62px ${font}`
  ctx.fillText(fit(ctx, (nick || t('Player')).toUpperCase(), 500), 70, 548)
  const tierText = '◆ ' + tier(points)
  ctx.font = `800 24px ${font}`
  const badgeW = ctx.measureText(tierText).width + 40
  const badge = ctx.createLinearGradient(70, 0, 70 + badgeW, 0)
  badge.addColorStop(0, theme.a)
  badge.addColorStop(1, theme.b)
  ctx.fillStyle = badge
  ctx.beginPath(); ctx.roundRect(70, 572, badgeW, 46, 23); ctx.fill()
  ctx.fillStyle = '#03101a'
  ctx.fillText(tierText, 90, 605)

  // Stats panel
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.strokeStyle = theme.a + '66'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(610, 60, 520, 555, 28); ctx.fill(); ctx.stroke()

  // Score ring
  const cx = 870, cy = 190, r = 84
  ctx.lineWidth = 16
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
  const ring = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  ring.addColorStop(0, theme.a)
  ring.addColorStop(1, theme.b)
  ctx.strokeStyle = ring
  ctx.shadowColor = theme.a
  ctx.shadowBlur = 18
  ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * points) / 100); ctx.stroke()
  ctx.shadowBlur = 0
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 70px ${font}`
  ctx.fillText(String(points), cx, cy + 24)
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = `700 17px ${font}`
  ctx.fillText(t('LARXING SCORE'), cx, 318)
  ctx.textAlign = 'left'

  // Stat rows
  const rows: [string, string][] = [
    ['GPU', gpuName(c)],
    ['VRAM', c.vramBytes ? (c.vramBytes / 2 ** 30).toFixed(c.vramBytes % 2 ** 30 ? 1 : 0) + ' GB' : '—'],
    [t('CPU THREADS'), String(c.cores)],
    [t('UPSCALER · FRAME GEN'), `${label(c.upscaler)} · ${label(c.frameGen)}`],
    [t('DAY WITH LARXING'), '#' + dayCount()],
  ]
  rows.forEach(([name, value], i) => {
    const y = 372 + i * 48
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.font = `700 14px ${font}`
    ctx.fillText(name, 648, y)
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 22px ${font}`
    ctx.fillText(fit(ctx, value, 440), 648, y + 24)
  })

  // Footer
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = `700 16px ${font}`
  ctx.fillText(`#Larxing · v${c.version}`, W - 70, 646)
  ctx.textAlign = 'left'
}

export function cardSubtitle(): string {
  return t('Make a card of your setup and share it.')
}

export function renderCardPane(): string {
  nick = nick || store('nick') || ''
  themeIndex = Math.max(0, Math.min(THEMES.length - 1, Number(store('theme')) || 0))
  return `
    <section class="pcard" aria-label="${esc(t(CARD_LABEL))}">
      <div class="pcard-stage" id="pcard-stage">
        <canvas id="pcard-canvas" width="${W}" height="${H}" role="img" aria-label="${esc(t(CARD_LABEL))}"></canvas>
        <span class="pcard-holo" aria-hidden="true"></span>
      </div>
      <div class="pcard-side">
        <label class="pcard-field">
          <span>${esc(t('Nickname'))}</span>
          <input class="input" id="pcard-nick" maxlength="18" autocomplete="off" spellcheck="false"
            placeholder="${esc(t('Player'))}" value="${esc(nick)}">
        </label>
        <div class="pcard-field">
          <span>${esc(t('Style'))}</span>
          <div class="pcard-themes" role="radiogroup" aria-label="${esc(t('Style'))}">
            ${THEMES.map((th, i) => `
              <button type="button" class="pcard-swatch" role="radio" data-theme-index="${i}"
                aria-checked="${i === themeIndex}" title="${th.name}"
                style="--a:${th.a};--b:${th.b}"><span>${th.name}</span></button>`).join('')}
          </div>
        </div>
        <div class="pcard-actions">
          <button type="button" class="btn primary" id="pcard-copy">${esc(t('Copy image'))}</button>
          <button type="button" class="btn" id="pcard-save">${esc(t('Save image'))}</button>
          <button type="button" class="btn" id="pcard-text">${esc(t('Copy share text'))}</button>
        </div>
        <p class="pcard-hint" id="pcard-hint" role="status">${esc(t('Your card is made on this PC. Nothing is uploaded.'))}</p>
      </div>
    </section>`
}

function flash(button: HTMLElement, text: string): void {
  const hint = document.getElementById('pcard-hint')
  if (hint) hint.textContent = text
  button.classList.add('flash')
  window.setTimeout(() => button.classList.remove('flash'), 900)
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('toBlob'))), 'image/png'))
}

/** Hook up the card after renderCardPane() was put in the page. */
export function wireCardPane(current: CardInfo): void {
  info = current
  const canvas = document.getElementById('pcard-canvas') as HTMLCanvasElement | null
  if (!canvas) return
  const redraw = () => void draw(canvas, info!)
  redraw()

  const input = document.getElementById('pcard-nick') as HTMLInputElement
  input.oninput = () => {
    nick = input.value.trim()
    store('nick', nick)
    redraw()
  }

  document.querySelectorAll<HTMLButtonElement>('.pcard-swatch').forEach(button => {
    button.onclick = () => {
      themeIndex = Number(button.dataset.themeIndex)
      store('theme', String(themeIndex))
      document.querySelectorAll<HTMLButtonElement>('.pcard-swatch').forEach(b =>
        b.setAttribute('aria-checked', String(b === button)))
      redraw()
    }
  })

  const copy = document.getElementById('pcard-copy')!
  copy.onclick = async () => {
    try {
      await draw(canvas, info!)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': await toBlob(canvas) })])
      flash(copy, t('Image copied. Paste it into Discord, X or anywhere.'))
    } catch {
      flash(copy, t('Could not copy the image here. Use Save image instead.'))
    }
  }

  const save = document.getElementById('pcard-save')!
  save.onclick = async () => {
    try {
      await draw(canvas, info!)
      const url = URL.createObjectURL(await toBlob(canvas))
      const link = document.createElement('a')
      link.href = url
      link.download = 'larxing-card.png'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      flash(save, t('Saved as larxing-card.png'))
    } catch {
      flash(save, t('Could not save the image.'))
    }
  }

  const text = document.getElementById('pcard-text')!
  text.onclick = async () => {
    const points = score(info!)
    const line = t('My Larxing card: {0} tier, score {1}. #Larxing', tier(points), points)
    try {
      await navigator.clipboard.writeText(line)
      flash(text, t('Share text copied.'))
    } catch {
      flash(text, line)
    }
  }

  // 3D tilt and a holographic sheen that follow the pointer.
  const stage = document.getElementById('pcard-stage')!
  stage.onpointermove = event => {
    const box = stage.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width - 0.5
    const y = (event.clientY - box.top) / box.height - 0.5
    stage.style.setProperty('--rx', (-y * 9).toFixed(2) + 'deg')
    stage.style.setProperty('--ry', (x * 12).toFixed(2) + 'deg')
    stage.style.setProperty('--mx', (x + 0.5) * 100 + '%')
    stage.style.setProperty('--my', (y + 0.5) * 100 + '%')
  }
  stage.onpointerleave = () => {
    stage.style.setProperty('--rx', '0deg')
    stage.style.setProperty('--ry', '0deg')
  }
}
