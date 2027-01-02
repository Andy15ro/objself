import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {runInNewContext} from 'node:vm'
import {parseBackup,backup,blank,addItem,writeEntry} from '../dist/model.js'
import {Cloud,SessionExpired,Outdated} from '../dist/cloud.js'
import {portable,readCopy,saveFolder,versions} from '../dist/vault.js'

const today='2027-01-03'
function sample(){
  const s=blank()
  s.preferences.visited=true
  addItem(s,2027,'goal',1,'Learn offline')
  writeEntry(s,{date:today,score:10,note:'Bună </script><script>bad()</script> $&'},today)
  return s
}
test('portable HTML preserves all data and runs with no host or account',async()=>{
  const shell=await readFile('dist/rescue.html','utf8')
  const s=sample()
  const html=portable(shell,s)
  assert.deepEqual(readCopy(html),s)
  assert.deepEqual(readCopy(backup(s)),s)
  assert.throws(()=>readCopy('<html><script>bad()</script></html>'))
  assert.throws(()=>readCopy(shell))
  assert(!html.includes('data-cloud="true"'))
  assert(!html.includes('<script>bad()'))
  assert(!html.includes('src="./app.js"'))
  const seed=JSON.parse(html.match(/<script id="seed" type="application\/json">(.*?)<\/script>/s)[1])
  assert.deepEqual(parseBackup(seed.raw),s)
  const {imports}=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/s)[1])
  // Link and execute the exact modules embedded in the exported HTML in a
  // separate VM. No external modules, fetch, localStorage or IndexedDB.
  const runner=`
    const vm=require('node:vm')
    const {imports,seed}=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
    const handlers={},app={innerHTML:''},sheet={addEventListener(){},replaceChildren(){},open:false,close(){this.open=false},
      setAttribute(){},showModal(){this.open=true},querySelector:()=>null}
    const context=vm.createContext({
      console,crypto,structuredClone,setInterval(){},clearTimeout(){},
      FormData:class{constructor(form){return form.values}},
      window:{addEventListener(){},scrollTo(){}},navigator:{},matchMedia:()=>({addEventListener(){}}),
      document:{documentElement:{dataset:{},cloneNode:()=>({querySelector:()=>({}),outerHTML:'<html></html>'})},querySelectorAll:()=>[],addEventListener(k,v){handlers[k]=v},
        body:{classList:{contains:()=>false,remove(){}}},
        querySelector:q=>q==='#app'?app:q==='#sheet'?sheet:q==='#seed'?{textContent:JSON.stringify(seed)}:q==='#tooltip'?{}:null}
    })
    const modules=new Map(Object.entries(imports).map(([name,url])=>[name,
      new vm.SourceTextModule(Buffer.from(url.split(',')[1],'base64').toString(),{context,identifier:name})]))
    const root=modules.get('objself/app.js')
    root.link(name=>modules.get(name)).then(()=>root.evaluate()).then(()=>setImmediate(()=>{
      if(!app.innerHTML.includes('Learn offline')||!app.innerHTML.includes('Temporary workspace')) {
        console.error(app.innerHTML.slice(0,200));process.exitCode=1
      }
      const click=(act,info={})=>handlers.click({target:{closest:()=>({dataset:{act,...info}})}})
      const nav=page=>click('nav',{page})
      click('theme')
      if(context.document.documentElement.dataset.dark!=='true')throw Error('Dark mode failed')
      click('theme')
      if(context.document.documentElement.dataset.dark!=='false')throw Error('Light mode failed')
      for(const page of ['today','journal','weekact','plan','progress','insights','review','focus','ideas','smart','audit','life','explore','home']){
        nav(page)
        if(!app.innerHTML.includes('<main class="'+page+'">'))throw Error('Missing view '+page)
      }
      for(const id of ['live','tree','dna','vision','weeks','wrapped','money']){
        click('x-tab',{id})
        if(!app.innerHTML.includes('<main class="explore">')||app.innerHTML.includes('d="undefined"'))throw Error('Missing panel '+id)
      }
      click('settings')
      if(!sheet.innerHTML.includes('Restore from backup')) throw Error('Missing restore action')
      nav('life')
      for(const [id,title] of ['Life Balance','Year in Pixels','Milestones','Bad habits','Levels & rewards'].entries()){
        click('z-tab',{id:String(id)})
        if(!app.innerHTML.includes(title))throw Error('Missing view '+title)
      }
      nav('ideas')
      handlers.submit({preventDefault(){},target:{id:'idea',matches:()=>true,dataset:{},values:new Map([['text','Offline edit'],['category','Idea']])}})
      if(!app.innerHTML.includes('Offline edit'))throw Error('Offline edit failed')
    }))
  `
  const result=spawnSync(process.execPath,['--experimental-vm-modules','-e',runner],
    {input:JSON.stringify({seed,imports}),encoding:'utf8',timeout:10000,windowsHide:true})
  assert.equal(result.status,0,result.stderr)
})
test('folder snapshots are dated, read back and restored independently',async()=>{
  const files=new Map()
  const folder={async getFileHandle(name){return {
    async createWritable(){return {write:async data=>files.set(name,data),close:async()=>{}}},
    getFile:async()=>({text:async()=>files.get(name)})
  }}}
  const s=sample()
  await saveFolder(folder,s,new Date(2027,0,3))
  const original=structuredClone(s)
  await saveFolder(folder,s,new Date(2027,0,4),'before-restore')
  s.journal[0].note='Changed'
  await saveFolder(folder,s,new Date(2027,0,4))
  assert.equal(files.size,3)
  assert.deepEqual(parseBackup([...files].find(([name])=>name.includes('-before-restore-'))[1]),original)
  assert.deepEqual(parseBackup(files.get('Objself-2027-01-03.json')),original)
  assert.deepEqual(parseBackup(files.get('Objself-2027-01-04.json')),s)
  s.extras.order=[]
  await assert.rejects(saveFolder(folder,s,new Date(2027,0,4)))
  assert.equal(parseBackup(files.get('Objself-2027-01-04.json')).journal[0].note,'Changed')
})
test('device history groups typing and retains daily checkpoints',()=>{
  let v=[]
  for(let n=0;n<40;n++) v=versions(v,{raw:String(n),stamp:10000+n,label:'Edit'})
  assert.deepEqual(v.map(r=>r.raw),['39','0'])
  for(let n=1;n<80;n++) v=versions(v,{raw:'day'+n,stamp:n*86400000,label:'Opened'})
  assert.equal(v[0].raw,'day79')
  assert(v.length<=38)
})
test('only app assets are cached and a host outage returns a usable shell',async()=>{
  const listeners={},entries=new Map(),base='https://private.test/'
  let online=true
  const self={location:{href:base+'sw.js'},addEventListener:(type,fn)=>listeners[type]=fn,async skipWaiting(){}}
  const cache={put:async(k,v)=>entries.set(k,v),match:async k=>entries.get(k)}
  const fetch=async url=>{
    if(!online) throw Error('Host outage')
    return new Response(await readFile('dist/'+url.slice(base.length)))
  }
  runInNewContext(await readFile('dist/sw.js','utf8'),{self,URL,Response,fetch,caches:{open:async()=>cache}})
  let install
  listeners.install({waitUntil:promise=>install=promise})
  await install
  online=false
  function get(path,method='GET'){
    let response
    listeners.fetch({request:{url:base+path,method},respondWith:promise=>response=promise})
    return response
  }
  assert.equal(get('api/workspace'),undefined)
  assert.equal(get('login'),undefined)
  assert.equal(get('index.html','PUT'),undefined)
  assert.equal(get('api/workspace?since=1'),undefined)
  assert.match(await (await get('')).text(),/app.js/)
  assert.match(await (await get('rescue.html')).text(),/importmap/)
  for(const size of [192,512]){
    const png=Buffer.from(await (await get('icon-'+size+'.png')).arrayBuffer())
    assert.equal(png.readUInt32BE(16),size)
    assert.equal(png.readUInt32BE(20),size)
  }
})
test('trusted device handles outage, queued restart, account change and conflicting saves',async t=>{
  const data=new Map()
  const db={transaction(){
    const table={get(key){
      const req={result:structuredClone(data.get(key))}
      queueMicrotask(()=>{req.onsuccess();tx.oncomplete()})
      return req
    },put(v,k){data.set(k,structuredClone(v))},delete(k){data.delete(k)}}
    const tx={objectStore:()=>table}
    return tx
  }}
  globalThis.indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req}}
  t.after(()=>delete globalThis.indexedDB)
  let mode='online',revision=1,current=sample(),writes=0
  t.mock.method(globalThis,'fetch',async(_,init)=>{
    if(mode==='down') throw Error('Host unavailable')
    if(mode==='blocked') return new Response('',{status:401})
    if(init.body){
      const body=JSON.parse(init.body)
      assert.equal(body.revision,revision)
      current=parseBackup(body.backup)
      writes++
      revision++
    }
    return Response.json({owner:mode==='other'?'second':'first',revision,backup:backup(current)})
  })
  const pc=new Cloud()
  const s=await pc.read()
  await pc.trust(s)
  mode='down'
  const first=new Cloud()
  const offline=await first.read()
  assert.deepEqual(offline,s)
  offline.journal[0].note='Written without Netlify'
  first.stage(offline,false)
  await first.write(offline)
  const reopen=new Cloud()
  assert.deepEqual(await reopen.read(),offline)
  assert.equal(reopen.queued,true)
  mode='blocked'
  await assert.rejects(new Cloud().read(),SessionExpired)
  mode='other'
  await assert.rejects(reopen.poll(()=>true),SessionExpired)
  assert.equal(writes,0)
  mode='online'
  await reopen.poll(()=>true)
  assert.deepEqual(current,offline)
  assert.equal(reopen.queued,false)
  assert.equal(writes,1)
  mode='down'
  const next=structuredClone(offline)
  next.journal[0].note='PC during second outage'
  reopen.stage(next,false)
  await reopen.write(next)
  mode='online'
  current.journal[0].note='Phone edit'
  revision++
  await assert.rejects(reopen.poll(()=>true),Outdated)
  assert.equal(writes,1)
  assert.equal((await new Cloud().read()).journal[0].note,'PC during second outage')
  assert.equal((await reopen.useAccount()).journal[0].note,'Phone edit')
  await reopen.trust(current)
  mode='down'
  await assert.rejects(new Cloud().read(),/Cannot reach/)
})
