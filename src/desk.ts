import type {State} from './model.ts'
import type {Page} from './extras.ts'
import type {Panel,Selection} from './panels.ts'
import {uid,toggle,skip,checked} from './model.ts'
import {parseQuick,addQuick,cents} from './features.ts'
import {validatePersonal,initialPersonal} from './personal.ts'
import {customize,deskForm,proposal,explore,liveDay} from './panels.ts'
import {validDay,shift,yearOf} from './dates.ts'
import {focus,phase,clockText} from './stats.ts'
import {minuteOfDay} from './budget.ts'
import {nowMinute,planDay} from './planner.ts'
import {$,$$} from './ui.ts'
import {landscape,skyBadge,skyPanel,chooseSky,scene,localWeather,setWeather} from './landscape.ts'
import {pilotHint,pilotPanel,applyPilot,forecast,scoring} from './pulse.ts'

type Interface={
  state:()=>State,change:(fn:(s:State)=>void)=>void,render:()=>void,navigate:(p:Page)=>void,
  modal:(html:string)=>void,close:()=>void,message:(text:string)=>void,
  today:()=>string,travel:(redo:boolean)=>void
}
function replace<T>(rows:T[],check:(r:T)=>boolean,value:T){
  const pos=rows.findIndex(check)
  if(pos<0)rows.push(value)
  else rows[pos]=value
}
async function thumbnail(file:File){
  if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>16000000)throw Error('Choose a JPG, WebP or PNG up to 16 MB.')
  const bitmap=await createImageBitmap(file)
  try{
    const canvas=document.createElement('canvas'),scale=Math.min(1,420/Math.max(bitmap.width,bitmap.height))
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    for(const quality of [.78,.62,.45]){
      const url=canvas.toDataURL('image/jpeg',quality)
      if(url.length<=110000)return url
    }
    throw Error('Try a smaller photo.')
  }finally{bitmap.close()}
}

