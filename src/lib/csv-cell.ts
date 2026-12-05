// Spreadsheet apps run a cell that starts with one of these as a formula
// (CSV injection), so such cells get a leading apostrophe to stay plain text.
// See https://owasp.org/www-community/attacks/CSV_Injection
const FORMULA_TRIGGER = /^[=+\-@\t\r]/

export function toCsvTextCell(text: string): string {
  const safeText = FORMULA_TRIGGER.test(text) ? `'${text}` : text
  return `"${safeText.replace(/"/g, '""')}"`
}
