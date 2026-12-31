import { pad, weekdays } from './dates.ts'
import type { Timing } from './model.ts'

// A block belongs to the undated week. Only the name can come from the plan.
export type WeekBlock={
  id:string, item:string, title:string, days:number[], timing:Timing, color:string
}
type Slice={block:WeekBlock,start:number,end:number}
export type Allocation={block:WeekBlock,minutes:number,ranges:string[]}
export type Budget={entries:Allocation[],planned:number,free:number}
export const dayMinutes=24*60
export function minuteOfDay(time:string) {
  const [hours,minutes]=time.split(':').map(Number)
  return hours*60+minutes
}
const clock=(n:number)=>pad(Math.floor(n/60))+':'+pad(n%60)
export const duration=(t:Timing)=>'minutes' in t ? t.minutes :
  (minuteOfDay(t.end)-minuteOfDay(t.start)+dayMinutes)%dayMinutes

// Split nights at midnight, including Sunday → Monday. Rejoin slices that
// belong to the same activity in each day's legend and donut.
export function weekBudget(blocks:WeekBlock[]) {
  const fixed:Slice[][]=weekdays.map(()=>[])
  const flexible:Allocation[][]=weekdays.map(()=>[])
  for(const block of blocks) {
    const time=block.timing
    for(const day of block.days) {
      if('minutes' in time) {
        flexible[day].push({block,minutes:time.minutes,ranges:[]})
      } else {
        const start=minuteOfDay(time.start), end=minuteOfDay(time.end)
        fixed[day].push({block,start,end:end>start?end:dayMinutes})
        if(end<start && end>0) fixed[(day+1)%7].push({block,start:0,end})
      }
    }
  }
  let issue:{day:number,overlap?:[WeekBlock,WeekBlock],excess?:number}|undefined
  const days:Budget[]=fixed.map((slices,day)=>{
    const byId=new Map<string,Allocation>()
    slices.sort((a,b)=>a.start-b.start)
    for(const [index,{block,start,end}] of slices.entries()) {
      const previous=slices[index-1]
      if(previous && previous.end>start) issue??={day,overlap:[previous.block,block]}
      const part=byId.get(block.id) || {block,minutes:0,ranges:[] as string[]}
      part.minutes+=end-start
      part.ranges.push(clock(start)+'–'+clock(end))
      byId.set(block.id,part)
    }
    const entries=[...byId.values(),...flexible[day]]
    const planned=entries.reduce((sum,entry)=>sum+entry.minutes,0)
    const free=dayMinutes-planned
    if(free<0) issue??={day,excess:-free}
    return {entries,planned,free}
  })
  return {days,issue}
}
