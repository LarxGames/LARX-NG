import type { Hardware, LaunchOptions } from './types'

/** What the optimizer needs to know about the machine and the installed runtimes. */
export interface OptimizeInput {
  hardware: Hardware
  isNvidia: boolean
  /** Runtime state from the Runtimes tab; `checked` is false until it was read. */
  dlssReady: boolean
  streamlineReady: boolean
  mfgReady: boolean
  runtimesChecked: boolean
}

export type OptimizeTier = 'entry' | 'low' | 'mid' | 'high' | 'ultra'

export interface OptimizePlan {
  tier: OptimizeTier
  /** In-game settings written to settings.ini. */
  title: Record<string, string>
  /** Launcher options written to the launcher config. */
  launch: Partial<LaunchOptions>
  /** Result lines as [message, ...args]; the caller runs each through t(). */
  summary: [string, ...string[]][]
}

const GIB = 2 ** 30

export function tierForVram(vramGb: number): OptimizeTier {
  if (vramGb < 6) return 'entry'
  if (vramGb < 8) return 'low'
  if (vramGb < 12) return 'mid'
  if (vramGb < 16) return 'high'
  return 'ultra'
}

/** Rendering threads (5 to 8) from the logical core count. */
export function renderThreadsFor(logicalCores: number): number {
  if (logicalCores >= 16) return 8
  if (logicalCores >= 12) return 7
  if (logicalCores >= 8) return 6
  return 5
}

/**
 * Pick settings that suit this PC. Returns null when the graphics card was not
 * detected, because every choice below depends on its video memory.
 */
export function computeOptimization(input: OptimizeInput): OptimizePlan | null {
  const { hardware, isNvidia } = input
  const vramGb = (hardware.vramBytes ?? 0) / GIB
  if (vramGb <= 0) return null

  const tier = tierForVram(vramGb)
  const rtx = isNvidia && /\bRTX\b/i.test(hardware.gpu ?? '')
  const title: Record<string, string> = {}
  const launch: Partial<LaunchOptions> = {}
  const summary: [string, ...string[]][] = []

  // Console profile and texture detail follow video memory.
  launch.console = tier === 'ultra' ? 'series-x' : 'series-s'
  title.texture_detail = tier === 'entry' || tier === 'low' ? '2 levels down' : 'default'
  summary.push(['Console profile: {0}', launch.console === 'series-x' ? 'Series X' : 'Series S'])
  if (title.texture_detail !== 'default') summary.push(['Texture detail: −2 levels'])

  // Upscaler: DLSS on RTX cards, FSR everywhere else.
  title.upscaler = rtx ? 'dlss' : 'fsr'
  title.upscaler_mode = tier === 'entry' ? 'performance' : tier === 'low' || tier === 'mid' ? 'balanced' : 'quality'
  summary.push(['Upscaler: {0}', `${rtx ? 'DLSS' : 'FSR'} ${title.upscaler_mode}`])

  // Frame generation costs video memory and CPU time, so small cards skip it.
  if (tier === 'entry' || tier === 'low') {
    title.frame_generation = 'default'
    title.frame_generator = 'default'
    summary.push(['Frame generation: off'])
  } else if (rtx && (!input.runtimesChecked || (input.streamlineReady && input.mfgReady))) {
    title.frame_generation = '2x'
    title.frame_generator = 'dlss'
    title.reflex = 'on'
    launch.useMfgUnlocker = true
    summary.push(['Frame generation: {0}', 'DLSS 2× + Reflex'])
  } else {
    title.frame_generation = '2x'
    title.frame_generator = 'fsr'
    summary.push(['Frame generation: {0}', 'FSR 2×'])
  }

  // CPU threads for rendering.
  const threads = renderThreadsFor(hardware.logicalCores)
  launch.subrenderWorkers = threads
  summary.push(['Rendering threads: {0}', String(threads)])

  return { tier, title, launch, summary }
}
