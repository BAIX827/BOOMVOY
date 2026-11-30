import assert from 'node:assert/strict'
import { japanTrip, oceanRoadTrip } from '../src/data'
import { localizeSample } from '../src/sampleI18n'
import { stayCoverage } from '../src/stayCoverage'

const CJK = /[一-鿿]/
const CATEGORY_KEYS = new Set(['机票', '住宿', '餐饮', '交通', '活动', '购物', '伴手礼', '其他', '应急', '景点', '休息区'])

function strings(value: unknown, key = '', out: Array<[string, string]> = []) {
  if (typeof value === 'string') out.push([key, value])
  else if (Array.isArray(value)) value.forEach((item) => strings(item, key, out))
  else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => strings(v, k, out))
  return out
}

// The English sample has no Chinese left except category keys, which are translated when shown.
for (const trip of [japanTrip(), oceanRoadTrip()]) {
  const en = localizeSample(trip, 'en')
  const left = strings(en).filter(([key, text]) => CJK.test(text) && key !== 'category' && !CATEGORY_KEYS.has(text))
  assert.deepEqual(left, [], `${trip.id} still has Chinese text in English`)
  // Switching back restores the original sample text.
  assert.equal(localizeSample(en, 'zh').days[0].planA[0].name, trip.days[0].planA[0].name)
}

// Sample hotel bookings carry check-out dates, so Overview can count the covered nights.
const coverage = stayCoverage(japanTrip())
assert.ok(coverage.done === 6 && coverage.undated.length === 0, `expected 6 covered nights, got ${coverage.done}`)
console.log('Sample trip translations and hotel coverage passed')
