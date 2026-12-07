'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, Plus, Eye, Pencil, Trash2, ChevronDown, ArrowLeft, ArrowRight, FileSpreadsheet, Upload, Download } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ConfirmModal from '@/components/shared/ConfirmModal';
import { showToast } from '@/components/ui/Toast';
import { companyClientService, picClientService } from '@/lib/services/clientService';
import { ClientCompany, ClientPIC } from '@/types/client';
import ErrorState from '@/components/shared/ErrorState';
import Combobox, { ComboboxOption } from '@/components/ui/Combobox';
import { downloadClientImportTemplate, parseExcelRows } from '@/lib/excel';

export default function DataPicClientPage() {
  const [data, setData] = useState<ClientPIC[]>([]);
  const [companies, setCompanies] = useState<ClientCompany[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>('All Company');
  const [dataPerPage, setDataPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modal states
  const [picToDelete, setPicToDelete] = useState<ClientPIC | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Import Excel states
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [parsedRows, setParsedRows] = useState<Record<string, unknown>[]>([]);
  const [importFileName, setImportFileName] = useState<string>('');
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const importFileRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(() => {
    Promise.all([
      picClientService.getPICs(),
      companyClientService.getCompanies(),
    ])
      .then(([picData, companyData]) => {
        setData(picData);
        setCompanies(companyData);
        setLoadError(false);
      })
      .catch(() => {
        setLoadError(true);
        showToast.error('Gagal memuat data PIC Client.');
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const companyOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...companies.map((c) => c.name),
          ...data.map((item) => item.company).filter((company): company is string => Boolean(company)),
        ])
      ).sort(),
    [data, companies]
  );

  const companyComboboxOptions: ComboboxOption[] = useMemo(
    () => [
      { value: 'All Company', label: 'All Company' },
      ...companyOptions.map((company) => ({ value: company, label: company })),
    ],
    [companyOptions]
  );

  const filteredData = data.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.company ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.phone.includes(searchQuery);

    const matchesCompany =
      selectedCompanyFilter === 'All Company' || item.company === selectedCompanyFilter;

    return matchesSearch && matchesCompany;
  });

  const totalFilteredCount = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / dataPerPage));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * dataPerPage;
  const endIndex = Math.min(startIndex + dataPerPage, totalFilteredCount);
  const displayedItems = filteredData.slice(startIndex, endIndex);

  const handleConfirmDelete = async () => {
    if (!picToDelete) return;
    setIsDeleting(true);
    try {
      await picClientService.delete(picToDelete.id);
      showToast.success(`PIC Client "${picToDelete.name}" berhasil dihapus.`);
      setPicToDelete(null);
      await loadData();
    } catch {
      showToast.error(`Gagal menghapus PIC Client "${picToDelete.name}".`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDataPerPageChange = (newLimit: number) => {
    setDataPerPage(newLimit);
    setCurrentPage(1);
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelRows(file);
      setParsedRows(rows);
      setImportFileName(file.name);
      if (rows.length === 0) {
        showToast.error('File Excel kosong atau format tidak terbaca.');
      }
    } catch {
      showToast.error('Gagal membaca file Excel.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExecuteImport = async () => {
    if (parsedRows.length === 0) return;
    setIsImporting(true);

    try {
      const itemsToImport: Array<{
        companyName: string;
        name: string;
        email?: string;
        phone?: string;
        address?: string;
      }> = [];
      let skippedCount = 0;

      for (const row of parsedRows) {
        const name = String(row.Name ?? row.name ?? row.Nama ?? '').trim();
        const companyName = String(row.Company ?? row.company ?? row.Perusahaan ?? '').trim();
        const email = String(row.Email ?? row.email ?? '').trim();
        const phone = String(row.Phone ?? row.phone ?? row.Telepon ?? '').trim();
        const address = String(row.Address ?? row.address ?? row.Alamat ?? '').trim();

        if (!name || !companyName) {
          skippedCount += 1;
          continue;
        }

        itemsToImport.push({
          companyName,
          name,
          ...(email && { email }),
          ...(phone && { phone }),
          ...(address && { address }),
        });
      }

      if (itemsToImport.length === 0) {
        showToast.error('Tidak ada baris valid. Pastikan kolom Name dan Company terisi.');
        return;
      }

      const result = await picClientService.importBulk(itemsToImport);
      const importedCount = result.created ?? result.count ?? itemsToImport.length;
      showToast.success(
        `${importedCount} data client berhasil diimport${skippedCount > 0 ? ` (${skippedCount} baris dilewati)` : ''}.`
      );
      setIsImportModalOpen(false);
      setParsedRows([]);
      setImportFileName('');
      await loadData();
    } catch {
      showToast.error('Gagal mengimport data client. Periksa format email/kolom pada file Excel.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search by all..."
            className="w-full bg-white border border-slate-200/80 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <div className="w-52 sm:w-64 shrink-0">
            <Combobox
              options={companyComboboxOptions}
              value={selectedCompanyFilter}
              onChange={(value) => {
                setSelectedCompanyFilter(value);
                setCurrentPage(1);
              }}
              placeholder="All Company"
              emptyText="Company tidak ditemukan"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Import Excel</span>
          </button>

          <Link href="/clients/pic/new" className="shrink-0">
            <Button
              type="button"
              variant="primary"
              size="md"
              leftIcon={<Plus className="w-4 h-4" />}
              className="bg-[#0066ff] hover:bg-blue-700 text-white font-semibold rounded-xl px-5 whitespace-nowrap shadow-2xs"
            >
              Add PIC Client
            </Button>
          </Link>
        </div>
      </div>

      {loadError ? (
        <ErrorState
          title="Gagal Memuat PIC Client"
          message="Tidak dapat mengambil data PIC klien dari server backend. Pastikan server backend sedang aktif."
          onRetry={loadData}
          isRetrying={isLoading}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-6">
        
        {/* 1. TAMPILAN DESKTOP (TABLE) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[750px] text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500 font-semibold">
                <th className="py-4 px-6">Client Name</th>
                <th className="py-4 px-6 text-center">Company</th>
                <th className="py-4 px-6 text-center">Phone Number</th>
                <th className="py-4 px-6 text-center">Email</th>
                <th className="py-4 px-6 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100/80 text-slate-700">
              {displayedItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    {isLoading ? 'Memuat data...' : 'Tidak ada data PIC Client yang ditemukan.'}
                  </td>
                </tr>
              ) : (
                displayedItems.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/50 transition-colors"
                  >
                    <td className="py-5 px-6 font-medium text-slate-800">{item.name}</td>
                    <td className="py-5 px-6 text-center text-slate-600 font-normal">{item.company || '-'}</td>
                    <td className="py-5 px-6 text-center text-slate-600 font-normal whitespace-nowrap">
                      {item.phone || '-'}
                    </td>
                    <td className="py-5 px-6 text-center text-slate-600 font-normal">{item.email || '-'}</td>
                    <td className="py-5 px-6 text-center">
                      <div className="flex items-center justify-center gap-3">
                        <Link
                          href={`/clients/pic/${item.id}`}
                          className="text-[#0066ff] hover:opacity-80 transition-opacity cursor-pointer p-1"
                          title="Lihat Detail PIC Client"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <Link
                          href={`/clients/pic/${item.id}/edit`}
                          className="text-[#f59e0b] hover:opacity-80 transition-opacity cursor-pointer p-1"
                          title="Edit PIC Client"
                        >
                          <Pencil className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setPicToDelete(item)}
                          className="text-red-500 hover:opacity-80 transition-opacity cursor-pointer p-1"
                          title="Hapus PIC Client"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 2. TAMPILAN MOBILE (CARD VIEW) */}
        <div className="block md:hidden divide-y divide-slate-100 -mx-2 px-2">
          {displayedItems.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-sm">
              {isLoading ? 'Memuat data...' : 'Tidak ada data PIC Client yang ditemukan.'}
            </div>
          ) : (
            displayedItems.map((item) => (
              <div key={item.id} className="p-4 rounded-xl bg-white space-y-3 border border-slate-100 my-3 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-semibold text-sm text-slate-900 leading-snug">{item.name}</span>
                </div>
                <div className="flex flex-col gap-1 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">Company: {item.company || '-'}</span>
                  <span>{item.email || '-'}</span>
                  <span>{item.phone || '-'}</span>
                </div>
                <div className="flex items-center justify-end text-xs text-slate-500 pt-3 border-t border-slate-50">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/clients/pic/${item.id}`}
                      className="p-1.5 rounded-lg text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors"
                      title="Lihat Detail PIC Client"
                    >
                      <Eye className="w-4 h-4" />
                    </Link>
                    <Link
                      href={`/clients/pic/${item.id}/edit`}
                      className="p-1.5 rounded-lg text-amber-500 bg-amber-50 hover:bg-amber-100 transition-colors"
                      title="Edit PIC Client"
                    >
                      <Pencil className="w-4 h-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setPicToDelete(item)}
                      className="p-1.5 rounded-lg text-rose-500 bg-rose-50 hover:bg-rose-100 transition-colors"
                      title="Hapus PIC Client"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 text-xs sm:text-sm text-slate-500 font-normal select-none">
          <div>
            <span>
              Showing {totalFilteredCount === 0 ? 0 : startIndex + 1}
              {totalFilteredCount > 0 ? ` to ${endIndex}` : ''} data out of {totalFilteredCount}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 hidden sm:inline">Show</span>
              <div className="relative inline-block">
                <select
                  value={dataPerPage}
                  onChange={(e) => handleDataPerPageChange(Number(e.target.value))}
                  className="appearance-none bg-white border border-slate-200 rounded-xl px-3 py-1.5 pr-8 text-xs font-bold text-slate-800 cursor-pointer focus:outline-none focus:border-primary"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <span className="text-slate-500">data per page</span>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto mt-2 sm:mt-0">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={validCurrentPage === 1}
                className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Halaman Sebelumnya"
              >
                <ArrowLeft className="w-4 h-4 text-slate-800" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={validCurrentPage >= totalPages || totalFilteredCount === 0}
                className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Halaman Selanjutnya"
              >
                <ArrowRight className="w-4 h-4 text-slate-800" />
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* CONFIRM DELETE MODAL */}
      <ConfirmModal
        isOpen={!!picToDelete}
        onClose={() => setPicToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus PIC Client"
        message={`Apakah Anda yakin ingin menghapus PIC Client "${picToDelete?.name}"? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Hapus"
        cancelText="Batal"
        isLoading={isDeleting}
      />

      {/* IMPORT EXCEL MODAL */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => {
          if (isImporting) return;
          setIsImportModalOpen(false);
          setParsedRows([]);
          setImportFileName('');
        }}
        title="Import Data Client (Excel)"
        maxWidth="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Unggah file Excel (<code className="px-1 py-0.5 bg-slate-100 rounded">.xlsx</code> / <code className="px-1 py-0.5 bg-slate-100 rounded">.xls</code> / <code className="px-1 py-0.5 bg-slate-100 rounded">.csv</code>) dengan kolom{' '}
            <strong>Name</strong>, <strong>Company</strong>, <strong>Email</strong>, <strong>Phone</strong>, dan <strong>Address</strong>. Perusahaan yang belum terdaftar akan otomatis dibuatkan.
          </p>

          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-medium text-slate-700">Belum punya format Excel?</span>
            <button
              type="button"
              onClick={downloadClientImportTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template</span>
            </button>
          </div>

          <input
            ref={importFileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => importFileRef.current?.click()}
            className="w-full flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 hover:border-primary rounded-xl bg-white hover:bg-slate-50/50 transition-colors cursor-pointer"
          >
            <Upload className="w-7 h-7 text-primary mb-2" />
            <span className="text-xs sm:text-sm font-semibold text-slate-700">
              {importFileName || 'Pilih File Excel dari Komputer'}
            </span>
            <span className="text-[11px] text-slate-400 mt-1">
              {parsedRows.length > 0
                ? `${parsedRows.length} baris siap diimport`
                : 'Mendukung format .xlsx, .xls, .csv'}
            </span>
          </button>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isImporting}
              onClick={() => {
                setIsImportModalOpen(false);
                setParsedRows([]);
                setImportFileName('');
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isImporting}
              disabled={parsedRows.length === 0 || isImporting}
              onClick={handleExecuteImport}
            >
              {isImporting ? 'Mengimport...' : `Import ${parsedRows.length > 0 ? `(${parsedRows.length})` : ''}`}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}