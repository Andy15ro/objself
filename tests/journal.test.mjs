import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,backup,parseBackup,writeEntry,noteLimit,addItem,schedule,toggle,allDays} from '../src/model.ts'
import {monthDays,stepMonth,inMonth,monthSummary,journalMatches,journalPage,completedNotes} from '../src/journal.ts'
import {Workspace} from '../src/storage.ts'
import {todayPage} from '../src/day.ts'

const today='2027-01-01'
const date='2024-02-29'
const line={date,score:9,note:'O plimbare pe malul lacului.\nAm citit 30 de pagini.'}
const view={date,list:false,query:''}

test('calendar aligns Mondays, leap years, the year boundary and the latest available day',()=>{
  assert.equal(monthDays(date).length,29)
  assert.equal(monthDays('2025-02-14').length,28)
  assert.equal(monthDays('2026-04-30').length,30)
  assert.equal(monthDays('2026-12-01').at(-1),'2026-12-31')
  assert.equal(stepMonth('2024-03-31',-1,today),date)
  assert.equal(stepMonth('2026-12-31',1,today),today)
  assert.equal(stepMonth(today,-1,today),'2026-12-01')
  assert.equal(stepMonth(today,1,today),today)
  assert.equal(stepMonth('1000-01-01',-1,today),'1000-01-01')
  assert.equal(inMonth(today,'bad',today),today)
  const html=journalPage(blank(),{...view,date:today},today)
  assert.match(html,/data-date="2027-01-01"\s+style="grid-column-start:5;/)
  assert.equal(html.match(/data-act="jr-day"/g).length,31)
  assert.equal(html.match(/data-act="jr-rate"/g).length,10)
  assert.equal(html.match(/tabindex="-1"\s+disabled/g).length,30)
})
test('one entry per date, editable score or text alone, average excludes unrated days',()=>{
  const s=blank()
  writeEntry(s,line,today)
  writeEntry(s,{...line,score:10},today)
  writeEntry(s,{date:'2024-02-01',score:1,note:''},today)
  writeEntry(s,{date:'2024-02-02',score:null,note:'Înot'},today)
  writeEntry(s,{date:today,score:2,note:''},today)
  assert.equal(s.journal.length,4)
  assert.equal(monthSummary(s,date).average,'5.5')
  assert.equal(monthSummary(s,today).average,'2.0')
  assert.equal(monthSummary(s,'2026-12-12').average,null)
  assert.equal(journalMatches(s,'LACULUI')[0].note,line.note)
  assert.equal(journalMatches(s,' înot ')[0].score,null)
  assert.equal(journalMatches(s,'2024-02').length,3)
  assert.deepEqual(journalMatches(s,'').map(entry=>entry.date),[today,date,'2024-02-02','2024-02-01'])
  writeEntry(s,{date,score:null,note:'  '},today)
  assert.equal(monthSummary(s,date).average,'1.0')
  assert.equal(journalMatches(s,'lacului').length,0)
  assert.deepEqual({...s,journal:[]},blank())
})
test('journal backup migration, exact score validation and escaped notes',()=>{
  const old=blank()
  delete old.journal
  assert.deepEqual(parseBackup(backup(old)),blank())
  const s=blank()
  const note='\n</textarea><img src=x onerror=alert(1)> & "citat"'
  writeEntry(s,{...line,note},today)
  assert.deepEqual(parseBackup(backup(s)),s)
  for(const list of [true,false]) {
    const html=journalPage(s,{...view,list},today)
    assert.doesNotMatch(html,/<img src=x/)
    assert.match(html,/&lt;\/textarea&gt;&lt;img/)
  }
  for(const score of [0,11,1.1,'9',false]) {
    assert.throws(()=>writeEntry(s,{...line,score},today))
    assert.throws(()=>parseBackup(backup({...s,journal:[{...line,score}]})))
  }
  for(const journal of [null,[line,line],[{...line,note:3}],[{...line,other:true}],
    [{...line,note:'x'.repeat(noteLimit+1)}],[{...line,date:'2026-02-29'}],[{date,score:null,note:''}]]) {
    assert.throws(()=>parseBackup(backup({...s,journal})))
  }
  assert.throws(()=>writeEntry(s,{...line,date:'2027-01-02'},today))
})
test('completed tasks are copied as plain text once without changing progress',()=>{
  const s=blank()
  for(const [i,title] of ['Walk','Read','Study'].entries()) {
    const goal=addItem(s,2024,'goal',i,title)
    schedule(s,{item:goal.id,start:date,end:date,days:allDays})
    if(i!==2) toggle(s,goal.id,date,today)
  }
  const before=structuredClone(s)
  assert.equal(completedNotes(s,date,''),'• Walk\n• Read')
  assert.equal(completedNotes(s,date,'• Walk'),'• Read')
  assert.equal(completedNotes(s,date,'• Walk\n• Read'),'')
  assert.equal(completedNotes(s,today,''),'')
  assert.deepEqual(s,before)
})
test('checklist links to the right date without exposing the private text or offering future ratings',()=>{
  const s=blank()
  writeEntry(s,line,today)
  const html=todayPage(s,date,today)
  assert.match(html,/data-act="jr-open" data-date="2024-02-29"/)
  assert.match(html,/9 \/ 10/)
  assert.doesNotMatch(html,/plimbare/)
  assert.doesNotMatch(todayPage(s,'2027-01-02',today),/jr-open/)
  assert.doesNotMatch(todayPage(s,date,today,true),/jr-open/)
})
test('delayed journal writes keep the latest draft through a failed sync and retry',async()=>{
  const staged=[],writes=[]
  const ws=new Workspace({
    stage:s=>staged.push(s),
    write:s=>new Promise((resolve,reject)=>writes.push({s,resolve,reject}))
  },blank())
  const tick=()=>new Promise(resolve=>setImmediate(resolve))
  ws.change(s=>writeEntry(s,line,today))
  ws.change(s=>writeEntry(s,{...line,note:'updated'},today),500)
  assert.equal(staged.at(-1).journal[0].note,'updated')
  assert.equal(writes.length,1)
  writes[0].reject(Error('Interrupted'))
  await tick()
  assert.equal(ws.pending,false)
  assert.equal(ws.value.journal.length,0)
  assert.equal(ws.retryValue.journal[0].note,'updated')
  ws.recover(true)
  writes[1].resolve()
  await tick()
  assert.equal(ws.committed.journal[0].note,'updated')
  assert.equal(ws.pending,false)
})
