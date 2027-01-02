import { $, $$, icon, button, heading, escape as e, idAttr, option } from './ui.ts'
import { allDays, getItem, timeLabel, timingValid, uid, followsWeek,weekActions } from './model.ts'
import type { State, Timing } from './model.ts'
import { dayMinutes, duration, weekBudget } from './budget.ts'
import type { Allocation, Budget, WeekBlock } from './budget.ts'
import { weekdays,localDay,yearOf } from './dates.ts'
import { palette } from './progress.ts'

export const dayNames=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const lengthLabel=(minutes:number)=>timeLabel({minutes})||'0 min'
const percent=(minutes:number)=> +(100*minutes/dayMinutes).toFixed(1)+'%'
export const blockTitle=(s:State,b:WeekBlock)=>b.item?getItem(s,b.item).title:b.title
const freeText=(b:Budget)=>lengthLabel(b.free)+' free'
const blockDay=(day:number)=>`data-day="${day}"`
function donut(b:Budget) {
  let total=0
  const stops=b.entries.map(({block,minutes})=>{
    const start=total
    total+=minutes
    return `${block.color} ${100*start/dayMinutes}% ${100*total/dayMinutes}%`
  })
  stops.push(`var(--free-ring,#e8eeea) ${100*total/dayMinutes}% 100%`)
  return `<span class="wa-ring" style="background:conic-gradient(${stops.join(',')})">
    <span><strong class="${b.planned>=60 && b.planned%60?'wa-long':''}">${lengthLabel(b.planned).replace(' h ','h ').replace(' min','m')}</strong>planned</span></span>`
}
function entry(s:State,part:Allocation,day:number) {
  const {block,minutes,ranges}=part
  const title=e(blockTitle(s,block))
  return `<button type="button" class="wa-entry" style="--accent:${block.color}" data-act="wa-edit" ${idAttr(block.id)} ${blockDay(day)}>
    <strong>${block.repeat&&block.days.includes(day)?icon('loop',14)+' ':''}${title}</strong>
    ${ranges.length?`<span class="wa-ranges">${ranges.join('<br>')}</span>`:''}
    <span class="wa-share"><span>${lengthLabel(minutes)}</span><b>${percent(minutes)}</b></span>
  </button>`
}
const addButton=(day:number)=>button('wa-add','Add','plus',blockDay(day)+` aria-label="Add activity to ${dayNames[day]}"`,'plain wa-add')
export function weekSyncForm(s:State,today:string){
  return heading('Sync to Today')+`<form id="wa-sync" class="stack">
    <p>Checked actions repeat only on their Week-act days, starting today or when their plan year begins. This replaces their upcoming schedules. Completed days and skips are kept.</p>
    <div>${weekActions(s,today).map(i=>{
      const days=allDays.filter(n=>s.weekAct.some(b=>b.item===i.id&&b.days.includes(n)))
      return `<label class="st-row wa-link"><input type="checkbox" name="sync" value="${i.id}" checked>
        <span><strong>${e(i.title)}</strong> · ${i.year}<br>${days.map(n=>weekdays[n]).join(' · ')}
        <small>${followsWeek(s,i.id)?'Synced · uncheck to stop':s.rules.some(r=>r.item===i.id&&r.end>=today)?'Replaces current schedule':'New routine'}</small></span></label>`
    }).join('')}</div>
    <button class="btn primary" type="submit">Apply to Today</button></form>`
}
export function weekActPage(s:State,today=localDay()) {
  const {days}=weekBudget(s.weekAct)
  const total=days.reduce((sum,d)=>sum+d.planned,0)
  const available=dayMinutes*7-total
  return `<header class="page-head wa-head">
    <h1>Week-act</h1>
    <div class="row">${s.items.some(i=>i.kind!=='ambition'&&!i.archived)?button('wa-plan','From plan','grid','','outline'):''}
    ${button('wa-add','Add activity','plus','','primary')}</div>
  </header>
  <div class="wa-info">
    ${weekActions(s,today).length?button('wa-sync','Sync to Today','loop','','outline small'):'<p>Link an action from your year plan to repeat it in Today.</p>'}
    <div class="wa-totals">${icon('clock',16)}<strong>${lengthLabel(total)} planned</strong><span>${lengthLabel(available)} free</span></div>
  </div>
  <div class="wa-board" aria-label="Weekly time budget">
    ${days.map((b,day)=>`<section class="wa-day" aria-label="${dayNames[day]}">
      <button type="button" class="wa-top" data-act="wa-details" ${blockDay(day)} aria-label="${dayNames[day]} breakdown, ${lengthLabel(b.planned)} planned, ${freeText(b)}">
        <strong class="wa-name">${dayNames[day]}</strong>
        ${donut(b)}
        <span class="wa-free">${freeText(b)}<small>${percent(b.free)}</small></span>
      </button>
      <div class="wa-blocks">${b.entries.map(entryData=>entry(s,entryData,day)).join('')}${addButton(day)}</div>
    </section>`).join('')}
  </div>
  <p class="wa-guide">${icon('help',16)}${s.weekAct.length?'Select a ring for a daily breakdown or an activity to edit it.':'Choose Add under a day to schedule a priority, sleep or a meal. You can select several days at once.'}</p>`
}
export function dayBreakdown(s:State,day:number) {
  const b=weekBudget(s.weekAct).days[day]
  return heading(dayNames[day])+`<div class="wa-detail">
    ${donut(b)}
    <div class="wa-detail-free">${freeText(b)} · ${percent(b.free)}</div>
    ${b.entries.map(part=>entry(s,part,day)).join('')}
    ${button('wa-add','Add activity','plus',blockDay(day),'primary wide')}</div>`
}

