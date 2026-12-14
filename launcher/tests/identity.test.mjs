import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')

test('the identity layer loads after the shell so it owns the look', () => {
  const main = read('../src/main.ts')
  const order = ['./theme.css', './style.css', './shell.css', './identity.css'].map(file => main.indexOf(`import '${file}'`))
  assert.ok(order.every(i => i >= 0), 'every stylesheet is imported')
  assert.deepEqual(order, [...order].sort((a, b) => a - b))
})

test('the identity layer takes its colours from theme tokens, not raw hex values', () => {
  const css = read('../src/identity.css').replace(/\/\*[\s\S]*?\*\//g, '')
  // White and black appear only as mix partners; the two link colours are the Fluxer brand blue.
  const allowed = new Set(['#fff', '#000', '#4641d9', '#5752ec'])
  const stray = [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(m => m[0].toLowerCase()).filter(hex => !allowed.has(hex))
  assert.deepEqual(stray, [])
})

test('every accent surface in the identity layer has a right-to-left counterpart where it is directional', () => {
  const css = read('../src/identity.css')
  for (const directional of ['linear-gradient(\n    90deg', 'linear-gradient(90deg']) {
    if (!css.includes(directional)) continue
    assert.ok(css.includes('270deg'), 'a 90deg gradient needs a 270deg mirror for RTL')
  }
})
