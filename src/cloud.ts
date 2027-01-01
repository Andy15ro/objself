import type {Repository} from './storage.ts'
import {blank,parseBackup,uid} from './model.ts'
import type {State} from './model.ts'
import { device } from './vault.ts'

type Pending={owner:string,revision:number,restore:boolean,backup:string,stamp:number}
type Entry={owner:string,revision:number,backup:string|null,unchanged?:boolean,saved?:string}
type Recovery={name:string,saved:string}
export class SessionExpired extends Error {}
export class Outdated extends Error {}
export class Unavailable extends Error {}
type Cache=Pending & {dirty:boolean,token:string}
const deviceKey='trusted-device'

// Keep each tab's interrupted writes separate. A pending edit never overwrites
// the account's latest revision without a successful conditional save.
export class Cloud implements Repository {
  owner=''
  revision=0
  stale=false
  sessionExpired=false
  lastSaved=''
  trusted=false
  offline=false
  queued=false
  cacheIssue=false
  private token=''
  private reconnecting?:Promise<void>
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
    }).catch(()=>{throw new Unavailable('Cannot reach the sync service.')})
    if(res.status===401 || res.status===403 || res.type==='opaqueredirect') {
      this.sessionExpired=true
      throw new SessionExpired(res.status===403?'Your account changed. Please sign in again.':'Sign in again to sync your account.')
    }
    if(res.status>=500 || res.status===429 || res.status===404) throw new Unavailable('The sync service is unavailable.')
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
  private async cache(value:State,dirty:boolean,restore=false,enable=false){
    if(!this.trusted && !enable) return
    const row:Cache={owner:this.owner,revision:this.revision,dirty,restore,token:uid(),stamp:Date.now(),
      backup:JSON.stringify({format:'Objself',version:1,data:value})}
    const result=await device<Cache>(deviceKey,old=>{
      if(!enable && (!old || old.owner!==this.owner)) return old
      if(old?.dirty && old.token!==this.token) return old
      if(old?.owner===this.owner && old.revision>this.revision) return old
      return row
    })
    if(result?.token!==row.token) throw Error('Offline copy changed in another tab. Reload before editing.')
    this.token=row.token
    this.cacheIssue=false
    this.trusted=true
  }
  async trust(value:State){
    if(this.trusted){
      if(this.queued) throw Error('Sync offline edits first.')
      const left=await device<Cache>(deviceKey,old=>old?.dirty || old?.owner!==this.owner?old:undefined)
      if(left) throw Error('Offline edits are pending in another tab.')
      this.trusted=false
      this.cacheIssue=false
      return
    }
    await this.cache(value,false,false,true)
  }
  async read():Promise<State> {
    const cached=typeof indexedDB==='undefined'?undefined:await device<Cache>(deviceKey).catch(()=>undefined)
    let initial:Entry
    try {initial=await this.request()}
    catch(error){
      if(!(error instanceof Unavailable) || !cached) throw error
      this.offline=true
      initial=cached
    }
    if(cached && cached.owner===initial.owner){
      this.trusted=true
      this.token=cached.token
      if(cached.dirty || this.offline){
        this.owner=cached.owner
        this.revision=cached.revision
        this.queued=cached.dirty
        this.staged=cached.dirty?cached:undefined
        return parseBackup(cached.backup)
      }
    }
    const value=initial.revision===0?blank():parseBackup(initial.backup!)
    this.owner=initial.owner
    this.revision=initial.revision
    this.lastSaved=initial.saved||''
    if(cached && cached.owner===this.owner && cached.revision>initial.revision){
      // A host reset must never replace a newer device copy with an empty plan.
      this.stale=true
      this.revision=cached.revision
      return parseBackup(cached.backup)
    }
    await this.cache(value,false).catch(()=>this.cacheIssue=true)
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
    if(this.reconnecting) await this.reconnecting.catch(()=>{})
    const restore=!!this.staged?.restore
    if(this.stale) throw new Outdated('Cloud version changed. Save a portable copy before reloading.')
    try {
      if(this.queued) throw new Unavailable()
      await this.upload(value,restore)
      this.offline=false
      await this.cache(value,false).catch(()=>this.cacheIssue=true)
    }catch(error){
      if(!(error instanceof Unavailable) || !this.trusted || this.sessionExpired) throw error
      await this.cache(value,true,restore)
      this.offline=this.queued=true
      // The durable queue now holds this version. Do not retain duplicate
      // recovery drafts across reloads or remove a newer edit in flight.
      if(this.staged?.backup===JSON.stringify({format:'Objself',version:1,data:value})){
        try {localStorage.removeItem(this.key())}catch{}
      }
    }
  }
  private async upload(value:State,restore:boolean) {
    const serial=this.serial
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
    if(this.queued){
      if(!ready() || this.reconnecting || this.stale) return
      const pending=this.staged!
      this.reconnecting=(async()=>{
        const row:Entry=await this.request('?since='+this.revision)
        if(!ready() || this.staged!==pending) return
        if(row.revision!==this.revision && (row.revision!==this.revision+1 || row.backup!==pending.backup)) {
          this.stale=true
          throw new Outdated('Offline and account versions differ.')
        }
        const value=parseBackup(pending.backup)
        if(row.revision===this.revision) await this.upload(value,pending.restore)
        else {this.revision=row.revision;this.lastSaved=row.saved!;this.discard()}
        this.queued=this.offline=false
        await this.cache(value,false).catch(()=>this.cacheIssue=true)
      })()
      try {await this.reconnecting} finally {this.reconnecting=undefined}
      return
    }
    const serial=this.serial
    const before=this.revision
    const row:Entry=await this.request('?since='+before)
    this.offline=false
    if(row.unchanged || row.revision<=before || serial!==this.serial || this.revision!==before || !ready()) return
    const value=parseBackup(row.backup!)
    this.revision=row.revision
    this.lastSaved=row.saved!
    this.stale=false
    void this.cache(value,false).catch(()=>this.cacheIssue=true)
    return value
  }
  async history():Promise<Recovery[]> {
    return (await this.request('?snapshot=list')).snapshots
  }
  async useAccount(){
    // Called only after explicit confirmation and a user-requested export.
    const row:Entry=await this.request()
    if(row.revision===0) throw Error('Account is empty. Keep your local copy.')
    const value=parseBackup(row.backup!)
    const previous=this.revision
    this.revision=row.revision
    try {await this.cache(value,false)}
    catch(error){this.revision=previous;throw error}
    this.discard()
    this.stale=this.queued=this.offline=false
    return value
  }
  async snapshot(name:string):Promise<State> {
    const row:Entry=await this.request('?snapshot='+encodeURIComponent(name))
    return parseBackup(row.backup!)
  }
}
