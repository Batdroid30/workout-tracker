import { readFileSync } from 'fs'

export type CsvRecord = Record<string, string>

const QUOTE = '"'

interface ParserState {
  rows: string[][]
  row: string[]
  field: string
  isInQuotes: boolean
}

function endField(state: ParserState): void {
  state.row.push(state.field)
  state.field = ''
}

function endRow(state: ParserState): void {
  endField(state)
  state.rows.push(state.row)
  state.row = []
}

// Returns how many characters were consumed (2 for an escaped "" pair).
function readQuotedChar(state: ParserState, char: string, next: string | undefined): number {
  if (char !== QUOTE) {
    state.field += char
    return 1
  }
  if (next === QUOTE) {
    state.field += QUOTE
    return 2
  }
  state.isInQuotes = false
  return 1
}

// Returns how many characters were consumed (2 for a CRLF pair).
function readPlainChar(state: ParserState, char: string, next: string | undefined): number {
  if (char === QUOTE) state.isInQuotes = true
  else if (char === ',') endField(state)
  else if (char === '\n') endRow(state)
  else if (char === '\r') {
    endRow(state)
    return next === '\n' ? 2 : 1
  } else state.field += char
  return 1
}

/** RFC 4180 style: quoted fields may contain commas, quotes ("") and newlines. */
export function parseCsv(text: string): string[][] {
  const state: ParserState = { rows: [], row: [], field: '', isInQuotes: false }
  let index = 0
  while (index < text.length) {
    const char = text[index]
    const next = text[index + 1]
    index += state.isInQuotes ? readQuotedChar(state, char, next) : readPlainChar(state, char, next)
  }
  if (state.field !== '' || state.row.length > 0) endRow(state)
  return state.rows
}

export function toRecords(rows: string[][]): CsvRecord[] {
  const [header, ...body] = rows
  if (!header) return []
  return body.map((cells) =>
    Object.fromEntries(header.map((column, index) => [column, cells[index] ?? '']))
  )
}

export function readCsvFile(path: string): CsvRecord[] {
  return toRecords(parseCsv(readFileSync(path, 'utf8')))
}
