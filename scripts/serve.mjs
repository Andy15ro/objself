import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from './build.mjs'

const mime = {js:'text/javascript', css:'text/css', html:'text/html', svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'}

export async function serve(port, dev = false, test = false) {
  const dist = new URL(test?'../.browser-build/':'../.local-build/', import.meta.url)
  let files = await build(false,dist)
  const server = createServer(async (req, res) => {
    try {
      let path = req.url.split('?')[0].slice(1) || 'index.html'
      if (dev && path === 'index.html') files = await build(false,dist)
      const fixture=test && ['test.html','acceptance.js'].includes(path)
      if (!fixture && !files.includes(path)) return res.writeHead(404).end()
      let body = await readFile(new URL((fixture?'../tests/':'')+path, dist))
      if (test && path==='storage.js') body=body.toString().replace("open('objself',", "open('objself-test-' + location.search,")
      res.writeHead(200, {
        'Content-Type': mime[path.split('.').pop()] + '; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Content-Security-Policy': "default-src 'self'; connect-src 'self' https:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors "+(test?"'self'":"'none'")
      })
      res.end(body)
    } catch (error) {
      console.error(error)
      res.writeHead(500).end('Build error. See the terminal.')
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(Number(process.env.PORT || 5173), process.argv.includes('--dev'))
  console.log('Objself running at http://127.0.0.1:' + server.address().port)
}
