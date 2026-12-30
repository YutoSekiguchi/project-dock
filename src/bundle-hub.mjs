// Keep the public launcher portable and prevent a flash of missing icons on slow networks.
// Only the small, local vector drawings used by this page are included.
import { readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync('public/apps.html', 'utf8')
const inline = html.replace(/(href|src)="\.\/suite\/([a-z0-9-]+\.svg)"/g, (_, attribute, file) => {
  const buffer = readFileSync('public/suite/' + file)
  return attribute + '="data:image/svg+xml;base64,' + buffer.toString('base64') + '"'
})
if (inline.includes('./suite/')) throw Error('Unbundled asset in apps.html')
writeFileSync('docs/apps.html', inline)
