import type { State } from './model.ts'
import { yearOf, localDay } from './dates.ts'

export const $ = <T extends HTMLElement = HTMLElement>(q:string, root:ParentNode=document) => root.querySelector<T>(q)!
export const $$ = <T extends HTMLElement = HTMLElement>(q:string, root:ParentNode=document) => Array.from(root.querySelectorAll<T>(q))
export const escape = (v:string) => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const paths:Record<string,string> = {
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.5 7.5L14 14L7.5 16.5L10 10Z',
  undo:'M9 5L3 11L9 17M3 11H14Q21 11 21 19',
  redo:'M15 5L21 11L15 17M21 11H10Q3 11 3 19',
  layout:'M3 3H21V10H3ZM3 14H10V21H3ZM14 14H21V21H14Z',
  play:'M7 4L20 12L7 20Z',
  moon:'M20.8 14.5A9 9 0 0 1 9.5 3.2a9 9 0 1 0 11.3 11.3Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6.5 6.5M17.5 17.5L19 19M5 19L6.5 17.5M17.5 6.5L19 5',
  spark:'M10 3L12.4 9.6L19 12L12.4 14.4L10 21L7.6 14.4L1 12L7.6 9.6ZM19 2V8M16 5H22M20 17V21M18 19H22',
  trend:'M3 19H21M3 5V19M6 14L11 9L14 12L21 5M16 5H21V10',
  audit:'M4 5H20M4 12H20M4 19H20M7 3V7M17 10V14M11 17V21',
  heart:'M12 21L3.5 12C-2 4 8 0 12 7C16 0 26 4 20.5 12Z',
  book:'M12 6C9 4 5 4 2 5V19C5 18 9 18 12 20C15 18 19 18 22 19V5C19 4 15 4 12 6ZM12 6V20M6 9L8 9.5M6 13L8 13.5M16 9.5L18 9M16 13.5L18 13',
  pen:'M4 20L5 15L16 4Q17.5 2.5 19.5 4.5Q21.5 6.5 20 8L9 19L4 20ZM14 6L18 10M13 20H21',
  journalCalendar:'M6 4H18Q21 4 21 7V18Q21 21 18 21H6Q3 21 3 18V7Q3 4 6 4ZM7 2V6M17 2V6M3 9H21M8 13H9M12 13H13M16 13H17M8 17H9M12 17H13',
  donut:'M10 3A9 9 0 1 0 21 14H15A3.5 3.5 0 1 1 10 9ZM14 3V9.5L14.5 10H21A9 9 0 0 0 14 3Z',
  star:'M12 2.7l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.72l-5.88 3.09 1.12-6.55-4.76-4.64 6.58-.96Z',
  week:'M5 4H19Q21 4 21 6V18Q21 20 19 20H5Q3 20 3 18V6Q3 4 5 4ZM3 9H21M9 9V20M15 9V20',
  calendar:'M6 5H18Q21 5 21 8V18Q21 21 18 21H6Q3 21 3 18V8Q3 5 6 5ZM3 10H21M7 3V7M17 3V7M8 15H10V17H8Z',
  grid:'M4 3H20Q21 3 21 4V20Q21 21 20 21H4Q3 21 3 20V4Q3 3 4 3ZM9 3V21M15 3V21M3 9H21M3 15H21',
  bars:'M4 20V13M10 20V5M16 20V10M22 20V3',
  gear:'M9.6 4L10 2H14L14.4 4L17 5.5L19 5L21 8.5L19.5 10V14L21 15.5L19 19L17 18.5L14.4 20L14 22H10L9.6 20L7 18.5L5 19L3 15.5L4.5 14V10L3 8.5L5 5L7 5.5ZM15.5 12A3.5 3.5 0 1 1 8.5 12A3.5 3.5 0 1 1 15.5 12',
  down:'M6 9L12 15L18 9',up:'M6 15L12 9L18 15',left:'M15 5L8 12L15 19',right:'M9 5L16 12L9 19',
  arrow:'M4 12H20M13 5L20 12L13 19', plus:'M5 12H19M12 5V19',close:'M5 5L19 19M5 19L19 5',
  check:'M4 12L9.5 17.5L20 6.5',more:'M5 11.6a.6.6 0 1 0 0 .8a.6.6 0 1 0 0-.8M12 11.6a.6.6 0 1 0 0 .8a.6.6 0 1 0 0-.8M19 11.6a.6.6 0 1 0 0 .8a.6.6 0 1 0 0-.8',
  copy:'M14 8H10Q8 8 8 10V19Q8 21 10 21H19Q21 21 21 19V10Q21 8 19 8ZM15 5Q15 3 13 3H5Q3 3 3 5V13Q3 15 5 15',
  target:'M21 12A9 9 0 1 1 12 3M17 12A5 5 0 1 1 12 7M12 12L21 3M17 7V3L20 1V4H23L21 7Z',
  flag:'M5 21V4C10 0 14 8 20 4V14C14 18 10 10 5 14',
  help:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9A3 3 0 1 1 13 12Q12 12.5 12 14M12 17V17.2',
  archive:'M3 4H21V8H3ZM5 8V20H19V8M10 12H14',
  loop:'M3 11V9Q3 6 6 6H21L17 2M21 13V15Q21 18 18 18H3L7 22',
  search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',
  list:'M4 6H5M4 12H5M4 18H5M9 6H21M9 12H21M9 18H21',
  eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
  hide:'M3 3L21 21M9 5Q16 3 22 12L19 16M5 8L2 12Q8 21 16 18M9 10Q7 16 14 15',
  edit:'M4 15L16 3Q17 2 18 3L21 6Q22 7 21 8L9 20L3 21ZM14 5L19 10',
  trash:'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
  download:'M12 3V16M7 11L12 16L17 11M4 16V21H20V16',
  upload:'M12 16V3L7 8M12 3L17 8M4 16V21H20V16',
  device:'M4 4H20V16H4ZM2 20H22',
  skip:'M5 18V6L14 12ZM18 6V18', expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  note:'M5 3H19V15L13 21H5ZM13 21V15H19M9 8H15M9 12H12',
  clock:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 6V12L16 14',
}
export const icon = (name:string,size=20) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
export const button = (action:string,label:string,glyph='',extra='',cls='') =>
  `<button type="button" class="btn ${cls}" data-act="${action}" ${extra}>${glyph?icon(glyph,18):''}${label}</button>`
export const ib = (act:string,title:string,glyph:string,extra='',cls='') =>
  `<button type="button" class="ib ${cls}" data-act="${act}" aria-label="${escape(title)}" title="${escape(title)}" ${extra}>${icon(glyph)}</button>`
export const brand='<span class="brand"><img src="./mark.svg" alt="" width="29" height="29">Objself</span>'
export const count = (n:number,noun:string) => n+' '+noun+(n===1?'':'s')
export function yearSelect(s:State,year:number) {
  const now=yearOf(localDay())
  const years=Array.from(new Set([now,now+1,year,...s.plans.map(p=>p.year)])).sort()
  return `<span class="pick year"><select id="year" aria-label="Year">${years.map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')}</select>${icon('down',16)}</span>`
}
export const idAttr=(id:string)=>`data-id="${id}"`
export const closeBtn=()=>ib('close','Close','close')
export const heading=(title:string)=>`<header class="sheet-head"><h2 id="sheetTitle">${title}</h2>${closeBtn()}</header>`
export const option = (v:string,t:string,chosen:boolean) => `<option value="${v}" ${chosen?'selected':''}>${escape(t)}</option>`
export const emptyIcon = (name:string) => `<span class="empty-icon">${icon(name,26)}</span>`
