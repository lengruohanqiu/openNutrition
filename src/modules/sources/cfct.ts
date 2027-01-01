// China Food Composition Tables, standard edition (中国食物成分表 标准版), digitized by the community:
// github.com/Sanotsu/china-food-composition-data. The book itself (6th edition, 人民卫生出版社) is a
// commercial publication; this repo carries a community digitization (AI OCR, cross-checked and hand
// corrected) of its "能量和食物一般营养成分" tables. Operators import it at their own judgement; every
// record keeps that attribution.
//
// One JSON file per food group (merged_<category>.json), one record per food, values per 100 g of the
// edible part, kept as the source prints them: "Tr" is a trace, "—" (or an empty cell) is unknown.
// The Chinese name is the record's name (the app's users of this table read Chinese); the English name
// from the book's 中英文对照表, where there is one, is stored as names.en and a synonym, so English
// searches find the food too.

import type { NutrientCode, NutrientFlags, NutrientMap } from '@/lib/nutrients/registry'
import { energyLooksInconsistent } from '@/lib/nutrients/calc'
import { LICENSES } from './licenses'
import type { NormalizedFood } from './types'

/** One record as the digitization stores it. All nutrient values are strings per 100 g edible part. */
export interface CfctRecord {
  foodCode: string
  foodName: string
  englishName?: string
  /** 可食部, percent; kept only in the seed, openNutrition stores no edible-portion field */
  edible?: string
  water?: string
  energyKCal?: string
  energyKJ?: string
  protein?: string
  fat?: string
  /** 碳水化合物, total, fibre included (like USDA's carbohydrate) */
  CHO?: string
  dietaryFiber?: string
  cholesterol?: string
  ash?: string
  /** 总维生素A, µg retinol equivalents (RE) */
  vitaminA?: string
  carotene?: string
  retinol?: string
  thiamin?: string
  riboflavin?: string
  niacin?: string
  vitaminC?: string
  vitaminETotal?: string
  vitaminE1?: string
  vitaminE2?: string
  vitaminE3?: string
  Ca?: string
  P?: string
  K?: string
  Na?: string
  Mg?: string
  Fe?: string
  Zn?: string
  Se?: string
  Cu?: string
  Mn?: string
  remark?: string
  /** added when the records are collected into one seed file (the JSON files carry it in the file name) */
  category?: string
}

/** The JSON fields that map onto canonical nutrients (all values per 100 g of the edible part). */
type CfctNutrientField =
  | 'water' | 'protein' | 'fat' | 'CHO' | 'dietaryFiber' | 'cholesterol'
  | 'vitaminA' | 'thiamin' | 'riboflavin' | 'niacin' | 'vitaminC' | 'vitaminETotal'
  | 'Ca' | 'P' | 'K' | 'Na' | 'Mg' | 'Fe' | 'Zn' | 'Se' | 'Cu' | 'Mn'

/** 字段 -> [code, flag]. Minerals in mg except selenium in µg, per 100 g of the edible part. */
const CFCT_NUTRIENTS: Record<CfctNutrientField, [NutrientCode, NutrientFlags[NutrientCode]?]> = {
  water: ['water'],
  protein: ['protein'],
  fat: ['fat'],
  CHO: ['carbohydrate'],
  dietaryFiber: ['fibre'],
  cholesterol: ['cholesterol'],
  // retinol equivalents (RE) count carotenoids at a lower rate than RAE: an estimate of RAE
  vitaminA: ['vitamin_a', 'estimated'],
  thiamin: ['vitamin_b1'],
  riboflavin: ['vitamin_b2'],
  niacin: ['vitamin_b3'],
  vitaminC: ['vitamin_c'],
  // 总维生素E in mg α-tocopherol equivalents, like the Swiss and Taiwan tables
  vitaminETotal: ['vitamin_e'],
  Ca: ['calcium'],
  P: ['phosphorus'],
  K: ['potassium'],
  Na: ['sodium'],
  Mg: ['magnesium'],
  Fe: ['iron'],
  Zn: ['zinc'],
  Se: ['selenium'],
  Cu: ['copper'],
  Mn: ['manganese'],
}

const KJ_PER_KCAL = 4.184

/**
 * A cell as the book prints it: a number, "Tr" (trace, below detection), "—" or "" (unknown),
 * or a plain figure. Trace is stored as 0 with the trace flag; unknown stays absent.
 */
export function parseCfctValue(s: string | undefined): { value: number | null; trace?: boolean } {
  const t = (s ?? '').trim()
  if (!t || t === '—' || t === '-' || t === '–') return { value: null }
  if (/^tr/i.test(t)) return { value: 0, trace: true }
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? { value: n } : { value: null }
}

/**
 * One food from the digitization. The Chinese name is the record's name; the English name (about
 * three quarters of the foods have one) is names.en and a synonym.
 */
export function normalizeCfctFood(rec: CfctRecord, version: string | null): NormalizedFood | null {
  const id = rec.foodCode?.trim()
  const zh = rec.foodName?.trim()
  if (!id || !zh) return null

  const nutrients: NutrientMap = {}
  const flags: NutrientFlags = {}
  for (const [field, [code, flag]] of Object.entries(CFCT_NUTRIENTS)) {
    const { value, trace } = parseCfctValue(rec[field as CfctNutrientField])
    if (value === null) continue
    nutrients[code] = Math.round(value * 10000) / 10000
    if (trace || flag) flags[code] = trace ? 'trace' : flag
  }
  // the book prints both kcal and kJ; kcal is the record's energy, kJ only fills in for a missing kcal
  const kcal = parseCfctValue(rec.energyKCal)
  if (kcal.value !== null) {
    nutrients.energy = kcal.value
    if (kcal.trace) flags.energy = 'trace'
  } else {
    const kj = parseCfctValue(rec.energyKJ)
    if (kj.value !== null) {
      nutrients.energy = Math.round((kj.value / KJ_PER_KCAL) * 100) / 100
      flags.energy = 'derived'
    }
  }
  if (Object.keys(nutrients).length === 0) return null

  const english = rec.englishName?.trim().replaceAll('，', ', ')
  const synonyms = english ? [english] : []

  const quality: string[] = []
  if (energyLooksInconsistent(nutrients)) quality.push('energy_inconsistent')
  return {
    source: 'cfct',
    sourceId: id,
    name: zh.slice(0, 200),
    names: english ? { zh: zh.slice(0, 200), en: english.slice(0, 200) } : { zh: zh.slice(0, 200) },
    brand: null,
    category: rec.category?.trim() || null,
    barcode: null,
    barcodeAliases: [],
    basisUnit: 'g',
    nutrients,
    nutrientFlags: flags,
    density: null,
    servings: [],
    defaultServingId: null,
    packageQuantity: null,
    packageUnit: null,
    ingredientsText: null,
    imageUrl: null,
    imageLicense: null,
    license: LICENSES.cfct.id,
    attribution: cfctAttribution(version),
    sourceUrl: 'https://github.com/Sanotsu/china-food-composition-data',
    language: 'zh',
    qualityFlags: quality,
    synonyms,
    sourceUpdatedAt: null,
  }
}

/** Every record and every listing of this table names the book and where the digitization lives. */
export function cfctAttribution(version: string | null): string {
  const v = version ? ` (${version})` : ''
  return `《中国食物成分表标准版》${v}，社区数字化数据：github.com/Sanotsu/china-food-composition-data`
}
