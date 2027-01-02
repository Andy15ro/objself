import { first, last, shift, weekday, validDay, yearOf, localDay, sequence } from './dates.ts'
import type { Day } from './dates.ts'
import { weekBudget } from './budget.ts'
import type { WeekBlock } from './budget.ts'
import {defaults,validateExtras} from './extras.ts'
import type {Extras,Removed} from './extras.ts'
import {newPlus,upgrade,validatePlus} from './plus.ts'
import type {Plus} from './plus.ts'
import {initialPersonal,validatePersonal} from './personal.ts'
import type {Personal} from './personal.ts'

export type Kind = 'ambition'|'goal'|'action'
export type Timing = {start:string,end:string} | {minutes:number}
export type Item = {
  id:string, year:number, kind:Kind, slot:number, parent:string,
  title:string, notes:string, success:string, target:Day, archived:Day
  favorite?:boolean, timing?:Timing
}
export type Rule = { item:string, start:Day, end:Day, days:number[] }
export type Mark = {item:string, date:Day}
export type JournalEntry = {date:Day, score:number|null, note:string}
export const noteLimit=10000
export type Tracker = {id:string, item:string, title:string, color:string, hidden:boolean}
export type State = {
  studio:Personal
  plus:Plus
  extras:Extras
  plans: {year:number}[], items:Item[], rules:Rule[], skips:Mark[],
  completions:Mark[], orders:{date:Day, ids:string[]}[], trackers:Tracker[],
  weekAct:WeekBlock[], journal:JournalEntry[], preferences:{visited:boolean, lastYear:number}
}
export const slots = [0,1,2,3,5,6,7,8]
export const allDays = sequence(7)
export const uid = () => crypto.randomUUID() as string
export const blank = ():State => ({
  studio:initialPersonal(),
  plus:newPlus(),
  extras:defaults(),
  plans:[], items:[], rules:[], skips:[], completions:[], orders:[], trackers:[],
  weekAct:[], journal:[], preferences:{visited:false,lastYear:yearOf(localDay())+1}
})
export const getItem = (s:State,id:string) => s.items.find(i=>i.id===id)!
export const active = (s:State,y:number) => s.items.filter(i=>i.year===y && !i.archived)
export const bySlot = (a:Item,b:Item) => a.slot-b.slot
export function position(s:State, year:number, kind:Kind, slot:number, parent='') {
  return active(s,year).find(i=>i.kind===kind && i.slot===slot && i.parent===parent)
}
export function addItem(s:State, year:number, kind:Kind, slot:number, title:string, parent='') {
  if (!title.trim() || position(s,year,kind,slot,parent)) throw Error('Enter a title in an empty position.')
  if (!s.plans.some(p=>p.year===year)) s.plans.push({year})
  s.preferences.lastYear = year
  const item:Item = {year,kind,slot,parent,title,id:uid(),notes:'',success:'',target:'',archived:''}
  s.items.push(item)
  return item
}
export function archive(s:State,id:string,today:Day) {
  for (const i of s.items) {
    if (!i.archived && (i.id===id || i.parent===id)) i.archived=today
  }
}
export function copyPlan(s:State,year:number) {
  const source = active(s,year)
  if (!source.length || s.plans.some(p=>p.year===year+1)) throw Error('Copy requires an empty destination year.')
  const ids = new Map(source.map(i=>[i.id,uid()]))
  s.plans.push({year:year+1})
  for (const item of source) {
    s.items.push({...item, id:ids.get(item.id)!, parent:ids.get(item.parent) || '',year:year+1,target:''})
    const metric=s.extras.metrics.find(m=>m.item===item.id)
    if(metric) s.extras.metrics.push({...metric,item:ids.get(item.id)!,current:0})
  }
  s.preferences.lastYear=year+1
}
export function matches(rule:Rule,date:Day) {
  return date>=rule.start && date<=rule.end && rule.days.includes(weekday(date))
}
export function preview(rule:Rule) {
  const result:Day[]=[]
  for (let d=rule.start; d<=rule.end && result.length<4; d=shift(d,1)) {
    if (matches(rule,d)) result.push(d)
  }
  return result
}
const includes = (marks:Mark[],item:string,date:Day) => marks.some(m=>m.item===item && m.date===date)
export const checked = (s:State,item:string,date:Day) => includes(s.completions,item,date)
export const followsWeek=(s:State,id:string)=>s.weekAct.some(b=>b.repeat&&b.item===id)
export function routineTime(s:State,i:Item,date:Day){
  const blocks=s.weekAct.filter(b=>b.repeat&&b.item===i.id&&b.days.includes(weekday(date)))
  return blocks.length?blocks.map(b=>timeLabel(b.timing)).join(' · '):timeLabel(i.timing)
}
export function weekActions(s:State,today:Day){
  return s.items.filter(i=>i.kind==='action'&&!i.archived&&i.year>=yearOf(today)&&s.weekAct.some(b=>b.item===i.id))
}
export function setWeekDays(s:State,id:string,enabled:boolean,today:Day){
  const i=getItem(s,id)
  if(!i||i.kind!=='action'||i.archived||i.year<yearOf(today))return
  const blocks=s.weekAct.filter(b=>b.item===id)
  const days=enabled?allDays.filter(n=>blocks.some(b=>b.days.includes(n))):[]
  const start=i.year===yearOf(today)?today:first(i.year)
  const rule={item:id,start,end:last(i.year),days}
  const skips=s.skips.filter(m=>m.item===id&&m.date>=start)
  stopFrom(s,id,start)
  s.skips.push(...skips)
  if(days.length&&preview(rule).length)s.rules.push(rule)
  if(days.length)for(const b of blocks)b.repeat=true
}
export function saveWeekBlock(s:State,block:WeekBlock,today:Day){
  const index=s.weekAct.findIndex(b=>b.id===block.id)
  const old=s.weekAct[index]
  const wasLinked=followsWeek(s,block.item)
  if(index<0)s.weekAct.push(block)
  else s.weekAct[index]=block
  if(old?.repeat&&old.item!==block.item)setWeekDays(s,old.item,true,today)
  if(block.repeat||wasLinked)setWeekDays(s,block.item,!!block.repeat,today)
}
export function scheduled(s:State,item:Item,date:Day) {
  if (checked(s,item.id,date)) return true
  return (!item.archived || date<item.archived) && !includes(s.skips,item.id,date) &&
    s.rules.some(r=>r.item===item.id && matches(r,date))
}
export function checklist(s:State,date:Day) {
  const ids = s.orders.find(o=>o.date===date)?.ids || []
  const rank = (id:string) => ids.includes(id) ? ids.indexOf(id) : ids.length
  return s.items.filter(i=>i.year===yearOf(date) && i.kind!=='ambition' && scheduled(s,i,date))
    .sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite) || rank(a.id)-rank(b.id))
}
export function weeklyAgenda(s:State,day:Day) {
  const monday=shift(day,-weekday(day))
  return allDays.map(n=>{
    const date=shift(monday,n)
    const planned=checklist(s,date)
    return {date,planned:planned.length,remaining:planned.filter(i=>!checked(s,i.id,date))}
  })
}
export function timingValid(t:unknown,overnight=false):t is Timing {
  if(!t || typeof t!=='object' || Array.isArray(t)) return false
  const keys=Object.keys(t).sort().join()
  if(keys==='minutes' && 'minutes' in t) {
    return typeof t.minutes==='number' && Number.isInteger(t.minutes) && t.minutes>=1 && t.minutes<=1440
  }
  const clock=(v:unknown):v is string=>typeof v==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
  return keys==='end,start' && 'start' in t && 'end' in t && clock(t.start) && clock(t.end)
    && (overnight?t.start!==t.end:t.start<t.end)
}
export function timeLabel(t?:Timing) {
  if(!t) return ''
  if('start' in t) return t.start+'–'+t.end
  const hours=Math.floor(t.minutes/60), minutes=t.minutes%60
  return [hours?hours+' h':'', minutes?minutes+' min':''].filter(Boolean).join(' ')
}
export function reorder(s:State,date:Day,id:string,delta:number) {
  const list=checklist(s,date)
  const ids = list.map(i=>i.id)
  const index = ids.indexOf(id)
  if (index<0 || !ids[index+delta] || !!list[index].favorite!==!!list[index+delta].favorite) return
  ids.splice(index,1)
  ids.splice(index+delta,0,id)
  s.orders = s.orders.filter(o=>o.date!==date)
  s.orders.push({date, ids})
}
export function skip(s:State,item:string,date:Day) {
  if (checked(s,item,date)) throw Error('Uncheck the item before skipping it.')
  if (!includes(s.skips,item,date)) s.skips.push({item,date})
}
// Split a routine at the effective date. Keep any recorded days as explicit
// single dates so even a later correction can be undone.
export function stopFrom(s:State,item:string,from:Day) {
  for(const b of s.weekAct)if(b.item===item)delete b.repeat
  s.rules=s.rules.filter(r=>r.item!==item || r.start<from)
  for(const r of s.rules) {
    if(r.item===item && r.end>=from) r.end=shift(from,-1)
  }
  s.rules=s.rules.filter(r=>r.item!==item || preview(r).length>0)
  s.skips=s.skips.filter(m=>m.item!==item || m.date<from)
  for(const m of s.completions) {
    if(m.item===item && m.date>=from) s.rules.push({item,start:m.date,end:m.date,days:allDays})
  }
}
export function schedule(s:State,rule:Rule,replaceFrom?:Day) {
  const target=getItem(s,rule.item)
  if (!target || target.archived || target.kind==='ambition' ||
      !validDay(rule.start) || !validDay(rule.end) || yearOf(rule.start)!==target.year ||
      yearOf(rule.end)!==target.year || !preview(rule).length) throw Error('Choose a valid date in the plan year.')
  if (replaceFrom) stopFrom(s,rule.item,replaceFrom)
  s.skips=s.skips.filter(m=>m.item!==rule.item || !matches(rule,m.date))
  if (rule.start===rule.end && scheduled(s,target,rule.start)) return
  if (!s.rules.some(r=>r.item===rule.item && r.start===rule.start && r.end===rule.end &&
    r.days.join()===rule.days.join())) s.rules.push(rule)
}
export function toggle(s:State,item:string,date:Day,today:Day) {
  if (date>today || !scheduled(s,getItem(s,item),date)) return
  if (checked(s,item,date)) {
    s.completions=s.completions.filter(m=>m.item!==item || m.date!==date)
    const target = getItem(s,item)
    if (target.archived && date>=target.archived) target.archived=shift(date,1)
  } else s.completions.push({item,date})
}
// Derived on demand, never written into a tracker.
export function totals(s:State) {
  const result = new Map<Day,Set<string>>()
  for (const m of s.completions) {
    if (!result.has(m.date)) result.set(m.date,new Set())
    result.get(m.date)!.add(m.item)
  }
  return result
}

