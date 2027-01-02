import type {State} from './model.ts'
import {getItem} from './model.ts'
import {shift,sequence,formatDay,validDay} from './dates.ts'
import {historyRows,percent,time} from './stats.ts'
import {planDay,clockAt,nowMinute} from './planner.ts'
import {button,heading,escape as e,icon} from './ui.ts'

const topics=['Daily tasks','Starred tasks','Focus time','Journal rating']
const total=(v:number[])=>v.reduce((n,k)=>n+k,0)
const number=(n:number)=>Math.round(n).toLocaleString('en-US')
type Rows=ReturnType<typeof historyRows>
export function pulse(s:State,d:string,history:Rows=historyRows(s,d)){
  const from=shift(d,-27),within=(r:{date:string})=>r.date>=from&&r.date<=d
  const rows=history.filter(within),tasks=rows.filter(v=>v.done)
  const starred=new Set(s.items.filter(i=>i.favorite).map(i=>i.id))
  const stars=rows.filter(v=>starred.has(v.item))
  const sessions=s.extras.sessions.filter(r=>within(r)&&r.key!==s.plus.sleep)
  const ratings=s.journal.filter(r=>within(r)&&r.score!==null).map(r=>r.score!)
  const {weights,minutes}=s.studio.dashboard
  const focusByDay=new Map<string,number>()
  for(const r of sessions)focusByDay.set(r.date,(focusByDay.get(r.date)||0)+r.ms/60000)
  const focusProgress=total([...focusByDay.values()].map(n=>Math.min(minutes,n)))
  const work=total([...focusByDay.values()])
  const days=sequence(28).map(i=>shift(from,i))
  const first=rows.map(r=>r.date).concat([...focusByDay.keys()]).sort()[0]
  const span=first?28-days.indexOf(first):0
  const rates=[rows.length?percent(tasks.length,rows.length):null,
    stars.length?percent(stars.filter(v=>v.done).length,stars.length):null,
    focusByDay.size?percent(focusProgress,minutes*span):null,
    ratings.length?percent(total(ratings),10*ratings.length):null]
  const active=total(weights.map((n,i)=>rates[i]===null?0:n))
  const score=active?Math.round(total(weights.map((w,i)=>w*(rates[i]??0)))/active):null
  const series=days.map(date=>({date,done:tasks.filter(r=>r.date===date).length,minutes:focusByDay.get(date)||0}))
  return {rates,score,span,series,done:tasks.length,work,first,ratings:ratings.length,tasks,sessions}
}
type Pulse=ReturnType<typeof pulse>
function ring(value:number|null){
  return `<div class="p-ring" style="--pct:${value??0}%"><strong>${value??'—'}</strong><small>/ 100</small></div>`
}
const miniChart=(v:Pulse)=>{
  const peak=Math.max(1,...v.series.map(r=>r.done))
  return `<div class="p-bars" role="img" aria-label="Completions over the last 28 days">${v.series.map(r=>
    `<i title="${formatDay(r.date,'brief')} · ${r.done} done" style="height:${Math.max(6,100*r.done/peak)}%" class="${r.done?'on':''}"></i>`).join('')}</div>`
}
export function pulseWidget(s:State,d:string,rows:Rows){
  const v=pulse(s,d,rows)
  return `<section class="card p-pulse">
    <button data-act="x-score">${ring(v.score)}<span><b>Life Score ${icon('right',15)}</b><small>${v.score===null?'Choose your criteria':'Last 28 days · Customize'}</small></span></button>
    <button data-act="x-forecast"><span><b>Future Projection ${icon('right',15)}</b><small>${v.span>=7?'≈ '+number(v.done*futureDays(d,6)/v.span)+' completions in 6 months':'Explore your recent pace'}</small></span>${miniChart(v)}</button></section>`
}
export function scoring(s:State,d:string){
  const v=pulse(s,d),cfg=s.studio.dashboard
  const descriptions=['All scheduled tasks','Your starred subset','Minutes per day, excluding sleep',v.ratings+' rated days']
  return heading('Life Score')+`<form class="stack st-form" data-desk="score">
    <div class="p-score">${ring(v.score)}<p>Last 28 days. Give more weight to what matters to you. Zero turns a criterion off. Missing criteria are excluded.</p></div>
    ${topics.map((title,i)=>`<label class="p-weight"><span>${title} <b>${v.rates[i]===null?'—':v.rates[i]+'%'}</b><small>${descriptions[i]}</small></span>
       <input aria-label="${title} weight" name="w${i}" value="${cfg.weights[i]}" inputmode="numeric" pattern="[0-9]{1,3}" required></label>`).join('')}
    <label>Daily focus target in minutes<input name="minutes" value="${cfg.minutes}" inputmode="numeric" pattern="[0-9]{1,4}" required></label>
    <p>Weights range from 0 to 100 and are normalized. Focus counts up to your target each day since your first recent task or time entry.</p>
    <p role="alert" class="form-error"></p><button class="btn primary" type="submit">Save weights</button></form>`
}
function futureDays(d:string,months:number){
  const target=new Date(d+'T00:00:00Z'),day=target.getUTCDate()
  target.setUTCDate(1)
  target.setUTCMonth(target.getUTCMonth()+months+1,0)
  target.setUTCDate(Math.min(day,target.getUTCDate()))
  return Math.round((target.valueOf()-Date.parse(d))/86400000)
}
export function forecast(s:State,d:string,months=6){
  const v=pulse(s,d),scale=futureDays(d,months)/Math.max(1,v.span)
  const groups=new Map<string,{title:string,count:number,minutes:number}>()
  function group(id:string,title:string){
    if(!groups.has(id))groups.set(id,{title,count:0,minutes:0})
    return groups.get(id)!
  }
  for(const r of v.tasks)group('a/'+r.item,getItem(s,r.item).title).count++
  for(const r of v.sessions)group(r.key,r.title).minutes+=r.ms/60000
  const choices=[[6,'6 months'],[12,'1 year'],[60,'5 years']] as const
  const totals=(done:number,minutes:number)=>[done?number(done*scale)+' done':'',minutes?time(Math.round(minutes*scale)*60000):''].filter(Boolean).join(' · ')
  return heading('Future Projection')+`<div class="stack">
    <div class="z-tabs">${choices.map(([n,t])=>button('x-forecast',t,'',`data-id="${n}" aria-pressed="${months===n}"`)).join('')}</div>
    ${miniChart(v)}<p>Completions · last 28 days</p>
    ${v.span>=7?`<div class="p-result"><small>At this pace over the next ${choices.find(r=>r[0]===months)![1]}</small>
      <h2>${totals(v.done,v.work)||'0 completions'}</h2></div>
      ${[...groups.values()].sort((a,b)=>b.count-a.count||b.minutes-a.minutes).map(g=>`<div class="st-row"><strong>${e(g.title)}</strong><small>${totals(g.count,g.minutes)}</small></div>`).join('')}
      <p>Based on ${v.done} completions and ${time(v.work*60000)} logged over ${v.span} calendar days from ${v.first}, including quiet days. Sleep is excluded. These estimates assume your pace stays the same.</p>`:
      `<p>${v.span} of 7 days observed. Add tasks or log time to see estimates once a week has passed.</p>`}</div>`
}

