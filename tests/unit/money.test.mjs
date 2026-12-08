import test from 'node:test'
import assert from 'node:assert/strict'
import { formatMoney, moneyInput, parseMoneyInput } from '../../src/renderer/src/utils/money.ts'

test('money entry parses whole dinars and centimes without floating point', () => {
  assert.equal(parseMoneyInput('12'), 1_200)
  assert.equal(parseMoneyInput('12.3'), 1_230)
  assert.equal(parseMoneyInput('12.34'), 1_234)
  assert.equal(moneyInput(1_234), '12.34')
})

test('money entry rejects malformed and out-of-range amounts', () => {
  for (const input of ['', '-1', '1.234', '1,50', '20000001'])
    assert.equal(parseMoneyInput(input), null)
})

test('DZD formatting is locale-aware', () => {
  assert.match(formatMoney(1_234), /12/)
  assert.match(formatMoney(1_234), /DZD|DA|دج/i)
})
