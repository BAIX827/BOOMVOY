import type { PlaceSetting, PlaceStop, Priority, TransportMode } from './types'
import { eachDate, toISODate } from './lib'

/**
 * AI itinerary import: the user copies TEMPLATE_PROMPT into any chat AI, pastes the reply back,
 * and parseItinerary turns it into a trip preview. Parsing is deliberately forgiving because
 * models drift from the template (markdown bullets, full-width punctuation, missing pipes,
 * Chinese or English labels). Nothing the AI wrote is dropped: unreadable lines become day notes
 * and are listed as warnings so the preview can point at them.
 */

export type ImportStop = Omit<PlaceStop, 'id'>

export interface ImportDay {
  /** 1-based day number as written by the AI, or its position when unnumbered. */
  number: number
  date: string
  city: string
  stay?: string
  notes?: string
  stops: ImportStop[]
}

export interface ImportWarning {
  line: number
  text: string
  reason: 'unread' | 'no-dates' | 'no-days' | 'date-gap' | 'no-city'
}

export interface ParsedItinerary {
  name: string
  origin?: string
  startDate: string
  endDate: string
  travellers: number
  budgetPerPerson?: number
  days: ImportDay[]
  warnings: ImportWarning[]
}

export const TEMPLATE_ZH = `旅行：日本慢游
出发地：墨尔本
日期：2026-09-25 至 2026-10-04
人数：2
预算：每人 9000

第1天 2026-09-25 东京
住宿：Hotel Gracery Shinjuku
- 09:00 抵达羽田机场 | 交通 | 约1小时 | 地铁
- 13:00 明治神宫 | 景点 | 必去 | 约2小时 | 步行
- 19:30 一兰拉面 新宿 | 餐饮 | 备注：排队约30分钟

第2天 2026-09-26 东京
住宿：Hotel Gracery Shinjuku
- 09:30 浅草寺 | 景点 | 必去 | 约1.5小时`

export const TEMPLATE_EN = `Trip: Japan Slow Travel
From: Melbourne
Dates: 2026-09-25 to 2026-10-04
People: 2
Budget: 9000 per person

Day 1 2026-09-25 Tokyo
Stay: Hotel Gracery Shinjuku
- 09:00 Arrive at Haneda Airport | transport | 1h | subway
- 13:00 Meiji Shrine | sight | must | 2h | walk
- 19:30 Ichiran Ramen Shinjuku | food | note: about 30 min queue

Day 2 2026-09-26 Tokyo
Stay: Hotel Gracery Shinjuku
- 09:30 Senso-ji | sight | must | 1.5h`

/** The prompt the user sends to their own AI. `request` is one line, or several "- label: answer" lines from the trip brief. */
export function templatePrompt(locale: 'zh' | 'en', request = '') {
  const brief = request.startsWith('- ')
  if (locale === 'en') return `Please plan my whole trip${brief ? '. What I have in mind (fill in anything I left out yourself):\n' + request + '\n' : request ? `: ${request}.` : '.'}
Reply ONLY in the format below so my travel app can read it. Keep one stop per line.
Rules:
- One "Day N YYYY-MM-DD City" heading per day, then "Stay:" with the hotel.
- Each stop: "- HH:MM Place name | category | tags".
- category is one of: sight, food, stay, transport, shopping, activity.
- tags (optional, any order): must / want / maybe, a duration like 2h or 90min, ticket, how to get to the next stop (walk, subway, train, taxi, drive, bike), note: anything else.
- Use real place names that can be found on a map.

${TEMPLATE_EN}`
  return `请帮我安排完整的旅行${brief ? '。我的想法如下（没写到的你来决定）：\n' + request + '\n' : request ? `：${request}。` : '。'}
只按下面的格式回复，方便我的旅行 App 直接读取，每一站单独一行。
规则：
- 每天一行标题「第N天 YYYY-MM-DD 城市」，下一行写「住宿：酒店名」。
- 每一站：「- HH:MM 地点名 | 类别 | 标签」。
- 类别只能是：景点、餐饮、住宿、交通、购物、活动。
- 标签可选、顺序随意：必去 / 想去 / 有空再去，时长（约2小时、90分钟），门票，去下一站的方式（步行、地铁、公交、打车、自驾、骑行），备注：其他说明。
- 地点用地图上能搜到的真实名称。

${TEMPLATE_ZH}`
}

