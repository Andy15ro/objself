import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,addItem,parseBackup,backup,allDays,schedule,checked,toggle,writeEntry} from '../dist/model.js'
import {remember} from '../dist/plus.js'
import {planDay,whatNow,recovery,applyRecovery,moveSlot,logTime,auditRows} from '../dist/planner.js'
import {balance,game,pixels,habitStats,pace,observations} from '../dist/lifestyle.js'
import {alertsFor,agendaFile,quiet,csv,tables,workbook,printTable} from '../dist/reports.js'
import {encryptCopy,decryptCopy,ScreenLock,Mirror,endpoint} from '../dist/protection.js'
import {smartPage,lifePage,auditPage,otherForm,findResults} from '../dist/views.js'
import {shift} from '../dist/dates.js'
const day='2027-01-11',yesterday='2027-01-10'
function sample(){
  const s=blank()
  const g=addItem(s,2027,'goal',0,'Test')
  const a=addItem(s,2027,'action',0,'Writing',g.id)
  const b=addItem(s,2027,'action',1,'Stretch',g.id)
  a.favorite=true;a.timing={minutes:40}
  b.timing={minutes:20}
  for(const item of [a.id,b.id])schedule(s,{item,start:yesterday,end:day,days:allDays})
  s.weekAct.push({id:'sleep',title:'Sleep',item:'',timing:{start:'23:00',end:'08:15'},days:allDays,color:'#622d8c'},
    {id:'meal',title:'Breakfast',item:'',timing:{start:'08:45',end:'09:15'},days:allDays,color:'#023162'})
  s.plus.sleep='w/sleep'
  s.plus.priorities.push({key:'a/'+a.id,effort:3},{key:'a/'+b.id,effort:1})
  remember(s,yesterday)
  return {s,g,a,b}
}
test('legacy orders migrate once, invalid activities and new settings are rejected',()=>{
  const {s}=sample(),old=structuredClone(s)
  delete old.plus
  old.extras.order=old.extras.order.slice(0,10).reverse()
  const v=parseBackup(backup(old))
  assert.equal(v.extras.order[0],'ideas')
  assert.equal(v.extras.order.length,14)
  assert.deepEqual(parseBackup(backup(v)),v)
  for(const bad of [
    p=>p.hidden.push('home'),p=>p.plan.gap=90,p=>p.habits.push({}),p=>p.alerts.quiet=1440,
    p=>p.weeks[0].blocks[0].color='bad',p=>p.weeks[0].blocks[1].timing={start:'08:00',end:'09:30'},
    p=>p.domains[0].keys=['a/not-found'],p=>p.game.rewards.push({id:'x',title:'a',xp:-60,claimed:''})
  ]){
    const c=structuredClone(s)
    bad(c.plus)
    assert.throws(()=>parseBackup(backup(c)))
  }
})
test('Smart Day fills gaps, protects midnight, handles overload and recommendations by energy',()=>{
  const {s,a,b}=sample()
  const {timeline,fixed}=planDay(s,day)
  assert.equal(fixed.length,3)
  assert.deepEqual(timeline.map(r=>[r.title,r.start,r.end]),[
    ['Sleep',0,495],['Stretch',495,515],['Breakfast',525,555],['Writing',555,595],['Sleep',1380,1440]])
  assert.equal(whatNow(s,day,200,30,1).busy.title,'Sleep')
  assert.deepEqual(whatNow(s,day,495,60,1).suggestions.map(v=>v.title),['Stretch'])
  assert.deepEqual(whatNow(s,day,555,60,3).suggestions.map(v=>v.title),['Writing','Stretch'])
  const keys=['a/'+a.id,'a/'+b.id]
  moveSlot(s,day,keys,keys[1],keys[0])
  assert.deepEqual(planDay(s,day,600).pending.map(v=>v.start),[600,625])
  s.plus.orders[0].from=600
  assert.deepEqual(planDay(parseBackup(backup(s)),day).pending.map(v=>v.start),[600,625])
  s.plus.plan.end=630
  assert.equal(planDay(s,day,600).missing[0].title,'Writing')
  toggle(s,a.id,day,day)
  assert(!planDay(s,day).pending.some(v=>v.key==='a/'+a.id))
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('recovery requires selection, preserves yesterday and avoids duplicate sessions',()=>{
  const {s,a}=sample()
  const {result}=recovery(s,day,1)
  assert.equal(result.length,2)
  assert.notEqual(result[0].to,result[1].to)
  assert.throws(()=>applyRecovery(s,day,[],1))
  assert.equal(applyRecovery(s,day,[a.id+'@'+yesterday],1),1)
  assert.equal(checked(s,a.id,yesterday),false)
  assert.equal(recovery(s,day,1).result.length,1)
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('saved Week-act versions survive edits and profile splits, including removed activities',()=>{
  const {s}=sample()
  s.weekAct[1].timing={minutes:45}
  remember(s,day)
  s.weekAct[1].timing={minutes:40}
  remember(s,day)
  assert.equal(s.plus.weeks.length,2)
  const r=auditRows(s,['2027-01-09',yesterday,day])
  assert.equal(r.known,2)
  assert.equal(r.rows.find(row=>row.key==='w/meal').plan,70*60000)
  s.weekAct.pop()
  remember(s,shift(day,1))
  logTime(s,'w/meal',yesterday,day,15)
  assert.throws(()=>logTime(s,'w/meal',shift(day,1),day,30))
  assert.equal(auditRows(s,[yesterday]).rows.find(row=>row.key==='w/meal').actual,15*60000)
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('milestones, weekly balance and annual pixels use persisted data',()=>{
  const {s,g,b}=sample()
  const metric={item:g.id,current:2,target:24,unit:'books'}
  s.extras.metrics.push(metric)
  remember(s,yesterday)
  metric.current=3;remember(s,day)
  const plan=pace(s,metric,day)
  assert.equal(plan.eta,shift(day,21))
  assert.deepEqual(plan.quarter,[6,6,6,6])
  assert.equal(plan.monthly[0].target,2)
  assert(Math.abs(plan.quarter.reduce((a,b)=>a+b,0)-24)<.001)
  assert.equal(pixels(s,2028,day,0).length,366)
  logTime(s,'w/sleep',day,day,480)
  logTime(s,'a/'+b.id,day,day,30)
  s.plus.domains[0].keys=['a/'+b.id]
  s.extras.evenings.push({date:day,answers:['','','','',''],scores:[7,8,9]})
  writeEntry(s,{date:day,score:9,note:'Test'},day)
  toggle(s,b.id,day,day)
  assert.equal(balance(s,day)[0].score,25)
  assert.deepEqual([0,1,2,3,4].map(n=>pixels(s,2027,day,n)[10].value),[9,50,7,8,.5])
  assert.equal(game(s,day).weekly,1)
  assert.equal(game(s,day).xp,15)
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('habit tracking and sleep associations use recorded dates and sample sizes',()=>{
  const {s}=sample()
  const h={id:'h',title:'Scrolling',since:'2027-01-01',marks:[{date:'2027-01-07',reason:'Busy'}]}
  s.plus.habits.push(h)
  const stats=habitStats(h,day)
  assert.deepEqual([stats.free,stats.best,stats.recent,stats.previous],[4,6,1,0])
  for(let n=0;n<6;n++){
    const date=shift(day,-n)
    logTime(s,'w/sleep',date,day,n<3?500:420)
    writeEntry(s,{date,score:n<3?9:5,note:''},day)
  }
  assert.match(observations(s,day).join(),/9.0.*3 days.*5.0/)
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('quiet hours span midnight, calendar files escape titles and preserve overnight blocks',()=>{
  const {s}=sample()
  assert(quiet(s.plus.alerts,0)&&quiet(s.plus.alerts,1439))
  assert(!quiet(s.plus.alerts,480))
  s.weekAct[1].title='Meal, fruit; tea\nEND:VEVENT'
  const alarm=alertsFor(s,day)
  assert(alarm.some(r=>r.id==='review'))
  assert(!alarm.some(r=>r.at<420||r.at>=1380))
  const file=agendaFile(s,day)
  assert.match(file,/DTEND:20270112T000000/)
  assert.match(file,/BEGIN:VALARM/)
  assert.equal(file.split('BEGIN:VEVENT').length,file.split('\r\nEND:VEVENT').length)
  assert(file.split('\r\n').every(v=>Buffer.byteLength(v)<=75))
})
test('exports and every new screen escape untrusted names',()=>{
  const {s,a}=sample()
  const payload='<b>unsafe</b>'
  a.title=payload
  const data=tables(s,day)
  assert(csv([['=1+2','@A','a"b']]).includes("'=1+2"))
  assert.equal(Buffer.from(workbook(data)).readUInt32LE(0),0x04034b50)
  for(const html of [printTable('Test',data.Plan),smartPage(s,day,day,0),auditPage(s,day,day),
    ...[0,1,2,3,4].map(t=>lifePage(s,day,t,2027,0)),findResults(s,'unsafe'),otherForm(s,day,'domain','0','')]){
    assert(!html.includes(payload))
    assert(!html.includes('undefined'))
  }
})
test('password protected copy roundtrip, wrong password, damaged file and screen PIN',async t=>{
  const {s}=sample(),pass='example-password-only'
  const raw=await encryptCopy(s,pass)
  assert(!raw.includes('Writing'))
  assert.deepEqual(await decryptCopy(raw,pass),s)
  await assert.rejects(decryptCopy(raw,'different password'))
  const broken=JSON.parse(raw)
  broken.data=broken.data.slice(8)
  await assert.rejects(decryptCopy(JSON.stringify(broken),pass))
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const db=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem:(k,v)=>db.set(k,v),getItem:k=>db.get(k),removeItem:k=>db.delete(k)}})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage})
  const lock=new ScreenLock('test')
  await lock.set('','987654')
  assert(new ScreenLock('test').active)
  await lock.check('987654')
  await assert.rejects(lock.check('999999'))
})
test('independent encrypted WebDAV copy is verified by reading it back',async t=>{
  const {s}=sample()
  assert.throws(()=>endpoint('http://example.test/'))
  assert.throws(()=>endpoint('https://x:pass@example.test/'))
  let stored=''
  globalThis.window={setTimeout}
  t.after(()=>delete globalThis.window)
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert(url.startsWith('https://vault.test/folder/Objself-'))
    assert.equal(init.redirect,'error')
    if(init.method==='PUT'){stored=init.body;return new Response('')}
    return new Response(stored)
  })
  const m=new Mirror()
  m.connect('https://vault.test/folder','test','app-token','test password 1234')
  m.queue(s);await m.flush()
  assert(m.last>0)
  assert.deepEqual(await decryptCopy(stored,'test password 1234'),s)
  m.stop()
  assert(!m.active)
})
