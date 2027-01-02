import { $, $$, icon, ib, brand, button, heading, escape as e, count } from './ui.ts'
import { shift, yearOf, localDay, suggest, validDay, formatDay, weekdays } from './dates.ts'
import { getItem, active, slots, uid, addItem, archive, copyPlan, schedule, toggle, skip, stopFrom,
  checked, reorder, parseBackup, backup, position, writeEntry, noteLimit, remove, recoverItem, blank,
  followsWeek,weekActions,setWeekDays,saveWeekBlock } from './model.ts'
import {Vault,template,portable,folderSupported,readCopy} from './vault.ts'
import {pages,pageIcons} from './extras.ts'
import {remember} from './plus.ts'
import {Hub} from './hub.ts'
import {Desk} from './desk.ts'
import {historyButtons} from './panels.ts'
import type {Page} from './extras.ts'
import {dashboard,focusPage,insights,reviewPage,ideasPage,allPages,bin,appearance,eveningForm,priorityForm,ideaForm,convertForm,metricForm} from './studio.ts'
import {focus,clockText,elapsed,convert,setMetric,monday,remaining,time} from './stats.ts'
import type { State, Item } from './model.ts'
import { Workspace, connect } from './storage.ts'
import { Cloud, SessionExpired } from './cloud.ts'
import { plan, chart, newPlanView, editorFor, guidedEditor, editor, planOptions, help, copyPreview, readTiming } from './plan.ts'
import type { PlanView, Editor } from './plan.ts'
import { todayPage, dayPanel, taskMenu, scheduleForm, readRule, updateSchedule } from './day.ts'
import type { ScheduleView } from './day.ts'
import { progress, trackerForm, trackerMenu, manageTrackers, updateTracker, trackers } from './progress.ts'
import { weekActPage, weekForm, updateWeekForm, dayBreakdown, blockTitle,weekSyncForm } from './weekact.ts'
import { journalPage, journalStatus, refreshJournal, journalList, entryAt, completedNotes, inMonth, stepMonth } from './journal.ts'
import type { JournalView } from './journal.ts'

let vault:Vault
let hub:Hub
let desk:Desk
const seed=$('#seed')
function portableShell(){
  if(!seed) return ''
  const source=document.documentElement.cloneNode(true) as HTMLElement
  $('#seed',source).textContent=''
  return '<!doctype html>\n'+source.outerHTML
}
const ownTemplate=portableShell()
let volatile=false
const app=$('#app')
const sheet=$<HTMLDialogElement>('#sheet')
const mobile=matchMedia('(max-width: 760px)')
let today=localDay(), day=today
let report=today,month=today.slice(0,7),chosen='',filter=''
const prefersDark=matchMedia('(prefers-color-scheme: dark)')
function applyTheme(s:State){
  const {mode,accent,motion}=s.extras,html=document.documentElement
  html.dataset.dark=String(mode==='dark'||(mode==='auto'&&prefersDark.matches))
  html.dataset.accent=accent
  html.dataset.motion=String(motion)
  html.dataset.glass=String(s.studio.dashboard.glass)
  for(const btn of $$('[data-act=theme]'))btn.setAttribute('aria-pressed',html.dataset.dark)
  $('meta[name=theme-color]')?.setAttribute('content',html.dataset.dark==='true'?'#111a17':'#F8F9F6')
}
prefersDark.addEventListener('change',()=>{if(store)applyTheme(state())})
let weekly=false
const journal:JournalView={date:today,list:false,query:''}
let fromChecklist=false
let store:Workspace, page:Page, pv:PlanView
let gv={year:yearOf(today),month:0,scroll:0,list:false}
let inspect:{date:string,id:string}|undefined
let task={date:'',id:''}
let edit:Editor|undefined
let editYear=0
let sv:ScheduleView
let trackerId='', trackerYear=0
let restore:State|undefined
let toastTimer=0
let returnFocus:HTMLElement|undefined
const remote=document.documentElement.dataset.cloud==='true'
let cloud:Cloud|undefined
let polling=false, syncIssue=''
let recoveryDrafts:ReturnType<Cloud['drafts']>=[]
const syncText=()=>store.pending?'Saving…':store.failure?'Changes pending':cloud?
  (cloud.sessionExpired?'Sign in again':cloud.stale?'Versions differ':cloud.queued?'Offline · edits queued':cloud.offline?'Offline':
    cloud.cacheIssue?'Check offline copy':syncIssue||'Synced to account'):volatile?'Temporary · export edits':seed?'Portable · saved locally':'Stored on this device'