// Preview and commit use the same cursor. The planner already protects fixed hours,
// skips completed work and respects explicit delays, manual order and energy.
export function autopilot(s:State,d:string,at:number){
  const before=planDay(s,d),after=planDay(s,d,at)
  const old=new Map(before.pending.map(r=>[r.key,r.start]))
  const changed=after.pending.filter(r=>r.start!==old.get(r.key))
  return {before,after,old,changed}
}
export function applyPilot(s:State,d:string,at:number){
  if(!validDay(d)||!Number.isInteger(at)||at<0||at>=1440)throw Error('Check the planning date.')
  const record=s.plus.orders.find(r=>r.date===d)
  if(record)record.from=at
  else s.plus.orders.push({date:d,keys:[],from:at})
}
export function pilotHint(s:State,d:string,at=nowMinute()){
  const late=planDay(s,d).pending.filter(r=>r.start>=0&&r.start+15<=at&&r.key!==s.extras.timer?.key)
  return `<div data-pilot="${at}" ${late.length?'':'hidden'}>${late.length?`<div class="p-hint"><span>${icon('spark',18)} ${late.length} flexible ${late.length===1?'activity is':'activities are'} behind schedule</span>${button('x-pilot','Review plan','arrow','','plain small')}</div>`:''}</div>`
}
export function pilotPanel(s:State,d:string,at:number){
  const {after,old,changed}=autopilot(s,d,at)
  const label=(n:number)=>n<0?'No space':clockAt(n)
  const fits=after.pending.some(r=>r.start>=0)
  return heading('Autopilot')+`<div class="stack">
    <div class="p-result"><small>From ${clockAt(at)} · ${formatDay(d,'brief')}</small><h2>${changed.length?changed.length+' schedule changes':'No changes needed'}</h2>
    <p>${after.fixed.length} fixed blocks protected · ${after.missing.length} outside your window</p></div>
    ${after.pending.slice().sort((a,b)=>(a.start<0?1440:a.start)-(b.start<0?1440:b.start)).map(r=>
      `<div class="st-row"><div><b>${e(r.title)}</b><p>${r.minutes} min${r.favorite?' · Starred':''}</p></div><small>${old.get(r.key)===r.start?label(r.start):label(old.get(r.key)!)+' → <b>'+label(r.start)+'</b>'}</small></div>`).join('')}
    <p>Only today's flexible start times change. Items without space stay on your checklist. You can undo this in Settings.</p>
    ${fits&&changed.length?button('x-apply','Apply schedule','check',`data-id="${d}/${at}"`,'primary'):button('close','Done','check','','outline')}</div>`
}
