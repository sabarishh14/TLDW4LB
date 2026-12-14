/**
 * CSV as Letterboxd writes it (RFC 4180): quoted fields may hold commas,
 * doubled quotes and line breaks, which reviews often do.
 * Returns rows as objects keyed by the header row.
 */
export function parseCsv(text) {
  const [head, ...body] = csvRows(text);
  if (!head) return [];
  const keys = head.map(h => h.trim());
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
}

/** The rows as they are, each a list of its fields; blank lines left out. (A list's export has two
 *  tables, one after the other, so it's read as rows.) */
export function csvRows(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const src = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
