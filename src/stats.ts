import type {State} from './model.ts'
import {auditRows} from './planner.ts'
import type {Timer,Metric} from './extras.ts'
import {getItem,uid,addItem,slots,position,active,checklist,checked,timeLabel} from './model.ts'
import {localDay,shift,weekday,yearOf,sequence,last,pad} from './dates.ts'
import {duration,weekBudget} from './budget.ts'

export const monday=(d:string)=>shift(d,-weekday(d))
export const weekDates=(d:string)=>sequence(7).map(n=>shift(monday(d),n))
export const percent=(a:number,b:number)=>b?Math.round(a/b*100):0
export const time=(ms:number)=>ms>=60000?timeLabel({minutes:Math.round(ms/60000)}):ms?Math.floor(ms/1000)+' s':'0 min'
export const mean=(scores:number[])=>scores.length?(scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1):'—'
export const scores=(s:State,from:string,to:string)=>s.journal.filter(j=>j.score&&j.date>=from&&j.date<=to).map(j=>j.score!)
export const keyFor=(block:{item:string,id:string})=>block.item?'a/'+block.item:'w/'+block.id
export function subject(s:State,key:string){
  return key.startsWith('a/')?getItem(s,key.slice(2))?.title:s.weekAct.find(b=>b.id===key.slice(2))?.title
}
export function elapsed(t:Timer,now=Date.now()){
  return t.parts.reduce((n,p)=>n+p.ms,0)+(t.started?Math.max(now-t.started,0):0)
}
export function clockText(ms:number){
  const n=Math.floor(ms/1000)
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(pad).join(':')
}
type Run=NonNullable<State['studio']['run']>
function workMs(run:Run,span:number){
  if(!run.work)return span
  const period=(run.work+run.rest)*60000,work=run.work*60000
  return Math.floor(span/period)*work+Math.min(span%period,work)
}
export function phase(s:State,now=Date.now()){
  const t=s.extras.timer,run=s.studio.run
  if(!t||!run?.work)return {ms:t?elapsed(t,now):0,label:!t?'Ready when you are':t.started?'In focus':'Paused'}
  const span=run.span+(t.started?Math.max(now-t.started,0):0)
  const period=(run.work+run.rest)*60000,at=span%period,rest=at>=run.work*60000
  return {ms:Math.ceil(((rest?period:run.work*60000)-at)/1000)*1000,
    label:(t.started?'':'Paused · ')+(rest?'Break':'Focus')+' · '+(Math.floor(span/period)+1)}
}
export function focus(s:State,action:string,key='',now=Date.now()){
  const x=s.extras,t=x.timer
  const {run,flow}=s.studio
  if(action==='start'){
    const title=subject(s,key)
    if(!title||t) throw Error('Choose an activity or finish the running timer.')
    x.timer={key,title,started:now,parts:[]}
    s.studio.run={begin:now,span:0,interruptions:0,work:flow.cycles?flow.work:0,rest:flow.rest}
    return
  }
  if(!t) return
  if(action==='discard'){x.timer=null;s.studio.run=null;return}
  if(action==='resume'){if(!t.started)t.started=now;return}
  if(t.started){
    if(t.started>now || now-t.started>31*86400000) throw Error('Check the device clock or discard this timer.')
    // Local midnight may be 23 or 25 hours away on a daylight-saving boundary.
    let at=t.started
    while(at<now){
      const current=new Date(at),date=localDay(current)
      const end=Math.min(now,current.setHours(24,0,0,0))
      if(end<=at) throw Error('Check the device clock.')
      const part=t.parts.find(p=>p.date===date)
      let ms=end-at
      if(run){
        const before=workMs(run,run.span)
        run.span+=ms
        ms=workMs(run,run.span)-before
      }
      if(part) part.ms+=ms
      else if(ms)t.parts.push({date,ms})
      at=end
    }
    t.started=0
    if(action==='pause'&&run)run.interruptions++
  }
  if(action==='finish'){
    const sessions=t.parts.map(part=>({...part,key:t.key,title:t.title,id:uid()}))
    x.sessions.push(...sessions)
    if(run&&sessions.length)s.studio.logs.push({id:sessions[0].id,begin:run.begin,ms:elapsed(t),interruptions:run.interruptions})
    s.studio.run=null
    x.timer=null
  }
}
export function comparison(s:State,dates:string[],includeTasks=false){
  const rows=new Map<string,{key:string,title:string,plan:number,actual:number}>()
  function row(key:string,title=''){
    if(!rows.has(key)) rows.set(key,{key,title:subject(s,key)||title,plan:0,actual:0})
    return rows.get(key)!
  }
  const {days}=weekBudget(s.weekAct)
  for(const d of dates){
    const planned=new Set<string>()
    for(const {block,minutes} of days[weekday(d)].entries){
      const key=keyFor(block)
      row(key).plan+=minutes*60000
      planned.add(key)
    }
    if(includeTasks) for(const i of checklist(s,d)){
      const key='a/'+i.id
      if(!planned.has(key)) row(key).plan+=i.timing?duration(i.timing)*60000:0
    }
  }
  const selected=new Set(dates)
  for(const f of s.extras.sessions) if(selected.has(f.date)) row(f.key,f.title).actual+=f.ms
  return [...rows.values()]
}
export function convert(s:State,id:string,parent:string){
  const idea=s.extras.ideas.find(v=>v.id===id)
  const goal=getItem(s,parent)
  if(!idea || !goal || goal.kind!=='goal'||goal.archived) throw Error('Choose an active goal.')
  const slot=slots.find(n=>!position(s,goal.year,'action',n,parent))
  if(slot===undefined) throw Error('Choose a goal with an empty slot.')
  const created=addItem(s,goal.year,'action',slot,idea.text.split('\n')[0].trim().slice(0,120),parent)
  created.notes=idea.text
  s.extras.ideas=s.extras.ideas.filter(v=>v.id!==id)
  return created
}
export function setMetric(s:State,v:Metric){
  if(!getItem(s,v.item)||!v.unit.trim()||v.unit.length>30 || ![v.current,v.target].every(n=>Number.isFinite(n)&&n>=0&&n<=1e12)||!v.target)
    throw Error('Enter a nonnegative amount and a positive target.')
  s.extras.metrics=s.extras.metrics.filter(m=>m.item!==v.item)
  s.extras.metrics.push(v)
}
export type Occurrence={item:string,date:string,done:boolean}
export function historyRows(s:State,today:string){
  const result=new Map<string,Occurrence>()
  const key=(item:string,date:string)=>item+'@'+date
  const skipped=new Set(s.skips.map(m=>key(m.item,m.date)))
  const items=new Map(s.items.map(i=>[i.id,i]))
  for(const rule of s.rules){
    const end=items.get(rule.item)?.archived||'~'
    for(let d=rule.start;d<=today && d<=rule.end && d<end;d=shift(d,1)){
      const k=key(rule.item,d)
      if(!skipped.has(k)&&rule.days.includes(weekday(d))) result.set(k,{item:rule.item,date:d,done:false})
      if(d===rule.end) break
    }
  }
  for(const m of s.completions) if(m.date<=today) result.set(key(m.item,m.date),{...m,done:true})
  return [...result.values()].sort((a,b)=>a.date.localeCompare(b.date))
}
export function fraction(rows:{done:boolean}[]){
  const done=rows.filter(v=>v.done).length,total=rows.length
  return {done,total,rate:percent(done,total)}
}
export function streak(rows:{done:boolean,date:string}[],today:string){
  let current=0,best=0
  for(const r of rows){
    if(r.done) best=Math.max(best,++current)
    else if(r.date!==today) current=0
  }
  return {...fraction(rows),current,best}
}
export function discipline(rows:Occurrence[],today:string){
  const days=new Map<string,boolean>()
  for(const {date,done} of rows) days.set(date,done && (days.get(date)??true))
  return streak([...days].map(([date,done])=>({date,done})),today)
}
export function goals(s:State,y:number,rows:Occurrence[]){
  return active(s,y).filter(i=>i.kind!=='action'||s.extras.metrics.some(m=>m.item===i.id)).map(i=>{
    const metric=s.extras.metrics.find(m=>m.item===i.id)
    const linked=new Set(s.items.filter(a=>a.year===y&&(i.kind==='ambition'||a.id===i.id||a.parent===i.id)).map(a=>a.id))
    const {done,total,rate}=fraction(rows.filter(r=>linked.has(r.item)))
    return {i,rate:metric?percent(metric.current,metric.target):rate,
      label:metric?metric.current+' / '+metric.target+' '+metric.unit:done+' / '+total+' scheduled'}
  })
}
export function weekReport(s:State,day:string,today:string,rows=historyRows(s,today)){
  const dates=weekDates(day)
  const start=dates[0],end=dates[6],next=shift(start,7)
  const week=rows.filter(r=>r.date>=start&&r.date<=end)
  const previous=rows.filter(r=>r.date>=shift(start,-7)&&r.date<start)
  const rated=s.journal.filter(j=>j.date>=start&&j.date<=end&&j.date<=today&&j.score).sort((a,b)=>b.score!-a.score!)
  const best=rated[0]
  return {start,end,next,week,now:fraction(week),prev:fraction(previous),best,average:mean(rated.map(j=>j.score!)),
    focused:s.extras.sessions.filter(r=>dates.includes(r.date)).reduce((n,r)=>n+r.ms,0),
    priorities:s.extras.priorities.find(p=>p.date===next)?.text||''}
}
export function monthStats(s:State,month:string,today:string){
  const rows=historyRows(s,today)
  const counts=rows.filter(r=>r.date.startsWith(month))
  const rich=new Map(s.journal.filter(j=>j.score).map(j=>[j.date,j.score!]))
  const y=yearOf(month)
  const weekdays=sequence(7).map(n=>fraction(counts.filter(r=>weekday(r.date)===n)))
  const months=sequence(12).map(n=>fraction(rows.filter(r=>r.date.startsWith(y+'-'+pad(n+1)))))
  const items=s.items.filter(i=>i.year===y&&i.kind!=='ambition').map(i=>{
    const own=rows.filter(r=>r.item===i.id),current=counts.filter(r=>r.item===i.id)
    const rated=current.filter(r=>r.done&&rich.has(r.date)).map(r=>rich.get(r.date)!)
    return {i,record:streak(own,today),...fraction(current),high:rated.filter(n=>n>=8).length,rated:rated.length,
      skips:s.skips.filter(m=>m.item===i.id&&m.date.startsWith(month)&&m.date<=today).length}
  })
  const invested=new Map<string,number>()
  for(const f of s.extras.sessions) if(f.date.startsWith(month)){
    const i=f.key.startsWith('a/')?getItem(s,f.key.slice(2)):undefined
    const id=i?.parent||i?.id||''
    invested.set(id,(invested.get(id)||0)+f.ms)
  }
  const dates=sequence(31).map(n=>shift(month+'-01',n)).filter(d=>d.startsWith(month)&&d<=today)
  return {weekdays,months,items,invested,compare:auditRows(s,dates).rows,total:fraction(counts)}
}
export function remaining(s:State,today:string,now=new Date()){
  const budget=weekBudget(s.weekAct).days[weekday(today)]
  const minute=now.getHours()*60+now.getMinutes()
  let busy=0
  for(const {block,minutes,ranges} of budget.entries){
    if(!ranges.length){
      const done=block.item&&checked(s,block.item,today)
      const actual=s.extras.sessions.filter(f=>f.key===keyFor(block)&&f.date===today).reduce((n,f)=>n+f.ms,0)
      if(!done) busy+=Math.max(0,minutes-Math.floor(actual/60000))
    }
    for(const range of ranges){
      const [a,b]=range.split('–').map(v=>Number(v.slice(0,2))*60+Number(v.slice(3)))
      busy+=Math.max(0,b-Math.max(minute,a))
    }
  }
  return Math.max(0,1440-minute-busy)
}
export function daysLeft(d:string){
  return Math.round((Date.parse(last(yearOf(d)))-Date.parse(d))/86400000)
}
