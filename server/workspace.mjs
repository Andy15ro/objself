import { parseBackup } from '../dist/model.js'

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const json=(data,status=200)=>Response.json(data,{status,headers})
const fail=(status,error)=>json({error},status)
const limit=1_800_000
const dataKey=owner=>'users/'+encodeURIComponent(owner)
const slotName=(slot)=>/^day-[0-6]$|^before-restore$/.test(slot)

export async function workspaceAPI(request, owner, openStore) {
  // Identity is supplied only by the hosting runtime. A browser never gets
  // to choose a storage key, even if it submits someone else's user ID.
  if (!owner || typeof owner!=='string') return fail(401,'Sign in to your account.')
  const url=new URL(request.url)
  if(request.method!=='GET' && request.method!=='PUT') return fail(405,'Unsupported method.')
  if(request.method==='PUT' && (request.headers.get('origin')!==url.origin ||
    request.headers.get('content-type')?.split(';')[0]!=='application/json')) {
    return fail(403,'Invalid request origin or content type.')
  }
  const key=dataKey(owner)
  try {
    const store=openStore()
    if(request.method==='GET'){
      const slot=url.searchParams.get('snapshot')
      if(slot==='list') {
        const slots=['before-restore',...Array.from({length:7},(_,i)=>'day-'+i)]
        const snapshots=await Promise.all(slots.map(async name=>{
          const row=await store.getMetadata(key+'/'+name)
          return row && {name, saved:row.metadata.saved}
        }))
        return json({owner,snapshots:snapshots.filter(Boolean).sort((a,b)=>b.saved.localeCompare(a.saved))})
      }
      if(slot!==null && !slotName(slot)) return fail(400,'Unknown backup.')
      const row=await store.getWithMetadata(slot?key+'/'+slot:key,{type:'json'})
      if(slot && !row) return fail(404,'Backup unavailable.')
      if(!row) return json({owner,revision:0,backup:null})
      if(!slot && String(row.data.revision)===url.searchParams.get('since')) {
        return json({owner,revision:row.data.revision,unchanged:true})
      }
      return json({owner,...row.data})
    }

    if(Number(request.headers.get('content-length'))>limit) return fail(413,'Backup too large.')
    const raw=await request.text()
    if(new TextEncoder().encode(raw).length>limit) return fail(413,'Backup too large.')
    let input
    try {
      input=JSON.parse(raw)
      if(!Number.isSafeInteger(input.revision) || input.revision<0 ||
        typeof input.backup!=='string' || typeof input.restore!=='boolean') throw Error()
      parseBackup(input.backup)
    } catch {return fail(400,'Invalid workspace data.')}
    if(input.owner!==owner) return fail(403,'Your account changed. Reload this page.')

    const current=await store.getWithMetadata(key,{type:'json'})
    const revision=current?.data.revision??0
    if(revision!==input.revision) return fail(409,'Another device has saved changes.')
    const now=new Date()
    const saved=now.toISOString()
    if(current) {
      // Preserve the last save before a replacement and the previous day's
      // state on first change each day. Fail closed if backup creation fails.
      const options={metadata:{saved:current.data.saved}}
      if(input.restore) await store.setJSON(key+'/before-restore',current.data,options)
      if(current.data.saved.slice(0,10)!==saved.slice(0,10)) {
        await store.setJSON(key+'/day-'+now.getUTCDay(),current.data,options)
      }
    }
    const next={revision:revision+1,backup:input.backup,saved}
    const result=await store.setJSON(key,next,current?{onlyIfMatch:current.etag}:{onlyIfNew:true})
    if(!result.modified) return fail(409,'Another device has saved changes.')
    return json({owner,revision:next.revision,saved})
  } catch {
    return fail(503,'Cloud storage unavailable. Try again.')
  }
}