// Generate a quiet, filtered noise bed on demand. No audio files or network requests.
class Ambience{
  context?:AudioContext
  scene=''
  stop(){
    void this.context?.close()
    this.context=undefined
  }
  async start(scene:string){
    this.stop()
    const ctx=this.context=new AudioContext()
    this.scene=scene
    try{
      const data=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate),samples=data.getChannelData(0)
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
      source.buffer=data
      source.loop=true
      filter.frequency.value=scene==='rain'?4800:scene==='forest'?750:scene==='stars'?280:1400
      gain.gain.value=.055
      const wave=ctx.createOscillator(),depth=ctx.createGain()
      wave.frequency.value=scene==='rain'?.33:.08
      depth.gain.value=.018
      wave.connect(depth).connect(gain.gain)
      source.connect(filter).connect(gain).connect(ctx.destination)
      wave.start()
      source.start()
      await ctx.resume()
    }catch(error){this.stop();throw error}
  }
}
export class Desk{
  ui:Interface
  selection:Selection
  dragged=''
  request=''
  pending?:ReturnType<typeof parseQuick>
  ambient=new Ambience()
  constructor(ui:Interface){
    this.ui=ui
    this.selection={tab:'live',year:yearOf(ui.today()),month:ui.today().slice(0,7),annual:false,slide:0}
  }
  screen(){return explore(this.ui.state(),this.ui.today(),this.selection)}
  tick(locked:boolean){
    const s=this.ui.state(),audio=$('[data-act=x-audio]')
    if(this.ambient.context&&(locked||!audio||this.ambient.scene!==s.studio.flow.scene))this.ambient.stop()
    if(locked)return
    if(audio)audio.setAttribute('aria-pressed',String(!!this.ambient.context))
    const live=$('[data-live]'),minute=nowMinute()
    const sky=$('[data-sky]'),hint=$('[data-pilot]')
    if(sky&&sky.dataset.sky!==scene().key){
      $('.x-mountains').outerHTML=landscape()
      sky.outerHTML=skyBadge()
    }
    if(hint&&hint.dataset.pilot!==String(minute)&&!hint.contains(document.activeElement))
      hint.outerHTML=pilotHint(s,this.ui.today(),minute)
    if(live&&live.dataset.live!==String(minute)&&!live.contains(document.activeElement)){
      live.innerHTML=liveDay(s,this.ui.today(),minute)
      live.dataset.live=String(minute)
    }
    const timer=s.extras.timer
    if(timer){
      const p=phase(s)
      for(const field of $$('[data-timer]'))field.textContent=clockText(p.ms)
      for(const field of $$('[data-phase]'))field.textContent=p.label
    }
  }
  layout(action:string,id='',target=''){
    const {change,modal,render,state}=this.ui
    const sheet=$('#sheet'),top=sheet.scrollTop
    if(action!=='layout')change(s=>{
      const list=s.studio.widgets,index=list.findIndex(w=>w.key===id),item=list[index]
      if(action==='glass')s.studio.dashboard.glass=!s.studio.dashboard.glass
      else if(action==='reset')s.studio.widgets=initialPersonal().widgets
      else if(action==='visible'){
        if(item.visible&&list.filter(r=>r.visible).length===1)throw Error('Keep at least one card visible.')
        item.visible=!item.visible
      }else if(action==='wide')item.wide=!item.wide
      else{
        const to=target?list.findIndex(w=>w.key===target):index+(action==='up'?-1:1)
        if(item&&list[to])list.splice(to,0,list.splice(index,1)[0])
      }
    })
    render()
    modal(customize(state()))
    sheet.scrollTop=top
  }
  click(action:string,id:string){
    const {state,change,modal,navigate,render,today,message,travel}=this.ui
    const s=state(),d=today(),v=this.selection
    if(['layout','reset','visible','wide','up','down','glass'].includes(action))return this.layout(action,id)
    if(action.startsWith('delete-')){
      change(s=>{
        const p=s.studio
        switch(action){
          case 'delete-event':p.events=p.events.filter(r=>r.id!==id);break
          case 'delete-vision':p.vision=p.vision.filter(r=>r.id!==id);break
          case 'delete-cash':p.money.transactions=p.money.transactions.filter(r=>r.id!==id);break
          case 'delete-saving':p.money.savings=p.money.savings.filter(r=>r.id!==id);break
        }
      })
      render()
      message('Removed · Use Undo in Settings to restore.')
      return
    }
    switch(action){
      case 'minimal':
        change(draft=>draft.studio.dashboard.minimal=!draft.studio.dashboard.minimal)
        navigate('home')
        return
      case 'landscape':modal(skyPanel());return
      case 'sky':chooseSky(Number(id));this.ui.close();break
      case 'weather':{
        const btn=$<HTMLButtonElement>('[data-act=x-weather]')
        btn.disabled=true
        btn.textContent='Checking weather…'
        void localWeather().then(value=>{
          if(!btn.isConnected)return
          setWeather(value)
          this.ui.close()
          render()
        }).catch(()=>{
          if(!btn.isConnected)return
          btn.disabled=false
          btn.textContent='Try again'
          $('#sheet .form-error').textContent='Weather unavailable. Check location permission or choose a scene below.'
        })
        return
      }
      case 'score':modal(scoring(s,d));return
      case 'forecast':modal(forecast(s,d,Number(id)||6));return
      case 'pilot':modal(pilotPanel(s,d,nowMinute()));return
      case 'apply':{
        const at=nowMinute()
        if(id!==d+'/'+at){
          modal(pilotPanel(s,d,at))
          message('Time changed. Review the refreshed plan.')
          return
        }
        change(draft=>applyPilot(draft,d,at))
        this.ui.close()
        message('Today’s flexible slots updated.')
        break
      }
      case 'undo':case 'redo':travel(action==='redo');return
      case 'audio':
        if(this.ambient.context)this.ambient.stop()
        else void this.ambient.start(s.studio.flow.scene).catch(()=>message('Sound unavailable on this device.'))
        this.tick(false)
        return
      case 'tab':v.tab=id as Panel;navigate('explore');return
      case 'year':v.year=Math.min(9999,Math.max(1000,v.year+Number(id)));break
      case 'annual':v.annual=!v.annual;v.slide=0;break
      case 'period':{
        const day=v.month+'-01'
        const next=v.annual&&v.tab==='wrapped'?String(yearOf(day)+Number(id))+day.slice(4):shift(day,id==='1'?32:-1)
        if(validDay(next))v.month=next.slice(0,7)
        v.slide=0
        break
      }
      case 'slide':v.slide=Number(id);break
      case 'start':
        if(s.extras.timer&&s.extras.timer.key!==id)message('Finish the running timer first.')
        if(!s.extras.timer)change(draft=>focus(draft,'start',id))
        navigate('focus')
        return
      case 'done':case 'skip':case 'later':
        change(draft=>{
          const slot=planDay(draft,d).timeline.find(r=>r.key===id&&!r.done)
          if(!slot)throw Error('This activity is no longer scheduled.')
          if(action==='done'){
            if(draft.extras.timer?.key===id)focus(draft,'finish')
            if(slot.task&&!checked(draft,id.slice(2),d))toggle(draft,id.slice(2),d,d)
          }
          if(action==='skip'&&slot.task)skip(draft,id.slice(2),d)
          if(action==='later'||!slot.task||action==='skip'){
            const until=action==='later'?Math.max(slot.start,nowMinute())+15:-1
            if(action==='later'&&(slot.fixed||until+slot.minutes>1440))throw Error('This block cannot move later today.')
            replace(draft.studio.exceptions,r=>r.date===d&&r.key===id,{date:d,key:id,until})
            if(action==='later'&&!planDay(draft,d).timeline.some(r=>r.key===id&&r.start>=until))throw Error('No space later in your planning window.')
          }
        })
        break
      default:modal(deskForm(s,d,action,id,v,this.request));return
    }
    render()
  }
  async submit(form:HTMLFormElement){
    const {today,state,change,modal,close,render,message}=this.ui
    const data=new FormData(form),type=form.dataset.desk,id=form.dataset.id||uid(),d=today(),month=this.selection.month
    const get=(k:string)=>String(data.get(k)??'').trim()
    const integer=(k:string,limit:number)=>{
      const n=Number(get(k))
      if(!Number.isInteger(n)||n<1||n>limit)throw Error('Check the number of '+k+'.')
      return n
    }
    if(type==='quick'){
      this.request=get('request')
      this.pending=parseQuick(this.request,d,state().plus.plan.minutes)
      modal(proposal(state(),this.pending))
      return
    }
    const file=data.get('photo') as File|null
    const photo=file?.size?await thumbnail(file):''
    if(!form.isConnected)return
    const date=get('date'),item=get('item'),title=get('title')
    change(s=>{
      const p=s.studio,m=p.money
      switch(type){
        case 'score':{
          const weights=[0,1,2,3].map(n=>Number(get('w'+n)))
          if(weights.some(n=>!Number.isInteger(n)||n<0||n>100)||!weights.some(Boolean))
            throw Error('Use weights from 0 to 100 and keep at least one above zero.')
          p.dashboard.weights=weights
          p.dashboard.minutes=integer('minutes',1440)
          break
        }
        case 'confirm':addQuick(s,this.pending!,item);break
        case 'energy':replace(p.energy,r=>r.date===d,{date:d,level:integer('level',5),apply:data.has('apply')});break
        case 'wake':
          if(!validDay(date)||date>d)throw Error('Choose today or a past day.')
          p.wake.time=minuteOfDay(get('time'))
          replace(p.wake.dates,r=>r.date===date,{date,minute:minuteOfDay(get('minute'))})
          break
        case 'flow':p.flow={work:integer('work',180),rest:integer('rest',60),cycles:data.has('cycles'),scene:get('scene')};break
        case 'birth':
          if(!validDay(get('birth'))||get('birth')>d)throw Error('Choose a valid date of birth.')
          p.birth=get('birth')
          p.years=integer('years',120)
          break
        case 'event':
          if(!get('text')||!validDay(date)||date<p.birth)throw Error('Include a note and a date on or after your birth.')
          replace(p.events,r=>r.id===id,{id,date,text:get('text')})
          break
        case 'vision':{
          const image=photo||(data.has('clear')?'':p.vision.find(r=>r.id===id)?.image||'')
          if(!title)throw Error('Enter a title.')
          replace(p.vision,r=>r.id===id,{id,title,item,image,years:Number(get('years')),detail:get('detail')})
          if(p.vision.reduce((n,r)=>n+r.image.length,0)>480000)throw Error('Photo storage full. Remove an older photo or save without a photo.')
          break
        }
        case 'budget':
          m.currency=get('currency')
          replace(m.limits,r=>r.month===month,{month,budget:cents(get('budget'))})
          break
        case 'cash':{
          const amount=cents(get('amount')),category=get('category')
          if(!category||!amount||!validDay(date))throw Error('Enter a category, a positive amount and a date.')
          replace(m.transactions,r=>r.id===id,{id,date,amount,category,kind:get('kind')})
          break
        }
        case 'saving':{
          const target=cents(get('target'))
          if(!title||!target)throw Error('Enter a name and a positive target.')
          replace(m.savings,r=>r.id===id,{id,title,item,target,current:cents(get('current'))})
          break
        }
        default:throw Error('Unknown form.')
      }
      validatePersonal(s)
    })
    if(type==='cash')this.selection.month=date.slice(0,7)
    if(type==='confirm')this.request=''
    close()
    render()
    message(type==='confirm'?'Scheduled · '+this.pending!.date:'Saved')
  }
}
