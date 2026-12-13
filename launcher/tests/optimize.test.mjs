import assert from 'node:assert/strict'
import test from 'node:test'
import { computeOptimization, renderThreadsFor, tierForVram } from '../src/optimize.ts'

const GIB = 2 ** 30
const ready = { dlssReady: true, streamlineReady: true, mfgReady: true, runtimesChecked: true }
const pc = (gpu, gb, cores, isNvidia, extra = ready) => computeOptimization({
  hardware: { gpu, vendorId: null, vramBytes: gb * GIB, logicalCores: cores, os: 'Windows 11' }, isNvidia, ...extra,
})

test('unknown video memory leaves everything unchanged', () => {
  assert.equal(computeOptimization({ hardware: { gpu: null, vendorId: null, vramBytes: null, logicalCores: 8, os: '' }, isNvidia: false, ...ready }), null)
})

test('VRAM tiers and thread counts', () => {
  assert.deepEqual([4, 6, 8, 12, 16].map(tierForVram), ['entry', 'low', 'mid', 'high', 'ultra'])
  assert.deepEqual([4, 8, 12, 16, 32].map(renderThreadsFor), [5, 6, 7, 8, 8])
})

test('small NVIDIA card: Series S, lower textures, no frame generation', () => {
  const plan = pc('NVIDIA GeForce RTX 3050', 4, 6, true)
  assert.equal(plan.launch.console, 'series-s')
  assert.equal(plan.title.texture_detail, '2 levels down')
  assert.equal(plan.title.upscaler, 'dlss')
  assert.equal(plan.title.upscaler_mode, 'performance')
  assert.equal(plan.title.frame_generation, 'default')
  assert.equal(plan.launch.subrenderWorkers, 5)
})

test('RTX with the DLSS stack uses DLSS frame generation and Reflex', () => {
  const plan = pc('NVIDIA GeForce RTX 3070', 8, 16, true)
  assert.deepEqual([plan.title.upscaler, plan.title.upscaler_mode, plan.title.frame_generator, plan.title.reflex], ['dlss', 'balanced', 'dlss', 'on'])
  assert.equal(plan.launch.useMfgUnlocker, true)
  assert.equal(plan.launch.subrenderWorkers, 8)
})

test('RTX without Streamline falls back to FSR frame generation', () => {
  const plan = pc('NVIDIA GeForce RTX 4070', 12, 12, true, { ...ready, streamlineReady: false })
  assert.equal(plan.title.upscaler, 'dlss')
  assert.equal(plan.title.frame_generator, 'fsr')
  assert.equal(plan.launch.useMfgUnlocker, undefined)
})

test('Radeon and GTX cards use FSR; 16 GB or more gets Series X', () => {
  const amd = pc('AMD Radeon RX 7900 XTX', 24, 16, false)
  assert.equal(amd.launch.console, 'series-x')
  assert.deepEqual([amd.title.upscaler, amd.title.frame_generator, amd.title.upscaler_mode], ['fsr', 'fsr', 'quality'])
  assert.equal(pc('NVIDIA GeForce GTX 1660', 6, 8, true).title.upscaler, 'fsr')
})