const CATEGORY_WORDS: [string, RegExp][] = [
  ['景点', /^(景点|景區|景区|观光|sight|sights|sightseeing|attraction|landmark|spot)$/i],
  ['餐饮', /^(餐饮|餐飲|美食|吃饭|吃|food|meal|restaurant|eat|dining|cafe)$/i],
  ['住宿', /^(住宿|酒店|入住|hotel|stay|lodging|check-?in)$/i],
  ['交通', /^(交通|transport|transit|transfer|flight|train)$/i],
  ['购物', /^(购物|購物|逛街|shopping|shop|market)$/i],
  ['活动', /^(活动|活動|体验|體驗|activity|experience|tour|show)$/i],
]
const NAME_HINTS: [string, RegExp][] = [
  ['交通', /(机场|機場|airport|站|新干线|新幹線|shinkansen|车站|車站|station|航班|flight|取车|还车|租车|渡轮|ferry|巴士站)/i],
  ['住宿', /(入住|退房|check.?in|check.?out|酒店|hotel|民宿|旅馆|旅館|hostel|ryokan)/i],
  ['餐饮', /(早餐|午饭|午餐|晚饭|晚餐|拉面|拉麵|寿司|壽司|咖啡|café|cafe|餐厅|餐廳|restaurant|ramen|sushi|breakfast|lunch|dinner|料理|居酒屋|烧肉|燒肉|甜品|小吃)/i],
  ['购物', /(购物|商场|商場|市场|市場|outlet|商店街|shopping|market|mall|伴手礼|免税)/i],
]
const PRIORITY_WORDS: [Priority, RegExp][] = [
  ['must', /^(必去|必打卡|一定要去|must|must-?see|must-?do|essential)$/i],
  ['want', /^(想去|推荐|推薦|want|recommended|nice)$/i],
  ['optional', /^(有空再去|可选|可選|备选|備選|optional|maybe|if time)$/i],
]
const TRANSPORT_WORDS: [TransportMode, RegExp][] = [
  ['walking', /^(步行|走路|walk|walking|on foot)$/i],
  ['public', /^(地铁|地鐵|公交|公車|巴士|电车|電車|轻轨|火车|新干线|subway|metro|bus|tram|train|transit|public)$/i],
  ['taxi', /^(打车|的士|出租车|计程车|taxi|uber|cab)$/i],
  ['self-drive', /^(自驾|開車|开车|drive|driving|car)$/i],
  ['cycling', /^(骑行|骑车|單車|单车|bike|cycling|bicycle)$/i],
  ['flight', /^(飞机|飛機|flight|fly)$/i],
]

