import type {Repository} from './storage.ts'
import {blank,parseBackup,uid} from './model.ts'
import type {State} from './model.ts'

type Pending={owner:string,revision:number,restore:boolean,backup:string,stamp:number}
type Entry={owner:string,revision:number,backup:string|null,unchanged?:boolean,saved?:string}
type Recovery={name:string,saved:string}
export class SessionExpired extends Error {}
export class Outdated extends Error {}

// Keep each tab's interrupted writes separate. A pending edit never overwrites
// the account's latest revision without a successful conditional save.
export class Cloud implements Repository {
  owner=''
  revision=0
  stale=false
  sessionExpired=false
  lastSaved=''
  private serial=0
  private staged?:Pending
  private tab:string
  private endpoint='/api/workspace'
  constructor(){
    this.tab=uid()
  }
  private prefix(){return 'objself-draft:'+encodeURIComponent(this.owner)+':'}
  private key(){return this.prefix()+this.tab}
  private async request(suffix='',body?:string) {
    const res=await fetch(this.endpoint+suffix,{
      method:body?'PUT':'GET',body,
      headers:body?{'Content-Type':'application/json'}:{},
      cache:'no-store',credentials:'same-origin',redirect:'manual',
      signal:AbortSignal.timeout(15000)
    })
    if(res.status===401 || res.type==='opaqueredirect') {
      this.sessionExpired=true
      throw new SessionExpired('Sign in again to sync your account.')
    }
    if(!res.headers.get('content-type')?.includes('application/json')) throw Error('The sync service is unavailable.')
    const response=await res.json()
    if(res.status===409) {
      this.stale=true
      throw new Outdated('Another device saved changes. Download your edits, then load the current version.')
    }
    if(!res.ok) throw Error(response.error||'Sync failed.')
    if(!response.owner || (this.owner && this.owner!==response.owner)) {
      this.sessionExpired=true
      throw new SessionExpired('Your account changed. Please sign in again.')
    }
    this.sessionExpired=false
    return response
  }
  async read():Promise<State> {
    const initial:Entry=await this.request()
    const value=initial.revision===0?blank():parseBackup(initial.backup!)
    this.owner=initial.owner
    this.revision=initial.revision
    this.lastSaved=initial.saved||''
    return value
  }
  stage(value:State,restore:boolean) {
    this.serial++
    this.staged={owner:this.owner,revision:this.revision,restore:restore||!!this.staged?.restore,
      backup:JSON.stringify({format:'Objself',version:1,data:value}),stamp:Date.now()}
    this.persistDraft()
  }
  private persistDraft() {
    try {
      if(this.staged) localStorage.setItem(this.key(),JSON.stringify(this.staged))
      else localStorage.removeItem(this.key())
    } catch { /* The in-memory retry and JSON export still work without browser storage. */ }
  }
  discard(){
    this.staged=undefined
    this.persistDraft()
  }
  drafts() {
    const entries:{key:string,stamp:number,value:State}[]=[]
    try {
      for(let i=0;i<localStorage.length;i++) {
        const key=localStorage.key(i)!
        if(!key.startsWith(this.prefix()) || key===this.key()) continue
        try {
          const draft:Pending=JSON.parse(localStorage.getItem(key)!)
          if(draft.owner===this.owner) entries.push({key,stamp:draft.stamp,value:parseBackup(draft.backup)})
        } catch { /* A damaged draft must not prevent cloud access. */ }
      }
    } catch { /* Private storage may be disabled. */ }
    return entries.sort((a,b)=>b.stamp-a.stamp)
  }
  async write(value:State) {
    const serial=this.serial
    const restore=!!this.staged?.restore
    const data=JSON.stringify({format:'Objself',version:1,data:value})
    const row:Entry=await this.request('',JSON.stringify({owner:this.owner,revision:this.revision,restore,backup:data}))
    if(row.revision!==this.revision+1) throw Error('Unable to verify this save.')
    this.revision=row.revision
    this.lastSaved=row.saved!
    if(serial===this.serial) this.discard()
    else if(this.staged) {
      this.staged.revision=this.revision
      if(restore) this.staged.restore=false
      this.persistDraft()
    }
  }
  async poll(ready:()=>boolean) {
    const serial=this.serial
    const before=this.revision
    const row:Entry=await this.request('?since='+before)
    if(row.unchanged || row.revision<=before || serial!==this.serial || this.revision!==before || !ready()) return
    const value=parseBackup(row.backup!)
    this.revision=row.revision
    this.lastSaved=row.saved!
    this.stale=false
    return value
  }
  async history():Promise<Recovery[]> {
    return (await this.request('?snapshot=list')).snapshots
  }
  async snapshot(name:string):Promise<State> {
    const row:Entry=await this.request('?snapshot='+encodeURIComponent(name))
    return parseBackup(row.backup!)
  }
}
