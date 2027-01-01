import type {State} from './model.ts'
import {backup,parseBackup,uid} from './model.ts'
import {localDay} from './dates.ts'
const b64=(a:Uint8Array)=>{
  let raw=''
  for(let n=0;n<a.length;n+=16384)raw+=String.fromCharCode(...a.subarray(n,n+16384))
  return btoa(raw)
}
const bytes=(v:string)=>Uint8Array.from(atob(v),c=>c.charCodeAt(0))
const encode=(value:string)=>new TextEncoder().encode(value)
const random=(size:number)=>crypto.getRandomValues(new Uint8Array(size))
async function material(secret:string){
  return crypto.subtle.importKey('raw',encode(secret),'PBKDF2',false,['deriveKey','deriveBits'])
}
const kdf=(salt:Uint8Array)=>({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000})
const derive=async(secret:string,salt:Uint8Array)=>crypto.subtle.deriveKey(kdf(salt),await material(secret),
  {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
export async function encryptCopy(s:State,pass:string){
  if(pass.length<12)throw Error('Use at least 12 characters.')
  const salt=random(16),iv=random(12)
  const raw=backup(s)
  parseBackup(raw)
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(pass,salt),encode(raw))
  return JSON.stringify({format:'Objself protected',version:1,salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(data))})
}
export async function decryptCopy(raw:string,pass:string){
  try{
    const v=JSON.parse(raw)
    if(v.format!=='Objself protected'||v.version!==1)throw Error()
    const salt=bytes(v.salt),iv=bytes(v.iv)
    if(salt.length!==16||iv.length!==12)throw Error()
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await derive(pass,salt),bytes(v.data))
    return parseBackup(new TextDecoder().decode(plain))
  }catch{throw Error('Incorrect password or damaged backup. No changes were made.')}
}
const pinValue=async(pin:string,salt:string)=>b64(new Uint8Array(await crypto.subtle.deriveBits(kdf(bytes(salt)),await material(pin),256)))
export class ScreenLock{
  key:string
  active=false
  locked=false
  failures=0
  next=0
  last=Date.now()
  constructor(id:string){
    this.key='objself-lock:'+id
    try{this.active=!!localStorage.getItem(this.key)}catch{}
  }
  async check(pin:string){
    if(Date.now()<this.next)throw Error('Please wait a moment before trying again.')
    const v=JSON.parse(localStorage.getItem(this.key)||'null')
    if(!v||await pinValue(pin,v.salt)!==v.value){
      this.next=Date.now()+Math.min(60000,1000*2**this.failures++)
      throw Error('Incorrect PIN.')
    }
    this.failures=this.next=0
    this.last=Date.now()
  }
  async set(current:string,pin:string){
    if(this.active)await this.check(current)
    if(pin){
      if(!/^\d{6,12}$/.test(pin))throw Error('Use a PIN of 6–12 digits.')
      const salt=b64(random(16))
      const value=await pinValue(pin,salt)
      localStorage.setItem(this.key,JSON.stringify({salt,value}))
    }else localStorage.removeItem(this.key)
    this.active=!!pin;this.last=Date.now()
  }
}

export function endpoint(folder:string){
  const u=new URL(folder)
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Use an HTTPS folder URL without embedded credentials or parameters.')
  if(!u.pathname.endsWith('/'))u.pathname+='/'
  return u.href
}
type Connection={url:string,auth:string,pass:string}
export class Mirror{
  private connection?:Connection
  private timer?:number
  private pending?:State
  private running=false
  private abort?:AbortController
  private suffix=''
  last=0
  status=''
  get active(){return !!this.connection}
  get busy(){return this.active&&(this.running||!!this.pending)}
  connect(folder:string,user:string,token:string,pass:string){
    if(pass.length<12||!user||!token)throw Error('Complete the account and backup password fields.')
    const url=endpoint(folder)
    this.stop()
    this.connection={url,auth:'Basic '+b64(encode(user+':'+token)),pass}
    this.suffix=uid().slice(0,10)
  }
  stop(){
    this.abort?.abort()
    this.connection=undefined
    this.pending=undefined
    this.status=''
    this.last=0
    clearTimeout(this.timer)
  }
  queue(value:State){
    if(!this.active)return
    this.pending=value
    this.status='Waiting to back up…'
    clearTimeout(this.timer)
    this.timer=window.setTimeout(()=>void this.flush(),3500)
  }
  async flush(){
    if(!this.connection||!this.pending||this.running)return
    clearTimeout(this.timer)
    const conn=this.connection,s=this.pending
    this.pending=undefined
    this.running=true
    const controller=this.abort=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),45000)
    try{
      this.status='Saving encrypted copy…'
      const body=await encryptCopy(s,conn.pass)
      if(controller.signal.aborted||conn!==this.connection)return
      const name='Objself-'+localDay()+'-'+this.suffix+'.objself'
      const file=conn.url+name
      const init:RequestInit={credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,
        headers:{Authorization:conn.auth,'Content-Type':'application/octet-stream'}}
      const out=await fetch(file,{...init,method:'PUT',body})
      if(!out.ok)throw Error()
      const back=await fetch(file,init)
      if(!back.ok||await back.text()!==body)throw Error()
      await decryptCopy(body,conn.pass)
      if(this.connection!==conn)return
      this.last=Date.now()
      this.status='Verified · '+new Date(this.last).toLocaleString()
    }catch{
      if(this.connection===conn)this.status='Backup failed. Check folder permissions, CORS and connection.'
    }finally{
      clearTimeout(timeout)
      this.running=false
      if(this.pending)void this.flush()
    }
  }
}
