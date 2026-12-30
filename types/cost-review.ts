export type CostReviewRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface CostFinding {
  code?: string;
  severity: CostReviewRiskLevel;
  message: string;
}

/** Angka sumber yang dicetak backend, bukan oleh model AI. */
export interface CitedFact {
  label: string;
  display: string;
}

export interface AiObservation {
  text: string;
  facts: CitedFact[];
}

/** Hasil `GET /production-costs/:id/review`. */
export interface CostReview {
  riskLevel: CostReviewRiskLevel;

  /** Temuan aturan deterministik; selalu ditampilkan. */
  findings: CostFinding[];
  observations: AiObservation[];
  checks: string[];

  /** Diisi bila narasi AI tidak tersedia. */
  unavailableReason?: string;
  usedAgent: boolean;

  /** Total biaya disetujui + pengajuan ini, dibagi nilai kontrak. */
  projectedShare?: number;
}
