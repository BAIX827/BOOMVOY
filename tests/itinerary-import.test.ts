import assert from 'node:assert/strict'
import { TEMPLATE_EN, TEMPLATE_ZH, destinationBlocks, extractDates, parseItinerary, parseStop, templatePrompt } from '../src/itineraryImport'
import { createImportedTrip } from '../src/importTrip'
import { useApp } from '../src/store'

const today = '2026-06-01'

// The built-in templates parse completely.
{
  const zh = parseItinerary(TEMPLATE_ZH, { today })
  assert.equal(zh.name, '日本慢游')
  assert.equal(zh.origin, '墨尔本')
  assert.equal(zh.startDate, '2026-09-25')
  assert.equal(zh.endDate, '2026-10-04')
  assert.equal(zh.travellers, 2)
  assert.equal(zh.budgetPerPerson, 9000)
  assert.equal(zh.days.length, 2)
  assert.equal(zh.days[0].city, '东京')
  assert.equal(zh.days[0].stay, 'Hotel Gracery Shinjuku')
  assert.deepEqual(zh.days[0].stops.map((s) => [s.time, s.name, s.category]), [['09:00', '抵达羽田机场', '交通'], ['13:00', '明治神宫', '景点'], ['19:30', '一兰拉面 新宿', '餐饮']])
  assert.equal(zh.days[0].stops[1].priority, 'must')
  assert.equal(zh.days[0].stops[1].durationMin, 120)
  assert.equal(zh.days[0].stops[1].transportToNext, 'walking')
  assert.equal(zh.days[0].stops[0].transportToNext, 'public')
  assert.equal(zh.days[0].stops[2].notes, '排队约30分钟')
  assert.equal(zh.days[0].stops[2].setting, 'indoor')
  assert.equal(zh.days[1].stops[0].durationMin, 90)
  // Only 2 of 10 days written → the gap is reported, nothing invented.
  assert.ok(zh.warnings.some((w) => w.reason === 'date-gap'))
  assert.ok(!zh.warnings.some((w) => w.reason === 'unread'))

  const en = parseItinerary(TEMPLATE_EN, { today })
  assert.equal(en.name, 'Japan Slow Travel')
  assert.equal(en.days[0].city, 'Tokyo')
  assert.equal(en.days[0].stops[1].category, '景点')
  assert.equal(en.days[0].stops[2].category, '餐饮')
  assert.equal(en.days[0].stops[0].durationMin, 60)
  assert.equal(en.budgetPerPerson, 9000)
}

// Messy markdown replies: bold headings, full-width punctuation, Chinese numerals, no pipes, PM times, ranges.
{
  const messy = `好的！下面是你的行程：

# 京都三日游
**出发地：** 上海
**人数：** 3人
**预算：** 总共 9000 元

## **第一天 · 9月30日（周三）· 京都**
住宿：Hotel Resol 京都四条
1. 09:00-11:00 伏见稻荷大社（景点，必去）
2. 12：30 清水寺 ｜ 景点 ｜ 门票 ｜ 公交
* 下午3点半 二年坂 三年坂 - 买七味粉
- 晚上7点 怀石料理晚餐
小贴士：伏见稻荷早去人少

## 第二天 10/1 京都 → 大阪
- 10:00 大阪城公园
这一天可以睡个懒觉

## 第三天
- 11:00 关西机场 | 交通
`
  const p = parseItinerary(messy, { today })
  assert.equal(p.name, '京都三日游')
  assert.equal(p.origin, '上海')
  assert.equal(p.travellers, 3)
  assert.equal(p.budgetPerPerson, 3000)
  assert.equal(p.startDate, '2026-09-30')
  assert.equal(p.endDate, '2026-10-02')
  assert.equal(p.days.length, 3)
  const [d1, d2, d3] = p.days
  assert.equal(d1.city, '京都')
  assert.equal(d1.stay, 'Hotel Resol 京都四条')
  assert.deepEqual(d1.stops.map((s) => s.time), ['09:00', '12:30', '15:30', '19:00'])
  assert.equal(d1.stops[0].name, '伏见稻荷大社')
  assert.equal(d1.stops[0].priority, 'must')
  assert.equal(d1.stops[0].durationMin, 120)
  assert.equal(d1.stops[1].ticketNeeded, true)
  assert.equal(d1.stops[2].name, '二年坂 三年坂')
  assert.equal(d1.stops[2].notes, '买七味粉')
  assert.equal(d1.stops[3].category, '餐饮')
  assert.equal(d1.notes, '伏见稻荷早去人少')
  assert.equal(d2.city, '大阪')
  // Different city → the Kyoto hotel is not carried into Osaka.
  assert.equal(d2.stay, undefined)
  assert.equal(d2.date, '2026-10-01')
  // Unread line is kept as a day note and reported.
  assert.ok(d2.notes?.includes('睡个懒觉'))
  assert.ok(p.warnings.some((w) => w.reason === 'unread' && w.text.includes('睡个懒觉')))
  // Day 3 has no date or city: date follows day 2, city carries over.
  assert.equal(d3.date, '2026-10-02')
  assert.equal(d3.city, '大阪')
  assert.deepEqual(destinationBlocks(p), { destinations: ['京都', '大阪'], destinationDays: [1, 2] })
}

