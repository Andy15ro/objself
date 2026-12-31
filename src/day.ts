import { $, $$, escape as e, icon, ib, button, idAttr, count, heading, emptyIcon } from './ui.ts'
import { first,last,yearOf,formatDay,shift,weekday,weekdays,sequence,shade,validDay } from './dates.ts'
import { active,bySlot,getItem,checked,scheduled,checklist,totals,matches,allDays,preview } from './model.ts'
import type { State, Item, Rule } from './model.ts'

export function todayPage(s:State,day:string,today:string) {
  const list=checklist(s,day)
  const days=totals(s)
  const total=days.get(day)?.size||0
  const week=sequence(7).map(n=>shift(day,n-weekday(day)))
  const hasPlan=active(s,yearOf(day)).some(i=>i.kind!=='ambition')
  const add=hasPlan?button('choose','Choose from plan','plus','','primary'):button('create-plan','Create year plan','grid','','primary')
  return `<header class="page-head"><h1>${day===today?'Today':formatDay(day,'brief')}</h1>
     ${button('to-plan','<span>Year plan</span>','grid','aria-label="Open saved year plan"','outline')}</header>
    <div class="date-head"><label class="picker">${formatDay(day,'month')} ${icon('down',17)}<input type="date" aria-label="Select date" id="day" value="${day}" min="1000-01-01" max="9999-12-31"></label>
    <div class="row tight">${ib('prev','Previous day','left')}${button('today','Today','','','outline small')}${ib('next','Next day','right')}</div></div>
    <div class="strip">${week.map((d,i)=>`<button data-act="date" data-date="${d}" class="${d===day?'chosen':''} ${d===today?'now':''}" aria-pressed="${d===day}" aria-label="${formatDay(d)}, ${count(checklist(s,d).length,'item')}"><span>${weekdays[i]}</span><b>${Number(d.slice(-2))}</b><i class="${checklist(s,d).length?'dot':''}"></i></button>`).join('')}</div>
    <div class="row spread progress-top"><strong>${total} of ${list.length} complete</strong><span>${formatDay(day,'brief')}</span></div>
    <div class="bar"><i style="width:${list.length?100*total/list.length:0}%"></i></div>
    <div class="recent"><span>Last 7 days</span>${sequence(7).map(i=>{
      const d=shift(today,i-6), n=days.get(d)?.size||0
      return `<button data-act="date" data-date="${d}" data-tip="${formatDay(d,'brief')} · ${count(n,'completion')}" aria-label="${formatDay(d)}, ${count(n,'completion')}"><i style="background:${shade(n)};color:${n>3?'white':'inherit'}">${n}</i></button>`
    }).join('')}</div>
    ${list.length?`<div class="row spread todo-head"><h2>Checklist</h2>${add}</div>${rows(s,day,today)}`:
    `<div class="empty">${emptyIcon('calendar')}<h2>What would you like to do today?</h2>
      <p>${hasPlan?'Pick the goals and actions you want to work on.':'Add a goal to your '+yearOf(day)+' plan to start your checklist.'}</p>${add}</div>`}`
}
export function rows(s:State,d:string,today:string,focus='') {
  const list=checklist(s,d)
  const linked=getItem(s,focus)
  return `<ul class="tasks">${list.map(i=>{
    const done=checked(s,i.id,d)
    const parent=getItem(s,i.parent)
    const sub=[parent?.title, i.archived?'Archived':'',s.rules.some(r=>r.item===i.id && matches(r,d) && r.start!==r.end)?'Routine':'',focus===i.id?(done?'Checked':'Scheduled · unchecked'):''].filter(Boolean).map(t=>e(t!)).join(' · ')
    const attr=idAttr(i.id)+` data-date="${d}"`
    return `<li class="task ${focus===i.id?'highlight':''} ${done?'done':''}">
      <button role="checkbox" aria-checked="${done}" aria-label="${e(i.title)}" type="button" class="check" data-act="toggle" ${attr} ${d>today?'disabled title="Available on this date"':''}><span>${done?icon('check',17):''}</span></button>
      <button class="task-title" data-act="item" ${attr}><strong>${e(i.title)}</strong>${sub?`<small>${sub}</small>`:''}</button>
      ${ib('task-menu','Options for '+i.title,'more',attr)}</li>`
  }).join('')}</ul>${linked&&!scheduled(s,linked,d)?`<p class="highlight missing">${e(linked.title)} · Not scheduled on this date</p>`:''}
    ${list.length && d>today?'<p>Checkmarks become available on the scheduled date.</p>':''}`
}
export function dayPanel(s:State,d:string,today:string,focus:string) {
  const list=checklist(s,d)
  return heading(formatDay(d))+`<p>${list.filter(i=>checked(s,i.id,d)).length} of ${list.length} complete</p>
    ${rows(s,d,today,focus)}${!list.length?'<p>No items planned.</p>':''}
    ${button('date','Open checklist','calendar',`data-date="${d}"`,'outline wide')}`
}
export function taskMenu(s:State,i:Item,d:string) {
  const list=checklist(s,d), idx=list.findIndex(a=>a.id===i.id)
  return heading(e(i.title))+`<p>${formatDay(d)}</p><div class="stack">
    ${button('move-up','Move up','up',idx===0?'disabled':'','outline')}
    ${button('move-down','Move down','down',idx===list.length-1?'disabled':'','outline')}
    ${i.archived?'':button('change','Change routine from this date','loop','','outline')+
      button('stop','Stop scheduling from this date','calendar','','outline')}
    ${button('skip','Skip this occurrence','skip',checked(s,i.id,d)?'disabled':'','outline')}
    ${checked(s,i.id,d)?'<p>Uncheck this item before skipping it.</p>':''}
    ${button('item','View details','note',idAttr(i.id),'plain')}</div>`
}

