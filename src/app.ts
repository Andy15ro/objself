import { $, $$, icon, ib, brand, button, heading, escape as e, count } from './ui.ts'
import { shift, yearOf, localDay, suggest, validDay, formatDay } from './dates.ts'
import { getItem, active, slots, uid, addItem, archive, copyPlan, schedule, toggle, skip, stopFrom,
  checked, reorder, parseBackup, backup, position, writeEntry, noteLimit } from './model.ts'
import type { State, Item } from './model.ts'
import { Workspace, connect } from './storage.ts'
import { Cloud, SessionExpired } from './cloud.ts'
import { plan, chart, newPlanView, editorFor, guidedEditor, editor, planOptions, help, copyPreview, readTiming } from './plan.ts'
import type { PlanView, Editor } from './plan.ts'
import { todayPage, dayPanel, taskMenu, scheduleForm, readRule, updateSchedule } from './day.ts'
import type { ScheduleView } from './day.ts'
import { progress, trackerForm, trackerMenu, manageTrackers, updateTracker, trackers } from './progress.ts'
import { weekActPage, weekForm, updateWeekForm, dayBreakdown, blockTitle } from './weekact.ts'
import { journalPage, journalStatus, refreshJournal, journalList, entryAt, completedNotes, inMonth, stepMonth } from './journal.ts'
import type { JournalView } from './journal.ts'

type Page = 'plan'|'today'|'weekact'|'progress'|'journal'
const pages:Record<Page,string>={today:'Today',weekact:'Week-act',plan:'Year plan',progress:'Progress',journal:'Journal'}
const pageIcons:Record<Page,string>={today:'calendar',weekact:'donut',plan:'grid',progress:'bars',journal:'book'}
const app=$('#app')
const sheet=$<HTMLDialogElement>('#sheet')
const mobile=matchMedia('(max-width: 760px)')
let today=localDay(), day=today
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
  (cloud.sessionExpired?'Sign in again':syncIssue||'Synced to account'):'Stored on this device'
