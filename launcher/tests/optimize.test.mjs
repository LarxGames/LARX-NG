import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/optimize.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { optimizePlan } = await import('data:text/javascript,' + encodeURIComponent(js))
const GB = 2 ** 30

test('optimize mode follows the graphics card', () => {
  const high = optimizePlan('NVIDIA GeForce RTX 4080', 'nvidia', 15.6 * GB)
  assert.deepEqual([high.console, high.settings.frame_generator, high.settings.upscaler_mode], ['series-x', 'dlss', 'quality'])
  const mid = optimizePlan('NVIDIA GeForce RTX 3060 Ti', 'nvidia', 7.8 * GB)
  assert.deepEqual([mid.settings.upscaler, mid.settings.frame_generator, mid.settings.upscaler_mode], ['dlss', 'fsr', 'balanced'])
  const low = optimizePlan('NVIDIA GeForce GTX 1650', 'nvidia', 3.9 * GB)
  assert.deepEqual([low.settings.upscaler, low.settings.frame_generation, low.resolution], ['fsr', 'off', '1920x1080'])
  assert.equal(optimizePlan('AMD Radeon RX 6600', 'amd', 7.9 * GB).settings.upscaler, 'fsr')
})
