import { readdirSync } from 'fs'
import { join } from 'path'
import { readCsvFile, type CsvRecord } from './csv'
import { USDA_NUTRIENT_IDS, type UsdaFoodInput, type UsdaPortion } from './transform'

export type UsdaDataset = 'foundation' | 'sr_legacy'

// Each dataset's food.csv also lists lab samples; only these rows are finished foods.
const DATA_TYPE_BY_DATASET: Record<UsdaDataset, string> = {
  foundation: 'foundation_food',
  sr_legacy: 'sr_legacy_food',
}

export interface UsdaFoodRow {
  fdcId: string
  description: string
  categoryId: string
  dataset: UsdaDataset
}

const WANTED_NUTRIENT_IDS = new Set<string>(Object.values(USDA_NUTRIENT_IDS))

/** The CSV zips unpack to one dated folder, e.g. `FoodData_Central_sr_legacy_food_csv_2018-04`. */
export function findDatasetDir(usdaRoot: string, dataset: UsdaDataset): string {
  const datasetRoot = join(usdaRoot, dataset)
  const folder = readdirSync(datasetRoot).find((name) => name.startsWith('FoodData_Central_'))
  if (!folder) throw new Error(`No FoodData_Central_* folder in ${datasetRoot}`)
  return join(datasetRoot, folder)
}

export function loadFoodRows(datasetDir: string, dataset: UsdaDataset): UsdaFoodRow[] {
  return readCsvFile(join(datasetDir, 'food.csv'))
    .filter((record) => record.data_type === DATA_TYPE_BY_DATASET[dataset])
    .map((record) => ({
      fdcId: record.fdc_id,
      description: record.description,
      categoryId: record.food_category_id,
      dataset,
    }))
}

export function loadCategoryNames(datasetDir: string): Map<string, string> {
  return new Map(readCsvFile(join(datasetDir, 'food_category.csv')).map((record) => [record.id, record.description]))
}

function groupByFdcId<T>(records: CsvRecord[], toValue: (record: CsvRecord) => T): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const record of records) {
    const group = groups.get(record.fdc_id) ?? []
    group.push(toValue(record))
    groups.set(record.fdc_id, group)
  }
  return groups
}

function loadNutrients(datasetDir: string, fdcIds: Set<string>): Map<string, Record<string, number>> {
  const records = readCsvFile(join(datasetDir, 'food_nutrient.csv')).filter(
    (record) => fdcIds.has(record.fdc_id) && WANTED_NUTRIENT_IDS.has(record.nutrient_id) && record.amount !== ''
  )
  const grouped = groupByFdcId(records, (record) => [record.nutrient_id, Number(record.amount)] as const)
  return new Map([...grouped].map(([fdcId, pairs]) => [fdcId, Object.fromEntries(pairs)]))
}

function loadPortions(datasetDir: string, fdcIds: Set<string>): Map<string, UsdaPortion[]> {
  const unitNames = new Map(readCsvFile(join(datasetDir, 'measure_unit.csv')).map((record) => [record.id, record.name]))
  const records = readCsvFile(join(datasetDir, 'food_portion.csv'))
    .filter((record) => fdcIds.has(record.fdc_id))
    .sort((a, b) => Number(a.seq_num || 0) - Number(b.seq_num || 0))
  return groupByFdcId(records, (record) => ({
    amount: record.amount,
    unitName: unitNames.get(record.measure_unit_id) ?? '',
    modifier: record.modifier,
    portionDescription: record.portion_description,
    gramWeight: record.gram_weight,
  }))
}

/** Joins food, nutrient and portion rows for the given FDC ids into transform inputs. */
export function loadUsdaFoods(datasetDir: string, dataset: UsdaDataset, fdcIds: Set<string>): UsdaFoodInput[] {
  const nutrients = loadNutrients(datasetDir, fdcIds)
  const portions = loadPortions(datasetDir, fdcIds)
  return loadFoodRows(datasetDir, dataset)
    .filter((row) => fdcIds.has(row.fdcId))
    .map((row) => ({
      fdcId: row.fdcId,
      description: row.description,
      nutrients: nutrients.get(row.fdcId) ?? {},
      portions: portions.get(row.fdcId) ?? [],
    }))
}
