import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,backup,parseBackup,addItem,archive,remove,recoverItem,copyPlan,schedule,skip,toggle,writeEntry} from '../dist/model.js'
import {focus,clockText,elapsed,goals,historyRows,streak,discipline,monthStats,weekReport,comparison,convert,setMetric,remaining,daysLeft} from '../dist/stats.js'
import {dashboard,ideasPage,reviewPage,insights,focusPage,eveningForm,metricForm,bin,appearance} from '../dist/studio.js'
import {journalMatches} from '../dist/journal.js'

const today='2027-01-11'
function sample(){
  const s=blank()
  const goal=addItem(s,2027,'goal',1,'Learn')
  const a=addItem(s,2027,'action',0,'Read',goal.id)
  schedule(s,{item:a.id,start:'2027-01-04',end:'2027-01-31',days:[0,2,4]})
  for(const date of ['2027-01-04','2027-01-08']) toggle(s,a.id,date,today)
  skip(s,a.id,'2027-01-06')
  writeEntry(s,{date:'2027-01-08',score:9,note:'Great day'},today)
  s.weekAct.push({id:'read',item:a.id,title:'',timing:{minutes:30},days:[0,2,4],color:'#324275'},
    {id:'sleep',item:'',title:'Sleep',timing:{start:'23:00',end:'07:00'},days:[0,1,2,3,4,5,6],color:'#07083f'})
  s.extras.ideas.push({id:'idea',date:today,text:'Buy a book\nSecond line',category:'Reading'})
  return {s,a,goal}
}
test('records respect off days, skips, today and a missed scheduled day',()=>{
  const {s,a}=sample(),rows=historyRows(s,today)
  assert.deepEqual(streak(rows,today),{current:2,best:2,done:2,total:3,rate:67})
  assert.equal(discipline(rows,today).current,2)
  assert.equal(discipline(historyRows(s,'2027-01-12'),'2027-01-12').current,0)
  const v=monthStats(s,'2027-01',today)
  const item=v.items.find(r=>r.i.id===a.id)
  assert.deepEqual([item.skips,item.high,item.rated],[1,1,1])
  assert.equal(v.months[0].done,2)
  assert.equal(v.weekdays[4].rate,100)
  assert.equal(daysLeft('2028-01-01'),365)
  const report=weekReport(s,'2027-01-10',today)
  assert.equal(report.average,'9.0')
  assert.equal(report.now.done,2)
  assert.equal(report.best.date,'2027-01-08')
  assert.equal(weekReport(s,today,today).prev.rate,100)
})
test('running timer survives reload, excludes pauses and splits midnight across two days',()=>{
  const {s,a,goal}=sample()
  const start=new Date(2027,0,10,23,55).getTime()
  focus(s,'start','a/'+a.id,start)
  const r=parseBackup(backup(s))
  assert.equal(clockText(elapsed(r.extras.timer,start+300000)),'00:05:00')
  focus(r,'pause','',start+600000)
  focus(r,'resume','',start+3600000)
  focus(r,'finish','',start+3660000)
  assert.deepEqual(r.extras.sessions.map(f=>[f.date,f.ms]),[['2027-01-10',300000],[today,360000]])
  assert.equal(monthStats(r,'2027-01',today).invested.get(goal.id),660000)
  const row=comparison(r,[today],true).find(row=>row.key==='a/'+a.id)
  assert.deepEqual([row.plan,row.actual],[1800000,360000])
  assert.equal(remaining(r,today,new Date(2027,0,11,20,0)),156)
  focus(r,'start','w/sleep',start)
  focus(r,'finish','',start+1000)
  assert.equal(r.extras.sessions.at(-1).title,'Sleep')
  assert.deepEqual(parseBackup(backup(r)),r)
})
test('Brain Dump conversion, numeric progress, copy for a new year',()=>{
  const {s,goal}=sample()
  const item=convert(s,'idea',goal.id)
  assert.equal(item.slot,1)
  assert.equal(item.title,'Buy a book')
  assert.equal(item.notes,'Buy a book\nSecond line')
  assert.equal(s.extras.ideas.length,0)
  setMetric(s,{item:goal.id,current:8,target:24,unit:'books'})
  assert.equal(goals(s,2027,[])[0].rate,33)
  copyPlan(s,2027)
  assert.equal(goals(s,2028,[])[0].label,'0 / 24 books')
  assert.throws(()=>setMetric(s,{item:goal.id,current:1,target:0,unit:'books'}))
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('trash and archives recover without overwriting existing entries or overlapping Week-act',()=>{
  const {s,a,goal}=sample()
  archive(s,goal.id,today)
  assert.throws(()=>recoverItem(s,a.id))
  recoverItem(s,goal.id);recoverItem(s,a.id)
  remove(s,'journal','2027-01-08',today)
  remove(s,'ideas','idea',today)
  remove(s,'weekAct','sleep',today)
  const r=parseBackup(backup(s))
  assert.equal(r.extras.trash.length,3)
  r.weekAct.push({id:'test',item:'',title:'Conflict',days:[1],timing:{start:'01:00',end:'03:00'},color:'#111111'})
  assert.throws(()=>recoverItem(r,r.extras.trash[0].id))
  r.weekAct.pop()
  for(const row of r.extras.trash.slice()) recoverItem(r,row.id)
  assert.equal(r.journal[0].score,9)
  assert.equal(r.extras.ideas[0].id,'idea')
  assert.equal(r.weekAct.length,2)
  assert.deepEqual(parseBackup(backup(r)),r)
})
test('all views escape user text and evening notes appear in journal search',()=>{
  const {s,a}=sample()
  const unsafe='<img onerror=alert(1)>'
  a.title=unsafe
  s.extras.ideas[0].text=unsafe
  s.extras.evenings.push({date:today,answers:[unsafe,'','','',''],scores:[1,5,10]})
  assert.equal(journalMatches(s,'alert')[0].date,today)
  for(const html of [dashboard(s,today),ideasPage(s,''),reviewPage(s,today,today),insights(s,'2027-01',today),
    focusPage(s,today,''),eveningForm(s,today),metricForm(s,a.id),bin(s),appearance(s)]){
    assert(!html.includes(unsafe))
    assert(!html.includes('undefined'))
  }
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('older workspaces migrate and invalid additions cannot be imported',()=>{
  const {s}=sample()
  const old=JSON.parse(backup(s))
  delete old.data.extras
  assert.deepEqual(parseBackup(JSON.stringify(old)).extras,blank().extras)
  for(const change of [
    x=>x.order[0]='today',x=>x.motion='yes',x=>x.accent='bad',
    x=>x.sessions.push({id:'a',date:today,key:'a/unknown',ms:123,title:'test'}),
    x=>x.evenings.push({date:today,answers:['','','','',''],scores:[1,5,11]}),
    x=>x.trash.push({kind:'ideas',date:today,id:'x',value:{}}),
    x=>x.metrics.push({item:'unknown',unit:'km',target:0,current:1})
  ]){
    const bad=structuredClone(s)
    change(bad.extras)
    assert.throws(()=>parseBackup(backup(bad)))
  }
})
