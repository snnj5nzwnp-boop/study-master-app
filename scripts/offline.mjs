import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

async function list(dir, prefix = '') {
  const files = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + entry.name
    if (entry.isDirectory()) files.push(...await list(join(dir, entry.name), name + '/'))
    else if (name !== 'sw.js') files.push(name)
  }
  return files
}
const files = (await list('dist')).sort()
const hash = createHash('sha256')
for (const file of files) hash.update(file).update(await readFile(join('dist',file)))
const runtime = await readFile(new URL('./worker.js', import.meta.url), 'utf8')
hash.update(runtime)
await writeFile('dist/sw.js',
  'const version = ' + JSON.stringify(hash.digest('hex').slice(0,16)) + '\n' +
  'const files = ' + JSON.stringify(files) + '\n' + runtime)
