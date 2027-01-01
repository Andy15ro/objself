import type {State} from './model.ts'
import type {Page} from './extras.ts'
import {uid} from './model.ts'
import {validDay,shift,localDay,yearOf} from './dates.ts'
import {minuteOfDay} from './budget.ts'
import {nowMinute,moveSlot,planDay,logTime,applyRecovery,planStart} from './planner.ts'
import {game} from './lifestyle.ts'
import {tables,workbook,csv,printTable,agendaFile,alertsFor} from './reports.ts'
import {ScreenLock,Mirror,encryptCopy,decryptCopy} from './protection.ts'
import {form,tool,smartPage,lifePage,auditPage,nowForm,planForm,logForm,otherForm,findResults,recoveryForm,slotForm,pixelDetail} from './views.ts'
import {$,escape as e,heading} from './ui.ts'
import {appearance} from './studio.ts'

type Interface={
  state:()=>State,change:(fn:(s:State)=>void)=>void,render:()=>void,navigate:(p:Page)=>void,page:()=>Page,
  modal:(markup:string,side?:boolean)=>void,close:()=>void,message:(text:string)=>void,
  download:(raw:string|Uint8Array,name:string,mime:string)=>void,preview:(s:State,desc:string)=>void,settings:()=>void,
  latest:()=>number
}
const password=(name:string,label:string,confirm=false)=>`<label>${label}<input type="password" name="${name}" required autocomplete="${confirm?'new-password':'off'}"></label>`
const secrets=()=>password('pass','Backup password · 12+ characters',true)+password('confirm','Repeat backup password',true)+
  '<p>Keep this password separately. A lost password cannot be recovered. Other exports and your workspace remain unchanged.</p>'
const pin=(name:string,label:string)=>`<label>${label}<input type="password" inputmode="numeric" name="${name}" pattern="[0-9]{6,12}" required autocomplete="off"></label>`

