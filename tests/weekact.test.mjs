import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,addItem,archive,allDays,checklist,totals,backup,parseBackup,timingValid} from '../src/model.ts'
import {weekBudget,duration} from '../src/budget.ts'
import {weekActPage,weekForm,dayBreakdown} from '../src/weekact.ts'

const custom=(id,days,timing)=>({id,days,timing,title:id,item:'',color:'#ca3927'})
const sleep=custom('Sleep',allDays,{start:'23:00',end:'07:00'})
const lunch=custom('Lunch',[0,1,2,3,4],{start:'12:00',end:'12:30'})
test('undated week splits sleep at midnight, combines both portions, and counts flexible minutes',()=>{
  const {days,issue}=weekBudget([lunch,sleep,custom('Read',[0],{minutes:60})])
  assert.equal(issue,undefined)
  assert.equal(days.length,7)
  assert.equal(duration(sleep.timing),480)
  assert.equal(duration(lunch.timing),30)
  assert.deepEqual(days.map(d=>d.planned),[570,510,510,510,510,480,480])
  assert.equal(days[0].free,870)
  assert.deepEqual(days[0].entries.map(x=>x.block.id),['Sleep','Lunch','Read'])
  assert.deepEqual(days[0].entries[0].ranges,['00:00–07:00','23:00–24:00'])
  assert.ok(days.every(d=>d.free+d.planned===1440))
  const sun=weekBudget([{...sleep,days:[6]}])
  assert.deepEqual(sun.days.map(d=>d.planned),[420,0,0,0,0,0,60])
  assert.equal(sun.days[0].entries[0].minutes,420)
  const midnight=weekBudget([custom('Late',[3],{start:'21:30',end:'00:00'})])
  assert.deepEqual(midnight.days.map(d=>d.planned),[0,0,0,150,0,0,0])
  assert.equal(midnight.days[4].entries.length,0)
})
test('overlap and more than 24h are rejected, adjacent times and full days accepted',()=>{
  const morning=custom('Coffee',[0],{start:'07:00',end:'07:15'})
  assert.equal(weekBudget([sleep,morning]).issue,undefined)
  const earlier={...morning,timing:{start:'06:59',end:'07:15'}}
  const conflict=weekBudget([earlier,{...sleep,days:[6]}]).issue
  assert.equal(conflict.day,0)
  assert.equal(conflict.overlap[0].id,'Sleep')
  const filled=weekBudget([sleep,custom('Other',[2],{minutes:960})])
  assert.equal(filled.days[2].free,0)
  assert.equal(filled.issue,undefined)
  assert.deepEqual(weekBudget([sleep,custom('Other',[2],{minutes:961})]).issue,{day:2,excess:1})
  assert.equal(timingValid(sleep.timing),false)
  assert.equal(timingValid(sleep.timing,true),true)
  assert.equal(timingValid({start:'07:00',end:'07:00'},true),false)
})
test('Week-act is independent of checklist, year-plan times, completion history and trackers',()=>{
  const s=blank()
  const goal=addItem(s,2027,'goal',1,'Learn')
  const action=addItem(s,2027,'action',0,'English',goal.id)
  action.timing={minutes:30}
  const before=structuredClone(s)
  s.weekAct.push(sleep,lunch,{...custom('Study',[0],{minutes:60}),title:'',item:action.id})
  assert.deepEqual({...s,weekAct:[]},before)
  assert.deepEqual(checklist(s,'2027-01-04'),[])
  assert.equal(totals(s).size,0)
  assert.equal(s.trackers.length,0)
  assert.deepEqual(parseBackup(backup(s)),s)
  assert.match(weekActPage(s),/English/)
  action.title='Spanish'
  archive(s,action.id,'2027-01-04')
  assert.match(dayBreakdown(s,0),/Spanish/)
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('old backups get an empty matrix, malformed blocks cannot replace a workspace',()=>{
  const old=blank()
  delete old.weekAct
  assert.deepEqual(parseBackup(backup(old)),blank())
  for(const blocks of [null,[sleep,sleep],[sleep,{...lunch,timing:{minutes:1000}}],
      [sleep,{...lunch,timing:{start:'06:00',end:'07:20'}}],
      ...[{days:[1,1]},{days:[7]},{days:[]},{color:'red'},{id:'invalid id'},{title:' '},
        {timing:{start:'25:00',end:'04:00'}},{timing:{minutes:0}},{timing:{minutes:30.2}},
        {item:'missing',title:''},{extra:1}].map(fields=>[{...sleep,...fields}])]) {
    assert.throws(()=>parseBackup(backup({...blank(),weekAct:blocks})))
  }
})
test('the matrix and editor show chosen hours, colors, daily percentages and free time',()=>{
  const s=blank()
  const form=weekForm(s,2)
  assert.match(form,/name="start" type="time" value=""/)
  assert.match(form,/name="end" type="time" value=""/)
  assert.match(form,/name="days" value="2" checked/)
  s.weekAct=[{...sleep,title:'Sleep <test>'},lunch]
  const html=weekActPage(s)
  assert.equal((html.match(/class="wa-ring"/g)||[]).length,7)
  assert.match(html,/conic-gradient\(#ca3927/)
  assert.match(html,/Sleep &lt;test&gt;/)
  assert.match(html,/33.3%/)
  assert.match(html,/2.1%/)
  assert.match(html,/15 h 30 min free/)
  assert.match(html,/16 h free/)
  assert.match(html,/58 h 30 min planned/)
  assert.match(html,/109 h 30 min free/)
  assert.doesNotMatch(html,/type="date"/)
})
