import { escape as e, icon, ib, button, yearSelect, idAttr, count, heading, option, $ } from './ui.ts'
import { sequence, first, last } from './dates.ts'
import { active, bySlot, slots, getItem, timingValid } from './model.ts'
import type { State, Item, Kind, Timing } from './model.ts'

export type Editor={kind:Kind,slot:number,parent:string,id?:string,thenSlot?:number}
export type PlanView={ year:number, step:number, goal:string, action:string, block:number, editor?:Editor }
export const newPlanView=(s:State,year:number):PlanView=>({
  year,step:active(s,year).length ? 0 : 1,goal:'',action:'',block:4
})
export const labels={ambition:'Main ambition',goal:'Supporting goal',action:'Action'}
export const editorFor=(i:Item):Editor=>({kind:i.kind,slot:i.slot,parent:i.parent,id:i.id})
export function guidedEditor(v:PlanView,s:State):Editor {
  const list=active(s,v.year)
  if(v.step===1) return {kind:'ambition',slot:4,parent:'',id:list.find(i=>i.kind==='ambition')?.id}
  if(v.step===2) return {kind:'goal',slot:0,parent:'',id:v.goal}
  return {kind:'action',slot:0,parent:v.goal,id:v.action}
}
function cell(item:Item|undefined,block:number,pos:number,selected:string,focus=false) {
  const kind=block===4 ? pos===4?'ambition':'goal' : pos===4?'goal':'action'
  const desc=labels[kind]
  const title=item?.title||''
  const a=title?desc+' · '+title:'Add '+desc.toLowerCase()
  const current=item ? item.id===selected : focus
  return `<button type="button" class="cell ${kind} ${title?'filled':'vacant'} ${current?'selected':''}"
    data-act="cell" data-block="${block}" data-pos="${pos}" aria-label="${e(a)}" title="${e(a)}">
    ${title?`<span>${e(title)}</span>`:kind==='ambition'?icon('target',29):icon('plus',18)}</button>`
}
export function chart(s:State,v:PlanView) {
  const list=active(s,v.year)
  const ed=v.editor || (v.step ? guidedEditor(v,s) : undefined)
  const focus=ed?.kind==='goal'?ed.slot:ed?.kind==='action'?getItem(s,ed.parent)?.slot:4
  const block=(b:number)=>{
    const goal=list.find(i=>i.kind==='goal' && i.slot===b)
    const cells=sequence(9).map(p=>{
      let item:Item|undefined
      if(b===4) item=list.find(i=>i.kind===(p===4?'ambition':'goal') && i.slot===p)
      else item=p===4?goal:list.find(i=>i.parent===goal?.id && i.slot===p)
      return cell(item,b,p,ed?.id||'', b===4?ed?.kind!=='action' && ed?.slot===p:b===focus && (ed?.kind==='action'?ed.slot===p:p===4))
    })
    return `<div class="block ${b===4?'middle':''} ${focus===b && b!==4?'linked':''} ${v.block===b?'current':''}" data-region="${b}">${cells.join('')}</div>`
  }
  return `<div class="mandala ${v.block===-1?'overview':''}" role="group" aria-label="Mandala chart">${sequence(9).map(block).join('')}</div>`
}
export function plan(s:State,v:PlanView) {
  const hasPlan=!!active(s,v.year).length
  const mobileBar=`<div class="mobile chart-tools">${v.block!==4?button('back-chart','Main plan','left','','plain'):'<strong>Main plan</strong>'}
      ${v.block!==-1?button('overview','Full chart','expand','','plain'):'<strong>Full chart</strong>'}</div>`
  return `<header class="page-head"><div class="row"><h1>Year plan</h1>${yearSelect(s,v.year)}</div>
    <div class="row tight">${hasPlan?button('copy','<span>Copy plan</span>','copy','aria-label="Copy plan to next year"','outline desktop'):''}
      ${ib('options','Plan options','more','','outline')}</div></header>
    <div class="plan-layout">
      <section class="canvas" aria-label="Your year plan">
        ${mobileBar}<div id="chart">${chart(s,v)}</div>
        <div class="key"><span><i class="ambition"></i>Ambition</span><span><i class="goal"></i>Supporting goal</span><span><i></i>Action</span>
        ${button('help','<span>How it works</span>','help','aria-label="How it works"','plain')}</div>
      </section>
      <aside class="plan-side">${v.editor ? editor(s,v.editor,v.year) : v.step ? guide(s,v) : summary(s,v)}</aside>
    </div>`
}
const landscape = '<img class="landscape" src="./summit.svg" alt="">'
function guide(s:State,v:PlanView) {
  const step=v.step
  const item=getItem(s,guidedEditor(v,s).id||'')
  const questions=['','What do you want to achieve this year?','What’s one goal that will help you get there?','What will you do to make this happen?']
  const hints=['','Start with one main ambition. It goes in the center of your plan.','Give your ambition a supporting goal. You can add up to eight.','Add a concrete action to support your goal.']
  const examples=['','e.g. Build a healthier lifestyle','e.g. Get stronger','e.g. Gym']
  if(step===4 && item) return `<section class="card">${landscape}<div class="guide">
    <div class="eyebrow">Action added</div><h2>${e(item.title)}</h2>
    <p>Choose when to do it or track the days you complete it.</p>${quickActions(item)}
    ${button('finish','Done','','','plain wide')}</div></section>`
  return `<section class="card">${landscape}<form class="guide" id="guide">
    <div class="step"><span class="eyebrow">Step ${step} of 3</span><div>${[1,2,3].map(n=>`<i class="${n<=step?'on':''}"></i>`).join('')}</div></div>
    <h2><label for="quick">${questions[step]}</label></h2>
    ${step===3?`<div class="context">${icon('flag',17)}${e(getItem(s,v.goal)?.title||'')}</div>`:''}
    <p>${hints[step]}</p><input required id="quick" maxlength="120" type="text" autocomplete="off" placeholder="${examples[step]}" value="${e(item?.title||'')}">
    <button class="btn primary wide" type="submit">Continue ${icon('arrow',18)}</button>
    ${button('skip-guide','Skip for now','','','plain wide')}</form></section>`
}
function summary(s:State,v:PlanView) {
  const list=active(s,v.year)
  const ambition=list.find(i=>i.kind==='ambition')
  const goals=list.filter(i=>i.kind==='goal').sort(bySlot)
  return `<section class="card">${landscape}<div class="guide summary">
    <div class="eyebrow">${v.year} ambition</div><h2>${e(ambition?.title||'Your year starts here')}</h2>
    ${!ambition?button('ambition','Set ambition','target','','plain'):''}
    <p>${count(goals.length,'goal')} · ${count(list.filter(i=>i.kind==='action').length,'action')}</p>
    ${goals.map(i=>`<button class="link-row" data-act="item" ${idAttr(i.id)}>${icon('flag',16)}<span>${e(i.title)}</span>${icon('right',16)}</button>`).join('')}
    ${goals.length<8?button('add-goal','Add goal','plus','','primary wide'):button('ambition','Edit ambition','edit','','primary wide')}
    </div></section>`
}
export function quickActions(item:Item) {
  return `<div class="quick-actions">${button('add-date','Add to a day','calendar',idAttr(item.id),'primary')}
    ${button('routine','Set a routine','loop',idAttr(item.id),'outline')}
    ${button('track','Create tracker','bars',idAttr(item.id),'outline')}</div>`
}
function activityFields(item?:Item) {
  const timing=item?.timing
  const range=timing && 'start' in timing ? timing : undefined
  const minutes=timing && 'minutes' in timing ? timing.minutes : undefined
  return `<div class="activity-fields">
    <div class="row spread">
      <label for="timeMode">Time</label>
      <label class="pin-field"><input name="favorite" type="checkbox" ${item?.favorite?'checked':''}>
        ${icon('star',18)} Favorite</label>
    </div>
    <select name="timeMode" id="timeMode">
      ${option('none','No time set',!timing)}${option('range','Time range',!!range)}${option('duration','Duration',!!minutes)}
    </select>
    <fieldset class="time-fields" data-timing="range" ${range?'':'hidden disabled'}>
      <label>Start<input name="fromTime" type="time" required value="${range?.start||''}"></label>
      <label>End<input name="toTime" type="time" required value="${range?.end||''}"></label>
    </fieldset>
    <fieldset class="time-fields" data-timing="duration" ${minutes?'':'hidden disabled'}>
      <label>Minutes<input name="minutes" type="text" inputmode="numeric" autocomplete="off" required placeholder="e.g. 45" value="${minutes||''}" aria-describedby="time-help"></label>
    </fieldset>
    <p id="time-help" class="time-help" aria-live="polite">Applies to every scheduled day.</p>
  </div>`
}
// null means the time is incomplete. Keep the last valid time in storage
// while the editor is open. An explicit "No time set" clears it.
export function readTiming(form:HTMLFormElement):Timing|null|undefined {
  const mode=$<HTMLSelectElement>('select[name=timeMode]',form)?.value
  if(!mode) return
  for(const field of form.querySelectorAll<HTMLFieldSetElement>('[data-timing]')) {
    field.hidden=field.disabled=field.dataset.timing!==mode
  }
  const from=$<HTMLInputElement>('[name=fromTime]',form)
  const to=$<HTMLInputElement>('[name=toTime]',form)
  const minutes=$<HTMLInputElement>('[name=minutes]',form)
  // Keep the numeric keypad without a spinbutton that can autosave wheel steps.
  const result=mode==='duration'
    ? {minutes:/^[0-9]+$/.test(minutes.value)?Number(minutes.value):NaN}
    : {start:from.value,end:to.value}
  const valid=mode==='none' || timingValid(result)
  const error=mode==='duration'?'Enter 1 to 1440 whole minutes.':'Choose an end time after the start on the same day.'
  minutes.setCustomValidity(!valid && mode==='duration'?error:'')
  to.setCustomValidity(!valid && mode==='range'?error:'')
  $('.time-help',form).textContent=valid?'Applies to every scheduled day.':error
  $('.time-help',form).classList.toggle('invalid',!valid)
  return mode==='none'?undefined:valid?result:null
}
export function editor(s:State,ed:Editor,year:number) {
  const item=getItem(s,ed.id||'')
  const metric=s.extras.metrics.find(m=>m.item===ed.id)
  const parent=getItem(s,ed.parent)
  const actions=item?.kind==='goal'?active(s,year).filter(i=>i.parent===item.id).sort(bySlot):[]
  const root=ed.kind==='ambition'
  return `<div class="editor card" data-edit="${ed.id||''}">
    ${heading((item?'':'New ')+labels[ed.kind]).replace('sheetTitle','editorTitle')}
    ${parent?`<div class="context">${icon('flag',17)}${e(parent.title)}</div>`:''}
    ${item?.archived?'<p>Archived · Past records are preserved.</p>':''}
    <form id="edit">
      <label>Title<input id="editTitle" name="title" maxlength="120" required autocomplete="off" placeholder="${root?'Your main ambition':ed.kind==='goal'?'e.g. Get stronger':'e.g. Gym'}" value="${e(item?.title||'')}"></label>
      ${root?'':activityFields(item)}
      <label>${root?'Motivation':'Notes'}<textarea name="notes" rows="2" placeholder="${root?'Why does this matter?':'Add notes or steps…'}">${e(item?.notes||'')}</textarea></label>
      <div class="row field-row"><label>Target date<input name="target" type="date" min="${first(year)}" max="${last(year)}" value="${item?.target||''}"></label></div>
      <label>${root?'Definition of success':'What counts as done?'}<textarea name="success" rows="2" placeholder="Describe the outcome…">${e(item?.success||'')}</textarea></label>
      <div class="row spread"><span class="save-state" role="status">${item?'Saved':'Saves as you type'}</span><button class="btn ${item && !root?'outline':'primary'}" type="submit">${ed.thenSlot!==undefined?'Continue':'Done'}</button></div>
    </form>
    <div class="edit-extras" ${!item || item.archived?'hidden':''}>
    ${button('metric',metric?e(metric.current+' / '+metric.target+' '+metric.unit):'Measurable target','target',idAttr(item?.id||''),'outline wide')}
    ${ed.kind==='goal'?`<h3>Actions</h3>${actions.map(i=>`<button class="link-row" data-act="item" ${idAttr(i.id)}><span>${e(i.title)}</span>${icon('right',16)}</button>`).join('')}
      ${actions.length<8?button('add-action','Add action','plus','','plain'):''}
      ${button('open-block','View goal block','grid','','plain mobile')}`:''}
    ${root?'':quickActions(item || {id:''} as Item)}
    ${button('archive','Archive '+ed.kind,'archive','','plain danger wide')}</div>
    </div>`
}
export function planOptions(s:State,v:PlanView) {
  const archived=s.items.filter(i=>i.year===v.year && i.archived)
  return `${heading('Plan options')}<div class="stack">
    ${button('help','How to use the chart','help','','outline')}
    ${button('copy','Copy plan to next year','copy',active(s,v.year).length?'':'disabled','outline')}
    <h3>Archived items (${archived.length})</h3>${archived.map(i=>`<button data-act="item" ${idAttr(i.id)} class="link-row"><span>${e(i.title)}</span>${icon('right',16)}</button>`).join('')}
    ${archived.length?'':'<p>Archived goals and actions will appear here.</p>'}</div>`
}
export function copyPreview(s:State,y:number) {
  const list=active(s,y)
  const exists=s.plans.some(p=>p.year===y+1)
  return heading('Copy plan to '+(y+1))+`<p>${exists?'This year already has a plan. Your existing plan will be kept.':'Copy the chart, notes and success criteria. Dates, routines, trackers and completions stay in '+y+'.'}</p>
    <div class="stack">${list.filter(i=>i.kind!=='action').sort(bySlot).map(i=>`<div><strong>${e(i.title)}</strong><p>${list.filter(a=>a.parent===i.id).map(a=>e(a.title)).join(' · ')}</p></div>`).join('')}
    ${button('confirm-copy','Copy plan','copy',exists||!list.length?'disabled':'','primary')}</div>`
}
export const help=()=>heading('How the chart works')+`<div class="stack"><h3>One main ambition</h3><p>Start in the dark center square. Add what you want to achieve and how you’ll know you’ve succeeded.</p>
  <h3>Eight supporting goals</h3><p>The eight green squares around your ambition each have a matching outer block. Select either copy of a goal to edit both.</p>
  <h3>Eight actions per goal</h3><p>Fill the white squares with concrete steps. Open a goal or action to add it to a day, set a routine or track it. Only items you schedule appear in Today.</p>
  ${button('close','Got it','','','primary')}</div>`