export class Hub{
  ui:Interface
  planDate=localDay()
  auditDate=localDay()
  get from(){return planStart(this.ui.state(),this.planDate)}
  tab=0
  year=yearOf(localDay())
  mode=0
  max=1
  minutes=35
  effort=2
  dragged=''
  mirror=new Mirror()
  lock:ScreenLock
  private pendingFile=''
  private sent=new Set<string>()
  private lastReminder=''
  private sinceKey:string
  private firstDay=Date.now()
  private lastExport=0
  private lastRemote=0
  constructor(ui:Interface,key:string){
    this.ui=ui
    this.lock=new ScreenLock(key)
    this.sinceKey='objself-files:'+key
    try{
      const data=JSON.parse(localStorage.getItem(this.sinceKey)||'null')
      if(data){this.firstDay=data.start;this.lastExport=data.last}
      else this.stamp(0)
    }catch{}
  }
  stamp(stamp=Date.now()){
    this.lastExport=stamp
    try{localStorage.setItem(this.sinceKey,JSON.stringify({start:this.firstDay,last:stamp}))}catch{}
  }
  isLate(){
    return Date.now()-Math.max(this.firstDay,this.lastExport,this.ui.latest(),this.mirror.last)>7*86400000
  }
  warning(){
    if(this.mirror.status.startsWith('Backup failed'))return this.mirror.status
    return this.isLate()?'More than 7 days without an external backup. Save a copy.':''
  }
  tools(){
    return `<div class="z-utilities">${tool('find','Find','search')}${tool('alerts','Reminders','clock')}
      ${tool('export','Reports','download')}${tool('pin','Screen PIN','device')}</div>
      ${this.lock.active?tool('lock','Lock now','device'):''}
      <h3>Protected backups</h3>
      ${tool('encrypt','Download encrypted backup','download')}
      ${tool('mirror',this.mirror.active?'Manage WebDAV backup':'Connect WebDAV backup','upload')}
      <p class="z-cloud">${e(this.mirror.status)}</p>
      ${this.isLate()?'<p role="alert">More than 7 days without a recent backup.</p>':''}`
  }
  rollover(today:string){
    this.auditDate=this.planDate=today
    this.year=yearOf(today)
    this.sent.clear()
  }
  screen(page:Page,today:string){
    const s=this.ui.state()
    if(page==='smart')return smartPage(s,this.planDate,today,this.from)
    if(page==='life')return lifePage(s,today,this.tab,this.year,this.mode)
    return auditPage(s,this.auditDate,today)
  }
  secure(){
    if(!this.lock.active||this.lock.locked)return
    const gate=$<HTMLDialogElement>('#gate')
    this.lock.locked=true
    gate.innerHTML=`<form class="stack st-form" data-tool="unlock"><h2>Objself is locked</h2>${pin('old','Enter your screen PIN')}<p role="alert" class="form-error"></p><button class="btn primary">Unlock</button></form>`
    gate.oncancel=ev=>ev.preventDefault()
    gate.showModal()
    document.body.classList.add('z-locked')
    $('input',gate).focus()
  }
  private openProtection(act:string){
    const {modal}=this.ui
    if(act==='pin'){
      modal(form('pin','Screen PIN',`<p>Locks this browser view on startup and after 5 minutes of inactivity. Anyone with access to the browser’s storage can still access local data. Use a protected export to encrypt a file.</p>
        ${this.lock.active?pin('old','Current PIN'):''}${pin('pin','New PIN · 6–12 digits')}${pin('confirm','Repeat new PIN')}
        ${this.lock.active?tool('no-pin','Disable screen PIN','close','','plain danger'):''}`,'Set PIN'))
    }else if(act==='no-pin')modal(form(act,'Remove screen PIN',pin('old','Current PIN'),'Disable PIN'))
    else if(act==='encrypt')modal(form(act,'Encrypted backup',secrets(),'Save encrypted file'))
    else if(act==='mirror'){
      if(this.mirror.active)modal(heading('WebDAV backup')+`<div class="stack"><p class="z-cloud">${e(this.mirror.status)}</p>
        <p>Changes are backed up while this tab is open. To recover, download the .objself file from your storage provider and select Restore from backup.</p>
        ${tool('send','Back up now','upload')}${tool('disconnect','Disconnect','close')}</div>`)
      else modal(form(act,'WebDAV backup',`<p>Choose your own HTTPS WebDAV folder with browser access (CORS). An encrypted copy is uploaded now and updated after saves in this tab. The credentials stay in memory until you disconnect or close the tab.</p>
        <label>Folder URL<input type="url" required name="folder" placeholder="https://…"></label>
        <label>Username<input name="user" required autocomplete="off"></label>${password('token','WebDAV app password')}
        ${secrets()}<p>Use a separate backup password. Each connection creates a new file per day.</p>`,'Connect & back up', ''))
    }
  }
  protectedFile(raw:string){
    this.pendingFile=raw
    this.ui.modal(form('decrypt','Open encrypted copy',password('pass','Backup password'),'Verify & preview'))
  }
  activity(){if(!this.lock.locked)this.lock.last=Date.now()}
  tick(today:string){
    if(this.mirror.last>this.lastRemote){
      this.lastRemote=this.mirror.last
      this.stamp(this.lastRemote)
    }
    if(this.lock.active&&!this.lock.locked&&Date.now()-this.lock.last>=300000)this.secure()
    const label=$('.z-cloud')
    if(label)label.textContent=this.mirror.status
    const s=this.ui.state(),now=nowMinute()
    const at=today+'/'+now
    if(this.lastReminder===at||!s.plus.alerts.enabled||this.lock.locked)return
    this.lastReminder=at
    const due=alertsFor(s,today).filter(r=>r.at===now&&!this.sent.has(at+r.id))
    if(!due.length)return
    for(const alert of due)this.sent.add(at+alert.id)
    const body=due.map(v=>v.title).join(' · ')
    const banner=$('#reminder')
    if(banner){banner.hidden=false;banner.textContent=body+'  ×'}
    this.ui.message(body)
    if(typeof Notification!=='undefined'&&Notification.permission==='granted'){
      void (async()=>{
        const sw=await navigator.serviceWorker?.getRegistration()
        if(sw)await sw.showNotification('Objself',{body,tag:at,icon:'./icon-192.png'})
        else new Notification('Objself',{body,tag:at})
      })().catch(()=>{})
    }
  }
  move(a:string,b:string){
    const keys=planDay(this.ui.state(),this.planDate,this.from).pending.map(v=>v.key)
    if(!keys.includes(a)||!keys.includes(b))return
    this.ui.change(s=>moveSlot(s,this.planDate,keys,a,b))
    this.ui.render()
  }
  input(field:HTMLInputElement){
    const {id,value}=field
    if(id==='z-search')$('#z-results').innerHTML=findResults(this.ui.state(),value)
    if(id==='z-date'&&validDay(value)&&value>=localDay()){
      this.planDate=value;this.ui.render()
    }
    if(id==='z-audit'&&validDay(value)&&value<=localDay()){
      this.auditDate=value;this.ui.render()
    }
    if(id==='z-mark'&&validDay(value)&&field.validity.valid)this.click('mark',field.form!.dataset.id!,value)
  }
  click(act:string,id='',date=''){
    const {state,change,modal,close,render,navigate,page,message}=this.ui
    const s=state(),today=localDay()
    if(this.lock.locked)return
    if(['pin','no-pin','mirror','encrypt'].includes(act))return this.openProtection(act)
    switch(act){
      case 'lock':this.secure();return
      case 'disconnect':this.mirror.stop();this.ui.settings();return
      case 'send':this.mirror.queue(s);void this.mirror.flush();return
      case 'dismiss':$('#reminder').hidden=true;return
      case 'notify':{
        const label=$('#z-permission')
        if(typeof Notification==='undefined'){label.textContent='Device notifications are unavailable here.';return}
        void Notification.requestPermission().then(v=>label.textContent='Device permission · '+v).catch(()=>label.textContent='Unable to request permission.')
        return
      }
      case 'visible':{
        const top=$('#sheet').scrollTop
        if(id==='home')return
        change(d=>{
          const hidden=d.plus.hidden
          if(hidden.includes(id as Page))d.plus.hidden=hidden.filter(k=>k!==id)
          else hidden.push(id as Page)
        })
        render();modal(appearance(state()));$('#sheet').scrollTop=top
        return
      }
      case 'calendar':this.ui.download(agendaFile(s,id||today),'Objself-'+(id||today)+'.ics','text/calendar');return
      case 'now':modal(nowForm(s,today,this.minutes,this.effort));return
      case 'plan':modal(planForm(s));return
      case 'log':modal(logForm(s,today,id));return
      case 'slot':modal(slotForm(s,id));return
      case 'back-today':this.planDate=today;break
      case 'recalc':{
        this.planDate=today
        const from=this.from?0:nowMinute()
        change(d=>{
          const order=d.plus.orders.find(o=>o.date===today)
          if(order)order.from=from
          else d.plus.orders.push({date:today,from,keys:[]})
        })
        break
      }
      case 'reset-order':change(d=>{const order=d.plus.orders.find(o=>o.date===this.planDate);if(order)order.keys=[]});break
      case 'up':case 'down':case 'first':{
        const keys=planDay(s,this.planDate,this.from).pending.map(r=>r.key)
        this.move(id,keys[act==='first'?0:keys.indexOf(id)+(act==='up'?-1:1)])
        return
      }
      case 'recovery':case 'load':
        if(id)this.max=Number(id)
        modal(recoveryForm(s,today,this.max));return
      case 'audit-prev':case 'audit-next':case 'audit-now':
        this.auditDate=act==='audit-now'?today:shift(this.auditDate,act==='audit-prev'?-7:7)
        if(this.auditDate>today)this.auditDate=today
        break
      case 'tab':this.tab=Number(id);if(page()!=='life'){navigate('life');return}break
      case 'year-back':this.year--;break
      case 'year-forward':this.year++;break
      case 'mode':this.mode=Number(id);break
      case 'compact':{
        const grid=$('.z-pixels')
        const compact=grid.classList.toggle('z-compact')
        $('[data-act=z-compact]').textContent=compact?'Month view':'Whole year'
        return
      }
      case 'pixel':modal(pixelDetail(s,id));return
      case 'unmark':
        change(d=>{const h=d.plus.habits.find(v=>v.id===id)!;h.marks=h.marks.filter(m=>m.date!==date)})
        close();break
      case 'claim':
        change(d=>{
          const v=d.plus.game.rewards.find(r=>r.id===id)!
          if(!v.claimed&&game(d,today).available>=v.xp)v.claimed=today
        })
        message('Reward claimed');break
      default:{
        const html=otherForm(s,today,act,id,date)
        if(html)modal(html)
        if(act==='find')$('#z-search').focus()
        return
      }
    }
    render()
  }
  async submit(f:HTMLFormElement){
    const act=f.dataset.tool!,id=f.dataset.id||'',data=new FormData(f)
    const {state,change,modal,close,render,message,download}=this.ui
    const today=localDay()
    const raw=(k:string)=>String(data.get(k)??'')
    const get=(k:string)=>raw(k).trim()
    const num=(k:string,min:number,max:number)=>{
      const v=Number(raw(k))
      if(!raw(k)||!Number.isInteger(v)||v<min||v>max)throw Error('Choose a number between '+min+' and '+max+'.')
      return v
    }
    const at=(k:string)=>raw(k)?minuteOfDay(raw(k)):-1
    const title=()=>{if(!get('title'))throw Error('Please enter a title.');return get('title')}
    const pass=()=>{if(raw('pass')!==raw('confirm'))throw Error('Passwords do not match.');return raw('pass')}
    if(act==='unlock'){
      await this.lock.check(raw('old'))
      this.lock.locked=false
      document.body.classList.remove('z-locked')
      const gate=$<HTMLDialogElement>('#gate')
      gate.close();gate.replaceChildren()
      return
    }
    if(this.lock.locked)return
    if(act==='pin'||act==='no-pin'){
      if(raw('pin')!==raw('confirm'))throw Error('PINs do not match.')
      await this.lock.set(raw('old'),raw('pin'))
      if(f.isConnected){close();render()}
      return
    }
    if(act==='encrypt'){
      const copy=await encryptCopy(state(),pass())
      await decryptCopy(copy,raw('pass'))
      if(f.isConnected){
        download(copy,'Objself-'+today+'.objself','application/octet-stream');this.stamp();close()
      }
      return
    }
    if(act==='decrypt'){
      const data=await decryptCopy(this.pendingFile,raw('pass'))
      this.pendingFile=''
      if(f.isConnected)this.ui.preview(data,'Verified encrypted backup')
      return
    }
    if(act==='mirror'){
      if(raw('token')===pass())throw Error('Use a backup password different from your WebDAV password.')
      this.mirror.connect(get('folder'),get('user'),raw('token'),pass())
      this.mirror.queue(state());void this.mirror.flush()
      this.openProtection('mirror');return
    }
    if(act==='export'){
      const data=tables(state(),today),key=get('sheet') as keyof typeof data
      const rows=data[key],name='Objself-'+today
      if(get('format')==='xlsx')download(workbook(data),name+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      else if(get('format')==='csv')download(csv(rows),name+'-'+key+'.csv','text/csv;charset=utf-8')
      else{
        const paper=$('#paper')
        paper.innerHTML=printTable(key,rows)
        close()
        window.print()
        return
      }
      close();return
    }
    if(act==='now'){
      this.minutes=num('minutes',1,1440);this.effort=num('energy',1,3)
      modal(nowForm(state(),today,this.minutes,this.effort));return
    }
    let status='Saved'
    change(s=>{
      const p=s.plus
      switch(act){
        case 'log':logTime(s,get('activity'),get('date'),today,num('minutes',1,1440));status='Time added';break
        case 'plan':
          if(at('start')>=at('end'))throw Error('End the planning window after it starts.')
          p.plan={start:at('start'),end:at('end'),minutes:num('minutes',1,720),gap:num('gap',0,60)}
          break
        case 'effort':
          p.priorities=p.priorities.filter(v=>v.key!==id)
          p.priorities.push({key:id,effort:num('effort',1,3)});break
        case 'recover':
          status=applyRecovery(s,today,data.getAll('proposal').map(String),this.max)+' sessions scheduled';break
        case 'domain':p.domains[Number(id)]={title:title(),minutes:num('minutes',1,10080),keys:data.getAll('keys').map(String)};break
        case 'sleep':p.sleep=get('activity');break
        case 'habit':
          if(id)p.habits.find(h=>h.id===id)!.title=title()
          else {
            if(!validDay(get('date'))||get('date')>today)throw Error('Choose a valid start date.')
            p.habits.push({id:uid(),title:title(),since:get('date'),marks:[]})
          }
          break
        case 'mark':{
          const h=p.habits.find(h=>h.id===id)!
          const date=get('date')
          if(!validDay(date)||date<h.since||date>today)throw Error('Choose a date in the tracking period.')
          h.marks=h.marks.filter(v=>v.date!==date)
          h.marks.push({date,reason:get('reason')});break
        }
        case 'game':p.game.enabled=data.has('enabled');p.game.goal=num('goal',1,500);break
        case 'reward':p.game.rewards.push({id:uid(),title:title(),xp:num('xp',1,10000000),claimed:''});break
        case 'alerts':
          p.alerts={enabled:data.has('enabled'),start:data.has('start'),quiet:at('quiet'),wake:at('wake'),
            unresolved:at('unresolved'),sleep:at('sleep'),review:at('review'),week:at('week')}
          this.lastReminder=''
          break
      }
    })
    close();render();message(status)
  }
}
