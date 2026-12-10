'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Eye, ChevronDown, ArrowLeft, ArrowRight, Search, Loader2, FileSpreadsheet } from 'lucide-react';
import { applicationCostService } from '@/lib/services/applicationCostService';
import { ApplicationCostItem, ApplicationCostStatus } from '@/types/application-cost';
import { showToast } from '@/components/ui/Toast';
import ErrorState from '@/components/shared/ErrorState';
import RoleGuard from '@/components/auth/RoleGuard';
import { formatDateID } from '@/lib/utils';
import { exportRowsToExcel } from '@/lib/excel';

const formatRupiahWithSpace = (val: number) => {
  return `Rp ${(val || 0).toLocaleString('id-ID')}`;
};

const getApplicationDetailUrl = (
  documentType: string,
  refId: string
): string => {
  switch (documentType) {
    case 'Production Cost':
      return `/application-cost/production-cost/${refId}`;
    case 'Quotation':
      return `/application-cost/quotation/${refId}`;
    case 'Invoice':
      return `/application-cost/invoice/${refId}`;
    default:
      return '/application-cost';
  }
};

function ApplicationCostPageContent() {
  const { role } = useAuth();
  const canViewFinancialDocs = role === 'DIREKTUR' || role === 'FINANCE' || role === 'SALES';
  const canViewProductionCosts = role !== 'PRODUKSI';

  const [items, setItems] = useState<ApplicationCostItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [dataPerPage, setDataPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [search, setSearch] = useState<string>('');
  const [selectedDocType, setSelectedDocType] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  const loadData = React.useCallback(() => {
    let isMounted = true;
    applicationCostService
      .getAll({
        includeFinancialDocs: canViewFinancialDocs,
        includeProductionCosts: canViewProductionCosts,
      })
      .then((data) => {
        if (!isMounted) return;
        setLoadError(false);
        setItems(data);
        setIsLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setLoadError(true);
        setIsLoading(false);
        showToast.error('Gagal memuat daftar dokumen. Periksa akses dan koneksi backend.');
      });
    return () => {
      isMounted = false;
    };
  }, [canViewFinancialDocs, canViewProductionCosts]);

  useEffect(() => {
    return loadData();
  }, [loadData]);

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      !search.trim() ||
      item.projectName.toLowerCase().includes(search.toLowerCase()) ||
      item.applicationDocument.toLowerCase().includes(search.toLowerCase());

    const matchesDocType =
      selectedDocType === 'ALL' || item.applicationDocument === selectedDocType;

    const matchesStatus =
      selectedStatus === 'ALL' ||
      (selectedStatus === 'Approved' &&
        (item.status === 'Approved' || item.status === 'APPROVED' || item.status === 'PAID')) ||
      (selectedStatus === 'Pending' &&
        (item.status === 'Pending' || item.status === 'PENDING' || item.status === 'DRAFT' || item.status === 'SENT')) ||
      (selectedStatus === 'Revise' &&
        (item.status === 'Revise' || item.status === 'REJECTED' || item.status === 'OVERDUE'));

    return matchesSearch && matchesDocType && matchesStatus;
  });

  const totalData = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(totalData / dataPerPage));

  // Ensure current page is bounded
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * dataPerPage;
  const endIndex = Math.min(startIndex + dataPerPage, totalData);

  const displayedItems = filteredItems.slice(startIndex, endIndex);

  const handleDataPerPageChange = (newLimit: number) => {
    setDataPerPage(newLimit);
    setCurrentPage(1);
  };

  const handleExportExcel = () => {
    if (filteredItems.length === 0) {
      showToast.error('Tidak ada data untuk diexport.');
      return;
    }
    const rows = filteredItems.map((item, idx) => ({
      No: idx + 1,
      'Project Name': item.projectName,
      'Document Type': item.applicationDocument,
      'Total (Rp)': item.totalCost,
      'Application Date': formatDateID(item.applicationDate),
      Status: item.status,
    }));
    exportRowsToExcel(
      rows,
      'Application Cost',
      `laporan-application-cost-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    showToast.success('Laporan berhasil diexport ke Excel.');
  };

  const renderStatusBadge = (status: ApplicationCostStatus) => {
    const label =
      status === 'Revise' ? 'Revise' :
      status === 'Pending' ? 'Pending' :
      status === 'Approved' ? 'Approved' :
      status;
    if (status === 'Revise' || status === 'REJECTED' || status === 'OVERDUE') {
      return (
        <span className="inline-block px-3.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold bg-orange-50/80 text-orange-500 border border-orange-100/60">
          {label}
        </span>
      );
    }
    if (status === 'Pending' || status === 'DRAFT' || status === 'SENT') {
      return (
        <span className="inline-block px-3.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold bg-amber-50/80 text-amber-600 border border-amber-100/60">
          {label}
        </span>
      );
    }
    return (
      <span className="inline-block px-3.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold bg-emerald-50/80 text-emerald-600 border border-emerald-100/60">
        {label}
      </span>
    );
  };

  return (
    <div className="pb-12">
      {loadError ? (
        <ErrorState
          title="Gagal Memuat Dokumen Application Cost"
          message="Tidak dapat mengambil daftar dokumen pengajuan dari server backend. Pastikan server backend sedang aktif."
          onRetry={() => {
            setIsLoading(true);
            loadData();
          }}
          isRetrying={isLoading}
        />
      ) : (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-8 shadow-2xs space-y-6">
        {isLoading && (
          <div className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 py-3 text-xs font-medium text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Memuat data application cost...
          </div>
        )}

        {/* Controls: Search & Filters */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by project or document..."
              className="w-full pl-10 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:border-primary transition-colors text-slate-800 placeholder:text-slate-400"
            />
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto flex-wrap justify-end">
            {/* Document Type Filter */}
            <div className="relative w-full sm:w-48">
              <select
                value={selectedDocType}
                onChange={(e) => {
                  setSelectedDocType(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2 pr-9 text-xs font-medium text-slate-700 cursor-pointer focus:outline-hidden focus:border-primary transition-colors"
              >
                <option value="ALL">All Documents</option>
                {canViewProductionCosts && <option value="Production Cost">Production Cost</option>}
                {canViewFinancialDocs && <option value="Quotation">Quotation</option>}
                {canViewFinancialDocs && <option value="Invoice">Invoice</option>}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Status Filter */}
            <div className="relative w-full sm:w-40">
              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3.5 py-2 pr-9 text-xs font-medium text-slate-700 cursor-pointer focus:outline-hidden focus:border-primary transition-colors"
              >
                <option value="ALL">All Status</option>
                <option value="Approved">Approved / Paid</option>
                <option value="Pending">Pending / Sent</option>
                <option value="Revise">Revise / Rejected</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {canViewFinancialDocs && (
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Export Excel</span>
              </button>
            )}
          </div>
        </div>

        {/* 1. TAMPILAN DESKTOP (TABLE) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[750px]">
            <thead>
              <tr className="border-b border-slate-100 text-xs sm:text-sm font-bold text-slate-700">
                <th className="py-4 px-6 text-center font-bold text-slate-700">Project Name</th>
                <th className="py-4 px-6 text-center font-bold text-slate-700">Application Document</th>
                <th className="py-4 px-6 text-center font-bold text-slate-700">Application Date</th>
                <th className="py-4 px-6 text-center font-bold text-slate-700">Total Cost</th>
                <th className="py-4 px-6 text-center font-bold text-slate-700">Status</th>
                <th className="py-4 px-6 text-center font-bold text-slate-700">Action</th>
              </tr>
            </thead>
            <tbody className="text-xs sm:text-sm text-slate-700">
              {displayedItems.map((item) => (
                <tr
                  key={item.id}
                  className="bg-white hover:bg-slate-50/50 transition-colors border-b border-slate-100/60"
                >
                  <td className="py-6 px-6 font-medium text-slate-800 text-left">{item.projectName}</td>
                  <td className="py-6 px-6 text-slate-700 text-center font-normal">{item.applicationDocument}</td>
                  <td className="py-6 px-6 text-slate-700 text-center font-normal">{formatDateID(item.applicationDate)}</td>
                  <td className="py-6 px-6 text-slate-800 text-center font-medium whitespace-nowrap">
                    {formatRupiahWithSpace(item.totalCost)}
                  </td>
                  <td className="py-6 px-6 text-center">{renderStatusBadge(item.status)}</td>
                  <td className="py-6 px-6 text-center">
                    <Link
                      href={getApplicationDetailUrl(item.applicationDocument, item.id)}
                      className="w-8 h-8 rounded-full text-blue-500 hover:bg-blue-50 transition-colors inline-flex items-center justify-center cursor-pointer"
                      title="Lihat Detail Application Cost"
                    >
                      <Eye className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 2. TAMPILAN MOBILE (CARD VIEW) */}
        <div className="block md:hidden divide-y divide-slate-100 -mx-2 px-2">
          {displayedItems.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-white space-y-3 border border-slate-100 my-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold text-sm text-slate-900 leading-snug">
                  {item.projectName}
                </span>
                <div className="shrink-0">{renderStatusBadge(item.status)}</div>
              </div>

              <div className="flex flex-col gap-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">{item.applicationDocument}</span>
                <span>Date: {formatDateID(item.applicationDate)}</span>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-50">
                <span>Total: <strong className="text-slate-800 text-[13px] ml-1">{formatRupiahWithSpace(item.totalCost)}</strong></span>
                <div className="flex items-center gap-2">
                  <Link
                    href={getApplicationDetailUrl(item.applicationDocument, item.id)}
                    className="rounded-lg p-2 text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors inline-flex items-center justify-center"
                    title="View Detail"
                  >
                    <Eye className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Table Footer Pagination matching design 1:1 */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-100 text-xs sm:text-sm text-slate-500 font-normal select-none">
          <div>
            <span>
              Showing {totalData === 0 ? 0 : displayedItems.length} data out of {totalData}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 hidden sm:inline">Show</span>
              <div className="relative inline-block">
                <select
                  value={dataPerPage}
                  onChange={(e) => handleDataPerPageChange(Number(e.target.value))}
                  className="appearance-none bg-white border border-slate-200 rounded-xl px-3 py-1.5 pr-8 text-xs font-bold text-slate-800 cursor-pointer focus:outline-none focus:border-blue-500"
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
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Halaman Sebelumnya"
              >
                <ArrowLeft className="w-4 h-4 text-slate-800" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={validCurrentPage >= totalPages}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Halaman Selanjutnya"
              >
                <ArrowRight className="w-4 h-4 text-slate-800" />
              </button>
            </div>
          </div>
        </div>

      </div>
      )}
    </div>
  );
}
export default function ApplicationCostPage() {
  return (
    <RoleGuard
      allowed={['DIREKTUR', 'FINANCE', 'SALES', 'PROJECT_MANAGER']}
      fallbackMode="redirect"
      redirectTo="/dashboard"
    >
      <ApplicationCostPageContent />
    </RoleGuard>
  );
}
