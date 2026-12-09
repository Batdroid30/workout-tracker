import { Workbook, type CellValue } from 'exceljs'

export const INDB_SHEET_NAME = 'Nutrient Data'

type PlainCell = number | string | null

// Keeps numbers and text; formula cells contribute their cached result.
function toPlainCell(value: CellValue): PlainCell {
  if (typeof value === 'number' || typeof value === 'string') return value
  if (value && typeof value === 'object' && 'result' in value) {
    const { result } = value
    return typeof result === 'number' || typeof result === 'string' ? result : null
  }
  if (value && typeof value === 'object' && 'richText' in value) {
    return value.richText.map((run) => run.text).join('')
  }
  return null
}

/** Reads the INDB sheet into one object per row, keyed by the header row's column names. */
export async function readIndbRows(path: string): Promise<Record<string, PlainCell>[]> {
  const workbook = new Workbook()
  await workbook.xlsx.readFile(path)
  const sheet = workbook.getWorksheet(INDB_SHEET_NAME)
  if (!sheet) throw new Error(`Worksheet "${INDB_SHEET_NAME}" not found in ${path}`)

  const headers = new Map<number, string>()
  sheet.getRow(1).eachCell((cell, column) => headers.set(column, String(toPlainCell(cell.value) ?? '').trim()))

  const rows: Record<string, PlainCell>[] = []
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return
    const record: Record<string, PlainCell> = {}
    for (const [column, header] of headers) record[header] = toPlainCell(row.getCell(column).value)
    rows.push(record)
  })
  return rows
}
