import { stripTypeScriptTypes } from 'node:module'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { standalone, icon, serviceWorker } from './portable.mjs'

const source = new URL('../src/', import.meta.url)
export const dist = new URL('../dist/', import.meta.url)

export async function build(cloud = false, outputDir = dist) {
  await mkdir(outputDir, { recursive: true })
  const files = {}
  for (const name of await readdir(source)) {
    if (!/\.(ts|html|css|svg|webmanifest)$/.test(name) || name==='sw.ts') continue
    const output = name.replace(/\.ts$/, '.js')
    let content = await readFile(new URL(name, source), 'utf8')
    if (cloud && name==='index.html') content=content.replace('<html lang="en">','<html lang="en" data-cloud="true">')
    if (name.endsWith('.ts')) {
      content = stripTypeScriptTypes(content).replace(/(from ['"]\.\/\w+)\.ts(['"])/g, '$1.js$2')
    }
    files[output]=content
  }
  for(const size of [192,512]) files['icon-'+size+'.png']=icon(size)
  files['rescue.html']=standalone(files)
  files['sw.js']=serviceWorker(files,stripTypeScriptTypes(await readFile(new URL('sw.ts',source),'utf8')))
  await Promise.all(Object.entries(files).map(([name,body])=>writeFile(new URL(name,outputDir),body)))
  return Object.keys(files)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('Built dist/', (await build(process.argv.includes('--cloud'))).join(', '))
}
