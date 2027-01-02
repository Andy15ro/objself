import { $, $$, escape as e, icon, ib, button, idAttr, count, heading, yearSelect, option, emptyIcon } from './ui.ts'
import { calendar, formatDay, months, weekdays, scale, shade, sequence } from './dates.ts'
import { active, bySlot, getItem, totals } from './model.ts'
import type { State, Tracker } from './model.ts'

export type ProgressView = {year:number,list:boolean,month:number,scroll:number}
export const palette=['#3478E5','#8557CD','#D85787','#E3843C','#D0A32C','#218862','#138897']
export const trackers=(s:State,y:number)=>s.trackers.filter(t=>getItem(s,t.item).year===y)
const dot=(color:string,level=scale.indexOf(color))=>`<i class="swatch" data-level="${level}" style="--fill:${color}"></i>`
const overallLegend=()=>`<div class="legend"><span>Daily completions</span>${scale.map((c,n)=>`<span>${dot(c)}${n}${n===5?'+':''}</span>`).join('')}</div>`
export function progress(s:State,v:ProgressView,today:string) {
  const {days,columns}=calendar(v.year)
  const data=totals(s)
  const amounts=days.map(({day})=>data.get(day)?.size||0)
  const byMonth=months.map((_,n)=>days.reduce((a,{day},i)=>Number(day.slice(5,7))===n+1?a+amounts[i]:a,0))
  const peak=Math.max(1,...byMonth)
  const summary=`<section class="x-year" aria-label="Annual activity">
    <div><span>Completions</span><strong>${amounts.reduce((a,b)=>a+b,0).toLocaleString()}</strong></div>
    <div><span>Active days</span><strong>${amounts.filter(Boolean).length}<small> / ${days.length}</small></strong></div>
    <div class="x-months">${byMonth.map((value,n)=>{
      const label=months[n]+' · '+count(value,'completion')
      return `<button data-act="month-jump" data-pos="${n}" title="${label}" aria-label="${label}"><i style="height:${Math.max(4,value/peak*100)}%" class="${value?'active':''}"></i><span>${months[n]}</span></button>`
    }).join('')}</div></section>`
  const all=trackers(s,v.year)
  const canTrack=active(s,v.year).some(i=>i.kind!=='ambition')
  const monthsRow=days.filter(({day})=>day.endsWith('-01')).map(({column},i)=>`<span data-month="${i}" style="grid-column:${column+1}">${months[i]}</span>`).join('')
  const readonly=(t?:Tracker)=>days.reduce((n,{day})=>n+(t?Number(data.get(day)?.has(t.item)||false):data.get(day)?.size||0),0)
  const section=(t?:Tracker) => {
    const title=t?e(t.title):'All completions'
    const total=readonly(t)
    const cells=days.filter(({day})=>!v.list||Number(day.slice(5,7))===v.month+1).map(({day,column,row})=>{
      const n=data.get(day)?.size||0
      const done=t && data.get(day)?.has(t.item)
      const value=t?(done?'Checked':'Not checked'):count(n,'completion')
      const desc=formatDay(day)+' · '+value+(day>today?' · Future':'')
      const fill=t?done?t.color:scale[0]:shade(n)
      const level=t?(done?-1:0):Math.min(n,5)
      const attrs=`data-act="inspect" data-level="${level}" data-date="${day}" data-id="${t?.item||''}" aria-label="${desc}"`
      if(v.list) return `<button class="link-row" ${attrs}>${dot(fill,level)}<span>${formatDay(day,'brief')}</span>${day>today?'Future · ':''}${value}</button>`
      const tab=day===today || (!today.startsWith(v.year+'-') && day===days[0].day)
      return `<button class="square ${day===today?'now':''} ${day>today?'future':''}" style="grid-column:${column+1};grid-row:${row+1};--fill:${fill}" ${attrs} tabindex="${tab?0:-1}" data-tip="${desc}"></button>`
    }).join('')
    return `<section class="annual" aria-label="${title}">
      <header class="annual-head"><h2>${t?dot(t.color,-1):''}${title}</h2><span>${count(total,t?'day':'completion')}</span>
        ${t?ib('tracker-menu','Manage '+t.title,'more',idAttr(t.id)):''}</header>
      ${v.list?`<div class="date-list">${cells}</div>`:`<div class="heat-scroll"><div class="heat" style="--weeks:${columns}">
        <div class="months">${monthsRow}</div>
        <div class="week-labels">${weekdays.map(w=>`<span>${w}</span>`).join('')}</div>
        <div class="squares" role="group" aria-label="${title}, use arrow keys to navigate">${cells}</div>
      </div></div>`}
      <footer>${t?`<div class="legend"><span>${dot(scale[0])}Not checked</span><span>${dot(t.color,-1)}Checked</span></div>`:overallLegend()}
      <span class="future-key"><i class="swatch future"></i>Future</span></footer>
    </section>`
  }
  return `<header class="page-head"><div class="row"><h1>Progress</h1>${yearSelect(s,v.year)}</div>${button('track','<span>New tracker</span>','plus','aria-label="New tracker"','primary')}</header>
    ${summary}
    <div class="row tools"><div class="row tight"><span class="pick"><select id="jump" aria-label="Jump to month">
    ${months.map((m,i)=>option(String(i),m,v.month===i)).join('')}</select>${icon('down',15)}</span>
    ${button('list',v.list?'Calendar':'Date list',v.list?'grid':'list','','plain')}</div>
    ${all.length?button('manage','Manage trackers','gear','','plain'):''}</div>
    ${section()}${all.filter(t=>!t.hidden).map(section).join('')}
    ${!all.length?`<div class="empty">${emptyIcon('bars')}<h2>Track a goal or action</h2><p>${canTrack?'Create a tracker to see every day you checked it.':'Add a goal to your year plan to create your first tracker.'}</p>
    ${!canTrack?button('create-plan','Create year plan','grid','','outline'):''}</div>`:''}`
}
export function trackerForm(s:State,year:number,itemId='',t?:Tracker) {
  const list=active(s,year)
  const goals=list.filter(i=>i.kind==='goal').sort(bySlot)
  const selected=getItem(s,t?.item || itemId) || goals[0]
  if(!selected) return heading('New tracker')+`<p>First, add a goal or action to your ${year} plan.</p>${button('create-plan','Create year plan','grid','','primary wide')}`
  const color=t?.color||palette[0]
  const opts=goals.map(g=>`<optgroup label="${e(g.title)}">${option(g.id,g.title+' (goal)',g.id===selected.id)}${list.filter(i=>i.parent===g.id).sort(bySlot).map(i=>option(i.id,i.title,i.id===selected.id)).join('')}</optgroup>`).join('')
  return heading(t?'Edit tracker':'New tracker')+`<form id="tracker" class="stack">
    <label>Goal or action<select name="item" id="link" ${t?'disabled':''}>${t?option(selected.id,selected.title,true):opts}</select></label>
    <label>Tracker title<input name="title" maxlength="120" required value="${e(t?.title||selected.title)}"></label>
    <fieldset><legend>Color</legend><div class="colors">${palette.map(c=>`<button type="button" class="swatch-btn" data-act="color" data-color="${c}" style="background:${c}" aria-label="Use ${c}">${icon('check',16)}</button>`).join('')}
    <label class="custom" title="Custom color">${icon('plus',17)}<input aria-label="Custom color" type="color" name="color" value="${color}"></label></div></fieldset>
    <div class="hint" id="preview"></div>
    <button class="btn primary" type="submit">${t?'Save changes':'Create tracker'}</button></form>`
}
export function updateTracker(s:State) {
  const f=$<HTMLFormElement>('#tracker')
  const id=$<HTMLSelectElement>('#link').value
  const title=$<HTMLInputElement>('[name=title]',f).value.trim()
  const color=$<HTMLInputElement>('[name=color]',f).value
  const total=s.completions.filter(m=>m.item===id).length
  for (const b of $$('.swatch-btn')) b.setAttribute('aria-pressed',String(color===b.dataset.color?.toLowerCase()))
  $<HTMLButtonElement>('[type=submit]',f).disabled=!title
  $('#preview').innerHTML=`<small>Color preview</small><strong>${e(title||'Tracker')} · ${count(total,'day')}</strong><div class="sample">${sequence(14).map(n=>dot([1,2,5,7,9,10,13].includes(n)?color:scale[0])).join('')}</div>`
}
export function manageTrackers(s:State,y:number) {
  return heading('Manage trackers')+trackers(s,y).map(t=>`<button class="link-row" data-act="tracker-menu" ${idAttr(t.id)}>${dot(t.color)}<span>${e(t.title)}</span>${t.hidden?'Hidden':''}${icon('right',16)}</button>`).join('')
}
export function trackerMenu(s:State,t:Tracker) {
  const list=trackers(s,getItem(s,t.item).year)
  return heading(e(t.title))+`<p>Linked to ${e(getItem(s,t.item).title)}</p><div class="stack">
    ${button('edit-tracker','Edit title and color','edit','','outline')}
    ${button('tracker-up','Move up','up',list[0]===t?'disabled':'','outline')}
    ${button('tracker-down','Move down','down',list.at(-1)===t?'disabled':'','outline')}
    ${button('hide',t.hidden?'Show tracker':'Hide tracker',t.hidden?'eye':'hide','','outline')}
    ${button('remove','Remove tracker','trash','','danger plain')}</div>`
}
