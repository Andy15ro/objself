import test from 'node:test'
import assert from 'node:assert/strict'
import { workspaceAPI } from '../server/workspace.mjs'
import { blank,backup,addItem,schedule,allDays,toggle,checked,writeEntry } from '../dist/model.js'
import { Cloud,SessionExpired,Outdated } from '../dist/cloud.js'
import { Workspace } from '../dist/storage.js'

// Emulate the Netlify Blobs contract, not the hosted access control layer.
function fixture(t) {
  const values=new Map()
  let serial=0
  const store={
    async getWithMetadata(key) {return values.get(key)??null},
    async getMetadata(key) {return values.get(key)??null},
    async setJSON(key,data,options) {
      const row=values.get(key)
      if(options.onlyIfNew && row || options.onlyIfMatch && options.onlyIfMatch!==row?.etag) return {modified:false}
      const etag=String(++serial)
      values.set(key,{etag,data,metadata:options.metadata})
      return {modified:true,etag}
    }
  }
  const origin='https://objself.example'
  let account='a'
  const send=(path,init={},source=origin)=>workspaceAPI(
    new Request(new URL(path,origin),{...init,headers:{...init.headers,origin:source}}),
    account,()=>store)
  t.mock.method(globalThis,'fetch',send)
  const drafts=new Map()
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(k,v)=>drafts.set(k,v),getItem:k=>drafts.get(k),removeItem:k=>drafts.delete(k),
    key:i=>Array.from(drafts.keys())[i],get length(){return drafts.size}
  }})
  t.after(()=>{
    if(original) Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  return {send,values,drafts,account:id=>account=id}
}
function plan(){
  const s=blank()
  const goal=addItem(s,2026,'goal',1,'Gym')
  schedule(s,{item:goal.id,start:'2026-01-01',end:'2026-12-31',days:allDays})
  s.preferences.visited=true
  return s
}
test('journal batches typing, keeps drafts and syncs edits and deletion without crossing accounts',async t=>{
  const f=fixture(t)
  const pc=new Cloud(),phone=new Cloud()
  const ws=new Workspace(pc,await pc.read())
  const date='2027-01-01'
  for(const note of ['A','Am','Am citit.']) {
    ws.change(s=>writeEntry(s,{date,note,score:8},date),500)
  }
  assert.equal(ws.pending,true)
  assert.equal(pc.revision,0)
  assert.equal(pc.drafts().length,0)
  await phone.read()
  assert.equal(phone.drafts()[0].value.journal[0].note,'Am citit.')
  ws.saveNow()
  await waitSaveFor(ws)
  assert.equal(pc.revision,1)
  assert.equal(f.drafts.size,0)
  const next=await phone.poll(()=>true)
  assert.deepEqual(next.journal,[{date,note:'Am citit.',score:8}])
  writeEntry(next,{date,note:'Seară frumoasă',score:9},date)
  await phone.write(next)
  const fresh=await pc.poll(()=>true)
  assert.deepEqual(fresh.journal,next.journal)
  f.account('b')
  assert.deepEqual((await new Cloud().read()).journal,[])
  f.account('a')
  const revised=new Workspace(pc,fresh)
  revised.change(s=>writeEntry(s,{date,note:'',score:null},date),10)
  await waitSaveFor(revised)
  assert.deepEqual((await phone.poll(()=>true)).journal,[])
  async function waitSaveFor(workspace) {
    while(workspace.pending) await new Promise(resolve=>setTimeout(resolve,2))
  }
})
test('PC → phone → PC sync, persistent reload, separate account',async t=>{
  const f=fixture(t)
  const pc=new Cloud(), phone=new Cloud()
  await pc.read()
  const initial=plan()
  initial.items[0].favorite=true
  initial.items[0].timing={start:'16:00',end:'17:10'}
  await pc.write(initial)
  const loaded=await phone.read()
  assert.deepEqual(initial,loaded)
  const id=loaded.items[0].id
  toggle(loaded,id,'2026-05-01','2026-05-02')
  await phone.write(loaded)
  assert.equal(await pc.poll(()=>false),undefined)
  const updated=await pc.poll(()=>true)
  assert(checked(updated,id,'2026-05-01'))
  assert.equal(updated.items[0].favorite,true)
  assert.equal(updated.items[0].timing.end,'17:10')
  assert.equal(await pc.poll(()=>true),undefined)
  assert.deepEqual(await new Cloud().read(),updated)
  f.account('b')
  assert.equal((await new Cloud().read()).items.length,0)
  await assert.rejects(()=>pc.write(initial),/account changed/)
  await assert.rejects(()=>pc.poll(()=>true),SessionExpired)
  f.account('a')
  assert.deepEqual(await new Cloud().read(),updated)
})
test('autosaved duration digits settle at 60 and 30 minutes on a second device',async t=>{
  fixture(t)
  const pc=new Cloud()
  await pc.read()
  const initial=plan()
  const goal=initial.items[0]
  for(const [slot,title] of ['Warm up','Practice'].entries())
    addItem(initial,2026,'action',slot,title,goal.id)
  const session=new Workspace(pc,initial)
  for(const [index,minutes] of [[1,6],[1,60],[2,3],[2,30]])
    session.change(s=>s.items[index].timing={minutes})
  while(session.pending) await new Promise(resolve=>setImmediate(resolve))
  assert.equal(session.failure,'')
  const phone=await new Cloud().read()
  assert.deepEqual(phone.items.slice(1).map(item=>item.timing),[{minutes:60},{minutes:30}])
})
test('Week-act syncs independently between devices including an overnight activity',async t=>{
  fixture(t)
  const pc=new Cloud(),phone=new Cloud()
  await pc.read()
  const s=plan(), original=structuredClone(s)
  s.weekAct=[
    {id:'sleep',title:'Sleep',item:'',timing:{start:'22:15',end:'06:10'},color:'#5799cc',days:allDays},
    {id:'gym',title:'',item:s.items[0].id,timing:{minutes:60},color:'#123abd',days:[0,3]}
  ]
  await pc.write(s)
  const loaded=await phone.read()
  assert.deepEqual(loaded,s)
  loaded.weekAct[0].timing.end='07:10'
  loaded.weekAct.pop()
  await phone.write(loaded)
  const updated=await pc.poll(()=>true)
  assert.deepEqual(updated,loaded)
  assert.deepEqual({...updated,weekAct:[]},original)
})
test('concurrent creates and edits have only one winner, losing draft can be recovered',async t=>{
  const f=fixture(t)
  const pc=new Cloud(),phone=new Cloud()
  await Promise.all([pc.read(),phone.read()])
  const initial=plan()
  const results=await Promise.allSettled([pc.write(initial),phone.write(initial)])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert(results.find(r=>r.status==='rejected').reason instanceof Outdated)
  const account=new Cloud()
  const session=new Workspace(account,await account.read())
  const other=new Cloud()
  const revised=await other.read()
  revised.items[0].title='Phone version'
  await other.write(revised)
  session.change(s=>s.items[0].title='PC version')
  while(session.pending) await new Promise(resolve=>setImmediate(resolve))
  assert.match(session.failure,/Another device/)
  assert.equal(session.committed.items[0].title,'Gym')
  assert.equal(f.drafts.size,1)
  const fresh=new Cloud()
  assert.equal((await fresh.read()).items[0].title,'Phone version')
  assert.equal(fresh.drafts()[0].value.items[0].title,'PC version')
  f.account('b')
  const unrelated=new Cloud()
  await unrelated.read()
  assert.deepEqual(unrelated.drafts(),[])
  session.recover(false)
  assert.equal(f.drafts.size,0)
})
test('rejects anonymous, cross-origin and invalid writes before changing stored records', async t=>{
  const f=fixture(t)
  const repo=new Cloud()
  f.account(null)
  await assert.rejects(()=>repo.read(),SessionExpired)
  f.account('a')
  const req={method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({owner:'a',backup:'bad',revision:0,restore:false})}
  assert.equal((await f.send('/',req,'https://other.example')).status,403)
  assert.equal((await f.send('/',req)).status,400)
  assert.equal((await f.send('/?snapshot=../other')).status,400)
  assert.equal((await f.send('/',{method:'DELETE'})).status,405)
  assert.equal(f.values.size,0)
})
test('daily snapshot, restore rollback copy and rapid saves',async t=>{
  const f=fixture(t)
  const repo=new Cloud()
  await repo.read()
  const initial=plan()
  await repo.write(initial)
  f.values.get('users/a').data.saved='2025-11-02T00:00:00Z'
  const w=new Workspace(repo,initial)
  for(let n=0;n<12;n++) w.change(s=>s.items[0].title='Title '+n)
  while(w.pending) await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.drafts.size,0)
  const before=await new Cloud().read()
  assert.equal(before.items[0].title,'Title 11')
  w.replace(blank(),true)
  while(w.pending) await new Promise(resolve=>setImmediate(resolve))
  assert.equal((await new Cloud().read()).items.length,0)
  const list=await repo.history()
  assert.deepEqual(await repo.snapshot('before-restore'),before)
  assert.equal(list.length,2)
  assert.equal(backup(await repo.snapshot(list.find(r=>r.name.startsWith('day-')).name)),backup(initial))
})
