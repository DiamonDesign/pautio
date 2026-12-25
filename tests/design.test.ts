import { test } from 'node:test'
import assert from 'node:assert/strict'
import { design } from '../packages/server/design.ts'

const check = (property: string, before: string, after: string) =>
  design.safeParse({
    version: 1,
    scope: 'all',
    changes: [{ property, before, after }],
    breakpointInfo: { width: 1440, from: null, to: 1150, name: null },
  }).success

test('design accepts tokens and computed values safely', () => {
  assert.ok(check('margin-left', '12px', 'var(--space-4)'))
  assert.ok(check('font-weight', '450', '700'))
  assert.ok(check('font-family', '"日本語", sans-serif', 'Arial'))
  assert.ok(check('border-radius', '50%', '12px'))
  assert.ok(!check('margin-left', '12px', 'var(--space-4, 0px)'))
  assert.ok(!check('margin-left', '12px', 'var(--space-4);color:red'))
})
