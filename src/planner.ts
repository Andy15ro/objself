import type {State} from './model.ts'
import {checklist,checked,scheduled,schedule,getItem,uid,followsWeek} from './model.ts'
import {duration,minuteOfDay,weekBudget} from './budget.ts'
import {activityKey} from './plus.ts'
import {shift,weekday,yearOf,pad,sequence,validDay} from './dates.ts'
import {subject,historyRows} from './stats.ts'

export const clockAt=(minute:number)=>pad(Math.floor(minute/60))+':'+pad(minute%60)
export const nowMinute=(now=new Date())=>now.getHours()*60+now.getMinutes()
export function choices(s:State){
  const map=new Map<string,string>()
  for(const item of s.items.filter(i=>i.kind!=='ambition'&&!i.archived))map.set('a/'+item.id,item.title)
  for(const block of s.weekAct)if(!block.item)map.set(activityKey(block),block.title)
  return map
}
export function archivedDay(s:State,d:string){
  const week=s.plus.weeks.filter(v=>v.from<=d).at(-1)
  if(!week)return
  return weekBudget(week.blocks.map((b,n)=>({...b,item:'',id:String(n)}))).days[weekday(d)].entries.map(v=>
    ({...week.blocks[Number(v.block.id)],minutes:v.minutes}))
}
export function auditRows(s:State,dates:string[]){
  const days=new Set(dates)
  const data=new Map<string,{key:string,title:string,plan:number,actual:number}>()
  const row=(key:string,title:string)=>{
    if(!data.has(key)) data.set(key,{key,title,plan:0,actual:0})
    return data.get(key)!
  }
  const cache=new Map<string,ReturnType<typeof weekBudget>>()
  let known=0
  for(const d of days){
    const week=s.plus.weeks.filter(v=>v.from<=d).at(-1)
    if(!week)continue
    known++
    if(!cache.has(week.from))cache.set(week.from,weekBudget(week.blocks.map((b,n)=>({...b,item:'',id:String(n)}))))
    for(const entry of cache.get(week.from)!.days[weekday(d)].entries){
      const b=week.blocks[Number(entry.block.id)]
      row(b.key,b.title).plan+=entry.minutes*60000
    }
  }
  for(const f of s.extras.sessions)if(days.has(f.date))row(f.key,f.title).actual+=f.ms
  return {known,rows:[...data.values()]}
}
export function logTime(s:State,key:string,d:string,today:string,minutes:number){
  const title=choices(s).get(key)||archivedDay(s,d)?.find(b=>b.key===key)?.title
  if(!title||!validDay(d)||d>today||!Number.isInteger(minutes)||minutes<=0||minutes>1440)throw Error('Choose an activity, a past or current day and 1–1440 minutes.')
  s.extras.sessions.push({key,title,date:d,id:uid(),ms:minutes*60000})
}
export type Slot={key:string,title:string,minutes:number,start:number,end:number,color:string,
  fixed:boolean,done:boolean,favorite:boolean,effort:number,conflict:boolean,task:boolean}
