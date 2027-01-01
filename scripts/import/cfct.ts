// Import the digitized China Food Composition Tables (中国食物成分表 标准版).
//
//   npm run import:cfct -- ./imports/json_data_v3_... [--version=标准版第6版]
//
// Point it at the directory of merged_<category>.json files from
// https://github.com/Sanotsu/china-food-composition-data (json_data_v3_*_fixed_en is the one to use:
// hand-corrected values with the book's English names). Or a single .json.gz of records annotated
// with a "category" property, which is the seed file's shape. Records upsert by foodCode, so the
// import is safe to rerun. The Chinese name is the record's name; the English name, where the book
// has one, is stored alongside it.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { normalizeCfctFood, type CfctRecord } from '../../src/modules/sources/cfct'
import { args, FoodBatcher, finishRun, openDb, startRun, streamJsonArray } from './lib'

const { positional, flags } = args()
const dir = positional[0]
if (!dir) {
  console.error('usage: npm run import:cfct -- <merged_*.json directory | seed .json.gz> [--version=…]')
  process.exit(1)
}
const version = flags.version ?? '标准版第6版'

const entries = await readdir(dir)
const records: CfctRecord[] = []
if (entries.some((f) => f.endsWith('.json') || f.endsWith('.json.gz')) ) {
  for (const f of entries.filter((f) => /^merged_.*\.json$/.test(f))) {
    const category = f.replace(/^merged_/, '').replace(/\.json$/, '')
    const list = JSON.parse(await readFile(path.join(dir, f), 'utf8')) as CfctRecord[]
    for (const rec of list) records.push({ ...rec, category })
  }
} else {
  // a single file of category-annotated records (the seed file's shape); streamJsonArray handles .gz
  const single = entries.find((f) => f.endsWith('.json.gz') || f.endsWith('.json'))
  if (!single) throw new Error(`${dir} holds no merged_*.json files and no seed .json.gz`)
  for await (const rec of streamJsonArray(path.join(dir, single))) records.push(rec as CfctRecord)
}
if (!records.length) throw new Error(`${dir} holds no records (expected merged_*.json files)`)

const { db, close } = await openDb()
const runId = await startRun(db, 'cfct', path.basename(dir), version)
const batch = new FoodBatcher(db, runId)
try {
  for (const rec of records) await batch.add(normalizeCfctFood(rec, version))
  await batch.flush()
  await finishRun(db, runId, batch.stats)
  console.log(`\nChina Food Composition Tables import done (${version}): ${JSON.stringify(batch.stats)}`)
} catch (e) {
  await finishRun(db, runId, batch.stats, (e as Error).message)
  throw e
} finally {
  await close()
}
