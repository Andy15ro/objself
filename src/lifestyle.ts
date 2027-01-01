import type {State} from './model.ts'
import type {Metric} from './extras.ts'
import type {Habit} from './plus.ts'
import {getItem} from './model.ts'
import {calendar,first,last,shift,weekday,yearOf,pad,sequence} from './dates.ts'
import {mean,historyRows,monday,percent,discipline} from './stats.ts'

const days=(a:string,b:string)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
export function pace(s:State,m:Metric,today:string){
  const item=getItem(s,m.item),year=item.year
  const start=first(year),end=item.target||last(year)
  const left=Math.max(0,m.target-m.current),remaining=Math.max(0,days(today<start?start:today,end)+1)
  const period=Math.max(1,days(start,end)+1)
  const expected=(d:string)=>m.target*Math.min(period,Math.max(0,days(start,d)+1))/period
  const activeMonths=Number(end.slice(5,7))
  const monthly=sequence(12).map(n=>{
    const from=year+'-'+pad(n+1)+'-01'
    const until=n===11?last(year):shift(year+'-'+pad(n+2)+'-01',-1)
    const target=n<activeMonths?m.target/activeMonths:0
    const total=m.target*Math.min(n+1,activeMonths)/activeMonths
    return {from,until,target,total,achieved:Math.max(0,Math.min(target,m.current-(total-target)))}
  })
  const quarter=sequence(4).map(n=>monthly.slice(n*3,n*3+3).reduce((a,r)=>a+r.target,0))
  const records=s.plus.records.filter(v=>v.item===m.item&&v.date<=today&&v.date>=start).sort((a,b)=>a.date.localeCompare(b.date))
  const base=records[0]
  const speed=base&&base.date<today?(m.current-base.value)/days(base.date,today):0
  const eta=speed>0&&left/speed<36525?shift(today,Math.ceil(left/speed)):''
  const monthLeft=monthly.find(v=>v.from<=today&&today<=v.until)
  return {monthly,quarter,end,expected:expected(today),remaining,left,daily:remaining?left/remaining:0,eta,
    monthLeft:monthLeft?Math.max(0,monthLeft.total-m.current):0}
}
export function balance(s:State,date:string){
  const from=monday(date)
  return s.plus.domains.map(v=>{
    const minutes=s.extras.sessions.filter(r=>r.date>=from&&r.date<=date&&v.keys.includes(r.key)).reduce((n,r)=>n+r.ms,0)/60000
    return {...v,actual:Math.round(minutes),score:Math.min(100,percent(minutes,v.minutes))}
  })
}
export function habitStats(h:Habit,today:string){
  const marks=h.marks.filter(m=>m.date<=today).sort((a,b)=>a.date.localeCompare(b.date))
  let best=0,lastDay=shift(h.since,-1)
  for(const m of marks){
    best=Math.max(best,days(lastDay,m.date)-1)
    lastDay=m.date
  }
  const free=Math.max(0,days(lastDay,today))
  const recent=marks.filter(m=>m.date>=shift(today,-6)).length
  const previous=marks.filter(m=>m.date<shift(today,-6)&&m.date>=shift(today,-13)).length
  return {free,best:Math.max(free,best),recent,previous,marks:marks.reverse(),
    percent:percent(days(h.since,today)+1-marks.length,days(h.since,today)+1)}
}
export function game(s:State,today:string){
  const from=monday(today)
  const done=s.completions.filter(v=>v.date<=today)
  const weekly=done.filter(v=>v.date>=from).length
  const rated=s.journal.filter(v=>v.date<=today).length
  const hours=Math.floor(s.extras.sessions.filter(v=>v.date<=today&&v.key!==s.plus.sleep).reduce((a,b)=>a+b.ms,0)/3600000)
  const record=discipline(historyRows(s,today),today).best
  const badges=[['First step',done.length>=1],['Seven in a row',record>=7],['Century',done.length>=100],['Deep work',hours>=10],['Storyteller',rated>=30]] as const
  const xp=done.length*10+hours*15+rated*5
  const spent=s.plus.game.rewards.filter(r=>r.claimed).reduce((n,r)=>n+r.xp,0)
  return {xp,level:Math.floor(xp/250)+1,weekly,available:Math.max(0,xp-spent),badges}
}
export const pixelModes=['Journal','Productivity','Energy','Sleep','Focus']
export function pixels(s:State,year:number,today:string,mode:number){
  const values=new Map<string,number>()
  if(mode===0) for(const j of s.journal){if(j.score)values.set(j.date,j.score)}
  if(mode===1){
    const rates=new Map<string,{n:number,total:number}>()
    for(const r of historyRows(s,today)){
      const v=rates.get(r.date)||{n:0,total:0}
      v.total++;if(r.done)v.n++
      rates.set(r.date,v)
    }
    for(const [d,v] of rates)values.set(d,percent(v.n,v.total))
  }
  if(mode===2)for(const r of s.extras.evenings)if(r.scores[0])values.set(r.date,r.scores[0])
  if(mode===3||mode===4)for(const f of s.extras.sessions){
    if(mode===3?f.key!==s.plus.sleep:f.key===s.plus.sleep)continue
    values.set(f.date,(values.get(f.date)||0)+f.ms/3600000)
  }
  const max=[10,100,10,10,5][mode]
  return calendar(year).days.map(({day})=>{
    const v=values.get(day),pct=v===undefined?0:Math.min(100,percent(v,max))
    const label=v===undefined?'No record':mode===1?v+'%':mode>=3?v.toFixed(1)+' h':v+' / 10'
    return {date:day,value:v,label,tone:v===undefined?0:1+Math.min(4,Math.floor(pct/20))}
  })
}
export function observations(s:State,today:string){
  const from=shift(today,-89),rows=historyRows(s,today).filter(v=>v.date>=from)
  const result:string[]=[]
  const weekdayNames=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
  const resultByDay=weekdayNames.map((name,n)=>{
    const entries=rows.filter(v=>weekday(v.date)===n)
    return {name,n:entries.length,rate:percent(entries.filter(v=>v.done).length,entries.length)}
  }).filter(v=>v.n>=3).sort((a,b)=>b.rate-a.rate)
  if(resultByDay.length>1){
    const best=resultByDay[0]
    result.push(best.name+' has your highest completion rate at '+best.rate+'% across '+best.n+' planned tasks.')
  }
  const sleep=new Map<string,number>()
  if(s.plus.sleep)for(const r of s.extras.sessions.filter(r=>r.key===s.plus.sleep))sleep.set(r.date,(sleep.get(r.date)||0)+r.ms/3600000)
  const notes=s.journal.filter(v=>v.score&&v.date>=from&&v.date<=today)
  function compare(label:string,left:number[],right:number[]){
    if(left.length>=3&&right.length>=3)result.push(label+' averaged '+mean(left)+'/10 on '+left.length+' days, compared with '+mean(right)+'/10 on '+right.length+' other recorded days.')
  }
  const asleep=notes.filter(v=>sleep.has(v.date))
  compare('Days with 8+ hours of logged sleep',asleep.filter(v=>sleep.get(v.date)!>=8).map(v=>v.score!),asleep.filter(v=>sleep.get(v.date)!<8).map(v=>v.score!))
  const full=new Set(rows.filter(r=>r.done).map(r=>r.date))
  compare('Days with completed tasks',notes.filter(v=>full.has(v.date)).map(v=>v.score!),notes.filter(v=>!full.has(v.date)).map(v=>v.score!))
  const late=rows.filter(r=>{const t=getItem(s,r.item)?.timing;return t&&'start' in t&&t.start>='20:00'})
  if(late.length>=4)result.push('Of '+late.length+' tasks currently set for 8 PM or later, '+late.filter(r=>!r.done).length+' were left open.')
  return result
}
