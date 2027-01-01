import { $, $$, icon, ib, button, escape as e } from './ui.ts'
import { formatDay, pad, sequence, shift, validDay, weekday, weekdays } from './dates.ts'
import { checklist, checked, noteLimit } from './model.ts'
import type { State, JournalEntry } from './model.ts'

export type JournalView={date:string,list:boolean,query:string}
const colors=['#d37569','#df8865','#e59d5c','#e7af52','#d2b84f','#9eb44e','#73ad68','#46a47a','#278962','#146342']
const tone=(score:number)=>`style="--tone:${colors[score-1]}"`
export const entryAt=(s:State,date:string)=>s.journal.find(entry=>entry.date===date)
const monthKey=(date:string)=>date.slice(0,7)
const countEntries=(n:number)=>n===1?'1 entry':n+' entries'
const byDate=(a:JournalEntry,b:JournalEntry)=>b.date.localeCompare(a.date)

export function monthDays(date:string) {
  const month=monthKey(date)
  const length=new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),0)).getUTCDate()
  return sequence(length).map(i=>month+'-'+pad(i+1))
}
// Keep the selected day number where possible, clamping to the last available day.
export function inMonth(date:string,month:string,today:string) {
  if(!validDay(month+'-01') || month>monthKey(today)) return date
  const days=monthDays(month+'-01')
  const target=days[Math.min(+date.slice(-2),days.length)-1]
  return target>today?today:target
}
export function stepMonth(date:string,delta:-1|1,today:string) {
  const start=monthKey(date)+'-01'
  const target=monthKey(shift(start,delta===1?32:-1))
  return inMonth(date,target,today)
}
function withReviews(s:State){
  const entries=new Map(s.journal.map(row=>[row.date,row]))
  for(const review of s.extras.evenings){
    const old=entries.get(review.date)
    entries.set(review.date,{date:review.date,score:old?.score??null,
      note:[old?.note,'Evening review',...review.answers].filter(Boolean).join(' · ')})
  }
  return [...entries.values()]
}
export function monthSummary(s:State,date:string) {
  const entries=withReviews(s).filter(row=>monthKey(row.date)===monthKey(date))
  const scores=entries.flatMap(row=>row.score===null?[]:[row.score])
  const average=scores.length?(scores.reduce((sum,n)=>sum+n,0)/scores.length).toFixed(1):null
  return {entries,average}
}
export function journalMatches(s:State,query:string) {
  const term=query.trim().toLocaleLowerCase()
  return withReviews(s).filter(row=>!term ||
    [row.note,row.date,formatDay(row.date)].some(text=>text.toLocaleLowerCase().includes(term))).sort(byDate)
}
export function completedNotes(s:State,date:string,note:string) {
  const lines=new Set(note.split('\n').map(line=>line.trim()))
  const additions=checklist(s,date).filter(i=>checked(s,i.id,date)).map(i=>'• '+i.title)
  return [...new Set(additions)].filter(line=>!lines.has(line)).join('\n')
}
function calendarPanel(s:State,v:JournalView,today:string) {
  const {entries,average}=monthSummary(s,v.date)
  const rows=new Map(entries.map(row=>[row.date,row]))
  const days=monthDays(v.date)
  const offset=weekday(days[0])
  const start=monthKey(v.date), latest=monthKey(today)
  return `<div class="jr-month">
      <label class="picker">${formatDay(v.date,'month')} ${icon('down',16)}
        <input id="journal-month" type="month" aria-label="Choose journal month" min="1000-01" max="${latest}" value="${start}">
      </label>
      <div class="row">${ib('jr-prev','Previous month','left',start==='1000-01'?'disabled':'')}
        ${button('jr-today','Today','','','outline small')}
        ${ib('jr-next','Next month','right',start>=latest?'disabled':'')}</div>
    </div>
    <div class="jr-grid" aria-label="${formatDay(v.date,'month')}">
      ${weekdays.map(name=>`<span class="jr-weekday">${name}</span>`).join('')}
      ${days.map((date,i)=>{
        const entry=rows.get(date),score=entry?.score
        const hasText=!!entry?.note.trim()
        const label=formatDay(date)+(score?', '+score+' out of 10':'')+(hasText?', has a note':'')
        const selected=date===v.date
        return `<button type="button" class="jr-day${score?' rated':''}${score && score<=8?' light':''}" data-act="jr-day" data-date="${date}"
          style="${i===0?'grid-column-start:'+(offset+1)+';':''}${score?'--tone:'+colors[score-1]:''}"
          aria-label="${label}" aria-pressed="${selected}" tabindex="${selected?0:-1}"
          ${date===today?'aria-current="date"':''} ${date>today?'disabled':''}>
          <span>${i+1}</span>${hasText?icon('pen',12):''}${score?`<b>${score}</b>`:''}
        </button>`
      }).join('')}
    </div>
    <div class="jr-summary">
      <span>${icon('book',17)}${countEntries(entries.length)}</span>
      <span>Monthly average <strong>${average?average+' / 10':'—'}</strong></span>
    </div>`
}
export function journalList(s:State,v:JournalView,today:string) {
  const rows=journalMatches(s,v.query)
  if(!rows.length) return `<div class="jr-empty">${icon('book',28)}
    <h3>${s.journal.length?'No entries found':'Your first page is blank'}</h3>
    <p>${s.journal.length?'Try another date or word.':'Choose a rating or write a few words to start.'}</p>
    ${button('jr-today','Open today','','','outline small')}</div>`
  return rows.map(({date,score,note})=>`<button type="button" class="jr-row" data-act="jr-day" data-date="${date}"
    ${date>today?'disabled':''} aria-pressed="${date===v.date}">
      ${score?`<b class="${score<=8?'light':''}" ${tone(score)}>${score}</b>`:`<b>${icon('pen',17)}</b>`}
      <span><strong>${formatDay(date)}</strong><small>${e(note.trim().slice(0,180))||'Rating only'}</small></span>${icon('right',17)}
    </button>`).join('')
}
export function journalOverview(s:State,v:JournalView,today:string) {
  if(!v.list) return calendarPanel(s,v,today)
  return `<div class="jr-search row">
      <label class="search">${icon('search',18)}<input type="search" aria-label="Search journal entries" placeholder="Search dates or notes" value="${e(v.query)}" id="journal-search"></label>
      ${button('jr-today','Today','','','outline small')}</div>
    <div id="journal-list">${journalList(s,v,today)}</div>`
}
export function journalStatus(s:State,date:string,pending:boolean) {
  if(pending) return 'Saving…'
  return entryAt(s,date)?'Saved':'Saves automatically'
}
function writingPanel(s:State,date:string,today:string,pending:boolean) {
  const entry=entryAt(s,date),score=entry?.score,note=entry?.note||''
  const [name,...rest]=formatDay(date).split(', ')
  const relative=date===today?'Today':date===shift(today,-1)?'Yesterday':''
  return `<section class="jr-page card" aria-label="Journal entry">
    <div class="jr-cover">
      <div><h2>${name}</h2><p>${rest.join(', ')}</p></div>
      ${relative?`<span>${relative}</span>`:''}
    </div>
    <form id="journal-form" data-date="${date}">
      <div class="jr-rating-title">
        <h3 id="jr-rating-label">How was your day?</h3>
        <div class="jr-current" ${score?'':'hidden'}>
          <strong aria-live="polite">${score?score+' / 10':''}</strong>
          ${ib('jr-clear','Clear rating','close')}
        </div>
      </div>
      <div class="jr-ratings" role="group" aria-labelledby="jr-rating-label">
        ${colors.map((_,n)=>`<button type="button" data-act="jr-rate" data-score="${n+1}" ${tone(n+1)}
          aria-label="${n+1} out of 10" aria-pressed="${score===n+1}">${n+1}</button>`).join('')}
      </div>
      <div class="jr-scale"><span>Difficult</span><span>Wonderful</span></div>
      <label for="journal-note">What did you do?</label>
      <textarea id="journal-note" rows="6" maxlength="${noteLimit}" placeholder="A moment you want to remember…">
${e(note)}</textarea>
      <div class="jr-note-tools">
        ${button('jr-add-tasks','Add completed tasks','plus',completedNotes(s,date,note)?'':'hidden','plain small')}
        <small id="jr-length" ${note.length>noteLimit-500?'':'hidden'}>${note.length} / ${noteLimit}</small>
      </div>
      ${button('evening',s.extras.evenings.some(r=>r.date===date)?'Read evening review':'Evening review','pen',`data-date="${date}"`,'outline wide')}
      <div class="jr-footer">
        <span class="jr-status" role="status">${journalStatus(s,date,pending)}</span>
        ${ib('jr-delete','Delete entry','trash',entry?'':'hidden')}
        ${button('jr-done','Done','check','','primary')}
      </div>
    </form>
  </section>`
}
export function journalPage(s:State,v:JournalView,today:string,pending=false) {
  return `<header class="page-head"><h1>Journal</h1>
    <div class="view-switch" role="group" aria-label="Browse journal">
      ${button('jr-calendar','Calendar','journalCalendar',`aria-pressed="${!v.list}"`)}
      ${button('jr-list','Entries','list',`aria-pressed="${v.list}"`)}
    </div></header>
    <div class="jr-layout">
      <section id="jr-overview" class="card" aria-label="Browse days">${journalOverview(s,v,today)}</section>
      ${writingPanel(s,v.date,today,pending)}
    </div>`
}

// Update the summary without replacing the textarea, its caret or the undo stack.
export function refreshJournal(s:State,v:JournalView,today:string,pending:boolean,refreshCalendar:boolean) {
  const entry=entryAt(s,v.date),score=entry?.score
  const note=$<HTMLTextAreaElement>('#journal-note').value
  for(const btn of $$('.jr-ratings button')) btn.setAttribute('aria-pressed',String(Number(btn.dataset.score)===score))
  $('.jr-current').hidden=!score
  $('.jr-current strong').textContent=score?score+' / 10':''
  $('[data-act=jr-delete]').hidden=!entry
  $('[data-act=jr-add-tasks]').hidden=!completedNotes(s,v.date,note)
  $('.jr-status').textContent=journalStatus(s,v.date,pending)
  $('#jr-length').hidden=note.length<=noteLimit-500
  $('#jr-length').textContent=note.length+' / '+noteLimit
  if(v.list) $('#journal-list').innerHTML=journalList(s,v,today)
  else if(refreshCalendar) $('#jr-overview').innerHTML=calendarPanel(s,v,today)
}
