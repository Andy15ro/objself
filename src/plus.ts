import type {State,Timing} from './model.ts'
import type {Page} from './extras.ts'
import {pages} from './extras.ts'
import {initialPersonal} from './personal.ts'
import {validDay} from './dates.ts'
import {weekBudget} from './budget.ts'

export type Entry={key:string,title:string,timing:Timing,days:number[],color:string}
export type Habit={id:string,title:string,since:string,marks:{date:string,reason:string}[]}
export type Domain={title:string,keys:string[],minutes:number}
export type Plus={
  weeks:{from:string,blocks:Entry[]}[]
  records:{item:string,date:string,value:number}[]
  priorities:{key:string,effort:number}[]
  plan:{start:number,end:number,gap:number,minutes:number}
  orders:{date:string,keys:string[],from:number}[]
  changes:{date:string,item:string,to:string}[]
  domains:Domain[]
  habits:Habit[]
  sleep:string
  game:{enabled:boolean,goal:number,rewards:{id:string,title:string,xp:number,claimed:string}[]}
  hidden:Page[]
  alerts:{enabled:boolean,start:boolean,unresolved:number,sleep:number,review:number,week:number,quiet:number,wake:number}
}
export const newPlus=():Plus=>({
  weeks:[],records:[],priorities:[],plan:{start:480,end:1320,gap:5,minutes:25},orders:[],changes:[],
  domains:['Health','Education','Career','Finances','Relationships','Personal growth','Leisure','Discipline'].map(title=>({title,keys:[],minutes:120})),
  sleep:'',habits:[],hidden:[],game:{enabled:false,goal:15,rewards:[]},
  alerts:{enabled:false,start:true,unresolved:1020,sleep:1320,review:1260,week:1080,quiet:1380,wake:420}
})
export function upgrade(s:State){
  const old=s.plus===undefined,classic=s.studio===undefined
  if(old)s.plus=newPlus()
  if(classic)s.studio=initialPersonal()
  if(s.studio&&s.studio.dashboard===undefined&&Array.isArray(s.studio.widgets)){
    s.studio.dashboard=initialPersonal().dashboard
    const list=s.studio.widgets
    const index=list.findIndex(w=>w?.key==='top')
    list.splice(index<0?list.length:index+1,0,{key:'pulse',wide:true,visible:true})
  }
  if(Array.isArray(s.extras?.order)){
    if(old)for(const k of ['smart','audit','life'] as Page[]) if(!s.extras.order.includes(k))s.extras.order.push(k)
    if((old||classic)&&!s.extras.order.includes('explore'))s.extras.order.push('explore')
  }
}
export function activityKey(b:{id:string,item:string}){return b.item?'a/'+b.item:'w/'+b.id}
export function currentWeek(s:State):Entry[]{
  const names=new Map(s.items.map(i=>[i.id,i.title]))
  return s.weekAct.map(b=>({key:activityKey(b),title:b.item?names.get(b.item)!:b.title,
    timing:{...b.timing},days:[...b.days],color:b.color}))
}
export function remember(s:State,today:string){
  const p=s.plus,blocks=currentWeek(s)
  const previous=p.weeks.filter(v=>v.from<=today).at(-1)
  if((blocks.length||previous)&&JSON.stringify(previous?.blocks)!==JSON.stringify(blocks)){
    p.weeks=p.weeks.filter(v=>v.from!==today)
    p.weeks.push({from:today,blocks})
    p.weeks.sort((a,b)=>a.from.localeCompare(b.from))
  }
  for(const m of s.extras.metrics){
    const old=p.records.filter(r=>r.item===m.item&&r.date<=today).at(-1)
    if(old?.value===m.current)continue
    p.records=p.records.filter(v=>v.item!==m.item||v.date!==today)
    p.records.push({item:m.item,date:today,value:m.current})
  }
}
export function validatePlus(s:State,validTime:(v:unknown,overnight:boolean)=>boolean){
  const p=s.plus
  function must(ok:unknown){if(!ok)throw Error('Invalid Objself backup. No changes were made.')}
  const keys=(o:object,f:string)=>must(o&&typeof o==='object'&&!Array.isArray(o)&&JSON.stringify(Object.keys(o).sort())===JSON.stringify(f.split(' ').sort()))
  const int=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max
  const name=(v:string,max=120)=>typeof v==='string'&&v.trim().length>0&&v.length<=max
  const id=(v:string)=>typeof v==='string'&&/^[\w-]{1,80}$/.test(v)
  const items=new Map(s.items.map(i=>[i.id,i]))
  const key=(v:string)=>typeof v==='string'&&/^[aw]\/[\w-]{1,80}$/.test(v)&&(v.startsWith('w/')||items.has(v.slice(2)))
  const list=(a:string[])=>must(Array.isArray(a)&&a.every(key)&&new Set(a).size===a.length)
  function rows<T extends object>(a:T[],fields:string,fn:(v:T)=>unknown,unique?:(v:T)=>string){
    must(Array.isArray(a))
    const seen=new Set<string>()
    for(const v of a){
      keys(v,fields)
      must(fn(v))
      if(unique){const k=unique(v);must(!seen.has(k));seen.add(k)}
    }
  }
  keys(p,Object.keys(newPlus()).join(' '))
  must(Array.isArray(p.hidden)&&p.hidden.every(k=>typeof k==='string'&&k!=='home'&&Object.hasOwn(pages,k))&&new Set(p.hidden).size===p.hidden.length)
  const config=p.plan
  keys(config,'start end gap minutes')
  must(int(config.start,0,1439)&&int(config.end,1,1440)&&config.start<config.end&&int(config.gap,0,60)&&int(config.minutes,1,720))
  let previous=''
  rows(p.weeks,'from blocks',v=>{
    must(validDay(v.from)&&v.from>previous)
    previous=v.from
    rows(v.blocks,'key title timing days color',b=>key(b.key)&&name(b.title)&&validTime(b.timing,true)&&Array.isArray(b.days)&&
      b.days.length>0&&b.days.every(n=>int(n,0,6))&&new Set(b.days).size===b.days.length&&typeof b.color==='string'&&/^#[a-f0-9]{6}$/i.test(b.color))
    return !weekBudget(v.blocks.map((b,i)=>({...b,id:String(i),item:''}))).issue
  })
  rows(p.records,'item date value',v=>items.has(v.item)&&validDay(v.date)&&Number.isFinite(v.value)&&v.value>=0&&v.value<=1e12,v=>v.item+'/'+v.date)
  rows(p.priorities,'key effort',v=>key(v.key)&&int(v.effort,1,3),v=>v.key)
  rows(p.orders,'date keys from',v=>{list(v.keys);return validDay(v.date)&&int(v.from,0,1439)},v=>v.date)
  rows(p.changes,'date item to',v=>validDay(v.date)&&validDay(v.to)&&v.to>v.date&&items.has(v.item),v=>v.item+'/'+v.date)
  must(p.sleep===''||key(p.sleep))
  rows(p.domains,'title keys minutes',v=>{list(v.keys);return name(v.title,40)&&int(v.minutes,1,10080)})
  must(p.domains.length===8)
  rows(p.habits,'id title since marks',v=>{
    rows(v.marks,'date reason',m=>validDay(m.date)&&m.date>=v.since&&typeof m.reason==='string'&&m.reason.length<=500,m=>m.date)
    return id(v.id)&&name(v.title)&&validDay(v.since)
  },v=>v.id)
  keys(p.game,'enabled goal rewards')
  must(typeof p.game.enabled==='boolean'&&int(p.game.goal,1,500))
  rows(p.game.rewards,'id title xp claimed',v=>id(v.id)&&name(v.title)&&int(v.xp,1,10000000)&&(!v.claimed? v.claimed==='':validDay(v.claimed)),v=>v.id)
  const a=p.alerts
  keys(a,'enabled start unresolved sleep review week quiet wake')
  must(typeof a.enabled==='boolean'&&typeof a.start==='boolean'&&[a.unresolved,a.sleep,a.review,a.week].every(v=>int(v,-1,1439))&&
    [a.quiet,a.wake].every(v=>int(v,0,1439)))
}
