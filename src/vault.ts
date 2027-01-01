import {backup,parseBackup,uid} from './model.ts'
import type {State} from './model.ts'
import {localDay} from './dates.ts'

export type Version={stamp:number,raw:string,label:string}
type Folder=FileSystemDirectoryHandle & {
  queryPermission(options:{mode:string}):Promise<string>
  requestPermission(options:{mode:string}):Promise<string>
}
type PickerWindow=Window & {showDirectoryPicker?:(options:{mode:string})=>Promise<FileSystemDirectoryHandle>}
export const folderSupported=()=>typeof (window as PickerWindow).showDirectoryPicker==='function'
let db:Promise<IDBDatabase>|undefined
function database(){
  return db??=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('objself-recovery',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('copies')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
export async function device<T>(key:string,update?:(old:T|undefined)=>T|undefined):Promise<T|undefined>{
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('copies',update?'readwrite':'readonly')
    const table=tx.objectStore('copies')
    const req=table.get(key)
    let result:T|undefined
    req.onsuccess=()=>{
      result=req.result
      if(update){
        result=update(result)
        if(result===undefined) table.delete(key)
        else table.put(result,key)
      }
    }
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(tx.error)
  })
}

export function versions(old:Version[]=[],next:Version){
  if(old[0]?.raw===next.raw && next.label!=='Before restore') return old
  // Coalesce a burst of keystrokes, but keep the first version and the
  // snapshot immediately before a restore.
  const replace=old.length>1 && next.label===old[0].label && next.label==='Edit' &&
    next.stamp-old[0].stamp<15000 && localDay(new Date(next.stamp))===localDay(new Date(old[0].stamp))
  const rows=[next,...old.slice(replace?1:0)]
  const dates=new Set<string>()
  return rows.filter((v,i)=>{
    const day=localDay(new Date(v.stamp))
    const keep=!dates.has(day) && dates.size<14
    dates.add(day)
    return i<24 || keep || (v.label==='Before restore' && i===rows.findIndex(r=>r.label==='Before restore'))
  })
}
const seedTag='<script id="seed" type="application/json">'
const marker=seedTag+'</script>'
// Read the JSON payload only. No script from an imported file is executed.
export function readCopy(raw:string):State{
  if(!raw.trimStart().startsWith('<')) return parseBackup(raw)
  const at=raw.indexOf(seedTag)
  const end=raw.indexOf('</script>',at)
  if(at<0||end<0) throw Error('Missing portable data')
  const seed=JSON.parse(raw.slice(at+seedTag.length,end))
  if(typeof seed?.raw!=='string') throw Error('Missing portable data')
  return parseBackup(seed.raw)
}
export function portable(template:string,value:State){
  if(!template.includes(marker)) throw Error('Invalid offline app')
  const raw=backup(value)
  parseBackup(raw)
  // Keep arbitrary journal text out of HTML parsing, including </script>.
  const content=JSON.stringify({id:uid(),raw}).replaceAll('<','\\u003c')
  const file=template.replace(marker,()=>seedTag+content+'</script>')
  readCopy(file)
  return file
}
export async function template(){
  const response=await fetch('./rescue.html')
  const html=await response.text()
  if(!response.ok || !html.includes('<script id="seed" type="application/json"></script>')) throw Error('Missing recovery app')
  return html
}
async function writeFile(folder:Folder,name:string,raw:string){
  const file=await folder.getFileHandle(name,{create:true})
  const stream=await file.createWritable()
  try {await stream.write(raw);await stream.close()}
  catch(error){await stream.abort().catch(()=>{});throw error}
  if(await (await file.getFile()).text()!==raw) throw Error('File verification failed')
}
export async function saveFolder(folder:Folder,value:State,now=new Date(),checkpoint=''){
  const raw=backup(value)
  parseBackup(raw)
  // Each day has its own file. Never touch another day's copy.
  await writeFile(folder,'Objself-'+localDay(now)+(checkpoint?'-'+checkpoint+'-'+uid().slice(0,8):'')+'.json',raw)
}
export class Vault {
  key:string
  folder?:Folder
  status=''
  warning=''
  last=0
  private timer?:number
  private waiting?:State
  busy=false
  private chain=Promise.resolve()
  constructor(key:string){this.key=key}
  async open(){
    this.folder=await device<Folder>('folder:'+this.key)
    this.last=await device<number>('stamp:'+this.key)||0
  }
  async list(){return await device<Version[]>('history:'+this.key)||[]}
  async clear(){await device('history:'+this.key,()=>undefined)}
  record(value:State,label='Edit'){
    const next={stamp:Date.now(),label,raw:backup(value)}
    void device<Version[]>('history:'+this.key,old=>versions(old,next))
      .catch(()=>this.warning='Device history unavailable. Download a copy.')
    if(this.folder && label==='Before restore'){
      this.waiting=undefined
      clearTimeout(this.timer)
      void this.save(value,false,'before-restore')
    }else if(this.folder){
      clearTimeout(this.timer)
      this.waiting=value
      this.timer=window.setTimeout(()=>this.flush(),1000)
    }
  }
  flush(){
    clearTimeout(this.timer)
    if(this.waiting) void this.save(this.waiting)
    this.waiting=undefined
  }
  get pending(){return this.busy||!!this.waiting}
  async choose(value:State){
    const parent=await (window as PickerWindow).showDirectoryPicker!({mode:'readwrite'})
    const folder=await parent.getDirectoryHandle('Objself-'+uid().slice(0,8),{create:true}) as Folder
    await device('folder:'+this.key,()=>folder)
    this.folder=folder
    await this.save(value,true,'initial')
    if(!this.status) await this.save(value)
  }
  async disconnect(){
    clearTimeout(this.timer)
    this.waiting=undefined
    this.folder=undefined
    this.status=''
    await device('folder:'+this.key,()=>undefined)
  }
  async allow(value:State){
    if(await this.folder?.requestPermission({mode:'readwrite'})==='granted') await this.save(value,true)
    else this.status='Folder permission needed'
  }
  save(value:State,includeApp=false,checkpoint=''){
    const folder=this.folder
    this.busy=true
    const task=this.chain.then(async()=>{
      if(!folder || folder!==this.folder) return
      if(await folder.queryPermission({mode:'readwrite'})!=='granted'){
        this.status='Folder permission needed'
        return
      }
      this.status='Writing backup…'
      await saveFolder(folder,value,new Date(),checkpoint)
      this.last=Date.now()
      await device('stamp:'+this.key,()=>this.last)
      this.status=''
      if(includeApp) {
        try {await writeFile(folder,'Objself-rescue.html',await template())}
        catch {this.status='JSON saved. Download the portable app separately.'}
      }
    }).catch(()=>{this.status='Backup failed. Check folder access and free space.'})
    this.chain=task
    void task.then(()=>{if(this.chain===task)this.busy=false})
    return task
  }
}