export type ScheduleView={item:string,date:string,mode:string,change?:boolean}
export function scheduleForm(s:State,v:ScheduleView) {
  const year=yearOf(v.date), item=getItem(s,v.item)
  const list=active(s,year)
  const r=v.change?s.rules.find(a=>a.item===v.item && matches(a,v.date) && a.start!==a.end):undefined
  const mode=r?r.days.length===7?'daily':'weekdays':v.mode
  const opts=['This date only','Every day','Selected weekdays']
  const choices=(i:Item)=>`<label class="choice" data-name="${e((i.title+' '+(getItem(s,i.parent)?.title||'')).toLowerCase())}">
    <input type="checkbox" name="items" value="${i.id}" ${scheduled(s,i,v.date)?'checked':''}><span>${e(i.title)}</span><small>${i.kind==='goal'?'Goal':''}</small></label>`
  return heading(v.change?'Change routine':item?mode==='once'?'Add to a day':'Set a routine':'Choose from plan')+
    `<form id="schedule" class="stack">
    ${item?`<div class="context">${icon('flag',17)}${e(item.title)}</div>`:
    `<label class="search">${icon('search',18)}<input type="search" id="search" placeholder="Search goals and actions" aria-label="Search goals and actions"></label>
    <div class="choices">${list.filter(i=>i.kind==='goal').sort(bySlot).map(g=>`<div class="group"><h3>${e(g.title)}</h3>${choices(g)}${list.filter(a=>a.parent===g.id).sort(bySlot).map(choices).join('')}</div>`).join('')}
    <p id="noMatch" hidden>No matching items.</p></div>`}
    <fieldset class="modes"><legend>Schedule</legend>${['once','daily','weekdays'].map((m,n)=>`<label><input type="radio" name="mode" value="${m}" ${mode===m?'checked':''}><span>${opts[n]}</span></label>`).join('')}</fieldset>
    <fieldset id="weekdays" class="weekdays"><legend>Repeat on</legend>${weekdays.map((w,n)=>`<label><input type="checkbox" name="days" value="${n}" ${r?r.days.includes(n)?'checked':'':weekday(v.date)===n?'checked':''}><span>${w}</span></label>`).join('')}</fieldset>
    <div class="dates"><label>Start date<input type="date" required name="start" min="${v.change?v.date:first(year)}" max="${last(year)}" value="${v.date}"></label>
    <label id="until">End date (optional)<input type="date" name="end" min="${v.date}" max="${last(year)}" value="${r && r.end!==last(year)?r.end:''}"></label></div>
    <div class="hint" id="occurrences" aria-live="polite"></div>
    ${v.change?`<p>Replaces this item’s schedule from ${formatDay(v.date,'short')}. Completed days are kept.</p>`:''}
    <button class="btn primary" type="submit">${v.change?'Update routine':'Save schedule'}</button></form>`
}
export function readRule(v:ScheduleView):Rule {
  const f=$<HTMLFormElement>('#schedule')
  const data=new FormData(f)
  const mode=data.get('mode'), start=String(data.get('start'))
  const end=mode==='once'?start:String(data.get('end')||last(yearOf(v.date)))
  const days=mode==='weekdays'?data.getAll('days').map(Number):allDays
  return {start,end,days,item:v.item}
}
export function updateSchedule(s:State,v:ScheduleView,resetSelection=false) {
  const rule=readRule(v)
  const mode=$<HTMLInputElement>('input[name=mode]:checked').value
  $('#weekdays').hidden=mode!=='weekdays'
  $('#until').hidden=mode==='once'
  const end=$<HTMLInputElement>('input[name=end]')
  end.disabled=mode==='once'
  end.min=rule.start
  const ok=validDay(rule.start)&&validDay(rule.end)&&rule.start>=first(yearOf(v.date))&&rule.end<=last(yearOf(v.date))
  const next=ok?preview(rule):[]
  const picks=$$<HTMLInputElement>('input[name=items]')
  if(resetSelection && ok) {
    for(const input of picks) {
      const wasSelected=input.checked && !input.defaultChecked
      input.defaultChecked=scheduled(s,getItem(s,input.value),rule.start)
      input.checked=input.defaultChecked || wasSelected
    }
  }
  const enabled=!!v.item||picks.some(i=>i.checked || (i.defaultChecked && mode==='once'))
  $<HTMLButtonElement>('#schedule [type=submit]').disabled=!next.length || !enabled
  const already=mode==='once' && v.item && next.length && scheduled(s,getItem(s,v.item),rule.start)
  $('#occurrences').textContent=next.length ?
    (already?'Already scheduled · ':mode==='once'?'On ':'Next dates · ')+next.map(d=>formatDay(d,'short')).join('  ·  ') :
    'Select at least one valid date in '+yearOf(v.date)+'.'
}
