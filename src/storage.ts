import { blank } from './model.ts'
import {upgrade} from './plus.ts'
import type { State } from './model.ts'

const keys = Object.keys(blank()) as (keyof State)[]
export interface Repository {
  read(): Promise<State>
  write(value: State): Promise<void>
  stage?(value: State, restore:boolean):void
  discard?():void
}

// One transaction for all collections, with an optimistic revision check
// so an older browser tab can't silently overwrite another tab's changes.
export async function connect(seed?:{id:string,value:State}):Promise<Repository> {
  const db = await new Promise<IDBDatabase>((resolve,reject)=>{
    const req=seed?indexedDB.open('objself-portable-'+seed.id,1):indexedDB.open('objself',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('workspace')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  })
  let revision=0
  db.onversionchange=()=>db.close()
  return {
    read:()=>new Promise((resolve,reject)=>{
      const tx=db.transaction('workspace','readonly')
      const table=tx.objectStore('workspace')
      const rows=keys.map(key=>[key,table.get(key)] as const)
      const rev=table.get('revision')
      tx.oncomplete=()=>{
        revision=rev.result || 0
        const value=revision ? Object.fromEntries(rows.map(([k,r])=>[k,r.result])) as State : seed?.value||blank()
        // Older databases may predate the undated week or journal.
        value.weekAct??=[]
        value.journal??=[]
        value.extras??=blank().extras
        upgrade(value)
        resolve(value)
      }
      tx.onabort=()=>reject(tx.error)
    }),
    write:(state)=>new Promise((resolve,reject)=>{
      const tx=db.transaction('workspace','readwrite')
      const table=tx.objectStore('workspace')
      const rev=table.get('revision')
      rev.onsuccess=()=>{
        if ((rev.result || 0)!==revision) {
          reject(Error('Another tab saved changes. Reload to see them.'))
          tx.abort()
          return
        }
        for(const key of keys) table.put(state[key],key)
        table.put(revision+1,'revision')
      }
      tx.oncomplete=()=>{ revision++; resolve() }
      tx.onabort=()=>reject(tx.error || Error('Write interrupted'))
    })
  }
}

// Only one write in flight. Consecutive edits coalesce in the next snapshot.
// A failure rolls *all* views back to the last commit and keeps the latest
// requested snapshot available until retry or dismissal.
export class Workspace {
  value:State
  committed:State
  pending=false
  private timer?:ReturnType<typeof setTimeout>
  private writing=false
  failure=''
  retryValue?:State
  repo:Repository
  onStatus:()=>void = ()=>{}
  onCommit:(value:State)=>void = ()=>{}
  private past:State[]=[]
  private future:State[]=[]
  private typing=0
  clearHistory(){
    this.past=[]
    this.future=[]
    this.typing=0
  }
  travel(redo=false){
    const from=redo?this.future:this.past,to=redo?this.past:this.future
    const target=from.at(-1)
    if(!target||this.failure)return false
    const prev=this.value
    this.replace(target,false,0,false)
    from.pop()
    to.push(prev)
    this.typing=0
    return true
  }
  constructor(repo:Repository,initial:State) {
    this.repo=repo
    this.value=this.committed=initial
  }
  change(fn:(draft:State)=>void,delay=0) {
    if(this.failure) return
    const draft=structuredClone(this.value)
    fn(draft)
    this.replace(draft,false,delay)
  }
  replace(value:State,restore=false,delay=0,record=true) {
    this.repo.stage?.(value,restore)
    if(restore)this.clearHistory()
    else if(record){
      if(!delay||!this.typing||Date.now()-this.typing>1200){
        this.past.push(this.value)
        if(this.past.length>20)this.past.shift()
      }
      this.typing=delay?Date.now():0
      this.future=[]
    }
    this.value=value
    // Only defer network writes. The cloud draft above is already on this device.
    if(this.timer!==undefined) clearTimeout(this.timer)
    this.timer=undefined
    if(delay && this.repo.stage) this.timer=setTimeout(()=>this.saveNow(),delay)
    if(!this.pending) {
      this.pending=true
      this.onStatus()
    }
    if(this.timer===undefined) this.saveNow()
  }
  saveNow() {
    if(this.timer!==undefined) clearTimeout(this.timer)
    this.timer=undefined
    if(this.pending && !this.writing) void this.flush()
  }
  private async flush() {
    this.writing=true
    try {
      while(this.committed!==this.value && this.timer===undefined) {
        const snapshot=this.value
        await this.repo.write(snapshot)
        this.committed=snapshot
        this.onCommit(snapshot)
      }
    } catch (e) {
      if(this.timer!==undefined) clearTimeout(this.timer)
      this.timer=undefined
      this.failure=e instanceof Error ? e.message : 'Storage unavailable.'
      this.retryValue=this.value
      this.value=this.committed
      this.clearHistory()
    } finally {
      this.writing=false
      this.pending=this.timer!==undefined
      this.onStatus()
    }
  }
  recover(retry:boolean) {
    const draft=this.retryValue
    this.failure=''
    this.retryValue=undefined
    if(retry && draft) this.replace(draft)
    else this.repo.discard?.()
  }
}
