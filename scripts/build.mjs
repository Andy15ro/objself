import { stripTypeScriptTypes } from 'node:module'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const source = new URL('../src/', import.meta.url)
export const dist = new URL('../dist/', import.meta.url)

export async function build(cloud = false, outputDir = dist) {
  await mkdir(outputDir, { recursive: true })
  const outputs = []
  for (const name of await readdir(source)) {
    if (!/\.(ts|html|css|svg)$/.test(name)) continue
    const output = name.replace(/\.ts$/, '.js')
    let content = await readFile(new URL(name, source), 'utf8')
    if (cloud && name==='index.html') content=content.replace('<html lang="en">','<html lang="en" data-cloud="true">')
    if (name.endsWith('.ts')) {
      content = stripTypeScriptTypes(content).replace(/(from ['"]\.\/\w+)\.ts(['"])/g, '$1.js$2')
    }
    await writeFile(new URL(output, outputDir), content)
    outputs.push(output)
  }
  return outputs
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('Built dist/', (await build(process.argv.includes('--cloud'))).join(', '))
}
