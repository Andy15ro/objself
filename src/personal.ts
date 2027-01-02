import type {State} from './model.ts'
import {validDay} from './dates.ts'

export const widgets={daily:'Daily progress',stats:'At a glance',live:'Live Day',top:'Top three',pulse:'Life Score & forecast',goals:'Annual goals',evening:'Reflection',tree:'Growth tree',money:'Money',quote:'Vision Board'}
export type Widget=keyof typeof widgets
export const scenes=['plain','rain','forest','stars']
export const accents=['forest','ocean','plum','clay','midnight','lavender','amoled']
export type Vision={id:string,title:string,detail:string,years:number,item:string,image:string}
export type EventNote={id:string,date:string,text:string}
export type Cash={id:string,date:string,category:string,amount:number,kind:string}
export type Personal={
  dashboard:{minimal:boolean,glass:boolean,weights:number[],minutes:number}
  widgets:{key:Widget,wide:boolean,visible:boolean}[]
  energy:{date:string,level:number,apply:boolean}[]
  exceptions:{date:string,key:string,until:number}[]
  vision:Vision[],birth:string,years:number,events:EventNote[]
  flow:{work:number,rest:number,scene:string,cycles:boolean}
  run:{begin:number,span:number,interruptions:number,work:number,rest:number}|null
  logs:{id:string,begin:number,ms:number,interruptions:number}[]
  money:{currency:string,transactions:Cash[],limits:{month:string,budget:number}[],savings:{id:string,title:string,target:number,current:number,item:string}[]}
  wake:{time:number,dates:{date:string,minute:number}[]}
}
export const initialPersonal=():Personal=>({
  dashboard:{minimal:false,glass:true,weights:[40,20,25,15],minutes:45},
  widgets:(Object.keys(widgets) as Widget[]).map(key=>({key,wide:['daily','stats','money','pulse'].includes(key),visible:!['tree','money','quote'].includes(key)})),
  energy:[],exceptions:[],vision:[],birth:'',years:90,events:[],
  flow:{work:25,rest:5,scene:'plain',cycles:false},run:null,logs:[],
  money:{currency:'RON',transactions:[],limits:[],savings:[]},wake:{time:420,dates:[]}
})
export function validatePersonal(s:State){
  const v=s.studio
  const must=(ok:unknown)=>{if(!ok)throw Error('Invalid Objself backup. No changes were made.')}
  function keys(value:object,fields:string){
    must(value&&typeof value==='object'&&!Array.isArray(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify(fields.split(' ').sort()))
  }
  function list<T extends object>(a:T[],fields:string,check:(v:T)=>unknown,key:(v:T)=>string){
    must(Array.isArray(a))
    const seen=new Set()
    for(const entry of a){keys(entry,fields);must(check(entry)&&!seen.has(key(entry)));seen.add(key(entry))}
  }
  const int=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max
  const str=(v:string,n:number)=>typeof v==='string'&&v.length<=n
  const text=(v:string,n=120)=>str(v,n)&&!!v.trim()
  const id=(v:string)=>str(v,80)&&/^[\w-]+$/.test(v)
  const link=(item:string)=>item===''||s.items.some(i=>i.id===item)
  const ms=(n:number)=>int(n,0,8640000000000000)
  const amount=(n:number)=>int(n,0,1e12)
  keys(v,Object.keys(initialPersonal()).join(' '))
  const cfg=v.dashboard
  keys(cfg,'minimal glass weights minutes')
  must(typeof cfg.minimal==='boolean'&&typeof cfg.glass==='boolean'&&int(cfg.minutes,1,1440)&&
    Array.isArray(cfg.weights)&&cfg.weights.length===4&&cfg.weights.every(n=>int(n,0,100))&&cfg.weights.some(Boolean))
  list(v.widgets,'key wide visible',w=>typeof w.key==='string'&&Object.hasOwn(widgets,w.key)&&typeof w.wide==='boolean'&&typeof w.visible==='boolean',w=>w.key)
  must(v.widgets.length===Object.keys(widgets).length&&v.widgets.some(w=>w.visible))
  list(v.energy,'date level apply',r=>validDay(r.date)&&int(r.level,1,5)&&typeof r.apply==='boolean',r=>r.date)
  list(v.exceptions,'date key until',r=>validDay(r.date)&&str(r.key,82)&&/^[aw]\/[\w-]{1,80}$/.test(r.key)&&int(r.until,-1,1440),r=>r.date+r.key)
  list(v.vision,'id title detail years item image',r=>id(r.id)&&text(r.title)&&str(r.detail,1200)&&[1,3,5,10].includes(r.years)&&link(r.item)&&
    str(r.image,110000)&&(!r.image||/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(r.image)),r=>r.id)
  must(v.vision.reduce((n,r)=>n+r.image.length,0)<=480000)
  must((!v.birth?v.birth==='':validDay(v.birth))&&int(v.years,1,120))
  list(v.events,'id date text',r=>id(r.id)&&validDay(r.date)&&text(r.text,1200),r=>r.id)
  keys(v.flow,'work rest scene cycles')
  must(int(v.flow.work,1,180)&&int(v.flow.rest,1,60)&&scenes.includes(v.flow.scene)&&typeof v.flow.cycles==='boolean')
  if(v.run!==null){
    keys(v.run,'begin span interruptions work rest')
    must(s.extras.timer&&ms(v.run.begin)&&ms(v.run.span)&&int(v.run.interruptions,0,1000000)&&int(v.run.work,0,180)&&int(v.run.rest,1,60))
  }
  list(v.logs,'id begin ms interruptions',r=>id(r.id)&&ms(r.begin)&&ms(r.ms)&&int(r.interruptions,0,1000000),r=>r.id)
  const m=v.money
  keys(m,'currency transactions limits savings')
  must(['RON','EUR','USD','GBP','MDL','UAH'].includes(m.currency))
  list(m.transactions,'id date category amount kind',r=>id(r.id)&&validDay(r.date)&&text(r.category,64)&&amount(r.amount)&&r.amount>0&&['income','expense'].includes(r.kind),r=>r.id)
  list(m.limits,'month budget',r=>str(r.month,7)&&validDay(r.month+'-01')&&amount(r.budget),r=>r.month)
  list(m.savings,'id title target current item',r=>id(r.id)&&text(r.title)&&amount(r.target)&&r.target>0&&amount(r.current)&&link(r.item),r=>r.id)
  keys(v.wake,'time dates')
  must(int(v.wake.time,0,1439))
  list(v.wake.dates,'date minute',v=>validDay(v.date)&&int(v.minute,0,1439),r=>r.date)
}