const state=()=>store.value
const change=(fn:(s:State)=>void)=>store.change(d=>{fn(d);remember(d,today)})
function message(text:string) {
  const box=$('#status')
  clearTimeout(toastTimer)
  box.textContent=text
  toastTimer=window.setTimeout(()=>box.textContent='',2600)
}
function updateStatus() {
  if(store.failure) {
    if(store.retryValue && vault.folder) void vault.save(store.retryValue,false,'unsynced')
    resetPanels()
    pv=newPlanView(state(),pv.year)
    render()
    modal(heading('Couldn’t save changes').replace(ib('close','Close','close'),'')+
      `<p>The last saved version is shown. ${e(store.failure)}</p>
      <div class="stack">${button('draft-export','Download unsaved changes','download','','outline')}
      ${button('portable','Portable app with unsaved edits','device','','outline')}
      ${cloud?.sessionExpired?'<a class="btn primary" href="/login">Sign in again</a>':
        cloud?.stale?'':button('retry','Retry','loop','','primary')}
      ${button('reload',cloud?'Load latest version':'Reload workspace','','','outline')}
      ${button('discard','Discard unsaved changes','','','plain')}</div>`)
  }
  if(cloud && !store.pending && !store.failure) syncIssue=''
  for(const label of $$('.save-state')) label.textContent=store.pending?'Saving…':'Saved'
  for(const note of $$('.local-state')) note.textContent=syncText()
  if(page==='journal') $('.jr-status').textContent=journalStatus(state(),journal.date,store.pending)
}
function render() {
  const s=state()
  applyTheme(s)
  const visible=s.extras.order.filter(p=>!s.plus.hidden.includes(p))
  const nav=visible.map((p,i)=>`<button data-act="nav" data-page="${p}" class="${i>3?'st-secondary':''}" ${p===page?'aria-current="page"':''}>${icon(pageIcons[p],21)}${pages[p]}</button>`).join('')+
    `<button data-act="all-pages" class="st-more" ${visible.indexOf(page)>3?'aria-current="page"':''}>${icon('more',21)}More</button>`
  document.title=(page==='today' && weekly?'Week':pages[page])+' · Objself'
  const oldWidth=$<HTMLElement>('.bar i')?.style.width
  const railScroll=$('.rail nav')?.scrollTop||0
  const screen=page==='home'?dashboard(s,today):page==='focus'?focusPage(s,today,chosen):page==='review'?reviewPage(s,report,today):
    page==='explore'?desk.screen():page==='ideas'?ideasPage(s,filter):page==='insights'?insights(s,month,today):
    page==='plan'?plan(s,pv):page==='today'?todayPage(s,day,today,weekly):
    page==='weekact'?weekActPage(s,today):page==='journal'?journalPage(s,journal,today,store.pending):page==='progress'?progress(s,gv,today):hub.screen(page,today)
  const theme=`<button type="button" class="ib theme-switch" data-act="theme" title="Dark mode" aria-label="Dark mode" aria-pressed="${document.documentElement.dataset.dark}">${icon('moon')}${icon('sun')}</button>`
  const topTools=ib('z-find','Find anything · Ctrl K','search')+theme+(hub.lock.active?ib('z-lock','Lock now','device'):'')
  app.innerHTML=`<div class="rail">${brand}<div class="z-rail">${topTools}${ib('z-now','What now?','spark')}</div><nav aria-label="Main">${nav}</nav>
    <div class="rail-foot">${button('settings','Settings','gear','','plain')}
    <div>${icon(cloud?'check':'device',16)}<span class="local-state" role="status">${syncText()}</span></div></div></div>
    <div class="mobile top">${brand}${cloud?`<span class="local-state">${syncText()}</span>`:''}${topTools}${ib('settings','Settings','gear')}</div>
    <main class="${page==='today' && weekly?'weekly':page}">
    ${seed?`<div class="st-banner">${rowPortable()}</div>`:''}
    <button class="st-warning" data-act="settings" hidden></button>
    ${s.extras.timer&&page!=='focus'?button('nav',`<span data-phase></span> <span data-timer>${clockText(elapsed(s.extras.timer))}</span> ${e(s.extras.timer.title)}`,'clock','data-page="focus"','st-running'):''}
    ${screen}
    ${page==='home'&&!s.studio.dashboard.minimal?`<section class="st-backup"><div><strong>${vault.folder?'Backup folder · '+e(vault.folder.name):'Keep an independent copy'}</strong>
      <p class="st-backup-state">${vault.folder?e(folderText()):'Save your data and the app together, even if you change hosts.'}</p></div>
      <div class="st-actions">${button('portable','Save portable copy','download','','outline small')}${ib('settings','Backup settings','gear')}</div></section>`:''}</main>`
  tick()
  const rail=$('.rail nav')
  if(rail&&!mobile.matches){
    rail.scrollTop=railScroll
    const active=$('[aria-current]',rail)
    if(active){
      const bounds=rail.getBoundingClientRect(),at=active.getBoundingClientRect()
      if(at.top<bounds.top)rail.scrollTop-=bounds.top-at.top
      else if(at.bottom>bounds.bottom)rail.scrollTop+=at.bottom-bounds.bottom
    }
  }
  if(page==='progress') for(const sc of $$('.heat-scroll')) sc.scrollLeft=gv.scroll
  if(oldWidth && $('.bar i') && s.extras.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('.bar i').animate([{width:oldWidth},{width:$('.bar i').style.width}],{duration:280,easing:'ease-out'})
  hideTip()
}
function rowPortable(){
  return `<strong>${volatile?'Temporary workspace · export before closing':'Portable workspace · local only'}</strong>
    <p>Edits do not change this HTML file. Save a JSON copy for your next move.</p>${button('export','Save JSON','download','','outline small')}`
}
function tick(){
  hub.tick(today)
  desk.tick(hub.lock.locked)
  const folder=$('#folder-status')
  if(folder) folder.textContent=folderText()
  if(vault.folder && $('.st-backup-state')) $('.st-backup-state').textContent=folderText()
  const alert=$('.st-warning')
  if(alert) {
    const warning=cloud?.stale?'Versions differ. Open Settings to choose a copy.':cloud?.cacheIssue?'Offline copy needs attention.':
      vault.warning||(vault.status==='Writing backup…'?'':vault.status)||hub.warning()||(cloud?.queued?'Offline changes are saved on this device.':'')
    alert.hidden=!warning
    alert.textContent=warning
  }
}
function modal(markup:string,side=false) {
  if(!sheet.open) returnFocus=document.activeElement as HTMLElement
  sheet.className=side?'side':''
  sheet.setAttribute('aria-labelledby',markup.includes('id="editorTitle"')?'editorTitle':'sheetTitle')
  sheet.innerHTML=markup
  if(!sheet.open) sheet.showModal()
  sheet.scrollTop=0
  $('input:not([type=hidden]):not(:disabled),button:not(:disabled)',sheet)?.focus({preventScroll:true})
  hideTip()
}
function resetPanels() {
  if(sheet.open) sheet.close()
  sheet.replaceChildren()
  inspect=undefined
  edit=undefined
  pv.editor=undefined
  restore=undefined
}
function showDay() {
  if(inspect) modal(dayPanel(state(),inspect.date,today,inspect.id),true)
}
function close() {
  if(store.failure) return
  if(edit) render()
  const back=inspect && !$('.tasks',sheet)
  if(back) { edit=undefined; showDay(); return }
  if(!sheet.open && pv.editor) {
    pv.editor=undefined
    render()
    return
  }
  sheet.close()
  sheet.replaceChildren()
  edit=undefined
  inspect=undefined
  restore=undefined
  if(returnFocus?.isConnected) returnFocus.focus({preventScroll:true})
}
function navigate(p:Page) {
  if(p!=='focus') leaveFullscreen()
  if(page==='journal') store.saveNow()
  resetPanels()
  page=p
  render()
  window.scrollTo(0,0)
}
function leaveFullscreen(){
  if(document.body.classList.contains('st-full') && document.fullscreenElement) void document.exitFullscreen().catch(()=>{})
  document.body.classList.remove('st-full')
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('st-full')})
function errorText(error:unknown){
  const text=(error as Error).message
  const box=$('.form-error')
  if(box) box.textContent=text
  else message(text)
}
function journalDay(date:string,focus:string,showEntry=false) {
  if(!validDay(date)||date>today) return
  store.saveNow()
  const listTop=$('#journal-list')?.scrollTop||0
  journal.date=date
  render()
  if(journal.list) $('#journal-list').scrollTop=listTop
  const target=$(focus)||$('.jr-day[aria-pressed=true]')
  target?.focus({preventScroll:true})
  if(showEntry && matchMedia('(max-width: 930px)').matches) $('.jr-page').scrollIntoView({block:'start'})
}
function saveJournal(score:number|null,typing=false) {
  const note=$<HTMLTextAreaElement>('#journal-note').value
  const date=journal.date
  const old=entryAt(state(),date)
  store.change(s=>writeEntry(s,{date,score,note},today),typing?500:0)
  const refreshCalendar=(old?.score??null)!==score || !!old?.note.trim()!==!!note.trim()
  refreshJournal(state(),journal,today,store.pending,refreshCalendar)
}
function openPlan(y:number) {
  pv=newPlanView(state(),y)
  change(s=>s.preferences.lastYear=y)
  navigate('plan')
}
function goDate(d:string,showWeek=false) {
  if(!validDay(d)) return
  day=d
  weekly=showWeek
  navigate('today')
}
function openEdit(ed:Editor,year=pv.year) {
  if(page==='plan') {
    resetPanels()
    pv.step=0
    pv.block=ed.kind==='goal'?ed.slot:ed.kind==='action'?getItem(state(),ed.parent).slot:4
    pv.editor=mobile.matches?undefined:ed
    render()
  }
  if(page!=='plan'|| mobile.matches) {
    edit=ed
    editYear=year
    modal(editor(state(),ed,year),true)
  }
  if(!ed.id && !mobile.matches) $('#editTitle')?.focus({preventScroll:true})
}
function openItem(i:Item) {
  openEdit(editorFor(i),i.year)
}
function openCell(b:number,p:number) {
  const s=state()
  const y=pv.year
  if(b===4 && p===4) return openEdit({kind:'ambition',slot:4,parent:'',id:position(s,y,'ambition',4)?.id})
  const slot=b===4?p:b
  const goal=position(s,y,'goal',slot)
  if(b===4||p===4||!goal) {
    openEdit({kind:'goal',slot,parent:'',id:goal?.id,thenSlot:b!==4&&p!==4?p:undefined})
  } else openEdit({kind:'action',slot:p,parent:goal.id,id:position(s,y,'action',p,goal.id)?.id})
}
function saveEditor(form:HTMLFormElement) {
  const guided=form.id==='guide'
  const ed=guided?guidedEditor(pv,state()):edit||pv.editor
  if(!ed) return
  const timing=readTiming(form)
  const input=$<HTMLInputElement>(guided?'#quick':'#editTitle',form)
  const title=input.value.trim()
  input.setCustomValidity(title?'':'Enter a title.')
  if(!title) return
  const data=new FormData(form)
  const year=edit&&!guided?editYear:pv.year
  const fresh=!ed.id
  change(s=>{
    const i=ed.id?getItem(s,ed.id):addItem(s,year,ed.kind,ed.slot,title,ed.parent)
    ed.id=i.id
    i.title=title
    if(!guided) {
      if(i.kind!=='ambition') {
        if(data.has('favorite')) i.favorite=true
        else delete i.favorite
        if(timing) i.timing=timing
        else if(timing===undefined) delete i.timing
      }
      i.notes=String(data.get('notes'))
      i.success=String(data.get('success'))
      const date=String(data.get('target'))
      if (!date || (validDay(date) && yearOf(date)===year)) i.target=date
    }
  })
  if(guided) {
    if(ed.kind==='goal') pv.goal=ed.id!
    if(ed.kind==='action') pv.action=ed.id!
  } else if(fresh) {
    const extras=$('.edit-extras')
    extras.hidden=false
    for(const btn of $$('[data-id]',extras)) btn.dataset.id=ed.id
    $('.editor #editorTitle').textContent=ed.kind==='goal'?'Supporting goal':ed.kind==='action'?'Action':'Main ambition'
  }
  if(page==='plan') $('#chart').innerHTML=chart(state(),pv)
}
function advance(skipped=false) {
  if(pv.step===1) pv.step=2
  else if(pv.step===2 && pv.goal) {pv.step=3;pv.block=0}
  else if(pv.step===3 && pv.action && !skipped) pv.step=4
  else {pv.step=0;pv.block=4}
  render()
  if(!mobile.matches) $('#quick')?.focus({preventScroll:true})
}
function startSchedule(v:ScheduleView) {
  if(v.item&&followsWeek(state(),v.item)){
    const blocks=state().weekAct.filter(b=>b.item===v.item)
    modal(heading('Week-act routine')+`<div class="stack"><p>Edit these blocks to change the days in Today. Turn off Repeat in Today to return to manual scheduling.</p>
      ${blocks.map(b=>button('wa-edit',e(blockTitle(state(),b))+' · '+b.days.map(n=>weekdays[n]).join(', '),'pen',`data-id="${b.id}"`,'outline')).join('')}</div>`)
    return
  }
  sv=v
  modal(scheduleForm(state(),v))
  updateSchedule(state(),v)
}
function saveSchedule() {
  const rule=readRule(sv)
  const inputs=$$<HTMLInputElement>('input[name=items]:not(:disabled)')
  const one=$<HTMLInputElement>('input[name=mode]:checked').value==='once'
  if(one && inputs.some(i=>i.defaultChecked&&!i.checked && checked(state(),i.value,rule.start))) {
    message('Uncheck completed items in the checklist first.')
    return
  }
  change(s=>{
    if(sv.item) schedule(s,rule,sv.change?sv.date:undefined)
    for(const input of inputs) {
      if(input.checked) schedule(s,{...rule,item:input.value})
      else if(one&&input.defaultChecked) skip(s,input.value,rule.start)
    }
  })
  if(page==='today' && !sv.item) day=rule.start
  render()
  close()
  message('Schedule saved · '+formatDay(rule.start,'short'))
}
function newTracker(y:number,item='',id='') {
  trackerYear=y
  trackerId=id
  modal(trackerForm(state(),y,item,state().trackers.find(t=>t.id===id)))
  if($('#tracker')) updateTracker(state())
}
function saveTracker(form:HTMLFormElement) {
  const data=new FormData(form)
  const title=String(data.get('title')).trim()
  const color=String(data.get('color'))
  if(!title) return
  change(s=>{
    const t=s.trackers.find(t=>t.id===trackerId)
    if(t) Object.assign(t,{title,color})
    else s.trackers.push({title,color,item:String(data.get('item')),hidden:false,id:uid()})
  })
  gv.year=trackerYear
  close()
  render()
  message('Tracker saved')
}
function saveFile(raw:string|Uint8Array,name:string,type:string) {
  const url=URL.createObjectURL(new Blob([raw],{type}))
  const anchor=document.createElement('a')
  anchor.href=url;anchor.download=name;anchor.click()
  if(name.endsWith('.html')||name.endsWith('.json'))hub.stamp()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function download(value:State, prefix='Objself') {
  saveFile(backup(value),prefix+'-'+today+'.json','application/json')
}
async function savePortable(){
  const value=store.retryValue||state()
  try{
    const raw=ownTemplate||await template()
    saveFile(portable(raw,value),'Objself-portable-'+today+'.html','text/html')
  }catch{download(value);message('Portable app unavailable. Saving JSON instead.')}
}
function folderText(){
  return vault.status || (vault.last?'Last verified file · '+new Date(vault.last).toLocaleString():'No verified file yet')
}
async function deviceAction(act:string){
  try{
    if(store.pending) throw Error('Wait for the current save to finish.')
    if(act==='trust') await cloud!.trust(state())
    if(act==='folder') await vault.choose(state())
    if(act==='allow-folder') await vault.allow(state())
    if(act==='forget-folder') await vault.disconnect()
    if(act==='keep-cloud'){
      const current=await cloud!.useAccount()
      store.clearHistory()
      store.committed=store.value=current
      vault.record(current,'Account')
      pv=newPlanView(current,current.preferences.lastYear)
      resetPanels()
    }
    render()
    if(sheet.open) settings()
  }catch(error){
    if((error as Error).name!=='AbortError'){
      const note=$('#file-error')
      if(note) note.textContent=(error as Error).message
      else message((error as Error).message)
    }
  }
}
function settings() {
  const saved=cloud?.lastSaved?new Date(cloud.lastSaved).toLocaleString():'No cloud saves yet'
  modal(heading('Settings')+`<div class="stack"><div class="hint">${icon('device')}<strong class="local-state">${syncText()}</strong>
    ${cloud?`<p>Open this address with the same account on your phone and computer. Last cloud save · ${e(saved)}</p>
      <p>To move an existing plan here, download its JSON backup on the original device and restore it below.</p>`:
      '<p>Objself saves your data in this browser. Download a backup before clearing site data or moving to a new device.</p>'}</div>
    ${historyButtons()}
    ${button('appearance','Appearance & navigation','gear','','outline')}
    ${hub.tools()}
    ${cloud?`${cloud.sessionExpired?'<a class="btn primary" href="/login">Sign in again</a>':button('sync','Sync now','loop','','outline')}
      ${cloud.stale?`<p role="alert">Your device and account differ. Download your edits first.</p>${button('resolve','Compare recovery options','copy','','outline')}`:''}
      ${button('trust',cloud.trusted?'Disable offline access':'Enable offline access','device','','outline')}
      <p>Use offline access on a private device only. Anyone using this browser profile can open the saved copy offline. Device history stays here until you clear it.</p>`:''}
    ${button('history','Recovery copies','clock','','outline')}
    ${button('bin','Trash & archives','trash','','outline')}
    <h3>Independent backups</h3>
    <p>Keep a copy outside your hosting account. The JSON, folder and portable files below contain your journal in plain text. Store them privately.</p>
    ${seed?'<p>Local edits stay in this browser. Download a fresh copy before moving to another device.</p>':''}
    ${button('portable','Download portable app with data','device','','primary')}
    ${button('export','Download JSON backup','download','','outline')}
    ${folderSupported()?vault.folder?`<div class="hint"><strong>${e(vault.folder.name)}</strong><p id="folder-status">${e(folderText())}</p></div>
      ${button('allow-folder','Allow & back up now','download','','outline')}
      ${button('forget-folder','Disconnect folder','close','','plain')}`:`${button('folder','Choose automatic backup folder','archive','','outline')}
      <p>Creates a private subfolder with one JSON per day, updated after changes while this app is open and permission is active. Choose a folder you also back up elsewhere.</p>`:
      '<p>Automatic folder backups need a supported desktop browser. On this device download copies manually.</p>'}
    <label class="btn outline file">${icon('upload',18)}Restore from backup<input type="file" id="import" accept=".json,.html,.objself,application/json,text/html"></label>
    <p>Choose an encrypted .objself file, JSON or portable HTML. Only the data saved at export will be restored.</p>
    ${seed?'':'<p>Install via your browser menu. On iPhone, use Share → Add to Home Screen.</p>'}
    <p id="file-error" role="alert"></p></div>`)
}
async function history() {
  recoveryDrafts=cloud?.drafts()||[]
  modal(heading('Recovery copies')+`<div class="stack">
    <h3>Device history</h3><div class="stack" id="versions">Loading…</div>
    ${button('clear-history','Clear device history','trash','','plain')}
    ${recoveryDrafts.length?'<h3>Unfinished saves on this device</h3><p>Download a copy to keep it. Use Restore from backup to apply it.</p>':''}
    ${recoveryDrafts.map((d,i)=>button('local-copy',e(new Date(d.stamp).toLocaleString()),'download',`data-id="${i}"`,'outline')).join('')}
    ${cloud?'<h3>Account backups</h3><p>Up to seven daily copies, plus a copy before the last restore.</p>':''}
    <div class="stack" id="history">Loading…</div></div>`)
  const container=$('#history')
  const versions=$('#versions')
  void vault.list().then(rows=>{
    versions.innerHTML=rows.map((v,i)=>button('version',e(v.label+' · '+new Date(v.stamp).toLocaleString()),'clock',`data-id="${i}"`,'outline')).join('') || '<p>No copies on this device.</p>'
    versions.onclick=ev=>{
      const row=(ev.target as HTMLElement).closest<HTMLElement>('[data-act=version]')
      if(row) previewRestore(parseBackup(rows[Number(row.dataset.id)].raw),'Device history')
    }
  }).catch(()=>versions.textContent='Device history unavailable.')
  if(!cloud){container.textContent='';return}
  try {
    const records=await cloud.history()
    container.innerHTML=records.map(record=>button('snapshot',(record.name==='before-restore'?'Before restore · ':'')+
      e(new Date(record.saved).toLocaleString()),'clock',`data-id="${e(record.name)}"`,'outline')).join('') || '<p>No earlier versions available.</p>'
  } catch {container.textContent='Cannot load account backups. Check your connection and sign-in.'}
}
async function openSnapshot(name:string) {
  const container=$('#history')
  try {
    const data=await cloud!.snapshot(name)
    if(container.isConnected) previewRestore(data,'Account backup')
  } catch {container.textContent='Unable to open this backup. No changes were made.'}
}
async function loadFile(input:HTMLInputElement) {
  const file=input.files?.[0]
  if(!file) return
  try {
    const raw=await file.text()
    if(!input.isConnected)return
    if(file.name.toLowerCase().endsWith('.objself')||raw.startsWith('{"format":"Objself protected"')){hub.protectedFile(raw);return}
    const data=readCopy(raw)
    if(!input.isConnected) return
    previewRestore(data,file.name)
  } catch {
    if(input.isConnected) {
      $('#file-error').textContent='Invalid Objself backup. No changes were made.'
      input.value=''
    }
  }
}
function previewRestore(data:State,description:string) {
  restore=data
  modal(heading('Restore backup?')+`<div class="stack"><p>${e(description)}</p><div class="hint">
    <strong>${data.plans.map(p=>p.year).sort().join(', ') || 'No year plans'}</strong>
    ${count(data.items.length,'item')} · ${count(data.trackers.length,'tracker')} · ${count(data.completions.length,'completion')} · ${count(data.weekAct.length,'Week-act block')} · ${count(data.journal.length,'journal day')}</div>
    <p>${count(data.extras.ideas.length,'idea')} · ${count(data.extras.sessions.length,'focus session')} · ${count(data.extras.evenings.length,'evening review')}</p>
    <p>This will replace all your data ${cloud?'on every device using this account':'in this browser'}. Download your current copy first.</p>
    ${button('export','Download current data','download','','outline')}
    ${button('restore','Replace all data','','','primary destructive')}${button('close','Cancel','','','outline')}</div>`)
}
function confirmAction(title:string,details:string,act:string,label:string) {
  modal(heading(title)+`<div class="stack"><p>${details}</p>${button(act,label,'','','primary destructive')}${button('close','Cancel','','','outline')}</div>`)
}
function action(btn:HTMLElement) {
  const {act,id='',date='',block,pos}=btn.dataset
  if(hub?.lock.locked)return
  if(act==='reload') {location.reload();return}
  const s=state(), ed=edit||pv.editor
  if(store.failure && !['retry','discard','draft-export','portable'].includes(act!)) return
  if(act?.startsWith('x-')){desk.click(act.slice(2),id);return}
  if(act?.startsWith('z-')){hub.click(act.slice(2),id,date);return}
  switch(act) {
    case 'all-pages':modal(allPages(s));break
    case 'year-now':openPlan(yearOf(today));break
    case 'bin':modal(bin(s));break
    case 'recover':
        change(d=>recoverItem(d,id,today));render();modal(bin(state()));break
    case 'appearance':modal(appearance(s));break
    case 'theme':
      change(d=>d.extras.mode=document.documentElement.dataset.dark==='true'?'light':'dark')
      applyTheme(state());break
    case 'accent':case 'nav-up':case 'nav-down':{
      const top=sheet.scrollTop
      change(d=>{
        if(act==='accent'){
          d.extras.accent=id
          if(id==='midnight'||id==='amoled')d.extras.mode='dark'
        }
        else {
          const order=d.extras.order,i=order.indexOf(id as Page),j=i+(act==='nav-up'?-1:1)
          if(order[j]) [order[i],order[j]]=[order[j],order[i]]
        }
      })
      render();modal(appearance(state()));sheet.scrollTop=top;break
    }
    case 'evening':modal(eveningForm(s,date),true);break
    case 'priorities':modal(priorityForm(s,date));break
    case 'idea':modal(ideaForm(s,id));$('textarea',sheet).focus();break
    case 'filter-ideas':filter=id;render();break
    case 'convert':modal(convertForm(s,id));break
    case 'metric':modal(metricForm(s,id));break
    case 'no-metric':
      change(d=>d.extras.metrics=d.extras.metrics.filter(m=>m.item!==id))
      close();render();break
    case 'delete-idea':case 'delete-evening':case 'delete-session':
      change(d=>remove(d,act==='delete-idea'?'ideas':act==='delete-session'?'sessions':'evenings',id,today))
      close();render();message('Moved to trash');break
    case 'report-prev':case 'report-next':case 'report-now':
      report=act==='report-now'?today:shift(monday(report),act==='report-next'?7:-7);render();break
    case 'focus-pick':chosen=id;navigate('focus');break
    case 'cancel-focus':confirmAction('Discard timer?','This session will not be logged.','discard-focus','Discard timer');break
    case 'pause':case 'resume':case 'finish-focus':case 'discard-focus':
      change(d=>focus(d,act.split('-')[0]))
      if(act==='finish-focus'||act==='discard-focus') leaveFullscreen()
      close();render();break
    case 'fullscreen':
      if(document.body.classList.contains('st-full')) leaveFullscreen()
      else {
        document.body.classList.add('st-full')
        void document.documentElement.requestFullscreen?.().catch(()=>{})
      }
      break
    case 'nav':
      if(btn.dataset.page==='review') report=today
      if(btn.dataset.page==='insights') month=today.slice(0,7)
      if(btn.dataset.page==='today') {day=today;weekly=false}
      if(btn.dataset.page==='journal') {journal.date=today;journal.list=false;journal.query='';fromChecklist=false}
      navigate(btn.dataset.page as Page); break
    case 'jr-open':
      journal.date=date;journal.list=false;journal.query='';fromChecklist=true
      navigate('journal')
      if(matchMedia('(max-width: 930px)').matches) $('.jr-page').scrollIntoView({block:'start'})
      break
    case 'jr-calendar':case 'jr-list':
      journal.list=act==='jr-list'
      journalDay(journal.date,`[data-act="${act}"]`);break
    case 'jr-prev':case 'jr-next':
      journalDay(stepMonth(journal.date,act==='jr-prev'?-1:1,today),`[data-act="${act}"]:not(:disabled)`);break
    case 'jr-today':
      journal.list=false;journal.query=''
      journalDay(today,'.jr-day[aria-pressed=true]',true);break
    case 'jr-day':
      journalDay(date,'#jr-overview [aria-pressed=true]',true);break
    case 'jr-rate':case 'jr-clear':
      saveJournal(act==='jr-rate'?Number(btn.dataset.score):null)
      if(act==='jr-clear') $('.jr-ratings button').focus({preventScroll:true})
      break
    case 'jr-add-tasks':{
      const box=$<HTMLTextAreaElement>('#journal-note')
      const lines=completedNotes(s,journal.date,box.value)
      const note=[box.value.trimEnd(),lines].filter(Boolean).join('\n')
      if(note.length>noteLimit) {message('Make more space in your note first.');break}
      box.value=note
      saveJournal(entryAt(s,journal.date)?.score??null)
      box.focus();box.setSelectionRange(note.length,note.length)
      break
    }
    case 'jr-done':{
      store.saveNow()
      if(fromChecklist) {goDate(day);break}
      const target=$('#jr-overview [aria-pressed=true]')||$('#journal-search')
      target?.focus({preventScroll:true})
      if(matchMedia('(max-width: 930px)').matches) window.scrollTo(0,0)
      if(entryAt(s,journal.date) && !store.pending) message('Entry saved')
      break
    }
    case 'jr-delete':
      confirmAction('Delete entry?',`Remove the rating and note for ${formatDay(journal.date)}? Your completed tasks will stay in place.`,'jr-confirm-delete','Delete entry')
      break
    case 'jr-confirm-delete':
      change(d=>remove(d,'journal',journal.date,today))
      close();render();message('Entry deleted');break
    case 'wa-sync':modal(weekSyncForm(s,today));break
    case 'wa-details':modal(dayBreakdown(s,Number(btn.dataset.day)));break
    case 'wa-plan':case 'wa-add':case 'wa-edit':{
      const current=s.weekAct.find(b=>b.id===id)
      modal(weekForm(s,Number(btn.dataset.day||0),current,act==='wa-plan'),true)
      updateWeekForm(s,$<HTMLFormElement>('#week-form'))
      break
    }
    case 'wa-every':case 'wa-work':case 'wa-color':{
      const form=$<HTMLFormElement>('#week-form')
      if(act==='wa-color') $<HTMLInputElement>('[name=color]',form).value=btn.dataset.color!
      else for(const day of $$<HTMLInputElement>('[name=days]',form))
        day.checked=act==='wa-every'||Number(day.value)<5
      updateWeekForm(s,form)
      break
    }
    case 'wa-remove':{
      const current=s.weekAct.find(b=>b.id===id)!
      const question=`Remove “${blockTitle(s,current)}” from all its selected days? ${current.repeat?'Today will follow the remaining blocks. Completed days are kept.':'Your year plan and checklist will stay the same.'}`
      modal(heading('Remove from Week-act?')+`<div class="stack"><p>${e(question)}</p>
        ${button('wa-confirm','Remove','','data-id="'+id+'"','primary destructive')}
        ${button('wa-edit','Cancel','','data-id="'+id+'"','outline')}</div>`)
      break
    }
    case 'wa-confirm':
      change(d=>remove(d,'weekAct',id,today))
      close();render();message('Removed from Week-act');break
    case 'day-view':case 'week-view':
      goDate(day,act==='week-view')
      $(`[data-act="${act}"]`)?.focus({preventScroll:true})
      break
    case 'today': goDate(today,weekly); break
    case 'date': goDate(date); break
    case 'next': case 'prev': goDate(shift(day,(act==='next'?1:-1)*(weekly?7:1)),weekly); break
    case 'week-add':
      if(active(s,yearOf(date)).some(i=>i.kind!=='ambition')) startSchedule({item:'',date,mode:'once'})
      else openPlan(yearOf(date))
      break
    case 'create-plan': openPlan(page==='progress'?gv.year:yearOf(day));break
    case 'to-plan': openPlan(s.preferences.lastYear);break
    case 'options': modal(planOptions(s,pv));break
    case 'help': modal(help());break
    case 'copy': modal(copyPreview(s,pv.year));break
    case 'confirm-copy': change(d=>copyPlan(d,pv.year)); openPlan(pv.year+1); message('Plan copied');break
    case 'close': close(); break
    case 'cell': openCell(Number(block),Number(pos));break
    case 'ambition': openCell(4,4);break
    case 'item': openItem(getItem(s,id));break
    case 'add-goal': openCell(4,slots.find(p=>!position(s,pv.year,'goal',p))!);break
    case 'add-action': {
      const parent=ed!.id!, y=getItem(s,parent).year
      const slot=slots.find(p=>!position(s,y,'action',p,parent))!
      openEdit({kind:'action',parent,slot},y);break
    }
    case 'skip-guide': advance(true);break
    case 'finish':pv.step=0;pv.block=4;render();break
    case 'open-block':
      if(page!=='plan') openPlan(getItem(s,ed!.id!).year)
      pv.block=ed!.slot;close();render();break
    case 'back-chart':case 'overview':pv.block=act==='overview'?-1:4;render();break
    case 'archive':confirmAction('Archive '+ed!.kind+'?', 'This removes the item '+(ed!.kind==='goal'?'and its actions ':'')+'from the plan and stops future scheduling. Past records and completed days are kept.','confirm-archive','Archive');break
    case 'confirm-archive':
      change(d=>archive(d,ed!.id!,today))
      pv=newPlanView(state(),pv.year);edit=undefined;close();render();message('Archived');break
    case 'add-date':case 'routine':
      startSchedule({item:id,date:suggest(getItem(s,id).year,today),mode:act==='routine'?'daily':'once'});break
    case 'choose':startSchedule({item:'',date:day,mode:'once'});break
    case 'favorite':case 'toggle':{
      const scroll=sheet.scrollTop
      change(d=>{
        if(act==='toggle') toggle(d,id,date,today)
        else {
          const item=getItem(d,id)
          if(item.favorite) delete item.favorite
          else item.favorite=true
        }
      })
      render(); showDay();sheet.scrollTop=scroll
      const target=$(`[data-act="${act}"][data-id="${id}"][data-date="${date}"]`,inspect?sheet:app)
      if(target) target.focus({preventScroll:true})
      else if(weekly && page==='today') {
        $(`.week-date[data-date="${date}"]`)?.focus({preventScroll:true})
        message('Completed · Open the day to undo')
      }
      break
    }
    case 'task-menu':task={date,id};modal(taskMenu(s,getItem(s,id),date));break
    case 'move-up':case 'move-down':
      change(d=>reorder(d,task.date,task.id,act==='move-up'?-1:1));close();render();break
    case 'skip':
      change(d=>skip(d,task.id,task.date));close();render();message('Occurrence skipped');break
    case 'change':startSchedule({item:task.id,date:task.date,mode:'daily',change:true});break
    case 'stop':confirmAction('Stop scheduling?', 'Remove this item from '+formatDay(task.date,'short')+' onward. Completed days are kept.','confirm-stop','Stop scheduling');break
    case 'confirm-stop':
      change(d=>stopFrom(d,task.id,task.date));close();render();break
    case 'inspect':inspect={date,id};showDay();break
    case 'month-jump':{
      const jump=$<HTMLSelectElement>('#jump')
      jump.value=pos!
      jump.dispatchEvent(new Event('change',{bubbles:true}))
      break
    }
    case 'list':gv.list=!gv.list;render();break
    case 'track':newTracker(id?getItem(s,id).year:gv.year,id);break
    case 'color':$<HTMLInputElement>('[name=color]').value=btn.dataset.color!;updateTracker(s);break
    case 'manage':modal(manageTrackers(s,gv.year));break
    case 'tracker-menu':trackerId=id;modal(trackerMenu(s,s.trackers.find(t=>t.id===id)!));break
    case 'edit-tracker':newTracker(gv.year,'',trackerId);break
    case 'tracker-up':case 'tracker-down':case 'hide':
      change(d=>{
        const list=trackers(d,gv.year)
        const i=list.findIndex(t=>t.id===trackerId)
        if(act==='hide') list[i].hidden=!list[i].hidden
        else {
          const index=d.trackers.indexOf(list[i])
          const next=d.trackers.indexOf(list[i+(act==='tracker-up'?-1:1)])
          if(next>=0) [d.trackers[index],d.trackers[next]]=[d.trackers[next],d.trackers[index]]
        }
      });close();render();break
    case 'remove':confirmAction('Remove tracker?','This removes only the calendar. The linked item, schedule and completions stay in your workspace.','confirm-remove','Remove tracker');break
    case 'confirm-remove':change(d=>remove(d,'trackers',trackerId,today));close();render();break
    case 'settings':settings();break
    case 'portable':void savePortable();break
    case 'resolve':
      download(state(),'Objself-local')
      modal(heading('Keep the account version?')+`<div class="stack"><p>Check that your local JSON download succeeded. Keeping the account version removes the offline queue on this device. You can import the downloaded file later.</p>
        ${button('keep-cloud','Keep account version','','','primary')}
        ${button('close','Keep local edits for now','','','outline')}<p role="alert" id="file-error"></p></div>`);break
    case 'keep-cloud':case 'folder':case 'allow-folder':case 'forget-folder':case 'trust':void deviceAction(act);break
    case 'clear-history':confirmAction('Clear device history?','Only earlier versions in this browser will be deleted.','wipe-history','Clear history');break
    case 'wipe-history':void vault.clear().then(()=>history()).catch(()=>message('Cannot clear device history'));break
    case 'export':download(s);break
    case 'draft-export':if(store.retryValue) download(store.retryValue,'Objself-unsaved');break
    case 'sync':close();void sync(true);break
    case 'history':void history();break
    case 'local-copy':download(recoveryDrafts[Number(id)].value,'Objself-unsaved');break
    case 'snapshot':void openSnapshot(id);break
    case 'restore':
      if(restore) {
        restore.preferences.visited=true
        remember(restore,today)
        vault.record(state(),'Before restore')
        store.replace(restore,true)
        pv=newPlanView(restore,restore.preferences.lastYear)
        gv.year=yearOf(today)
        goDate(today);message(cloud?'Restoring backup…':'Backup restored')
      }
      break
    case 'retry':case 'discard':
      store.recover(act==='retry');resetPanels()
      pv=newPlanView(state(),state().preferences.lastYear);render();break
  }
}
document.addEventListener('click',ev=>{
  const btn=(ev.target as HTMLElement).closest<HTMLElement>('[data-act]')
  if(btn) try {action(btn)} catch(error){errorText(error)}
})
function studioSubmit(form:HTMLFormElement){
  const data=new FormData(form),id=form.dataset.id||''
  const get=(k:string)=>String(data.get(k)||'').trim()
  const amount=(k:string)=>/^\d+(?:[.,]\d+)?$/.test(get(k))?Number(get(k).replace(',','.')):NaN
  let created:Item|undefined
  change(s=>{
    const x=s.extras
    switch(form.id){
      case 'evening':{
        const answers=data.getAll('answer').map(v=>String(v).trim()),scores=data.getAll('score').map(Number)
        if(!answers.some(Boolean)&&!scores.some(Boolean)) throw Error('Add a rating or write a thought.')
        x.evenings=x.evenings.filter(v=>v.date!==id)
        x.evenings.push({date:id,answers,scores})
        break
      }
      case 'priorities':
        x.priorities=x.priorities.filter(v=>v.date!==id)
        if(get('priorities')) x.priorities.push({date:id,text:get('priorities')})
        break
      case 'start-focus':chosen=get('activity');focus(s,'start',chosen);break
      case 'metric':setMetric(s,{item:id,current:amount('current'),target:amount('target'),unit:get('unit')});break
      case 'idea':{
        const text=get('text'),category=get('category')
        if(!text) throw Error('Write a thought first.')
        const old=x.ideas.find(v=>v.id===id)
        if(old) Object.assign(old,{text,category})
        else x.ideas.unshift({id:uid(),text,category,date:today})
        filter=''
        break
      }
      case 'convert':created=convert(s,id,get('parent'));break
    }
  })
  resetPanels()
  if(created){
    pv=newPlanView(state(),created.year)
    page='plan';render();openItem(created)
  }else render()
}
document.addEventListener('submit',ev=>{
  ev.preventDefault()
  const form=ev.target as HTMLFormElement
  if(hub?.lock.locked&&form.dataset.tool!=='unlock')return
  if(form.dataset.desk){
    const submitter=$<HTMLButtonElement>('[type=submit]',form)
    if(submitter.disabled||store.failure)return
    submitter.disabled=true
    void desk.submit(form).catch(error=>$('.form-error',form).textContent=error instanceof Error?error.message:'Unable to save.')
      .finally(()=>submitter.disabled=false)
    return
  }
  if(form.dataset.tool){
    const submitter=form.querySelector<HTMLButtonElement>('[type=submit],button:not([type])')
    if(submitter?.disabled)return
    if(submitter)submitter.disabled=true
    void hub.submit(form).catch(error=>{
      const box=$('.form-error',form)
      if(box)box.textContent=error instanceof Error?error.message:'Unable to complete this operation.'
    }).finally(()=>{if(submitter)submitter.disabled=false})
    return
  }
  if(form.matches('.st-form, #start-focus')){
    try {studioSubmit(form)} catch(error){errorText(error)}
    return
  }
  if(form.id==='guide') {saveEditor(form);advance()}
  if(form.id==='edit') {
    saveEditor(form)
    const ed=edit || pv.editor!
    if(ed.thenSlot!==undefined) openCell(ed.slot,ed.thenSlot)
    else { close();render() }
  }
  if(form.id==='schedule') saveSchedule()
  if(form.id==='wa-sync'){
    const selected=new Set(new FormData(form).getAll('sync'))
    vault.record(state(),'Before Week-act sync')
    change(s=>{
      for(const i of weekActions(s,today))if(selected.has(i.id)!==followsWeek(s,i.id))
        setWeekDays(s,i.id,selected.has(i.id),today)
    })
    close();render();message('Today updated from Week-act')
  }
  if(form.id==='week-form') {
    const block=updateWeekForm(state(),form)
    if(!block) return
    if(block.repeat&&!followsWeek(state(),block.item))vault.record(state(),'Before Week-act sync')
    change(s=>saveWeekBlock(s,block,today))
    close();render();message('Week-act updated')
  }
  if(form.id==='tracker') saveTracker(form)
})
document.addEventListener('input',ev=>{
  const field=ev.target as HTMLInputElement
  if(field.id==='z-search')hub.input(field)
  if(field.id==='journal-search') {
    journal.query=field.value
    $('#journal-list').innerHTML=journalList(state(),journal,today)
    return
  }
  const f=field.form
  if(!f) return
  if(field.id==='journal-note') saveJournal(entryAt(state(),journal.date)?.score??null,true)
  if(f.id==='week-form') updateWeekForm(state(),f,field.name)
  if(f.id==='edit'||f.id==='guide') saveEditor(f)
  if(f.id==='tracker') {
    if(field.id==='link') $<HTMLInputElement>('[name=title]',f).value=getItem(state(),field.value).title
    updateTracker(state())
  }
  if(f.id==='schedule') {
    if(field.id==='search') {
      for(const row of $$('.choice')) row.hidden=!row.dataset.name!.includes(field.value.trim().toLowerCase())
      for(const group of $$('.group')) group.hidden=!$('.choice:not([hidden])',group)
      $('#noMatch').hidden=!!$('.group:not([hidden])')
    }
    updateSchedule(state(),sv,field.name==='start')
  }
})
document.addEventListener('change',ev=>{
  const field=ev.target as HTMLInputElement
  if(field.id.startsWith('z-'))hub.input(field)
  if(field.id==='st-mode'||field.id==='st-motion'){
    change(s=>{
      if(field.id==='st-mode') s.extras.mode=field.value
      else s.extras.motion=field.checked
    })
    applyTheme(state())
  }
  if(field.id==='insight-month'&&validDay(field.value+'-01')&&field.value<=today.slice(0,7)){
    month=field.value;render()
  }
  if(field.name==='activity') chosen=field.value
  if(field.id==='journal-month') {
    journalDay(inMonth(journal.date,field.value,today),'#journal-month')
    return
  }
  if(field.id==='year') {
    if(page==='plan') openPlan(Number(field.value))
    else {gv.year=Number(field.value);gv.scroll=0;gv.month=0;render()}
  }
  if(field.id==='day') goDate(field.value,weekly)
  if(field.id==='import') void loadFile(field)
  if(field.id==='jump') {
    gv.month=Number(field.value)
    if(gv.list) render()
    else {
      const label=$(`[data-month="${gv.month}"]`)
      const scroll=$('.heat-scroll')
      scroll.scrollLeft+=label.getBoundingClientRect().left-$('.week-labels').getBoundingClientRect().right
      const start=$(`.square[data-date$="-${String(gv.month+1).padStart(2,'0')}-01"]`)
      for(const squares of $$('.squares')) {
        $('[tabindex="0"]',squares).tabIndex=-1
        $(`[data-date="${start.dataset.date}"]`,squares).tabIndex=0
      }
    }
  }
})
document.addEventListener('scroll',ev=>{
  hideTip()
  const elem=ev.target
  if(elem instanceof HTMLElement && elem.classList.contains('heat-scroll')) {
    gv.scroll=elem.scrollLeft
    for(const other of $$('.heat-scroll')) if(other.scrollLeft!==gv.scroll) other.scrollLeft=gv.scroll
    const jump=$<HTMLSelectElement>('#jump')
    if(jump && !gv.list) {
      const start=$('.week-labels',elem).getBoundingClientRect().right
      const nearest=$$('[data-month]',elem).reverse().find(m=>m.getBoundingClientRect().left<=start+1)
      const atEnd=elem.scrollWidth-elem.clientWidth-elem.scrollLeft<1
      if(!atEnd || gv.month<Number(nearest?.dataset.month||0)) gv.month=Number(nearest?.dataset.month||0)
      jump.value=String(gv.month)
    }
  }
},true)
sheet.addEventListener('cancel',ev=>{ev.preventDefault();close()})
sheet.addEventListener('click',ev=>{
  if(ev.target===sheet) {
    const rect=sheet.getBoundingClientRect()
    if(ev.clientX<rect.left||ev.clientX>rect.right||ev.clientY<rect.top||ev.clientY>rect.bottom) close()
  }
})
function hideTip() { $('#tooltip').hidden=true }
function tip(ev:Event) {
  const target=(ev.target as HTMLElement).closest<HTMLElement>('[data-tip]')
  if(!target) return
  const box=$('#tooltip')
  box.hidden=false
  box.textContent=target.dataset.tip!
  const rect=target.getBoundingClientRect()
  box.style.top=(rect.top>55?rect.top-box.offsetHeight-8:rect.bottom+8)+'px'
  box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,rect.left+rect.width/2-box.offsetWidth/2))+'px'
}
document.addEventListener('pointerover',tip)
document.addEventListener('focusin',tip)
document.addEventListener('pointerout',hideTip)
document.addEventListener('focusout',ev=>{
  hideTip()
  if((ev.target as HTMLElement).id==='journal-note') store.saveNow()
})
document.addEventListener('keydown',ev=>{
  if(hub?.lock.locked)return
  hub?.activity()
  if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'&&hub&&!sheet.open&&!store.failure){
    ev.preventDefault();hub.click('find');return
  }
  if(ev.key==='Escape'&&!sheet.open) leaveFullscreen()
  const el=ev.target as HTMLElement
  if((ev.ctrlKey||ev.metaKey)&&!ev.altKey&&['z','y'].includes(ev.key.toLowerCase())&&store&&!sheet.open&&
      !el.closest('input,textarea,select,[contenteditable]')){
    ev.preventDefault()
    travel(ev.shiftKey||ev.key.toLowerCase()==='y')
    return
  }
  const offsets:Record<string,number>={ArrowRight:7,ArrowLeft:-7,ArrowDown:1,ArrowUp:-1}
  if(ev.key==='Escape' && !sheet.open && pv.editor) close()
  if(!offsets[ev.key]) return
  if(el.classList.contains('jr-day')) {
    ev.preventDefault()
    const delta:Record<string,number>={ArrowRight:1,ArrowLeft:-1,ArrowDown:7,ArrowUp:-7}
    journalDay(shift(journal.date,delta[ev.key]),'.jr-day[aria-pressed=true]')
    return
  }
  if(el.classList.contains('square')) {
    ev.preventDefault()
    const next=$(`[data-date="${shift(el.dataset.date!,offsets[ev.key])}"]`,el.parentElement!)
    if(next) {
      el.tabIndex=-1;next.tabIndex=0;next.focus()
      const sc=el.closest<HTMLElement>('.heat-scroll')!
      if(next.getBoundingClientRect().left<$('.week-labels',sc).getBoundingClientRect().right) sc.scrollLeft-=60
    }
  }
  if(el.classList.contains('cell')) {
    ev.preventDefault()
    const b=Number(el.dataset.block), p=Number(el.dataset.pos)
    const small=mobile.matches&&pv.block!==-1
    const x=(small?0:b%3*3)+p%3+Number(ev.key==='ArrowRight')-Number(ev.key==='ArrowLeft')
    const y=(small?0:Math.floor(b/3)*3)+Math.floor(p/3)+Number(ev.key==='ArrowDown')-Number(ev.key==='ArrowUp')
    if(x<0||y<0||x>=(small?3:9)||y>=(small?3:9)) return
    const block=small?b:Math.floor(y/3)*3+Math.floor(x/3)
    $(`[data-block="${block}"][data-pos="${(y%3)*3+x%3}"]`)?.focus()
  }
})
document.addEventListener('pointerdown',()=>hub?.activity())
document.addEventListener('dragstart',ev=>{
  const widget=(ev.target as HTMLElement).closest<HTMLElement>('[data-widget]')
  if(widget&&desk){
    desk.dragged=widget.dataset.widget!
    ev.dataTransfer?.setData('text/plain',desk.dragged)
    return
  }
  const slot=(ev.target as HTMLElement).closest<HTMLElement>('[data-move]')
  if(!slot)return
  hub.dragged=slot.dataset.move!
  ev.dataTransfer?.setData('text/plain',hub.dragged)
})
document.addEventListener('dragover',ev=>{
  if(desk?.dragged&&(ev.target as HTMLElement).closest('[data-widget]'))ev.preventDefault()
  if(hub?.dragged&&(ev.target as HTMLElement).closest('[data-move]'))ev.preventDefault()
})
document.addEventListener('drop',ev=>{
  const widget=(ev.target as HTMLElement).closest<HTMLElement>('[data-widget]')
  if(desk?.dragged&&widget&&!hub.lock.locked){
    ev.preventDefault()
    desk.layout('move',desk.dragged,widget.dataset.widget!)
    desk.dragged=''
    return
  }
  const slot=(ev.target as HTMLElement).closest<HTMLElement>('[data-move]')
  if(hub?.dragged&&slot){
    ev.preventDefault()
    hub.move(hub.dragged,slot.dataset.move!)
    hub.dragged=''
  }
})
document.addEventListener('dragend',()=>{if(hub)hub.dragged='';if(desk)desk.dragged=''})
window.addEventListener('afterprint',()=>$('#paper')?.replaceChildren())
window.addEventListener('beforeunload',event=>{
  vault?.flush()
  if(store?.pending||store?.failure||vault?.pending||hub?.mirror.busy) event.preventDefault()
})
function clock() {
  const now=localDay()
  if(page==='home' && $('#free-now')) $('#free-now').textContent=time(remaining(state(),now)*60000)
  if(now===today || !store || sheet.open || $('form :focus, #journal-search:focus')) return
  if(day===today) day=now
  if(report===today) report=now
  if(month===today.slice(0,7)) month=now.slice(0,7)
  if(journal.date===today || journal.date>now) journal.date=now
  if(gv.year===yearOf(today)) gv.year=yearOf(now)
  today=now
  hub.rollover(now)
  render()
}
async function sync(manual=false) {
  const ready=()=>!!store && !store.pending && !store.failure && !sheet.open && !hub.lock.locked &&
    !pv.editor && !document.hidden && !$('form :focus, #insight-month:focus, #journal-search:focus, #journal-month:focus')
  if(!cloud || polling || !ready()){
    if(manual) message('Finish editing and saving before syncing.')
    return
  }
  polling=true
  try {
    const next=await cloud.poll(ready)
    syncIssue=''
    if(next){
      store.clearHistory()
      store.committed=store.value=next
      vault.record(next,'From account')
      hub.mirror.queue(next)
      pv=newPlanView(next,pv.year)
      render()
      message('Updated from another device')
    }else if(manual) message(syncText())
  } catch {
    syncIssue='Sync paused'
    if(cloud.stale) message('Versions differ. Open Settings to recover.')
    else if(manual) message('Check your connection and sign-in.')
  } finally {
    polling=false
    for(const note of $$('.local-state')) note.textContent=syncText()
  }
}
function travel(redo:boolean){
  if(!store.travel(redo)){message(redo?'Nothing to redo':'Nothing to undo');return}
  resetPanels()
  pv=newPlanView(state(),pv.year)
  render()
  message(redo?'Change redone':'Change undone')
}
async function init() {
  if(remote) cloud=new Cloud()
  const payload=seed?.textContent?JSON.parse(seed.textContent):null
  const initial=payload?{id:payload.id,value:parseBackup(payload.raw)}:seed?{id:'rescue',value:blank()}:undefined
  const repo=cloud||await connect(initial).catch(error=>{
    if(!seed) throw error
    volatile=true
    return {read:async()=>initial?.value||blank(),write:async()=>{}}
  })
  const s=await repo.read()
  vault=new Vault(cloud?'account:'+cloud.owner:initial?'file:'+initial.id:'local')
  await vault.open().catch(()=>vault.warning='Device history unavailable. Download a backup.')
  store=new Workspace(repo,s)
  desk=new Desk({state,change,render,navigate,modal,close:resetPanels,message,today:()=>today,travel})
  hub=new Hub({state,change,render,navigate,page:()=>page,modal,close:resetPanels,message,
    download:saveFile,preview:previewRestore,settings,latest:()=>vault.last},vault.key)
  store.onCommit=value=>{
    vault.record(value)
    hub.mirror.queue(value)
    if(document.hidden) vault.flush()
  }
  vault.record(s,'Opened')
  store.onStatus=updateStatus
  pv=newPlanView(s,s.preferences.lastYear)
  page=s.preferences.visited?'home':'plan'
  hub.secure()
  render()
  if(!seed && 'serviceWorker' in navigator && window.top===window)
    void navigator.serviceWorker.register('./sw.js').catch(()=>message('Offline app unavailable. Download a portable copy.'))
  if(cloud?.queued) void sync()
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){vault.flush();void hub.mirror.flush()}
    else hub.tick(today)
  })
  window.addEventListener('online',()=>{
    if(hub.mirror.active&&!store.failure&&!store.pending)hub.mirror.queue(state())
  })
  setInterval(()=>{
    if(vault.folder && Date.now()-vault.last>=3600000 && !store.pending && !store.failure && !cloud?.stale) void vault.save(store.value)
  },3600000)
  if(cloud){
    if(cloud.drafts().length) message('Unfinished saves found in Settings → Recovery copies')
    setInterval(()=>void sync(),15000)
    for(const type of ['focus','online','pageshow']) window.addEventListener(type,()=>void sync())
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) store.saveNow()
      else {clock();void sync()}
    })
  }
  if(!s.preferences.visited||(!s.plus.weeks.length&&s.weekAct.length)) change(d=>d.preferences.visited=true)
  setInterval(clock,30000)
  setInterval(tick,1000)
  window.addEventListener('focus',clock)
}
init().catch(error=>{
  console.error(error)
  if(remote){
    const expired=error instanceof SessionExpired
    app.innerHTML=`<main class="loading"><div class="stack">${brand}<h2>${expired?'Sign in to Objself':'Cannot reach your account'}</h2>
      <p>${expired?'Use the same account on your phone and computer.':'Check your connection and try again. Your saved data is unchanged.'}</p>
      ${expired?'<a class="btn primary" href="/login">Sign in with Netlify</a>':button('reload','Retry','loop','','primary')}</div></main>`
    return
  }
  app.innerHTML=`<main class="loading">${brand}<h2>Couldn’t open your workspace</h2><p>Allow browser storage and try again. Your existing data has not been replaced.</p>${button('reload','Retry','loop','','primary')}</main>`
})
