const cacheName='objself-shell-__VERSION__'
const assets=["__ASSETS__"].map(file=>new URL(file,self.location.href).href)
type Lifetime={waitUntil(task:Promise<void>):void}
type ShellWorker={
  clients:{claim():Promise<void>},skipWaiting():Promise<void>
  addEventListener(name:'install'|'activate',fn:(e:Lifetime)=>void):void
  addEventListener(name:'fetch',fn:(e:{request:Request,respondWith(res:Promise<Response>):void})=>void):void
}
const worker=self as unknown as ShellWorker
worker.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    for(const url of assets){
      const response=await fetch(url,{cache:'reload',redirect:'error'})
      if(!response.ok || (!url.endsWith('.html') && response.headers.get('content-type')?.includes('text/html'))) throw Error('Cannot cache app')
      await cache.put(url,response)
    }
    await worker.skipWaiting()
  })())
})
worker.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('objself-shell-') && key!==cacheName) await caches.delete(key)
  await worker.clients.claim()
})()))
// Never cache API results, redirects, sign-in or requests outside this build.
worker.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET') return
  const key=req.url===new URL('./',self.location.href).href ? new URL('index.html',self.location.href).href:req.url
  if(!assets.includes(key)) return
  event.respondWith((async()=>{
    try {
      const response=await fetch(req)
      if(response.status<500 && response.status!==404 && response.status!==429) return response
    }catch{}
    return await (await caches.open(cacheName)).match(key) || Response.error()
  })())
})