const DAY_HEAD = /^\s*(?:#{1,6}\s*)?(?:[*_]{1,2})?\s*(?:第\s*([0-9０-９一二三四五六七八九十百]+)\s*[天日]|day\s*([0-9]+))\s*(?:[*_]{1,2})?\s*[:：\-–—·|｜.、]?\s*(.*)$/i
const BULLET = /^\s*(?:[-*•·▪◦‧]|\d+[.)、]|[①-⑳])\s*/
const TIME = /^(?:约|大约|about|around|~)?\s*(\d{1,2})\s*[:：.]\s*(\d{2})|^(?:上午|早上|中午|下午|晚上|傍晚)?\s*(\d{1,2})\s*点\s*(半|\d{1,2}\s*分?)?/i
const HEADER_FIELDS: [keyof Pick<ParsedItinerary, 'name' | 'origin'> | 'dates' | 'people' | 'budget', RegExp][] = [
  ['name', /^\s*(?:[*_#]+\s*)?(?:旅行|行程名?|旅行名称?|名称|标题|trip(?:\s*name)?|title|name)\s*[:：]\s*(.+)$/i],
  ['origin', /^\s*(?:[*_#]+\s*)?(?:出发地|出发城市|出發地|出发|从|from|origin|departure)\s*[:：]\s*(.+)$/i],
  ['dates', /^\s*(?:[*_#]+\s*)?(?:日期|时间|出行日期|旅行日期|dates?|when)\s*[:：]\s*(.+)$/i],
  ['people', /^\s*(?:[*_#]+\s*)?(?:人数|几个人|人|同行人数|people|travell?ers|pax|group size)\s*[:：]\s*(.+)$/i],
  ['budget', /^\s*(?:[*_#]+\s*)?(?:预算|預算|budget)\s*[:：]\s*(.+)$/i],
]
const STAY_LINE = /^\s*(?:[-*•]\s*)?(?:[*_]+\s*)?(?:住宿|住|酒店|入住酒店|stay|hotel|lodging|accommodation)\s*[:：]\s*(.+)$/i
const NOTE_LINE = /^\s*(?:[-*•]\s*)?(?:备注|備註|提示|小贴士|tips?|note|notes)\s*[:：]\s*(.+)$/i

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }

function chineseNumber(raw: string): number {
  const ascii = raw.replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10))
  if (/^\d+$/.test(ascii)) return Number(ascii)
  if (raw === '十') return 10
  const [tens, ones] = raw.split('十')
  if (raw.includes('十')) return (tens ? CN_NUM[tens] || 0 : 1) * 10 + (ones ? CN_NUM[ones] || 0 : 0)
  return CN_NUM[raw] || 0
}

function cleanText(value: string) {
  return value.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function validDate(y: number, m: number, d: number) {
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : undefined
}

/** Finds dates like 2026-09-25, 2026/9/25, 2026年9月25日, 9月25日, 9/25. Returns ISO dates and the text without them. */
export function extractDates(text: string, today = toISODate(new Date())): { dates: string[]; rest: string } {
  const dates: string[] = []
  const thisYear = Number(today.slice(0, 4))
  let lastYear: number | undefined
  let lastMonth: number | undefined
  const rest = text
    .replace(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?/g, (_, y, m, d) => {
      const iso = validDate(Number(y), Number(m), Number(d))
      if (iso) { dates.push(iso); lastYear = Number(y); lastMonth = Number(m) }
      return ' '
    })
    .replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?|(?<![\d:])(\d{1,2})\/(\d{1,2})(?![\d/])/g, (_, m1, d1, m2, d2) => {
      const m = Number(m1 || m2)
      const d = Number(d1 || d2)
      let year = lastYear ?? thisYear
      let iso = validDate(year, m, d)
      if (iso && lastYear === undefined && iso < today) { year += 1; iso = validDate(year, m, d) }
      if (iso) { dates.push(iso); lastYear = year; lastMonth = m }
      return ' '
    })
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?/gi, (_, m1, d1, d2, m2) => {
      const m = MONTHS.indexOf(String(m1 || m2).slice(0, 3).toLowerCase()) + 1
      const d = Number(d1 || d2)
      let year = lastYear ?? thisYear
      let iso = validDate(year, m, d)
      if (iso && lastYear === undefined && iso < today) { year += 1; iso = validDate(year, m, d) }
      if (iso) { dates.push(iso); lastYear = year; lastMonth = m }
      return ' '
    })
    // "9月25日–10月4日" is caught above; "25–28日" style ranges reuse the last month.
    .replace(/(?:[-–—~至到]\s*)(\d{1,2})\s*[日号]/g, (match, d) => {
      if (lastYear === undefined || lastMonth === undefined) return match
      const iso = validDate(lastYear, lastMonth, Number(d))
      if (iso) dates.push(iso)
      return ' '
    })
  return { dates, rest }
}

function addDays(iso: string, n: number) {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + n)
  return date.toISOString().slice(0, 10)
}

function cityFrom(rest: string) {
  const cleaned = cleanText(rest)
    .replace(/[（(][^)）]*[)）]/g, ' ')
    .replace(/(星期|周|週)[一二三四五六日天]|\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/gi, ' ')
    .replace(/^[\s:：\-–—·|｜,，.]+|[\s:：\-–—·|｜,，.]+$/g, '')
  if (!cleaned) return ''
  // "东京 → 京都" travel days sleep in the last city.
  const parts = cleaned.split(/\s*(?:→|->|➝|⇒|>|到|至|\bto\b)\s*/i).map((part) => part.trim()).filter(Boolean)
  const city = (parts[parts.length - 1] || cleaned).split(/[，,·|｜]/)[0].trim()
  return city.length > 40 ? city.slice(0, 40) : city
}

function parseDuration(token: string): number | undefined {
  const hours = token.match(/^(?:约|大约|about|~)?\s*(\d+(?:\.\d+)?)\s*(?:个)?\s*(?:小时|小時|钟头|h|hr|hrs|hours?)$/i)
  if (hours) return Math.round(Number(hours[1]) * 60)
  const minutes = token.match(/^(?:约|大约|about|~)?\s*(\d+)\s*(?:分钟|分鐘|分|min|mins|minutes?)$/i)
  if (minutes) return Number(minutes[1])
  const half = token.match(/^(?:约)?半小时$/)
  return half ? 30 : undefined
}

function parseTime(text: string): { time?: string; end?: string; rest: string } {
  const match = text.match(TIME)
  if (!match) return { rest: text }
  let hour: number
  let minute: number
  if (match[1] !== undefined) {
    hour = Number(match[1]); minute = Number(match[2])
  } else {
    hour = Number(match[3])
    minute = match[4] === '半' ? 30 : match[4] ? Number(match[4].replace(/\D/g, '')) : 0
    if (/下午|晚上|傍晚/.test(match[0]) && hour < 12) hour += 12
  }
  if (hour > 23 || minute > 59) return { rest: text }
  let rest = text.slice(match[0].length)
  let end: string | undefined
  const range = rest.match(/^\s*[-–—~至到]\s*(\d{1,2})\s*[:：.]\s*(\d{2})/)
  if (range && Number(range[1]) < 24 && Number(range[2]) < 60) {
    end = `${pad(Number(range[1]))}:${range[2]}`
    rest = rest.slice(range[0].length)
  }
  return { time: `${pad(hour)}:${pad(minute)}`, end, rest: rest.replace(/^\s*[-–—:：|｜,，、]?\s*/, '') }
}

function minutesBetween(start: string, end: string) {
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  const diff = eh * 60 + em - (sh * 60 + sm)
  return diff > 0 ? diff : undefined
}

function settingFor(category: string): PlaceSetting {
  return ['餐饮', '住宿', '购物'].includes(category) ? 'indoor' : 'mixed'
}

/** Reads one stop line (bullet already removed). Returns undefined when it doesn't look like a stop. */
export function parseStop(raw: string, requireTime = false): ImportStop | undefined {
  const { time, end, rest } = parseTime(cleanText(raw))
  if (requireTime && !time) return undefined
  const segments = rest.split(/\s*[|｜\t]\s*/).map((part) => part.trim()).filter(Boolean)
  if (!segments.length) return undefined
  let name = segments.shift()!
  // Without pipes, models often write "Name（景点，必去，2小时）" or "Name - 备注".
  const bracket = name.match(/^(.*?)[（(]([^)）]+)[)）]\s*$/)
  if (bracket && segments.length === 0) {
    name = bracket[1].trim()
    segments.push(...bracket[2].split(/[，,、;；]/).map((part) => part.trim()).filter(Boolean))
  }
  const dash = segments.length === 0 && name.match(/^(.{2,}?)\s+[-–—]\s+(.+)$/)
  if (dash) { name = dash[1].trim(); segments.push(`备注：${dash[2]}`) }
  name = name.replace(/[：:]\s*$/, '').trim()
  if (!name || name.length > 120) return undefined

  const stop: ImportStop = { name, category: '', setting: 'mixed' }
  const notes: string[] = []
  for (const segment of segments) {
    const token = segment.replace(/^[#＃]/, '').trim()
    const note = token.match(/^(?:备注|備註|说明|說明|提示|note|notes|tip)\s*[:：]\s*(.+)$/i)
    if (note) { notes.push(note[1]); continue }
    const category = CATEGORY_WORDS.find(([, pattern]) => pattern.test(token))
    if (category && !stop.category) { stop.category = category[0]; continue }
    const priority = PRIORITY_WORDS.find(([, pattern]) => pattern.test(token))
    if (priority) { stop.priority = priority[0]; continue }
    const duration = parseDuration(token)
    if (duration) { stop.durationMin = duration; continue }
    if (/^(门票|門票|需要门票|需门票|要门票|ticket|tickets|ticket needed)$/i.test(token)) { stop.ticketNeeded = true; continue }
    const ticketUrl = token.match(/^(?:门票|ticket)s?\s*[:：]?\s*(https?:\/\/\S+)$/i)
    if (ticketUrl) { stop.ticketNeeded = true; stop.ticketUrl = ticketUrl[1]; continue }
    const transport = TRANSPORT_WORDS.find(([, pattern]) => pattern.test(token.replace(/^(?:去下一站|下一站|to next|next)\s*[:：]?\s*/i, '').replace(/\s*\d+\s*(分钟|min).*$/i, '')))
    if (transport) { stop.transportToNext = transport[0]; continue }
    if (/^(已订|已預訂|已预订|booked|reserved)$/i.test(token)) { stop.booked = true; continue }
    notes.push(token)
  }
  if (!stop.category) stop.category = NAME_HINTS.find(([, pattern]) => pattern.test(name))?.[0] || '景点'
  stop.setting = settingFor(stop.category)
  if (time) stop.time = time
  if (time && end && !stop.durationMin) stop.durationMin = minutesBetween(time, end)
  if (notes.length) stop.notes = notes.join('；')
  return stop
}

export function parseItinerary(text: string, options: { today?: string; defaultTravellers?: number } = {}): ParsedItinerary {
  const today = options.today || toISODate(new Date())
  const warnings: ImportWarning[] = []
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let name = ''
  let origin: string | undefined
  let travellers: number | undefined
  let budgetPerPerson: number | undefined
  let headerDates: string[] = []
  const days: (ImportDay & { line: number; hasDate: boolean })[] = []
  let current: (typeof days)[number] | undefined

  lines.forEach((rawLine, index) => {
    const lineNo = index + 1
    const line = rawLine.trim()
    if (!line || /^(```|---+|===+)$/.test(line)) return

    const head = line.match(DAY_HEAD)
    if (head) {
      const number = head[1] ? chineseNumber(head[1]) : Number(head[2])
      const { dates, rest } = extractDates(head[3] || '', today)
      current = { number: number || days.length + 1, date: dates[0] || '', city: cityFrom(rest), stops: [], line: lineNo, hasDate: Boolean(dates[0]) }
      days.push(current)
      return
    }

    if (!current) {
      for (const [field, pattern] of HEADER_FIELDS) {
        const match = line.match(pattern)
        if (!match) continue
        const value = cleanText(match[1])
        if (field === 'name') name = value
        else if (field === 'origin') origin = value
        else if (field === 'dates') headerDates = extractDates(value, today).dates
        else if (field === 'people') { const n = Number(value.match(/\d+/)?.[0]); if (n > 0 && n <= 50) travellers = n }
        else if (field === 'budget') {
          const amount = Number(value.replace(/[,，\s]/g, '').match(/\d+(?:\.\d+)?/)?.[0])
          if (amount > 0) budgetPerPerson = /每人|人均|per\s*person|pp|\/\s*人|each/i.test(value) ? amount : -amount
        }
        return
      }
      // A title line like "# 日本慢游 10 天" before any day.
      if (!name && /^#{1,3}\s+/.test(line)) { name = cleanText(line.replace(/^#+/, '')); return }
      return
    }

    const stay = line.match(STAY_LINE)
    if (stay) { current.stay = cleanText(stay[1]); return }
    const note = line.match(NOTE_LINE)
    if (note) { current.notes = [current.notes, cleanText(note[1])].filter(Boolean).join('\n'); return }

    const bulleted = BULLET.test(line)
    const body = line.replace(BULLET, '')
    const stop = parseStop(body, !bulleted)
    if (stop) { current.stops.push(stop); return }

    current.notes = [current.notes, cleanText(line)].filter(Boolean).join('\n')
    warnings.push({ line: lineNo, text: cleanText(line), reason: 'unread' })
  })

  if (!days.length) {
    warnings.push({ line: 0, text: '', reason: 'no-days' })
  }

  // Dates: header range first, then the first dated day, else a month from today.
  const datedDay = days.find((day) => day.hasDate)
  let startDate = headerDates[0] || (datedDay ? addDays(datedDay.date, -(datedDay.number - 1)) : '')
  if (!startDate) {
    startDate = addDays(today, 30)
    if (days.length) warnings.push({ line: 0, text: startDate, reason: 'no-dates' })
  }
  days.forEach((day, i) => {
    if (!day.date) day.date = addDays(startDate, (day.number || i + 1) - 1)
  })
  days.sort((a, b) => a.date.localeCompare(b.date) || a.number - b.number)
  const lastDay = days.length ? days[days.length - 1].date : startDate
  let endDate = headerDates.length > 1 ? headerDates[headerDates.length - 1] : lastDay
  if (endDate < lastDay) endDate = lastDay
  if (endDate < startDate) endDate = startDate
  const span = eachDate(startDate, endDate, 120)
  if (span.length && span[span.length - 1] !== endDate) endDate = span[span.length - 1]

  // Fill missing cities forward, and flag days the AI skipped so the gap is visible.
  let lastCity = ''
  for (const day of days) {
    if (!day.city) {
      day.city = lastCity
      if (!lastCity) warnings.push({ line: day.line, text: `#${day.number}`, reason: 'no-city' })
    }
    lastCity = day.city || lastCity
  }
  // AIs usually name the hotel once per city; later nights in the same city keep it.
  let lastStay: { city: string; stay: string } | undefined
  for (const day of days) {
    if (day.stay) lastStay = { city: day.city, stay: day.stay }
    else if (lastStay && lastStay.city === day.city && day !== days[days.length - 1]) day.stay = lastStay.stay
  }
  const covered = new Set(days.map((day) => day.date))
  const missing = span.filter((date) => !covered.has(date))
  if (days.length && missing.length) warnings.push({ line: 0, text: missing.join(', '), reason: 'date-gap' })

  const people = travellers || options.defaultTravellers || 1
  const firstCity = days.find((day) => day.city)?.city || ''
  return {
    name: name || (firstCity ? firstCity : ''),
    origin,
    startDate,
    endDate,
    travellers: people,
    budgetPerPerson: budgetPerPerson === undefined ? undefined : budgetPerPerson > 0 ? budgetPerPerson : Math.round(-budgetPerPerson / people),
    days: days.map(({ line: _line, hasDate: _hasDate, ...day }) => day),
    warnings,
  }
}

/** Cities in visiting order with how many days each block lasts, as createTrip expects. */
export function destinationBlocks(parsed: Pick<ParsedItinerary, 'days' | 'startDate' | 'endDate'>) {
  const dates = eachDate(parsed.startDate, parsed.endDate, 120)
  const byDate = new Map(parsed.days.map((day) => [day.date, day.city]))
  const cities: string[] = []
  const counts: number[] = []
  let last = parsed.days[0]?.city || ''
  for (const date of dates) {
    const city = byDate.get(date) || last
    last = city
    if (cities[cities.length - 1] === city) counts[counts.length - 1] += 1
    else { cities.push(city); counts.push(1) }
  }
  return { destinations: cities.filter(Boolean), destinationDays: counts.filter((_, i) => cities[i]) }
}
