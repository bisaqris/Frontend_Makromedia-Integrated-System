import * as XLSX from 'xlsx';

/**
 * Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR).
 */
const sanitizeCell = (value: string | number | boolean | null | undefined) => {
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
};

/**
 * Export an array of flat objects to a downloadable .xlsx file.
 */
export function exportRowsToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  sheetName: string,
  filename: string
) {
  const safeRows = rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([k, v]) => [k, sanitizeCell(v)]))
  );
  const worksheet = XLSX.utils.json_to_sheet(safeRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

/**
 * Download a template for importing Client PIC data.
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
 * Download a template for importing Manpower / Vendor data.
 */
export function downloadManpowerImportTemplate() {
  const sampleRows = [
    {
      Name: 'Budi Santoso',
      Type: 'Perorangan', // Vendor
      'Employment Status': 'Fulltime', // Fulltime / Parttime / Internship / Freelance
      Position: 'Kameramen',
      Skills: 'Kameramen, Drone Pilot',
      Role: 'PRODUKSI', // SALES / FINANCE / PROJECT_MANAGER / PRODUKSI
      Email: 'budi@contoh.co.id',
      Phone: '081234567890',
      Gender: 'Male',
      'Date Of Birth': '1995-01-01',
      'Join Date': '2024-01-01',
      Province: 'Jawa Timur',
      City: 'Malang',
      Subdistrict: 'Klojen',
      Village: 'Oro-Oro Dowo',
      'Detail Address': 'Jl. Contoh No. 1',
      Bank: 'BCA',
      'Account Number': '1234567890',
      'Account Holder': 'Budi Santoso',
    },
  ];

  exportRowsToExcel(sampleRows, 'Manpower', 'template-import-manpower.xlsx');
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