function validEntry({date,score,note}:JournalEntry) {
  return validDay(date) && typeof note==='string' && note.length<=noteLimit &&
    (score===null || (Number.isInteger(score) && score>=1 && score<=10))
}
export function writeEntry(s:State,entry:JournalEntry,today:Day) {
  if(!validEntry(entry) || entry.date>today) throw Error('Invalid journal entry.')
  const index=s.journal.findIndex(row=>row.date===entry.date)
  if(entry.score===null && !entry.note.trim()) {
    if(index>=0) s.journal.splice(index,1)
  } else if(index>=0) s.journal[index]={...entry}
  else s.journal.push({...entry})
}
export const backup = (s:State) => JSON.stringify({format:'Objself',version:1,data:s},null,2)
export function parseBackup(raw:string):State {
  const fail = ():never => {throw Error('Invalid Objself backup. No changes were made.')}
  const check = (v:unknown) => {if(!v) fail()}
  const obj = (v:unknown,keys:string) => check(v && typeof v==='object' && !Array.isArray(v)
    && Object.keys(v).sort().join()===keys.split(' ').sort().join())
  const unique = (values:unknown[]) => check(new Set(values).size===values.length)
  const year = (y:number) => Number.isInteger(y) && y>=1000 && y<=9999
  const id = (v:string) => typeof v==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v)
  const title = (v:string) => check(typeof v==='string' && v.trim() && v.length<=120)
  const root=JSON.parse(raw)
  obj(root,'format version data')
  check(root.format==='Objself' && root.version===1)
  const s:State=root.data
  if(s && s.weekAct===undefined) s.weekAct=[]
  if(s && s.journal===undefined) s.journal=[]
  if(s && s.extras===undefined) s.extras=defaults()
  if(s) upgrade(s)
  obj(s,Object.keys(blank()).join(' '))
  obj(s.preferences,'visited lastYear')
  check(typeof s.preferences.visited==='boolean' && year(s.preferences.lastYear))
  for (const [k,v] of Object.entries(s)) if(!['preferences','extras','plus','studio'].includes(k)) check(Array.isArray(v))
  for(const p of s.plans) { obj(p,'year'); check(year(p.year)) }
  unique(s.plans.map(p=>p.year))
  const items = new Map(s.items.map(i=>[i.id,i]))
  check(items.size===s.items.length)
  const linked = (key:string,day?:string) => {
    const i=items.get(key)
    check(i && i.kind!=='ambition' && (day===undefined ||
      (validDay(day) && day>=first(i.year) && day<=last(i.year))))
  }
  for(const i of s.items) {
    // Older backups and IndexedDB rows omit these two optional fields.
    const {favorite,timing,...base}=i
    obj(base,'id year kind slot parent title notes success target archived')
    check(favorite===undefined || (typeof favorite==='boolean' && i.kind!=='ambition'))
    check(timing===undefined || (timingValid(timing) && i.kind!=='ambition'))
    title(i.title)
    check(id(i.id) && s.plans.some(p=>p.year===i.year) && ['ambition','goal','action'].includes(i.kind))
    check(typeof i.notes==='string' && typeof i.success==='string')
    check((i.target==='' || (validDay(i.target) && yearOf(i.target)===i.year)) &&
      (i.archived==='' || validDay(i.archived)))
    check(i.kind==='ambition'?i.slot===4:slots.includes(i.slot))
    if(i.kind==='action') {
      const parent=items.get(i.parent)
      check(parent?.kind==='goal' && parent.year===i.year && (!parent.archived || i.archived))
    } else check(i.parent==='')
  }
  unique(s.items.filter(i=>!i.archived).map(i=>[i.year,i.kind,i.parent,i.slot].join('/')))
  for(const r of s.rules) {
    obj(r,'item start end days')
    linked(r.item,r.start); linked(r.item,r.end)
    check(r.start<=r.end && Array.isArray(r.days) && r.days.length>0 && r.days.every(d=>allDays.includes(d)))
    unique(r.days)
    check(preview(r).length)
  }
  for (const marks of [s.skips,s.completions]) {
    for(const m of marks) {
      obj(m,'item date'); linked(m.item,m.date)
    }
    unique(marks.map(m=>m.item+'/'+m.date))
  }
  for(const m of s.completions) {
    check(!includes(s.skips,m.item,m.date) && s.rules.some(r=>r.item===m.item && matches(r,m.date)))
  }
  for(const o of s.orders) {
    obj(o,'date ids')
    check(validDay(o.date) && Array.isArray(o.ids))
    unique(o.ids)
    o.ids.forEach(key=>linked(key,o.date))
  }
  unique(s.orders.map(o=>o.date))
  function tracker(t:Tracker) {
    obj(t,'id item title color hidden')
    linked(t.item); title(t.title)
    check(id(t.id) && typeof t.hidden==='boolean' && typeof t.color==='string' && /^#[\da-f]{6}$/i.test(t.color))
  }
  s.trackers.forEach(tracker)
  unique(s.trackers.map(t=>t.id))
  function block(b:WeekBlock) {
    const {repeat,...base}=b
    obj(base,'id item title days timing color')
    check(repeat===undefined || (repeat===true&&items.get(b.item)?.kind==='action'))
    check(id(b.id) && typeof b.color==='string' && /^#[\da-f]{6}$/i.test(b.color))
    if(b.item==='') title(b.title)
    else {check(id(b.item) && b.title==='');linked(b.item)}
    check(Array.isArray(b.days) && b.days.length>0 && b.days.length<=7 && b.days.every(d=>allDays.includes(d)))
    unique(b.days)
    check(timingValid(b.timing,true))
  }
  s.weekAct.forEach(block)
  unique(s.weekAct.map(b=>b.id))
  check(!weekBudget(s.weekAct).issue)
  function journal(entry:JournalEntry) {
    obj(entry,'date score note')
    check(validEntry(entry) && (entry.score!==null || entry.note.trim()))
  }
  s.journal.forEach(journal)
  unique(s.journal.map(entry=>entry.date))
  validateExtras(s,row=>{
    if(row.kind==='journal') journal(row.value)
    else if(row.kind==='trackers') tracker(row.value)
    else if(row.kind==='weekAct') block(row.value)
    else validateExtras({...s,extras:{...defaults(),[row.kind]:[row.value]}},fail)
  })
  validatePlus(s,timingValid)
  validatePersonal(s)
  return s
}

export function remove(s:State,kind:Removed['kind'],key:string,date:Day) {
  const rows=kind==='journal'||kind==='weekAct'||kind==='trackers'?s[kind]:s.extras[kind]
  const index=rows.findIndex(v=>('id' in v?v.id:v.date)===key)
  if(index<0) return
  const value=rows.splice(index,1)[0]
  if(kind==='weekAct'&&'repeat' in value&&value.repeat)setWeekDays(s,value.item,true,date)
  s.extras.trash.unshift({kind,value,id:uid(),date} as Removed)
  s.extras.trash.length=Math.min(40,s.extras.trash.length)
}
export function recoverItem(s:State,id:string,today=localDay()){
  const item=getItem(s,id)
  if(item?.archived){
    if(item.parent && getItem(s,item.parent).archived) throw Error('Restore the parent goal first.')
    if(position(s,item.year,item.kind,item.slot,item.parent)){
      const slot=slots.find(n=>!position(s,item.year,item.kind,n,item.parent))
      if(slot===undefined || item.kind==='ambition') throw Error('Make room in this plan first.')
      item.slot=slot
    }
    item.archived=''
    return
  }
  const row=s.extras.trash.find(r=>r.id===id)
  if(!row) return
  const {kind,value}=row
  const rows=kind==='journal'||kind==='weekAct'||kind==='trackers'?s[kind]:s.extras[kind]
  if(rows.some(v=>'id' in value?'id' in v&&v.id===value.id:'date' in v&&v.date===value.date))
    throw Error('This entry already exists. Save a copy before replacing it.')
  if(row.kind==='weekAct' && weekBudget([...s.weekAct,row.value]).issue) throw Error('Make room in Week-act first.')
  if(row.kind==='weekAct'){
    if(followsWeek(s,row.value.item))row.value.repeat=true
    saveWeekBlock(s,row.value,today)
  }else (rows as Removed['value'][]).push(value)
  s.extras.trash=s.extras.trash.filter(r=>r!==row)
}
