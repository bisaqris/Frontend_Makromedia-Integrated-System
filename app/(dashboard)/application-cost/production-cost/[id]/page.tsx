'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import CostReviewSection from '@/components/application-cost/CostReviewSection';
import { applicationCostService } from '@/lib/services/applicationCostService';
import { ApplicationCostItem, ApplicationCostStatus } from '@/types/application-cost';
import { CostReview } from '@/types/cost-review';
import { useAuth } from '@/context/AuthContext';
import { getApiErrorMessage } from '@/lib/utils';
import RoleGuard from '@/components/auth/RoleGuard';

const formatRupiahWithSpace = (val: number) => {
  return `Rp ${(val || 0).toLocaleString('id-ID')}`;
};

function ProductionCostDetailPageContent() {
  const params = useParams();
  const router = useRouter();
  const { role } = useAuth();
  const canApproveCost = role === 'DIREKTUR';
  const canViewContractValue =
    role === 'DIREKTUR' || role === 'FINANCE' || role === 'SALES';

  const id = params?.id as string;

  const [item, setItem] = useState<ApplicationCostItem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [review, setReview] = useState<CostReview | null>(null);
  const [isApprovalReasonModalOpen, setIsApprovalReasonModalOpen] = useState(false);
  const [approvalReason, setApprovalReason] = useState('');

  useEffect(() => {
    let isMounted = true;

    applicationCostService
      .getById(id, 'Production Cost')
      .then((record) => {
        if (!isMounted) return;
        setItem(record);
        setNotes(record?.notes || '');
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setLoadError(getApiErrorMessage(err, 'Gagal memuat data biaya produksi dari backend.'));
        setItem(null);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id]);

  const handleReviewLoaded = useCallback((nextReview: CostReview) => {
    setReview(nextReview);
  }, []);

  const handleStatusUpdate = async (
    status: ApplicationCostStatus,
    message: string,
    tone: 'success' | 'info',
    noteOverride?: string
  ) => {
    setIsSubmitting(true);
    const noteToSend = noteOverride ?? notes;
    try {
      await applicationCostService.updateStatus(id, 'Production Cost', status, noteToSend);
      setItem((prev) => (prev ? { ...prev, status, notes: noteToSend } : prev));
      showToast[tone](message);
      router.push('/application-cost');
    } catch (err: unknown) {
      setIsSubmitting(false);
      showToast.error(getApiErrorMessage(err, 'Gagal memperbarui status pengajuan.'));
    }
  };

  const handleApprove = async () => {
    // Bila analisis AI sudah dibuka dan risikonya tinggi, alasan persetujuan wajib diisi.
    if (review?.riskLevel === 'HIGH') {
      setApprovalReason('');
      setIsApprovalReasonModalOpen(true);
      return;
    }
    await handleStatusUpdate(
      'APPROVED',
      `Pengajuan Biaya Produksi (${item?.projectName ?? ''}) berhasil disetujui!`,
      'success'
    );
  };

  const handleHighRiskApprove = async () => {
    const reason = approvalReason.trim();
    if (!reason) return;
    await handleStatusUpdate(
      'APPROVED',
      `Pengajuan Biaya Produksi (${item?.projectName ?? ''}) berhasil disetujui!`,
      'success',
      reason
    );
  };

  const handleRevise = () =>
    handleStatusUpdate('REJECTED', `Pengajuan Biaya Produksi (${item?.projectName ?? ''}) ditolak.`, 'info');

  const handleCancel = () => {
    router.push('/application-cost');
  };

  if (isLoading) return <div className="p-8 text-center text-slate-500">Loading data...</div>;

  if (loadError) {
    return (
      <div className="space-y-6 pb-16">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 shadow-2xs text-center text-slate-600">
          {loadError}
        </div>
        <div className="flex items-center justify-start">
          <Button type="button" variant="outline" size="md" onClick={handleCancel}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="space-y-6 pb-16">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 shadow-2xs text-center text-slate-500">
          Data application cost dengan ID &quot;{id}&quot; tidak ditemukan.
        </div>
        <div className="flex items-center justify-start">
          <Button type="button" variant="outline" size="md" onClick={handleCancel}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  const contractVal = item.contractValue ?? 0;
  const estimateCostVal = item.estimateCost ?? 0;
  const costPercentVal = item.costPercent ?? 0;
  const estimateProfitVal = item.estimateProfit ?? 0;
  const profitMarginVal = item.profitMargin ?? 0;

  const categories = item.categories ?? [];
  const isPending = item.status === 'PENDING' || item.status === 'Pending';

  return (
    <div className="space-y-6 pb-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4 shadow-2xs">
          <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-xs sm:text-sm">
            <div>
              <span className="text-slate-400 font-medium block mb-1">Nama Project Officer</span>
              <p className="text-sm sm:text-base font-bold text-slate-800">
                {item.projectOfficer || '-'}
              </p>
            </div>

            <div>
              <span className="text-slate-400 font-medium block mb-1">Venue / Lokasi</span>
              <p className="text-sm sm:text-base font-bold text-slate-800">
                {item.venue || '-'}
              </p>
            </div>

            <div>
              <span className="text-slate-400 font-medium block mb-1">Nama Project / Event</span>
              <p className="text-sm sm:text-base font-bold text-slate-800">
                {item.projectName || '-'}
              </p>
            </div>

            <div>
              <span className="text-slate-400 font-medium block mb-1">Tanggal Pelaksanaan</span>
              <p className="text-sm sm:text-base font-bold text-slate-800">
                {item.eventDate || '-'}
              </p>
            </div>

            <div>
              <span className="text-slate-400 font-medium block mb-1">Nama Klien Utama</span>
              <p className="text-sm sm:text-base font-bold text-slate-800">
                {item.mainClient || '-'}
              </p>
            </div>

            <div>
              <span className="text-slate-400 font-medium block mb-1">Nama EO / Instansi</span>
              <p className="text-sm sm:text-base font-bold text-slate-800">
                {item.eoInstance || '-'}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3.5 shadow-2xs">
          {/* PM dapat melihat production cost, tetapi bukan contract value/profit. */}
          <div className={`grid grid-cols-1 gap-3.5 ${canViewContractValue ? 'sm:grid-cols-2' : ''}`}>
            {canViewContractValue && (
              <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl p-4 space-y-1">
                <span className="text-xs text-slate-500 font-medium block">Contract Value</span>
                <p className="text-base sm:text-lg font-extrabold text-slate-900">
                  {formatRupiahWithSpace(contractVal)}
                </p>
              </div>
            )}

            <div className="bg-red-50/60 border border-red-200/80 rounded-xl p-4 space-y-1">
              <span className="text-xs text-slate-500 font-medium block">Estimate Production Cost</span>
              <p className="text-base sm:text-lg font-extrabold text-slate-900">
                {formatRupiahWithSpace(estimateCostVal)}
              </p>
              {canViewContractValue && (
                <p className="text-[11px] text-slate-500 font-medium">Presentase: {costPercentVal}%</p>
              )}
            </div>
          </div>

          {canViewContractValue && (
            <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-4 space-y-1">
              <span className="text-xs text-slate-500 font-medium block">Estimasi Keuntungan Projek</span>
              <p className="text-base sm:text-lg font-extrabold text-slate-900">
                {formatRupiahWithSpace(estimateProfitVal)}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">Margin: {profitMarginVal}%</p>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[750px]">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 font-semibold text-slate-600 text-left">Nama Item / Jenis Pekerjaan</th>
                <th className="py-3 px-4 font-semibold text-slate-600 text-left">Nama Pelaksana / Toko</th>
                <th className="py-3 px-4 font-semibold text-slate-600 text-center">Harga Satuan</th>
                <th className="py-3 px-4 font-semibold text-slate-600 text-center">Jumlah</th>
                <th className="py-3 px-4 font-semibold text-slate-600 text-center">Freq</th>
                <th className="py-3 px-4 font-semibold text-slate-600 text-center">Periode</th>
                <th className="py-3 px-4 font-semibold text-slate-600 text-center">Sub Total</th>
              </tr>
            </thead>
            <tbody className="text-xs sm:text-sm text-slate-700">
              {categories.map((cat) => (
                <React.Fragment key={cat.number}>
                  {/* Group Header Title */}
                  <tr className="border-b border-slate-100 bg-white">
                    <td colSpan={7} className="py-4 px-4 font-bold text-blue-600 text-xs sm:text-sm">
                      {cat.number}. {cat.categoryName}
                    </td>
                  </tr>

                  {/* Items list inside group */}
                  {cat.items.map((item) => (
                    <tr
                      key={item.id}
                      className="bg-white hover:bg-slate-50/50 transition-colors border-b border-slate-50"
                    >
                      <td className="py-4 px-4 text-slate-700 font-normal">{item.itemName}</td>
                      <td className="py-4 px-4 text-slate-700 font-normal">{item.executorName}</td>
                      <td className="py-4 px-4 text-center text-slate-700 font-normal whitespace-nowrap">
                        {formatRupiahWithSpace(item.unitPrice)}
                      </td>
                      <td className="py-4 px-4 text-center text-slate-700 font-normal whitespace-nowrap">
                        {item.quantity} {item.unitLabel}
                      </td>
                      <td className="py-4 px-4 text-center text-slate-700 font-normal whitespace-nowrap">
                        {item.freq} {item.freqUnitLabel}
                      </td>
                      <td className="py-4 px-4 text-center text-slate-700 font-normal whitespace-nowrap">
                        {item.period}
                      </td>
                      <td className="py-4 px-4 text-center text-slate-800 font-normal whitespace-nowrap">
                        {formatRupiahWithSpace(item.subTotal)}
                      </td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-6 border-t border-slate-100 space-y-3">
          {canViewContractValue && (
            <div className="flex justify-end gap-12 text-xs font-semibold text-slate-700 pb-2 border-b border-slate-200">
              <span className="w-24 text-right">Presentase</span>
              <span className="w-36 text-right">Total</span>
            </div>
          )}

          {canViewContractValue ? (
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <span className="text-sm font-bold text-accent">Total Biaya Project:</span>
              <div className="flex gap-12">
                <span className="w-24 text-right text-sm font-bold text-accent">{costPercentVal}%</span>
                <span className="w-36 text-right text-sm font-bold text-accent">
                  {formatRupiahWithSpace(estimateCostVal)}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <span className="text-sm font-bold text-accent">Total Biaya Project:</span>
              <span className="w-36 text-right text-sm font-bold text-accent">
                {formatRupiahWithSpace(estimateCostVal)}
              </span>
            </div>
          )}

          {canViewContractValue && (
            <div className="flex justify-between items-center py-2">
              <span className="text-sm font-bold text-accent">Total Profit:</span>
              <div className="flex gap-12">
                <span className="w-24 text-right text-sm font-bold text-accent">{profitMarginVal}%</span>
                <span className="w-36 text-right text-sm font-bold text-accent">
                  {formatRupiahWithSpace(estimateProfitVal)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Notes Box Section */}
      {(() => {
        const isNotesDisabled =
          !item ||
          isSubmitting ||
          item.status === 'APPROVED' ||
          item.status === 'Approved' ||
          item.status === 'REJECTED' ||
          item.status === 'Revise';

        return (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-2 shadow-2xs">
            <label className="block text-xs font-semibold text-slate-700">Notes</label>
            <textarea
              rows={3}
              placeholder={isNotesDisabled ? 'Tidak ada catatan tambahan.' : 'Notes approval...'}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isNotesDisabled}
              readOnly={isNotesDisabled}
              className={`w-full border rounded-xl p-4 text-xs sm:text-sm resize-none transition-colors ${
                isNotesDisabled
                  ? 'bg-slate-50 text-slate-500 border-slate-200 cursor-not-allowed select-none'
                  : 'border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary'
              }`}
            />
          </div>
        );
      })()}

      {/* Analisis AI hanya untuk Direktur saat pengajuan masih pending. */}
      {canApproveCost && isPending && (
        <CostReviewSection costId={id} onReviewLoaded={handleReviewLoaded} />
      )}

      {/* Action Buttons Row (Cancel, Revise, Approve) WITHOUT Preview Button */}
      <div className="flex items-center justify-between pt-4">
        {canApproveCost && isPending && (
          <>
            <Button
              type="button"
              variant="outline"
              size="md"
              className="min-w-[130px] sm:min-w-[150px] px-8 border-slate-300 text-slate-700 font-semibold rounded-xl"
              onClick={handleCancel}
            >
              Cancel
            </Button>

            <div className="flex items-center gap-4">
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={isSubmitting}
                className="min-w-[130px] sm:min-w-[150px] px-8 border-orange-300 text-orange-500 hover:bg-orange-50 font-semibold rounded-xl disabled:opacity-50"
                onClick={handleRevise}
              >
                {isSubmitting ? 'Memproses...' : 'Revise'}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                disabled={isSubmitting}
                className="min-w-[130px] sm:min-w-[150px] px-8 bg-primary text-white font-semibold rounded-xl disabled:opacity-50"
                onClick={handleApprove}
              >
                {isSubmitting ? 'Memproses...' : 'Approve'}
              </Button>
            </div>
          </>
        )}
      </div>

      <Modal
        isOpen={isApprovalReasonModalOpen}
        onClose={() => {
          if (!isSubmitting) setIsApprovalReasonModalOpen(false);
        }}
        title="Alasan Persetujuan"
        maxWidth="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={isSubmitting}
              onClick={() => setIsApprovalReasonModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={!approvalReason.trim() || isSubmitting}
              isLoading={isSubmitting}
              onClick={handleHighRiskApprove}
            >
              Lanjut
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <label
            htmlFor="approval-reason"
            className="block text-xs font-semibold text-slate-700"
          >
            Risiko tinggi: mengapa tetap disetujui?
          </label>
          <textarea
            id="approval-reason"
            rows={4}
            value={approvalReason}
            onChange={(e) => setApprovalReason(e.target.value)}
            placeholder="Tuliskan alasan persetujuan..."
            disabled={isSubmitting}
            className="w-full border border-slate-200 rounded-xl p-3 text-xs sm:text-sm text-slate-800 placeholder-slate-400 resize-none focus:outline-none focus:border-primary disabled:bg-slate-50"
            autoFocus
          />
        </div>
      </Modal>
    </div>
  );
}

export default function ProductionCostDetailPage() {
  return (
    <RoleGuard
      allowed={['DIREKTUR', 'FINANCE', 'SALES', 'PROJECT_MANAGER']}
      fallbackMode="redirect"
      redirectTo="/dashboard"
    >
      <ProductionCostDetailPageContent />
    </RoleGuard>
  );
}
