import test from 'node:test'
import assert from 'node:assert/strict'
import {calendar,shift,localDay,weekday,shade,validDay,first,last,suggest} from '../src/dates.ts'
import {blank,addItem,archive,active,copyPlan,schedule,allDays,reorder,skip,checklist,checked,totals,toggle,parseBackup,backup,preview,getItem} from '../src/model.ts'
import {Workspace} from '../src/storage.ts'
import {weeklyAgenda,timeLabel,timingValid} from '../src/model.ts'

const day='2024-02-29', today='2024-12-30'
function seed(){
  const s=blank()
  const goal=addItem(s,2024,'goal',2,'Get stronger')
  const ids=['Gym','Read','Practice English'].map((name,n)=>addItem(s,2024,'action',n,name,goal.id).id)
  for(const item of ids) schedule(s,{item,start:day,end:day,days:allDays})
  return {s,ids,goal}
}
test('one Monday–Sunday agenda includes both plan years and excludes skipped and completed rows',()=>{
  const {s,ids,goal}=seed()
  schedule(s,{item:goal.id,start:'2024-12-30',end:'2024-12-31',days:allDays})
  schedule(s,{item:ids[1],start:'2024-12-30',end:'2024-12-31',days:allDays})
  skip(s,goal.id,'2024-12-31')
  toggle(s,ids[1],'2024-12-30',today)
  const next=addItem(s,2025,'goal',1,'Learn')
  schedule(s,{item:next.id,start:'2025-01-01',end:'2025-01-31',days:[2,6]})
  const agenda=weeklyAgenda(s,'2025-01-03')
  assert.equal(agenda.length,7)
  assert.equal(agenda[0].date,'2024-12-30')
  assert.equal(agenda[6].date,'2025-01-05')
  assert.deepEqual(agenda.map(d=>d.remaining.map(i=>i.id)),[[goal.id],[ids[1]],[next.id],[],[],[],[next.id]])
  assert.equal(agenda[0].planned,2)
  toggle(s,ids[1],'2024-12-30',today)
  assert.equal(weeklyAgenda(s,'2024-12-31')[0].remaining.length,2)
})
test('favorite grouping is stable, supports manual reordering, and does not change totals',()=>{
  const {s,ids}=seed()
  const [a,b,c]=ids
  for(const key of [b,c]) getItem(s,key).favorite=true
  const order=()=>checklist(s,day).map(i=>i.id)
  assert.deepEqual(order(),[b,c,a])
  reorder(s,day,a,-1)
  assert.deepEqual(order(),[b,c,a])
  reorder(s,day,c,-1)
  assert.deepEqual(order(),[c,b,a])
  toggle(s,c,day,today)
  assert.deepEqual(weeklyAgenda(s,day)[3].remaining.map(i=>i.id),[b,a])
  delete getItem(s,c).favorite
  assert.deepEqual(order(),[b,c,a])
  assert.deepEqual([...totals(s).get(day)],[c])
})
test('intervals, duration and favorites work with existing and new backups',()=>{
  const {s,ids}=seed()
  assert.deepEqual(parseBackup(backup(s)),s)
  const gym=getItem(s,ids[0])
  gym.timing={start:'08:05',end:'09:15'}
  gym.favorite=true
  getItem(s,ids[1]).timing={minutes:75}
  assert.deepEqual(parseBackup(backup(s)),s)
  assert.equal(timeLabel(gym.timing),'08:05–09:15')
  assert.equal(timeLabel({minutes:75}),'1 h 15 min')
  assert.equal(timeLabel({minutes:60}),'1 h')
  assert.equal(timeLabel({minutes:5}),'5 min')
  assert.equal(timeLabel(),'')
  for(const bad of [{minutes:-1},{minutes:0},{minutes:1441},{minutes:1.5},{minutes:'30'},
    {start:'10:00',end:'09:00'},{start:'20:00',end:'20:00'},{start:'11:77',end:'24:01'},
    {start:'05:00',end:'08:00',minutes:90},{}]) {
    assert.equal(timingValid(bad),false)
    gym.timing=bad
    assert.throws(()=>parseBackup(backup(s)))
  }
  delete gym.timing
  gym.favorite='true'
  assert.throws(()=>parseBackup(backup(s)))
})
test('daily count and linked history on the leap day',()=>{
  let {s,ids,goal}=seed()
  const [gym,read]=ids
  schedule(s,{item:gym,start:day,end:day,days:allDays})
  assert.equal(checklist(s,day).length,3)
  for(const [index,n,color,g,r] of [[-1,0,'#E9EDEB',false,false],[0,1,'#B9EACB',true,false],[1,2,'#78D39D',true,true],[2,3,'#36AB70',true,true],[0,2,'#78D39D',false,true]]) {
    if(index>=0) toggle(s,ids[index],day,today)
    const marks=totals(s).get(day)||new Set()
    assert.equal(marks.size,n)
    assert.equal(shade(n),color)
    assert.equal(marks.has(gym),g)
    assert.equal(marks.has(read),r)
    assert.equal(marks.has(goal.id),false)
  }
  s=parseBackup(backup(s))
  getItem(s,read).title='Books'
  assert.equal(checked(s,read,day),true)
  assert.equal(shade(4),'#187B4D')
  assert.equal(shade(9),shade(5))
  assert.equal(shade(5),'#0B4D33')
})
test('Gregorian alignment, leap years and year boundary',()=>{
  for(let y=1999;y<=2040;y++){
    const {days,columns}=calendar(y)
    assert.equal(days.length,validDay(y+'-02-29')?366:365)
    assert.equal(days[0].day,first(y))
    assert.equal(days.at(-1).day,last(y))
    assert.equal(days.at(-1).column+1,columns)
    for (const {day,row} of days) assert.equal(row,weekday(day))
  }
  assert.equal(calendar(2012).columns,54)
  assert.equal(shift('2024-12-31',1),'2025-01-01')
  assert.equal(shift('2024-03-31',1),'2024-04-01')
  assert.equal(shift('2024-11-03',1),'2024-11-04')
  assert.equal(localDay(new Date(2024,1,29,23,55)),day)
  assert.equal(suggest(2025,today),'2025-01-01')
  assert.equal(suggest(2024,today),today)
})
test('Monday routine, skip, re-add and changes from a date forward',()=>{
  const {s,goal}=seed(), item=goal.id
  const r={item,start:'2024-01-01',end:'2024-01-31',days:[0]}
  schedule(s,r)
  assert.deepEqual(preview(r),['2024-01-01','2024-01-08','2024-01-15','2024-01-22'])
  assert.equal(checklist(s,'2024-01-02').length,0)
  skip(s,item,'2024-01-08')
  assert.equal(checklist(s,'2024-01-08').length,0)
  schedule(s,{item,start:'2024-01-08',end:'2024-01-08',days:allDays})
  assert.equal(checklist(s,'2024-01-08').length,1)
  toggle(s,item,'2024-01-01',today)
  toggle(s,item,'2024-01-15',today)
  schedule(s,{...r,start:'2024-01-10',days:[2]},'2024-01-10')
  assert.equal(checklist(s,'2024-01-22').length,0)
  assert.equal(checklist(s,'2024-01-24').length,1)
  assert.equal(checked(s,item,'2024-01-01'),true)
  assert.equal(checked(s,item,'2024-01-15'),true)
  assert.throws(()=>schedule(s,{...r,end:'2025-01-01'}))
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('ordering, future restrictions, archive and fresh copy',()=>{
  const {s,ids,goal}=seed()
  reorder(s,day,ids[0],1)
  assert.equal(checklist(s,day)[1].id,ids[0])
  toggle(s,ids[0],day,'2024-02-28')
  assert.equal(s.completions.length,0)
  toggle(s,ids[0],day,today)
  goal.notes='Notes'
  copyPlan(s,2024)
  assert.equal(active(s,2025)[0].notes,'Notes')
  assert.notEqual(active(s,2025)[0].id,goal.id)
  assert.equal(checklist(s,'2025-02-28').length,0)
  assert.throws(()=>copyPlan(s,2024))
  archive(s,goal.id,today)
  assert.equal(active(s,2024).length,0)
  assert.equal(checked(s,ids[0],day),true)
  assert.deepEqual(parseBackup(backup(s)),s)
})
test('invalid backups fail before restore',()=>{
  for(const corrupt of [
    s=>s.items[1].parent='bad',s=>s.items.push(s.items[1]),s=>s.rules[0].end='2024-02-30',
    s=>s.completions.push({item:'unknown',date:day}),s=>s.rules[0].days=[7],s=>s.trackers.push({}),
    s=>s.items[0].id='"onclick',s=>s.completions.push(...s.completions)
  ]){
    const {s,ids}=seed()
    toggle(s,ids[0],day,today)
    corrupt(s)
    assert.throws(()=>parseBackup(backup(s)))
  }
})
test('serial writes, rollback and retry after interrupted edit',async()=>{
  const {s,ids}=seed()
  const writes=[]
  const ws=new Workspace({write:value=>new Promise((resolve,reject)=>writes.push({value,resolve,reject}))},s)
  const tick=()=>new Promise(r=>setImmediate(r))
  for(let n=0;n<5;n++) ws.change(d=>toggle(d,ids[0],day,today))
  assert.equal(writes.length,1)
  writes[0].resolve();await tick()
  ws.change(d=>getItem(d,ids[0]).title='Renamed')
  writes[1].reject(Error('Full'));await tick()
  assert.equal(ws.failure,'Full')
  assert.equal(getItem(ws.value,ids[0]).title,'Gym')
  assert.equal(totals(ws.value).get(day).size,1)
  ws.recover(true)
  writes[2].resolve();await tick()
  assert.equal(getItem(ws.committed,ids[0]).title,'Renamed')
  assert.equal(ws.pending,false)
})
