// China Food Composition Tables (中国食物成分表 标准版), community digitization.
// The sample record mirrors the real files in github.com/Sanotsu/china-food-composition-data:
// values per 100 g of the edible part, kept as the book prints them ("Tr", "—").
import { describe, expect, it } from 'vitest'
import { normalizeCfctFood, parseCfctValue, type CfctRecord } from '@/modules/sources/cfct'

const milk: CfctRecord = {
  foodCode: '101101x',
  foodName: '纯牛奶（代表值，全脂）',
  englishName: 'Milk，pasteurized',
  edible: '100',
  water: '87.6',
  energyKCal: '65',
  energyKJ: '271',
  protein: '3.3',
  fat: '3.6',
  CHO: '4.9',
  dietaryFiber: '0.0',
  cholesterol: '17',
  ash: '0.7',
  vitaminA: '54',
  carotene: '—',
  retinol: '54',
  thiamin: '0.03',
  riboflavin: '0.12',
  niacin: '0.11',
  vitaminC: 'Tr',
  vitaminETotal: '0.13',
  Ca: '107',
  P: '90',
  K: '180',
  Na: '63.7',
  Mg: '11',
  Fe: '0.3',
  Zn: '0.28',
  Se: '1.34',
  Cu: '0.01',
  Mn: '0.01',
  remark: '',
}

describe('China Food Composition Tables values', () => {
  it('reads numbers, traces and unknowns as the book prints them', () => {
    expect(parseCfctValue('63.7')).toEqual({ value: 63.7 })
    expect(parseCfctValue('Tr')).toEqual({ value: 0, trace: true })
    expect(parseCfctValue('traces')).toEqual({ value: 0, trace: true })
    expect(parseCfctValue('—').value).toBeNull()
    expect(parseCfctValue('')).toEqual({ value: null })
    expect(parseCfctValue(undefined).value).toBeNull()
  })
})

describe('China Food Composition Tables normalisation', () => {
  it('the Chinese name leads, the English name rides along; macros and kcal per 100 g', () => {
    const f = normalizeCfctFood({ ...milk, category: '乳类及其制品-液态乳' }, '标准版第6版')!
    expect(f).toMatchObject({
      source: 'cfct',
      sourceId: '101101x',
      name: '纯牛奶（代表值，全脂）',
      names: { zh: '纯牛奶（代表值，全脂）', en: 'Milk, pasteurized' },
      category: '乳类及其制品-液态乳',
      basisUnit: 'g',
      language: 'zh',
    })
    expect(f.synonyms).toEqual(['Milk, pasteurized'])
    expect(f.nutrients).toMatchObject({ energy: 65, protein: 3.3, fat: 3.6, carbohydrate: 4.9, fibre: 0 })
    expect(f.nutrientFlags).toMatchObject({ vitamin_c: 'trace' })
    expect(f.nutrients.vitamin_a).toBe(54) // µg RE, flagged estimated
    expect(f.nutrientFlags.vitamin_a).toBe('estimated')
    expect(f.nutrients.selenium).toBe(1.34)
    expect(f.nutrients.ash).toBeUndefined() // no canonical code: dropped
    expect(f.nutrients.carbohydrate).toBe(4.9)
    expect(f.license).toBe('CFCT-community')
    expect(f.attribution).toContain('中国食物成分表标准版')
    expect(f.attribution).toContain('Sanotsu/china-food-composition-data')
    expect(f.qualityFlags).toEqual([])
  })
  it('energy falls back to kJ (derived) when the kcal cell is empty, and a trace kcal marks the flag', () => {
    const f = normalizeCfctFood({ ...milk, energyKCal: '—' }, null)!
    expect(f.nutrients.energy).toBe(Math.round((271 / 4.184) * 100) / 100)
    expect(f.nutrientFlags.energy).toBe('derived')
    const t = normalizeCfctFood({ ...milk, energyKCal: 'Tr' }, null)!
    expect(t.nutrients.energy).toBe(0)
    expect(t.nutrientFlags.energy).toBe('trace')
  })
  it('a record with nothing measurable is skipped, and so is one without a name', () => {
    expect(normalizeCfctFood({ ...milk, energyKCal: '—', energyKJ: '—', protein: '—', fat: '—', CHO: '—', water: '—' }, null)).toBeNull()
    expect(normalizeCfctFood({ ...milk, foodCode: '' }, null)).toBeNull()
    expect(normalizeCfctFood({ ...milk, foodName: '  ' }, null)).toBeNull()
  })
})