function choices(s:State,selected:string) {
  const items=s.items.filter(i=>i.kind!=='ambition' && (!i.archived||i.id===selected))
    .sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||b.year-a.year||a.title.localeCompare(b.title))
  return items.map(i=>{
    const parent=getItem(s,i.parent)
    const name=(i.favorite?'★ ':'')+i.title+(parent?' · '+parent.title:'')+' · '+i.year+(i.archived?' · Archived':'')
    return option(i.id,name,i.id===selected)
  }).join('')
}
export function weekForm(s:State,day:number,block?:WeekBlock,fromPlan=false) {
  const link=block?.item||''
  const options=choices(s,link)
  const planned=!!link || fromPlan
  const days=block?.days||[day]
  const timing=block?.timing
  const time=timing && 'start' in timing?timing:undefined
  const minutes=timing && 'minutes' in timing?timing.minutes:undefined
  const color=block?.color||palette[s.weekAct.length%palette.length]
  return heading(block?'Edit activity':'Add activity')+`<form id="week-form" class="stack" ${idAttr(block?.id||'')}>
    <fieldset class="modes wa-switch" ${options?'':'hidden'}>
      <legend>Activity</legend>
      <label><input type="radio" name="source" value="custom" ${planned?'':'checked'}><span>Custom</span></label>
      <label><input type="radio" name="source" value="plan" ${planned?'checked':''}><span>From plan</span></label>
    </fieldset>
    <label ${planned?'hidden':''}>Activity name<input name="title" maxlength="120" autocomplete="off" placeholder="e.g. Sleep or lunch" value="${e(block?.title||'')}" required ${planned?'disabled':''}></label>
    <label ${planned?'':'hidden'}>Action or goal<select name="item" required ${planned?'':'disabled'}><option value="">Choose from year plan</option>${options}</select></label>
    <div class="hint wa-repeat" hidden><label class="row"><input type="checkbox" name="repeat" ${block?.repeat?'checked':''}>Repeat in Today</label><p></p></div>
    <fieldset class="wa-days">
      <legend>Days</legend>
      <div class="weekdays">${weekdays.map((name,n)=>`<label>
        <input type="checkbox" name="days" value="${n}" ${days.includes(n)?'checked':''}><span>${name}</span></label>`).join('')}</div>
      <div class="row">${button('wa-every','Every day','','','plain small')}${button('wa-work','Mon–Fri','','','plain small')}</div>
    </fieldset>
    <fieldset class="modes wa-switch">
      <legend>Time</legend>
      <label><input type="radio" name="timing" value="range" ${minutes?'':'checked'}><span>Time range</span></label>
      <label><input type="radio" name="timing" value="duration" ${minutes?'checked':''}><span>Duration</span></label>
    </fieldset>
    <fieldset class="dates" data-mode="range" ${minutes?'hidden disabled':''}>
      <label>Start<input name="start" type="time" value="${time?.start||''}" required></label>
      <label>End<input name="end" type="time" value="${time?.end||''}" required></label>
    </fieldset>
    <fieldset class="time-fields" data-mode="duration" ${minutes?'':'hidden disabled'}>
      <label>Minutes<input name="minutes" type="text" inputmode="numeric" autocomplete="off" value="${minutes||''}" placeholder="1 to 1440" required></label>
    </fieldset>
    <fieldset><legend>Color</legend>
      <div class="colors">${palette.map(c=>`<button type="button" class="swatch-btn" data-act="wa-color" data-color="${c}" style="background:${c}" aria-label="Use ${c}">${icon('check',16)}</button>`).join('')}
      <label class="custom" title="Custom color">${icon('plus',17)}<input aria-label="Custom color" type="color" name="color" value="${color}"></label></div>
    </fieldset>
    <div class="wa-preview" aria-live="polite"></div>
    <div class="wa-actions">
      <button class="btn primary wide" type="submit">${block?'Save changes':'Add to Week-act'}</button>
      ${block?button('wa-remove','Remove from Week-act','trash',idAttr(block.id),'plain danger wide'):''}
    </div>
  </form>`
}
const input=(form:HTMLFormElement,name:string)=>$<HTMLInputElement>('input[name='+name+']',form)
export function updateWeekForm(s:State,form:HTMLFormElement,changed=''):WeekBlock|undefined {
  const title=input(form,'title')
  const item=$<HTMLSelectElement>('select[name=item]',form)
  const custom=$<HTMLInputElement>('[name=source]:checked',form).value==='custom'
  title.parentElement!.hidden=title.disabled=!custom
  item.parentElement!.hidden=item.disabled=custom
  const repeat=input(form,'repeat'),target=getItem(s,item.value)
  const canRepeat=!custom&&target?.kind==='action'&&!target.archived&&target.year>=yearOf(localDay())
  $('.wa-repeat',form).hidden=repeat.disabled=!canRepeat
  if(changed==='item'&&canRepeat)repeat.checked=followsWeek(s,item.value)||!s.weekAct.some(b=>b.item===item.value)
  const synced=followsWeek(s,item.value)
  $('.wa-repeat p',form).textContent=repeat.checked?
    'Only on the selected days across all blocks for this action. Replaces its upcoming schedule. Completed days stay saved.':
    synced?'Saving will stop the routine for this action in Today.':'Keep the current checklist schedule separate.'
  const start=input(form,'start'),end=input(form,'end'),minutes=input(form,'minutes')
  const color=input(form,'color')
  if(changed==='item' && item.value) {
    const source=getItem(s,item.value)
    const t=source.timing
    if(t) {
      const mode='minutes' in t?'duration':'range'
      $<HTMLInputElement>(`[name=timing][value=${mode}]`,form).checked=true
      if('minutes' in t) minutes.value=String(t.minutes)
      else {start.value=t.start;end.value=t.end}
    }
    const match=s.weekAct.find(b=>b.item===item.value)||s.trackers.find(t=>t.item===item.value)
    if(match) color.value=match.color
  }
  const range=$<HTMLInputElement>('[name=timing]:checked',form).value==='range'
  for(const field of $$<HTMLFieldSetElement>('[data-mode]',form))
    field.hidden=field.disabled=(field.dataset.mode==='range')!==range
  for(const swatch of $$('.swatch-btn',form)) swatch.setAttribute('aria-pressed',String(color.value===swatch.dataset.color!.toLowerCase()))
  const picker=$('.custom',form)
  picker.style.background=$('.swatch-btn[aria-pressed=true]',form)?'':color.value
  const days=allDays.filter(n=>$<HTMLInputElement>(`[name=days][value="${n}"]`,form).checked)
  const timing:Timing=range?{start:start.value,end:end.value}:{minutes:/^\d+$/.test(minutes.value)?Number(minutes.value):NaN}
  const preview=$('.wa-preview',form)
  preview.style.setProperty('--accent',color.value)
  const submit=$<HTMLButtonElement>('[type=submit]',form)
  const feedback=(text:string,invalid=false)=>{
    preview.textContent=text
    preview.classList.toggle('invalid',invalid)
    submit.disabled=true
    return undefined
  }
  if(!days.length) return feedback('Choose at least one day.',true)
  if(!timingValid(timing,true)) {
    if(range) return start.value && end.value?feedback('Start and end must be different.',true):
      feedback('Choose your hours. An earlier end time means the next morning.')
    return feedback('Enter 1 to 1440 whole minutes.',!!minutes.value)
  }
  const block:WeekBlock={id:form.dataset.id||uid(),item:custom?'':item.value,title:custom?title.value.trim():'',
    color:color.value,days,timing}
  const others=s.weekAct.filter(b=>b.id!==block.id)
  if(canRepeat&&repeat.checked)block.repeat=true
  const {issue}=weekBudget([...others,block])
  if(issue?.overlap) {
    const other=issue.overlap.find(b=>b!==block)!
    return feedback(`Overlaps with ${blockTitle(s,other)} on ${dayNames[issue.day]} (${timeLabel(other.timing)}).`,true)
  }
  if(issue?.excess) return feedback(`${dayNames[issue.day]} is over 24 hours by ${lengthLabel(issue.excess)}.`,true)
  const night='start' in timing && timing.end<timing.start
  const span=duration(timing)
  feedback(lengthLabel(span)+(night?' · Overnight':' · '+percent(span)+' of a day')+
    (days.length>1?' · '+lengthLabel(span*days.length)+' per week':''))
  submit.disabled=!block.title && !block.item
  return submit.disabled?undefined:block
}
