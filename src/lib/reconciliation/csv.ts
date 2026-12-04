import { InputError } from "./input-error.ts";

export function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closedQuote = false;
  const input = csv.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  for (let position = 0; position < input.length; position++) {
    const char = input[position];
    if (quoted) {
      if (char !== '"') field += char;
      else if (input[position + 1] === '"') {
        field += '"';
        position++;
      } else {
        quoted = false;
        closedQuote = true;
      }
      continue;
    }
    if (char === "," || char === "\n") {
      row.push(field.trim());
      field = "";
      closedQuote = false;
      if (char === "\n") {
        if (row.length > 1 || row[0]) rows.push(row);
        row = [];
      }
    } else if (closedQuote && !/\s/.test(char)) {
      throw new InputError("Ada karakter setelah kutip penutup pada baris CSV " + (rows.length + 1) + ".");
    } else if (char === '"') {
      if (field.trim() || closedQuote) throw new InputError("Kutip tidak valid pada baris CSV " + (rows.length + 1) + ".");
      field = "";
      quoted = true;
    } else if (!closedQuote) {
      field += char;
    }
  }
  if (quoted) throw new InputError("Kutip CSV belum ditutup pada baris " + (rows.length + 1) + ".");
  return rows;
}
