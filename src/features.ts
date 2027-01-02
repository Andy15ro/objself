import type {State,Timing} from './model.ts'
import {active,slots,position,addItem,schedule,getItem} from './model.ts'
import {shift,weekday,last,yearOf,sequence,localDay,pad,validDay} from './dates.ts'
import {clockAt} from './planner.ts'
import {fraction,historyRows,mean,percent,time} from './stats.ts'

// Match against a Romanian ASCII projection while preserving capitalization and diacritics in the title.
export function parseQuick(raw:string,today:string,defaultMinutes=30){
  const source=raw.trim().normalize('NFC')
  let line=Array.from(source,c=>c.normalize('NFD')[0].toLowerCase().padEnd(c.length,' ')).join('')
  function take(re:RegExp){
    const m=re.exec(line)
    if(m)line=line.slice(0,m.index)+' '.repeat(m[0].length)+line.slice(m.index+m[0].length)
    return m
  }
  const tomorrow=take(/\b(maine|tomorrow)\b/)
  take(/\b(azi|astazi|today)\b/)
  const daily=take(/\b(zilnic|in fiecare zi|daily|every day)\b/)
  const every=take(/\b(in fiecare|fiecare|every)\b/)
  const days:number[]=[]
  const names=['luni','marti','miercuri','joi','vineri','sambata','duminica']
  let m
  while((m=take(/\b(luni|marti|miercuri|joi|vineri|sambata|duminica)\b/))){
    const day=names.indexOf(m[1])
    if(!days.includes(day))days.push(day)
  }
  if(days.length>1)take(/\b(si|and)\b/)
  if(every&&!days.length&&!daily)throw Error('Include a weekday, such as luni, or use zilnic.')
  const repeat=!!daily||!!every||days.length>1
  let date=tomorrow?shift(today,1):today
  if(days.length&&!daily)date=shift(date,Math.min(...days.map(k=>(k-weekday(date)+7)%7)))
  const hrs=take(/\b(\d{1,4})\s*(ore|ora|h|hours?)\b/)
  const mins=take(/\b(\d{1,5})\s*(minute|min|minut|m|mins)\b/)
  const length=hrs||mins?Number(hrs?.[1]||0)*60+Number(mins?.[1]||0):defaultMinutes
  const at=take(/\b(?:(?:la|at|ora)\s+)?(\d{1,2}):(\d\d)\b/)||take(/\b(?:la|at|ora)\s+(\d{1,2})\b/)
  if(length<1||length>1440)throw Error('Use a duration between 1 and 1440 minutes.')
  let timing:Timing={minutes:length}
  if(at){
    const start=Number(at[1])*60+Number(at[2]||0)
    if(Number(at[2])>59||start+length>=1440)throw Error('Check the time. For overnight blocks, use Week-act.')
    timing={start:clockAt(start),end:clockAt(start+length)}
  }
  const title=source.split('').map((ch,i)=>line[i]===' '?' ':ch).join('').replace(/\s+/g,' ').replace(/^[ ,.-]+|[ ,.-]+$/g,'').trim()
  if(!title||title.length>120)throw Error('Include an activity title of up to 120 characters.')
  return {title,date,timing,repeat,end:repeat?last(yearOf(date)):date,days:daily?sequence(7):days.length?days:[weekday(date)]}
}
export function addQuick(s:State,proposal:ReturnType<typeof parseQuick>,parent:string){
  const {title,date,timing,end,days}=proposal,y=yearOf(date)
  if(!parent){
    const slot=slots.find(n=>!position(s,y,'goal',n))
    if(slot===undefined)throw Error('Select an existing goal. All goal slots are taken.')
    parent=addItem(s,y,'goal',slot,'Quick Add').id
  }
  if(!active(s,y).some(i=>i.kind==='goal'&&i.id===parent))throw Error('Choose a goal from the same year.')
  const slot=slots.find(n=>!position(s,y,'action',n,parent))
  if(slot===undefined)throw Error('Choose another goal. All eight action slots are taken.')
  const item=addItem(s,y,'action',slot,title,parent)
  item.timing=timing
  schedule(s,{item:item.id,start:date,end,days})
}
export function dailyRecords(s:State,d:string){
  const map=new Map<string,{done:number,total:number}>()
  for(const r of historyRows(s,d)){
    const v=map.get(r.date)||{done:0,total:0}
    v.total++
    if(r.done)v.done++
    map.set(r.date,v)
  }
  return map
}
export function trophies(s:State,d:string){
  const daily=dailyRecords(s,d)
  let streak=0,longest=0,previous='',perfect=false,comeback=false
  for(const [date,v] of daily){
    if(v.done&&previous&&shift(previous,7)<date)comeback=true
    streak=v.done===v.total?(previous&&shift(previous,1)===date?streak+1:1):0
    if(v.done)previous=date
    if(weekday(date)===6&&streak>=7)perfect=true
    longest=Math.max(streak,longest)
  }
  const sessions=new Set(s.extras.sessions.filter(r=>r.key!==s.plus.sleep&&r.date<=d).map(r=>r.id))
  const hours=Math.floor(s.studio.logs.reduce((n,r)=>n+(sessions.has(r.id)?r.ms:0),0)/3600000)
  const wake=s.studio.wake,early=wake.dates.filter(r=>r.date<=d&&r.minute<=wake.time).length
  return [['Early Bird',early>=30,early+' / 30 on-time mornings'],['Deep Worker',hours>=100,hours+' / 100 focus hours'],
    ['Unstoppable',longest>=30,longest+' / 30 consecutive perfect days'],['Perfect Week',perfect,'Complete every day from Mon to Sun'],
    ['Comeback',comeback,'Return after seven days away']] as const
}
export function dna(s:State,d:string){
  const daily=dailyRecords(s,d)
  const rate=(date:string)=>{const v=daily.get(date);return v?percent(v.done,v.total):undefined}
  const sleep=new Map<string,number>(),ids=new Set<string>()
  for(const r of s.extras.sessions)if(r.date<=d){
    if(r.key===s.plus.sleep)sleep.set(r.date,(sleep.get(r.date)||0)+r.ms)
    else ids.add(r.id)
  }
  const logs=s.studio.logs.filter(r=>ids.has(r.id))
  function peak(key:(r:typeof logs[number])=>string){
    const groups=new Map<string,number[]>()
    for(const log of logs){
      const k=key(log),n=rate(localDay(new Date(log.begin)))
      if(n===undefined)continue
      if(!groups.has(k))groups.set(k,[])
      groups.get(k)!.push(n)
    }
    const best=[...groups].filter(([,v])=>v.length>=3).sort((a,b)=>Number(mean(b[1]))-Number(mean(a[1])))[0]
    return best?best[0]+' · '+mean(best[1])+'% daily completion across '+best[1].length+' sessions':'Log three similar Focus sessions on scheduled days.'
  }
  function comparison(rows:[string,boolean][],labels:string[]){
    const groups=labels.map((_,n)=>rows.filter(r=>Number(r[1])===n).flatMap(([date])=>rate(date)??[]))
    return groups.every(g=>g.length>=3)?groups.map((g,n)=>labels[n]+' · '+mean(g)+'% ('+g.length+' days)').join(' / '):'Three scheduled days per group needed · '+groups.map(g=>g.length).join(' / ')+' logged'
  }
  const scores=new Map(s.journal.filter(j=>j.score&&j.date<=d).map(j=>[j.date,j.score!]))
  const items=new Map<string,number[]>()
  for(const c of s.completions)if(scores.has(c.date)){
    if(!items.has(c.item))items.set(c.item,[])
    items.get(c.item)!.push(scores.get(c.date)!)
  }
  const top=[...items].filter(([,v])=>v.length>=3).sort((a,b)=>Number(mean(b[1]))-Number(mean(a[1]))).slice(0,3)
  return [
    ['Best start hour',peak(r=>pad(new Date(r.begin).getHours())+':00')],
    ['Best session length',peak(r=>r.ms<1500000?'Under 25 min':r.ms<3000000?'25–49 min':'50 min or more')],
    ['Sleep & completion',s.plus.sleep?comparison([...sleep].map(([day,n])=>[day,n>=28800000]),['Under 8h','8h+']):'Choose your sleep activity in My life and log sleep on the wake date.'],
    ['Energy & completion',comparison(s.studio.energy.map(r=>[r.date,r.level>=3]),['Low energy','Normal or higher'])],
    ['Highest journal averages',top.map(([id,v])=>getItem(s,id).title+' · '+mean(v)+'/10 ('+v.length+' days)').join(' · ')||'Rate three days with the same completed activity.'],
    ['Interruptions',logs.reduce((n,v)=>n+v.interruptions,0)+' manual pauses across '+logs.length+' timed sessions']
  ]
}
export function wrapped(s:State,d:string,period:string){
  const within=(r:{date:string})=>r.date.startsWith(period)&&r.date<=d
  const rows=historyRows(s,d).filter(within),summary=fraction(rows)
  const rated=s.journal.filter(r=>within(r)&&r.score).sort((a,b)=>b.score!-a.score!)
  const times=s.extras.sessions.filter(r=>within(r)&&r.key!==s.plus.sleep)
  const groups=new Map<string,number>(),tasks=new Map<string,number>()
  for(const r of rows)if(r.done){
    const k=period.length===4?r.date.slice(0,7):r.date
    groups.set(k,(groups.get(k)||0)+1)
    tasks.set(r.item,(tasks.get(r.item)||0)+1)
  }
  const top=(map:Map<string,number>)=>[...map].sort((a,b)=>b[1]-a[1])[0]
  const best=top(groups),task=top(tasks)
  return [
    [summary.done+' completed',summary.rate+'% of '+summary.total+' scheduled activities'],
    [time(times.reduce((n,v)=>n+v.ms,0)),'Logged across '+times.length+' sessions, excluding sleep'],
    [best?.[0]||'A fresh start',best?best[1]+' completions in your strongest '+(period.length===4?'month':'day'):'Complete a task to start your story.'],
    [task?getItem(s,task[0]).title:'Your rhythm',task?task[1]+' times completed':'Your most frequent activity will appear here.'],
    [rated.length?mean(rated.map(r=>r.score!))+' / 10':'Your journal',rated.length?'Average of '+rated.length+' rated days':'Rate a day to add a highlight.'],
    [rated[0]?.date||'A moment to remember',rated[0]?.note||'Add a journal note on your highest-rated day.']
  ]
}
export const weekIndex=(birth:string,date:string)=>Math.floor((Date.parse(date)-Date.parse(birth))/604800000)
export function weekCount(birth:string,years:number){
  const end=(yearOf(birth)+years)+birth.slice(4)
  return weekIndex(birth,validDay(end)?shift(end,-1):end.slice(0,4)+'-02-28')+1
}
export function cents(raw:string){
  if(!/^\d{1,11}([.,]\d{1,2})?$/.test(raw))throw Error('Enter a nonnegative amount with up to two decimals.')
  const n=Math.round(Number(raw.replace(',','.'))*100)
  if(n>1e12)throw Error('Amount exceeds the supported range.')
  return n
}
export function balance(s:State,month:string){
  const money=s.studio.money,rows=money.transactions.filter(r=>r.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date))
  const total=(kind:string)=>rows.reduce((n,r)=>n+(r.kind===kind?r.amount:0),0)
  const budget=money.limits.find(m=>m.month===month)?.budget||0
  return {rows,budget,income:total('income'),expenses:total('expense')}
}
