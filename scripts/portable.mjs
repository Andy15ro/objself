import {deflateSync} from 'node:zlib'
import {createHash} from 'node:crypto'

// Rasterize the nine squares of the Objself mark for phone launchers.
function uint(n){const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b}
function chunk(type,data){
  const payload=Buffer.concat([Buffer.from(type),data])
  let crc=-1
  for(const byte of payload){
    crc^=byte
    for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  return Buffer.concat([uint(data.length),payload,uint(~crc)])
}
export function icon(size){
  const pixels=Buffer.alloc(size*(1+3*size))
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    let ink=0
    for(let i=0;i<4;i++) for(let j=0;j<4;j++){
      const a=((x+i/4)/size-.5)*100,b=((y+j/4)/size-.5)*100
      const u=Math.round(a/22),v=Math.round(b/22)
      const dx=Math.abs(a-u*22)-5,dy=Math.abs(b-v*22)-5
      const d=Math.hypot(Math.max(dx,0),Math.max(dy,0))
      if(Math.max(Math.abs(u),Math.abs(v))<=1 && d<4 && ((!u&&!v)||d>0.6)) ink++
    }
    const offset=y*(size*3+1)+x*3+1
    for(const [k,c] of [210,250,222].entries()) pixels[offset+k]=Math.round([17,77,57][k]+(c-[17,77,57][k])*ink/16)
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([uint(size),uint(size),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}
export function standalone(files){
  // Import maps resolve the original ES modules even from a file:// URL.
  const data=(mime,text)=>'data:'+mime+';base64,'+Buffer.from(text).toString('base64')
  const embed=text=>text.replace(/\.\/(\w+\.svg)/g,(_,name)=>data('image/svg+xml',files[name]))
  const imports={}
  for(const [name,body] of Object.entries(files)) if(name.endsWith('.js')&&name!=='sw.js')
    imports['objself/'+name]=data('text/javascript',embed(body.replace(/(from ['"])\.\/(\w+\.js['"])/g,'$1objself/$2')))
  return embed(files['index.html'].replace(' data-cloud="true"','')
    .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]+>/g,'')
    .replace(/<link rel="stylesheet" href="\.\/(\w+\.css)">/g,(_,name)=>'<style>'+files[name]+'</style>')
    .replace('<script type="module" src="./app.js"></script>',()=>
      '<script id="seed" type="application/json"></script>'+
      '<script type="importmap">'+JSON.stringify({imports})+'</script>'+
      '<script type="module">import "objself/app.js"</script>'))
}
export function serviceWorker(files,template){
  const hash=createHash('sha256')
  for(const body of Object.values(files)) hash.update(body)
  return template.replace('__VERSION__',hash.update(template).digest('hex').slice(0,16))
    .replace('["__ASSETS__"]',JSON.stringify(Object.keys(files)))
}
