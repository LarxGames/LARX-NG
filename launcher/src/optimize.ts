/** Optimize mode: picks graphics settings from the detected card. */
export interface OptimizePlan {
  console: 'series-s' | 'series-x'
  /** undefined keeps the player's resolution. */
  resolution?: string
  settings: Record<string, string>
}

export function optimizePlan(gpu: string, vendor: string | undefined, vramBytes: number): OptimizePlan {
  const gb = vramBytes / 2 ** 30
  const rtx = vendor === 'nvidia' && /\bRTX\b/i.test(gpu)
  // DLSS frame generation needs an RTX 40 or 50 card.
  const dlssFg = rtx && /\bRTX\s*[45]0\d0\b/i.test(gpu)
  const arc = vendor === 'intel' && /\bArc\b.*\b[AB]\d{3}\b/i.test(gpu)
  // Cards report slightly less than their nominal size (8 GB reads about 7.8).
  const mode = gb < 7 ? 'performance' : gb < 11 ? 'balanced' : 'quality'
  const frameGen = gb >= 5

  return {
    console: gb < 11 ? 'series-s' : 'series-x',
    resolution: gb < 3 ? '1280x720' : gb < 7 ? '1920x1080' : undefined,
    settings: {
      upscaler: rtx ? 'dlss' : arc ? 'xess' : 'fsr',
      upscaler_mode: mode,
      frame_generation: frameGen ? '2x' : 'off',
      frame_generator: dlssFg ? 'dlss' : arc ? 'xess' : 'fsr',
      ray_reconstruction: 'off',
      reflex: vendor === 'nvidia' ? 'on' : 'default',
      texture_detail: gb < 7 ? '2 levels down' : 'default',
    },
  }
}