export const planStart=(s:State,date:string)=>s.plus.orders.find(o=>o.date===date)?.from||0
export function planDay(s:State,date:string,cursor=planStart(s,date)){
  const config=s.plus.plan
  const energy=s.studio.energy.find(r=>r.date===date&&r.apply)?.level||3
  const until=new Map(s.studio.exceptions.filter(r=>r.date===date).map(r=>[r.key,r.until]))
  const deferred:Slot[]=[]
  const order=s.plus.orders.find(o=>o.date===date)?.keys||[]
  const fixed:Slot[]=[],loose:Slot[]=[],timeline:Slot[]=[],missing:Slot[]=[]
  const list=checklist(s,date)
  const tasks=new Map(list.map(t=>['a/'+t.id,t]))
  const counted=new Set<string>()
  const logged=new Map<string,number>()
  for(const f of s.extras.sessions)if(f.date===date)logged.set(f.key,(logged.get(f.key)||0)+f.ms)
  const weights=new Map(s.plus.priorities.map(p=>[p.key,p.effort]))
  function add(key:string,title:string,color:string,minutes:number,start=-1){
    if(until.get(key)===-1)return
    const item=tasks.get(key)
    const done=!!item&&checked(s,item.id,date)
    const slot={key,title,color,minutes,start,end:start+minutes,fixed:start>=0,done,task:!!item,
      favorite:!!item?.favorite,effort:weights.get(key)||2,conflict:false}
    if(start>=0)fixed.push(slot)
    else if(!done){
      const old=loose.find(r=>r.key===key)
      if(old)old.minutes+=minutes
      else loose.push(slot)
    }
    counted.add(key)
  }
  for(const {block:b,ranges,minutes} of weekBudget(s.weekAct).days[weekday(date)].entries){
    if(b.repeat&&(!tasks.has('a/'+b.item)||!b.days.includes(weekday(date))))continue
    const key=activityKey(b),title=subject(s,key)!
    if(!ranges.length)add(key,title,b.color,minutes)
    for(const range of ranges){
      const [a,z]=range.split('–').map(minuteOfDay)
      add(key,title,b.color,z-a,a)
    }
  }
  for(const task of list){
    const key='a/'+task.id
    if(counted.has(key))continue
    const t=task.timing
    add(key,task.title,'#268267',t?duration(t):config.minutes,t&&'start' in t?minuteOfDay(t.start):-1)
  }
  fixed.sort((a,b)=>a.start-b.start)
  for(const [index,f] of fixed.entries()){
    if(fixed.some((g,n)=>index!==n&&f.start<g.end&&f.end>g.start))f.conflict=true
    timeline.push(f)
  }
  const ranking=(k:string)=>order.includes(k)?order.indexOf(k):order.length
  const priority=(a:Slot)=>energy===1?Number(!a.favorite):energy<3?a.effort:energy>3?-a.effort:0
  loose.sort((a,b)=>priority(a)-priority(b)||ranking(a.key)-ranking(b.key)||Number(b.favorite)-Number(a.favorite))
  let from=Math.max(config.start,cursor)
  const gaps:{a:number,b:number}[]=[]
  for(const f of fixed){
    if(f.start>from)gaps.push({a:from,b:Math.min(config.end,f.start)})
    from=Math.max(from,f.end)
  }
  if(from<config.end)gaps.push({a:from,b:config.end})
  const pending:Slot[]=[]
  for(const r of loose){
    const fixedMins=fixed.filter(f=>f.key===r.key).reduce((sum,f)=>sum+f.minutes,0)
    r.minutes-=Math.max(0,Math.floor((logged.get(r.key)||0)/60000)-fixedMins)
    if(r.minutes<=0)continue
    if((energy===1&&!r.favorite)||(energy===2&&r.effort===3&&!r.favorite)){
      deferred.push(r)
      continue
    }
    pending.push(r)
    const earliest=until.get(r.key)||0
    const gap=gaps.find(g=>g.b-Math.max(g.a,earliest)>=r.minutes)
    if(!gap){missing.push(r);continue}
    r.start=Math.max(gap.a,earliest)
    if(r.start>gap.a+config.gap)gaps.splice(gaps.indexOf(gap),0,{a:gap.a,b:r.start-config.gap})
    r.end=r.start+r.minutes
    gap.a=r.end+config.gap
    timeline.push(r)
  }
  timeline.sort((a,b)=>a.start-b.start)
  return {timeline,missing,fixed,pending,deferred,gaps,free:gaps.reduce((n,g)=>n+Math.max(0,g.b-g.a),0)}
}
export function moveSlot(s:State,date:string,keys:string[],from:string,to:string){
  const i=keys.indexOf(from),j=keys.indexOf(to)
  if(i<0||j<0||i===j)return
  const next=keys.slice()
  next.splice(i,1)
  next.splice(j,0,from)
  const start=planStart(s,date)
  s.plus.orders=s.plus.orders.filter(o=>o.date!==date)
  s.plus.orders.push({date,keys:next,from:start})
}
export function whatNow(s:State,d:string,at:number,budget:number,energy:number){
  const {pending,fixed}=planDay(s,d,at)
  const busy=fixed.find(f=>f.start<=at&&at<f.end)
  const next=fixed.find(f=>f.start>at)
  const available=busy?0:Math.max(0,Math.min(s.plus.plan.end,next?.start??1440,at+budget)-at)
  const suggestions=busy?[]:pending.filter(r=>r.minutes<=available&&r.effort<=energy&&
    !s.studio.exceptions.some(v=>v.key===r.key&&v.date===d&&v.until>at))
    .sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.minutes-a.minutes)
  return {busy,next,available,suggestions}
}
export function recovery(s:State,today:string,max=2){
  const copy=structuredClone(s)
  const recent=historyRows(s,shift(today,-1)).filter(r=>!r.done&&r.date>=shift(today,-14)&&yearOf(r.date)===yearOf(today)&&!getItem(s,r.item).archived)
    .reverse().sort((a,b)=>Number(!!getItem(s,b.item).favorite)-Number(!!getItem(s,a.item).favorite))
  const days=sequence(7).map(i=>shift(today,i+1)).filter(d=>yearOf(d)===yearOf(today))
  const result:{date:string,item:string,to:string}[]=[]
  for(const r of recent){
    const item=getItem(copy,r.item)
    if(followsWeek(s,item.id)||item.timing&&'start' in item.timing)continue
    if(s.plus.changes.some(v=>v.item===r.item&&v.date===r.date))continue
    for(const to of days){
      if(result.filter(v=>v.to===to).length>=max||scheduled(copy,item,to))continue
      const old=copy.rules.slice(),skips=copy.skips.slice()
      schedule(copy,{item:r.item,start:to,end:to,days:[weekday(to)]})
      const plan=planDay(copy,to)
      if(!plan.missing.length&&plan.pending.some(v=>v.key==='a/'+r.item)){
        result.push({item:r.item,date:r.date,to})
        break
      }
      copy.rules=old;copy.skips=skips
    }
  }
  return {recent,result}
}
export function applyRecovery(s:State,today:string,selected:string[],max:number){
  const {result}=recovery(s,today,max)
  const approved=result.filter(r=>selected.includes(r.item+'@'+r.date))
  if(!approved.length)throw Error('Choose at least one proposal.')
  for(const r of approved){
    schedule(s,{item:r.item,start:r.to,end:r.to,days:[weekday(r.to)]})
    s.plus.changes.push(r)
  }
  return approved.length
}
