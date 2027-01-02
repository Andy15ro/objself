import type {State,JournalEntry,Tracker} from './model.ts'
import type {WeekBlock} from './budget.ts'
import {validDay,weekday} from './dates.ts'
import {accents} from './personal.ts'

export const pages={home:'Dashboard',today:'Today',weekact:'Week-act',plan:'Year plan',journal:'Journal',
  focus:'Focus',insights:'Insights',review:'Weekly review',progress:'Progress',ideas:'Brain Dump',
  smart:'Smart Day',audit:'Time Audit',life:'My life',explore:'Explore'}
export type Page=keyof typeof pages
export const pageIcons:Record<Page,string>={home:'target',today:'calendar',weekact:'donut',plan:'grid',
  journal:'book',progress:'bars',focus:'clock',insights:'trend',review:'week',ideas:'note',smart:'spark',audit:'audit',life:'heart',explore:'compass'}
export const categories=['Idea','Shopping','Project','Reading','Learning','Other']
export type Idea={id:string,date:string,text:string,category:string}
export type Evening={date:string,answers:string[],scores:number[]}
export type Metric={item:string,current:number,target:number,unit:string}
type Part={date:string,ms:number}
export type Session=Part & {id:string,key:string,title:string}
export type Timer={key:string,title:string,started:number,parts:Part[]}
export type Removed={id:string,date:string} & (
  {kind:'journal',value:JournalEntry}|{kind:'weekAct',value:WeekBlock}|{kind:'trackers',value:Tracker}|
  {kind:'ideas',value:Idea}|{kind:'evenings',value:Evening}|{kind:'sessions',value:Session})
export type Extras={
  mode:string,accent:string,motion:boolean,order:Page[],ideas:Idea[],evenings:Evening[],
  priorities:{date:string,text:string}[],metrics:Metric[],sessions:Session[],timer:Timer|null,trash:Removed[]
}
export const defaults=():Extras=>({mode:'light',accent:'forest',motion:true,order:Object.keys(pages) as Page[],
  ideas:[],evenings:[],priorities:[],metrics:[],sessions:[],timer:null,trash:[]})

export function validateExtras(s:State,validateRemoved:(row:Removed)=>void){
  const x=s.extras
  const must=(ok:unknown)=>{if(!ok) throw Error('Invalid Objself backup. No changes were made.')}
  const keys=(obj:unknown,names:string)=>must(obj && typeof obj==='object' && !Array.isArray(obj) &&
    JSON.stringify(Object.keys(obj).sort())===JSON.stringify(names.split(' ').sort()))
  const str=(v:unknown,n:number)=>typeof v==='string' && v.length<=n
  const name=(v:string,n:number)=>str(v,n)&&!!v.trim()
  const id=(v:string)=>str(v,80)&&/^[\w-]+$/.test(v)
  const unit=(v:number)=>Number.isFinite(v)&&v>=0&&v<=1e12
  const checkDate=(d:string)=>must(validDay(d))
  function each<T>(array:T[],fields:string,unique:(v:T)=>string,check:(v:T)=>void){
    must(Array.isArray(array))
    const seen=new Set()
    for(const obj of array){
      keys(obj,fields)
      check(obj)
      const key=unique(obj)
      must(!seen.has(key))
      seen.add(key)
    }
  }
  keys(x,Object.keys(defaults()).join(' '))
  must(['light','dark','auto'].includes(x.mode) && accents.includes(x.accent) && typeof x.motion==='boolean')
  must(Array.isArray(x.order)&&x.order.length===Object.keys(pages).length&&new Set(x.order).size===x.order.length&&
    x.order.every(k=>typeof k==='string'&&Object.hasOwn(pages,k)))
  each(x.ideas,'id date text category',v=>v.id,v=>must(id(v.id)&&validDay(v.date)&&name(v.text,2000)&&categories.includes(v.category)))
  each(x.evenings,'date answers scores',v=>v.date,v=>{
    checkDate(v.date)
    must(Array.isArray(v.answers)&&v.answers.length===5&&v.answers.every(a=>str(a,2000)))
    must(Array.isArray(v.scores)&&v.scores.length===3&&v.scores.every(n=>Number.isInteger(n)&&n>=0&&n<=10))
  })
  each(x.priorities,'date text',v=>v.date,v=>must(validDay(v.date)&&weekday(v.date)===0&&name(v.text,2000)))
  each(x.metrics,'item current target unit',v=>v.item,v=>must(s.items.some(i=>i.id===v.item)&&unit(v.current)&&unit(v.target)&&v.target>0&&name(v.unit,30)))
  const task=(v:{key:string,title:string})=>must(name(v.title,120) && str(v.key,82) && /^(a|w)\/[\w-]{1,80}$/.test(v.key)
    && (v.key.startsWith('w/')||s.items.some(i=>i.id===v.key.slice(2)&&i.kind!=='ambition')))
  const part=(v:Part)=>must(validDay(v.date)&&Number.isSafeInteger(v.ms)&&v.ms>0&&v.ms<=172800000)
  each(x.sessions,'id key title date ms',v=>v.id,v=>{must(id(v.id));task(v);part(v)})
  if(x.timer!==null){
    const t=x.timer
    keys(t,'key title started parts')
    task(t)
    must(Number.isSafeInteger(t.started)&&t.started>=0&&t.started<8640000000000000)
    each(t.parts,'date ms',v=>v.date,part)
  }
  must(Array.isArray(x.trash)&&x.trash.length<=40)
  each(x.trash,'id date kind value',v=>v.id,v=>{
    must(id(v.id)&&validDay(v.date)&&['journal','weekAct','trackers','ideas','evenings','sessions'].includes(v.kind))
    validateRemoved(v)
  })
}