const state=()=>store.value
const change=(fn:(s:State)=>void)=>store.change(fn)
function message(text:string) {
  const box=$('#status')
  clearTimeout(toastTimer)
  box.textContent=text
  toastTimer=window.setTimeout(()=>box.textContent='',2600)
}
function updateStatus() {
  if(store.failure) {
    resetPanels()
    pv=newPlanView(state(),pv.year)
    render()
    modal(heading('Couldn’t save changes').replace(ib('close','Close','close'),'')+
      `<p>The last saved version is shown. ${e(store.failure)}</p>
      <div class="stack">${button('draft-export','Download unsaved changes','download','','outline')}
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
  const nav=(Object.keys(pages) as Page[]).map(p=>`<button data-act="nav" data-page="${p}" ${p===page?'aria-current="page"':''}>${icon(pageIcons[p],21)}${pages[p]}</button>`).join('')
  document.title=(page==='today' && weekly?'Week':pages[page])+' · Objself'
  const oldWidth=$<HTMLElement>('.bar i')?.style.width
  const screen=page==='plan'?plan(s,pv):page==='today'?todayPage(s,day,today,weekly):
    page==='weekact'?weekActPage(s):page==='journal'?journalPage(s,journal,today,store.pending):progress(s,gv,today)
  app.innerHTML=`<div class="rail">${brand}<nav aria-label="Main">${nav}</nav>
    <div class="rail-foot">${button('settings','Settings','gear','','plain')}
    <div>${icon(cloud?'check':'device',16)}<span class="local-state" role="status">${syncText()}</span></div></div></div>
    <div class="mobile top">${brand}${cloud?`<span class="local-state">${syncText()}</span>`:''}${ib('settings','Settings','gear')}</div>
    <main class="${page==='today' && weekly?'weekly':page}">${screen}</main>`
  if(page==='progress') for(const sc of $$('.heat-scroll')) sc.scrollLeft=gv.scroll
  if(oldWidth && $('.bar i') && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('.bar i').animate([{width:oldWidth},{width:$('.bar i').style.width}],{duration:280,easing:'ease-out'})
  hideTip()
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
  if(page==='journal') store.saveNow()
  resetPanels()
  page=p
  render()
  window.scrollTo(0,0)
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
  sv=v
  modal(scheduleForm(state(),v))
  updateSchedule(state(),v)
}
function saveSchedule() {
  const rule=readRule(sv)
  const inputs=$$<HTMLInputElement>('input[name=items]')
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
function download(value:State, prefix='Objself') {
  const url=URL.createObjectURL(new Blob([backup(value)],{type:'application/json'}))
  const anchor=document.createElement('a')
  anchor.href=url;anchor.download=prefix+'-'+today+'.json';anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function settings() {
  const saved=cloud?.lastSaved?new Date(cloud.lastSaved).toLocaleString():'No cloud saves yet'
  modal(heading('Settings')+`<div class="stack"><div class="hint">${icon('device')}<strong class="local-state">${syncText()}</strong>
    ${cloud?`<p>Open this address with the same account on your phone and computer. Last cloud save · ${e(saved)}</p>
      <p>To move an existing plan here, download its JSON backup on the original device and restore it below.</p>`:
      '<p>Objself saves your data in this browser. Download a backup before clearing site data or moving to a new device.</p>'}</div>
    ${cloud?`${cloud.sessionExpired?'<a class="btn primary" href="/login">Sign in again</a>':button('sync','Sync now','loop','','outline')}
      ${button('history','Recovery copies','clock','','outline')}`:''}
    ${button('export','Download JSON backup','download','','outline')}
    <label class="btn outline file">${icon('upload',18)}Restore from backup<input type="file" id="import" accept=".json,application/json"></label>
    <p id="file-error" role="alert"></p></div>`)
}
async function history() {
  if(!cloud) return
  recoveryDrafts=cloud.drafts()
  modal(heading('Recovery copies')+`<div class="stack">
    ${recoveryDrafts.length?'<h3>Unfinished saves on this device</h3><p>Download a copy to keep it. Use Restore from backup to apply it.</p>':''}
    ${recoveryDrafts.map((d,i)=>button('local-copy',e(new Date(d.stamp).toLocaleString()),'download',`data-id="${i}"`,'outline')).join('')}
    <h3>Account backups</h3><p>Up to seven daily copies, plus a copy before the last restore.</p>
    <div class="stack" id="history">Loading…</div></div>`)
  const container=$('#history')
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
    const data=parseBackup(await file.text())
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
    <p>This will replace your plans, journal and ${count(state().completions.length,'completion')} ${cloud?'on all devices using this account. A recovery copy will be saved.':'on this device. This cannot be undone.'}</p>
    ${button('restore','Replace all data','','','primary destructive')}${button('close','Cancel','','','outline')}</div>`)
}
function confirmAction(title:string,details:string,act:string,label:string) {
  modal(heading(title)+`<div class="stack"><p>${details}</p>${button(act,label,'','','primary destructive')}${button('close','Cancel','','','outline')}</div>`)
}
function action(btn:HTMLElement) {
  const {act,id='',date='',block,pos}=btn.dataset
  if(act==='reload') {location.reload();return}
  const s=state(), ed=edit||pv.editor
  if(store.failure && !['retry','discard','draft-export'].includes(act!)) return
  switch(act) {
    case 'nav':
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
      change(d=>writeEntry(d,{date:journal.date,score:null,note:''},today))
      close();render();message('Entry deleted');break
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
      const question=`Remove “${blockTitle(s,current)}” from all its selected days? Your year plan and checklist will stay the same.`
      modal(heading('Remove from Week-act?')+`<div class="stack"><p>${e(question)}</p>
        ${button('wa-confirm','Remove','','data-id="'+id+'"','primary destructive')}
        ${button('wa-edit','Cancel','','data-id="'+id+'"','outline')}</div>`)
      break
    }
    case 'wa-confirm':
      change(d=>d.weekAct=d.weekAct.filter(b=>b.id!==id))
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
    case 'confirm-remove':change(d=>d.trackers=d.trackers.filter(t=>t.id!==trackerId));close();render();break
    case 'settings':settings();break
    case 'export':download(s);break
    case 'draft-export':if(store.retryValue) download(store.retryValue,'Objself-unsaved');break
    case 'sync':close();void sync(true);break
    case 'history':void history();break
    case 'local-copy':download(recoveryDrafts[Number(id)].value,'Objself-unsaved');break
    case 'snapshot':void openSnapshot(id);break
    case 'restore':
      if(restore) {
        restore.preferences.visited=true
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
  if(btn) action(btn)
})
document.addEventListener('submit',ev=>{
  ev.preventDefault()
  const form=ev.target as HTMLFormElement
  if(form.id==='guide') {saveEditor(form);advance()}
  if(form.id==='edit') {
    saveEditor(form)
    const ed=edit || pv.editor!
    if(ed.thenSlot!==undefined) openCell(ed.slot,ed.thenSlot)
    else { close();render() }
  }
  if(form.id==='schedule') saveSchedule()
  if(form.id==='week-form') {
    const block=updateWeekForm(state(),form)
    if(!block) return
    change(s=>{
      const index=s.weekAct.findIndex(b=>b.id===block.id)
      if(index<0) s.weekAct.push(block)
      else s.weekAct[index]=block
    })
    close();render();message('Week-act updated')
  }
  if(form.id==='tracker') saveTracker(form)
})
document.addEventListener('input',ev=>{
  const field=ev.target as HTMLInputElement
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
  const el=ev.target as HTMLElement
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
window.addEventListener('beforeunload',event=>{if(store?.pending||store?.failure)event.preventDefault()})
function clock() {
  const now=localDay()
  if(now===today || !store || sheet.open || $('form :focus, #journal-search:focus')) return
  if(day===today) day=now
  if(journal.date===today || journal.date>now) journal.date=now
  if(gv.year===yearOf(today)) gv.year=yearOf(now)
  today=now
  render()
}
async function sync(manual=false) {
  const ready=()=>!!store && !store.pending && !store.failure && !sheet.open &&
    !pv.editor && !document.hidden && !$('#guide :focus, #journal-form :focus, #journal-search:focus, #journal-month:focus')
  if(!cloud || polling || !ready()){
    if(manual) message('Finish editing and saving before syncing.')
    return
  }
  polling=true
  try {
    const next=await cloud.poll(ready)
    syncIssue=''
    if(next){
      store.committed=store.value=next
      pv=newPlanView(next,pv.year)
      render()
      message('Updated from another device')
    }else if(manual) message('Up to date')
  } catch {
    syncIssue='Sync paused'
    if(manual) message('Check your connection and sign-in.')
  } finally {
    polling=false
    for(const note of $$('.local-state')) note.textContent=syncText()
  }
}
async function init() {
  if(remote) cloud=new Cloud()
  const repo=cloud||await connect()
  const s=await repo.read()
  store=new Workspace(repo,s)
  store.onStatus=updateStatus
  pv=newPlanView(s,s.preferences.lastYear)
  page=s.preferences.visited?'today':'plan'
  render()
  if(cloud){
    if(cloud.drafts().length) message('Unfinished saves found in Settings → Recovery copies')
    setInterval(()=>void sync(),15000)
    for(const type of ['focus','online','pageshow']) window.addEventListener(type,()=>void sync())
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) store.saveNow()
      else {clock();void sync()}
    })
  }
  if(!s.preferences.visited) change(d=>d.preferences.visited=true)
  setInterval(clock,30000)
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
