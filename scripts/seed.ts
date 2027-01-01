// Seed a fresh server with the bundled data:
//  - USDA FoodData Central Foundation Foods (CC0), seed/usda-foundation-*.json.gz
//  - China Food Composition Tables, standard edition (community digitization), seed/cfct-*.json.gz
//  - a small set of NIH DSLD supplement labels (US government work), seed/dsld/*.json
// Safe to run more than once. Larger datasets: see docs/data-sources.md.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { normalizeCfctFood, type CfctRecord } from '../src/modules/sources/cfct'
import { normalizeFdcFood } from '../src/modules/sources/usda'
import { normalizeDsldLabel, type NormalizedSupplement } from '../src/modules/sources/dsld'
import { upsertSupplements } from '../src/modules/supplements/service'
import { FoodBatcher, finishRun, openDb, startRun, streamJsonArray } from './import/lib'

const SEED = path.join(process.cwd(), 'seed')
const { db, close } = await openDb()
try {
  const usdaFile = (await readdir(SEED)).find((f) => f.startsWith('usda-foundation-'))
  if (usdaFile) {
    const runId = await startRun(db, 'usda', usdaFile, /(\d{4}-\d{2}-\d{2})/.exec(usdaFile)?.[1] ?? null)
    const batch = new FoodBatcher(db, runId)
    for await (const food of streamJsonArray(path.join(SEED, usdaFile))) await batch.add(normalizeFdcFood(food))
    await batch.flush()
    await finishRun(db, runId, batch.stats)
    console.log(`\nUSDA Foundation Foods: ${batch.stats.written} records`)
  }
  const cfctFile = (await readdir(SEED)).find((f) => f.startsWith('cfct-'))
  if (cfctFile) {
    const runId = await startRun(db, 'cfct', cfctFile, '标准版第6版')
    const batch = new FoodBatcher(db, runId)
    for await (const rec of streamJsonArray(path.join(SEED, cfctFile))) await batch.add(normalizeCfctFood(rec as CfctRecord, '标准版第6版'))
    await batch.flush()
    await finishRun(db, runId, batch.stats)
    console.log(`\nChina Food Composition Tables: ${batch.stats.written} records`)
  }
  const dir = path.join(SEED, 'dsld')
  const labels: NormalizedSupplement[] = []
  for (const f of (await readdir(dir)).filter((f) => f.endsWith('.json'))) {
    const n = normalizeDsldLabel(JSON.parse(await readFile(path.join(dir, f), 'utf8')))
    if (n) labels.push(n)
  }
  const runId = await startRun(db, 'dsld', 'seed/dsld', null)
  const ids = await upsertSupplements(db, labels)
  await finishRun(db, runId, { read: labels.length, written: ids.length })
  console.log(`NIH DSLD supplement labels: ${ids.length} records`)
} finally {
  await close()
}
