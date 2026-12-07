import * as XLSX from 'xlsx';

/**
 * Export an array of flat objects to a downloadable .xlsx file.
 */
export function exportRowsToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  sheetName: string,
  filename: string
) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/**
 * Download a blank Excel template for importing Client PIC & Company data.
 */
export function downloadClientImportTemplate() {
  const sampleRows = [
    {
      Name: 'Budi Santoso',
      Company: 'PT Contoh Makromedia',
      Email: 'budi@contoh.co.id',
      Phone: '081234567890',
      Address: 'Jl. Sudirman No. 10, Jakarta',
    },
  ];
  exportRowsToExcel(sampleRows, 'Clients', 'template-import-client.xlsx');
}

/**
 * Parse the first sheet of an uploaded Excel/CSV file into row objects.
 */
export async function parseExcelRows(file: File): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
}
