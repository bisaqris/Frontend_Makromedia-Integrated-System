'use client';

import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Sparkles } from 'lucide-react';
import Button from '@/components/ui/Button';
import { applicationCostService } from '@/lib/services/applicationCostService';
import { getApiErrorMessage } from '@/lib/utils';
import { CostReview, CostReviewRiskLevel } from '@/types/cost-review';

interface CostReviewSectionProps {
  costId: string;
  onReviewLoaded: (review: CostReview) => void;
}

const RISK_STYLES: Record<
  CostReviewRiskLevel,
  { label: string; badgeClassName: string; dotClassName: string }
> = {
  LOW: {
    label: 'Risiko rendah',
    badgeClassName: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClassName: 'bg-emerald-500',
  },
  MEDIUM: {
    label: 'Perlu dicek',
    badgeClassName: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClassName: 'bg-amber-500',
  },
  HIGH: {
    label: 'Risiko tinggi',
    badgeClassName: 'bg-red-50 text-red-700 border-red-200',
    dotClassName: 'bg-red-500',
  },
};

const unavailableText = (reason?: string | null): string => {
  switch (reason) {
    case 'NOT_CONFIGURED':
      return 'Saran AI belum dikonfigurasi.';
    case 'RATE_LIMITED':
      return 'Kuota AI habis untuk sementara. Coba lagi nanti.';
    case 'TIMEOUT':
      return 'AI terlalu lama merespons.';
    case 'VERIFICATION_FAILED':
      return 'Saran AI ditolak karena tidak lolos verifikasi.';
    default:
      return 'Saran AI tidak tersedia.';
  }
};

export default function CostReviewSection({
  costId,
  onReviewLoaded,
}: CostReviewSectionProps) {
  const [requested, setRequested] = useState(false);
  const [requestKey, setRequestKey] = useState(0);
  const [review, setReview] = useState<CostReview | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!requested) return;

    let cancelled = false;

    applicationCostService
      .getReview(costId)
      .then((result) => {
        if (cancelled) return;
        setReview(result);
        onReviewLoaded(result);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(getApiErrorMessage(err, 'Gagal memuat analisis pengajuan.'));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [requested, requestKey, costId, onReviewLoaded]);

  const handleRequest = () => {
    setIsLoading(true);
    setRequested(true);
  };

  const handleRetry = () => {
    setError(null);
    setIsLoading(true);
    setRequestKey((prev) => prev + 1);
  };

  if (!requested) {
    return (
      <div>
        <Button
          type="button"
          variant="outline"
          size="md"
          leftIcon={<Sparkles className="w-4 h-4" />}
          onClick={handleRequest}
        >
          Analisis pengajuan
        </Button>
      </div>
    );
  }

  if (isLoading || (!review && !error)) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs flex items-center justify-center gap-2 py-8 text-xs sm:text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Memuat analisis pengajuan...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-3">
        <p className="text-xs sm:text-sm text-red-600">{error}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={handleRetry}
        >
          Coba lagi
        </Button>
      </div>
    );
  }

  if (!review) return null;

  const risk = RISK_STYLES[review.riskLevel];
  const projectedPercent =
    typeof review.projectedShare === 'number' ? review.projectedShare * 100 : null;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${risk.badgeClassName}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${risk.dotClassName}`} />
          {risk.label}
        </span>

        {projectedPercent !== null && (
          <span className="text-xs text-slate-600">
            Total biaya bila disetujui:{' '}
            <span className="font-semibold text-slate-800">
              {projectedPercent.toLocaleString('id-ID', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}
              %
            </span>{' '}
            dari nilai kontrak
          </span>
        )}
      </div>

      <div className="space-y-2">
        {review.findings.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-600">
            Tidak ada temuan dari pemeriksaan otomatis.
          </p>
        ) : (
          review.findings.map((finding, index) => {
            const findingRisk = RISK_STYLES[finding.severity];
            return (
              <div
                key={`${finding.code ?? 'finding'}-${index}`}
                className="flex items-start gap-2 text-xs sm:text-sm text-slate-700"
              >
                <span
                  className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${findingRisk.dotClassName}`}
                />
                <span>{finding.message}</span>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-slate-100 pt-4 space-y-3">
        {review.observations.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-600">
            {unavailableText(review.unavailableReason)}
          </p>
        ) : (
          <>
            <h4 className="text-xs sm:text-sm font-semibold text-slate-800">
              {review.usedAgent
                ? 'Saran AI (dengan penelusuran data)'
                : 'Saran AI'}
            </h4>

            <div className="space-y-3">
              {review.observations.map((observation, index) => (
                <div key={index} className="space-y-1">
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {observation.text}
                  </p>
                  {observation.facts.map((fact, factIndex) => (
                    <p
                      key={factIndex}
                      className="text-[11px] sm:text-xs text-slate-500"
                    >
                      {fact.label}: {fact.display}
                    </p>
                  ))}
                </div>
              ))}
            </div>

            {review.checks.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <h4 className="text-xs sm:text-sm font-semibold text-slate-800">
                  Hal untuk diperiksa
                </h4>
                <ul className="space-y-1">
                  {review.checks.map((check, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-2 text-xs sm:text-sm text-slate-700"
                    >
                      <span className="leading-5">•</span>
                      <span>{check}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed">
        Hanya alat bantu. AI tidak memeriksa lampiran atau bukti transaksi;
        keputusan tetap pada Direktur.
      </p>
    </div>
  );
}