// English reply with month names and no header dates.
{
  const p = parseItinerary(`Trip: Paris long weekend
People: 2

Day 1 – Fri, Oct 16 – Paris
- 10:00 Louvre Museum | sight | ticket | 3h
- 13:30 Lunch at Café de Flore | food

Day 2 (17 October) Paris
- 9:30 Eiffel Tower | must`, { today })
  assert.equal(p.startDate, '2026-10-16')
  assert.equal(p.endDate, '2026-10-17')
  assert.equal(p.days[0].city, 'Paris')
  assert.equal(p.days[0].stops[0].durationMin, 180)
  assert.equal(p.days[0].stops[1].category, '餐饮')
  assert.equal(p.days[1].stops[0].time, '09:30')
  assert.equal(p.days[1].stops[0].priority, 'must')
}

// Hotel named once carries to later nights in the same city, but not to the departure day.
{
  const p = parseItinerary('第1天 2026-12-18 首尔\n住宿：Lotte Hotel\n- 10:00 景福宫\n第2天 首尔\n- 10:00 南山塔\n第3天 首尔\n- 11:00 仁川机场', { today })
  assert.deepEqual(p.days.map((d) => d.stay), ['Lotte Hotel', 'Lotte Hotel', undefined])
}

// No dates anywhere: starts a month from today and says so.
{
  const p = parseItinerary('第1天 首尔\n- 10:00 景福宫\n第2天 首尔\n- 10:00 北村韩屋村', { today })
  assert.equal(p.startDate, '2026-07-01')
  assert.equal(p.days[1].date, '2026-07-02')
  assert.ok(p.warnings.some((w) => w.reason === 'no-dates'))
  assert.equal(p.name, '首尔')
}

// Nothing recognisable.
assert.ok(parseItinerary('hello there', { today }).warnings.some((w) => w.reason === 'no-days'))

// Small helpers.
assert.deepEqual(extractDates('2026/9/25 – 10/4', today).dates, ['2026-09-25', '2026-10-04'])
assert.deepEqual(extractDates('9月25日至10月4日', today).dates, ['2026-09-25', '2026-10-04'])
assert.deepEqual(extractDates('1月3日', '2026-06-01').dates, ['2027-01-03'])
assert.equal(parseStop('明治神宫', true), undefined)
assert.equal(parseStop('明治神宫')?.category, '景点')
assert.equal(parseStop('14:00 京都站 取行李')?.category, '交通')
assert.ok(templatePrompt('zh', '10 天日本').includes('10 天日本'))
assert.ok(templatePrompt('en').includes('Day 1'))
{
  const withBrief = templatePrompt('zh', '- 去哪儿：日本\n- 玩几天：7 天')
  assert.ok(withBrief.includes('我的想法如下') && withBrief.includes('- 玩几天：7 天') && withBrief.includes('第1天'))
  assert.ok(templatePrompt('en', '- Where: Japan').includes('What I have in mind'))
}

// Importing creates a full trip with stops on the right days.
{
  const before = useApp.getState().trips.length
  const p = parseItinerary(TEMPLATE_ZH, { today })
  const id = createImportedTrip(p)
  const trip = useApp.getState().trips.find((t) => t.id === id)!
  assert.equal(useApp.getState().trips.length, before + 1)
  assert.equal(trip.name, '日本慢游')
  assert.equal(trip.days.length, 10)
  assert.equal(trip.days[0].stay, 'Hotel Gracery Shinjuku')
  assert.equal(trip.days[0].planA.length, 3)
  assert.equal(trip.days[1].planA[0].name, '浅草寺')
  assert.equal(trip.days[2].planA.length, 0)
  assert.ok(trip.days[0].planA.every((s) => s.id && !s.locationPending))
  useApp.getState().deleteTrip(id)
}

console.log('itinerary import ok')
