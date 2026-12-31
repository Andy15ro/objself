import {serve} from '../scripts/serve.mjs'
const server=await serve(0,true,true)
console.log('Open the isolated browser suite at http://127.0.0.1:'+server.address().port+'/test.html')
