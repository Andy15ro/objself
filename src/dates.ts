// Dates are civil days. Only the device clock is read in local time.
// UTC arithmetic on the individual components avoids DST and timezone shifts.
export type Day = string
export const pad = (n: number) => String(n).padStart(2, '0')
export const yearOf = (d: Day) => Number(d.slice(0, 4))
export const first = (year: number) => year + '-01-01'
export const last = (year: number) => year + '-12-31'
export function localDay(now = new Date()): Day {
  return [now.getFullYear(), pad(now.getMonth()+1), pad(now.getDate())].join('-')
}
const date = (d: Day) => new Date(d + 'T00:00:00Z')
export const validDay = (d: unknown): d is Day =>
  typeof d === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(date(d).valueOf()) && date(d).toISOString().slice(0,10) === d

export function shift(d: Day, days: number) {
  const value = date(d)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0,10)
}
export const weekday = (d: Day) => (date(d).getUTCDay()+6)%7
export const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
export const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
export const sequence = (n:number) => Array.from({length:n}, (_,i)=>i)
export function formatDay(d: Day, format: 'full'|'short'|'month'|'brief' = 'full') {
  return formats[format].format(date(d))
}
const formatter = (opts:Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', {...opts, timeZone:'UTC'})
const formats = {
  full: formatter({weekday:'long', month:'long', day:'numeric', year:'numeric'}),
  short: formatter({month:'short', day:'numeric', year:'numeric'}),
  month: formatter({month:'long', year:'numeric'}),
  brief: formatter({weekday:'short', month:'short', day:'numeric'})
}
export function suggest(year:number, today=localDay()) {
  return year === yearOf(today) ? today : first(year)
}
export function calendar(year:number) {
  const offset = weekday(first(year))
  const days = sequence(validDay(year+'-02-29') ? 366 : 365).map(i => ({
    day: shift(first(year),i), column: Math.floor((i+offset)/7), row: (i+offset)%7
  }))
  return {days, columns: days[days.length-1].column+1}
}
export const scale = ['#E9EDEB','#B9EACB','#78D39D','#36AB70','#187B4D','#0B4D33']
export const shade = (n:number) => scale[Math.min(n,5)]
