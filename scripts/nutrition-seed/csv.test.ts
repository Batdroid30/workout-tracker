import { describe, expect, it } from 'vitest'
import { parseCsv, toRecords } from './csv'

describe('parseCsv', () => {
  it('splits plain fields and CRLF rows', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('keeps commas inside quoted fields', () => {
    expect(parseCsv('"id","description"\n"1","Milk, whole"\n')).toEqual([
      ['id', 'description'],
      ['1', 'Milk, whole'],
    ])
  })

  it('unescapes doubled quotes and keeps empty fields', () => {
    expect(parseCsv('"say ""hi""",,x')).toEqual([['say "hi"', '', 'x']])
  })
})

describe('toRecords', () => {
  it('keys each row by the header', () => {
    expect(toRecords([['id', 'name'], ['1', 'Egg']])).toEqual([{ id: '1', name: 'Egg' }])
  })
})
