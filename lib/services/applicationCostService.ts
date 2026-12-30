import { apiClient } from '@/lib/apiClient';
import {
  ApplicationCostDocType,
  ApplicationCostItem,
  ApplicationCostStatus,
} from '@/types/application-cost';
import {
  AiObservation,
  CitedFact,
  CostFinding,
  CostReview,
  CostReviewRiskLevel,
} from '@/types/cost-review';

interface BackendClient {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  company?: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
}

interface BackendProject {
  id: string;
  name: string;
  contractValue?: number | string | null;
  venue?: string | null;
  eventDate?: string | null;
  client?: BackendClient | null;
  projectManager?: { name?: string | null } | null;
}

interface BackendProjectsPage {
  data: BackendProject[];
  meta: { totalPages: number };
}

interface BackendLineItem {
  id: string;
  item: string;
  description?: string | null;
  quantity: number;
  unitPrice: number | string;
  frequency?: number;
  period?: string | null;
  subTotal: number | string;
}

interface BackendQuotation {
  id: string;
  projectId: string;
  quotationNumber: string;
  subtotal: number | string;
  discountPercent: number | string;
  discountAmount?: number | string;
  taxAmount: number | string;
  totalValue: number | string;
  status: 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED';
  notes?: string | null;
  statusNote?: string | null;
  createdAt: string;
  items: BackendLineItem[];
  project?: BackendProject | null;
}

interface BackendInvoice {
  id: string;
  projectId: string;
  invoiceNumber: string;
  subtotal?: number | string | null;
  discountAmount?: number | string | null;
  taxPercent?: number | string | null;
  taxAmount?: number | string | null;
  amount: number | string;
  downPayment?: number | string | null;
  paymentTermLabel?: string | null;
  termsOfCondition?: string[];
  status: 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED' | 'PAID' | 'OVERDUE';
  dueDate?: string | null;
  paymentInstruction?: string | null;
  notes?: string | null;
  statusNote?: string | null;
  createdAt: string;
  items: BackendLineItem[];
  project?: BackendProject | null;
}

interface BackendProductionCost {
  id: string;
  projectId: string;
  category: string;
  description?: string | null;
  executorName?: string | null;
  unitPrice: number | string;
  quantity: number;
  frequency: number;
  period?: string | null;
  amount: number | string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionNote?: string | null;
  createdAt: string;
  project?: BackendProject | null;
}

const toNumber = (value: number | string | null | undefined): number =>
  Number(value ?? 0);

const formatDate = (value?: string | null): string =>
  value ? value.slice(0, 10) : '';

const mapLineItems = (items: BackendLineItem[]) =>
  items.map((item) => ({
    id: item.id,
    itemName: item.item,
    descriptions: item.description ? [item.description] : [],
    unitPrice: toNumber(item.unitPrice),
    quantity: item.quantity,
    freq: item.frequency ?? 1,
    period: item.period ?? '',
    subTotal: toNumber(item.subTotal),
  }));

const mapClientInfo = (project: BackendProject) => {
  const client = project.client;
  const company = client?.company;
  return {
    mainClient: company?.name ?? client?.name ?? undefined,
    clientPIC: client?.name ?? undefined,
    clientAddress: client?.address ?? company?.address ?? undefined,
    clientEmail: client?.email ?? company?.email ?? undefined,
  };
};

const mapQuotation = (quotation: BackendQuotation): ApplicationCostItem => {
  const project = quotation.project ?? { id: quotation.projectId, name: '' };
  return {
    id: quotation.id,
    projectId: quotation.projectId,
    projectName: project.name,
    applicationDocument: 'Quotation',
    applicationDate: formatDate(quotation.createdAt),
    totalCost: toNumber(quotation.totalValue),
    status:
      quotation.status === 'REJECTED'
        ? 'Revise'
        : quotation.status === 'APPROVED'
          ? 'Approved'
          : quotation.status,
    projectOfficer: project.projectManager?.name ?? undefined,
    venue: project.venue ?? undefined,
    eventDate: formatDate(project.eventDate),
    ...mapClientInfo(project),
    documentNumber: quotation.quotationNumber,
    releaseDate: formatDate(quotation.createdAt),
    contractValue: toNumber(quotation.totalValue),
    lineItems: mapLineItems(quotation.items),
    discountPercent: toNumber(quotation.discountPercent),
    discountAmount: quotation.discountAmount == null ? 0 : toNumber(quotation.discountAmount),
    pph: toNumber(quotation.taxAmount),
    notes: quotation.statusNote ?? quotation.notes ?? undefined,
  };
};

const mapInvoice = (invoice: BackendInvoice): ApplicationCostItem => {
  const project = invoice.project ?? { id: invoice.projectId, name: '' };
  return {
    id: invoice.id,
    projectId: invoice.projectId,
    projectName: project.name,
    applicationDocument: 'Invoice',
    applicationDate: formatDate(invoice.createdAt),
    totalCost: toNumber(invoice.amount),
    status:
      invoice.status === 'REJECTED'
        ? 'Revise'
        : invoice.status === 'APPROVED'
          ? 'Approved'
          : invoice.status,
    projectOfficer: project.projectManager?.name ?? undefined,
    venue: project.venue ?? undefined,
    eventDate: formatDate(project.eventDate),
    ...mapClientInfo(project),
    documentNumber: invoice.invoiceNumber,
    releaseDate: formatDate(invoice.createdAt),
    dueDate: formatDate(invoice.dueDate),
    contractValue:
      project.contractValue == null ? undefined : toNumber(project.contractValue),
    lineItems: mapLineItems(invoice.items),
    discountAmount: invoice.discountAmount == null ? 0 : toNumber(invoice.discountAmount),
    taxPercent: invoice.taxPercent == null ? undefined : toNumber(invoice.taxPercent),
    pph: invoice.taxAmount == null ? undefined : toNumber(invoice.taxAmount),
    termsOfCondition:
      invoice.termsOfCondition && invoice.termsOfCondition.length > 0
        ? invoice.termsOfCondition
        : undefined,
    paymentInstruction: invoice.paymentInstruction ?? undefined,
    paymentTermLabel: invoice.paymentTermLabel ?? undefined,
    previousPayment: invoice.downPayment == null ? undefined : toNumber(invoice.downPayment),
    notes: invoice.statusNote ?? invoice.notes ?? undefined,
  };
};

const mapProductionCost = (
  cost: BackendProductionCost,
  project: BackendProject
): ApplicationCostItem => ({
  id: cost.id,
  projectId: cost.projectId,
  projectName: project.name,
  applicationDocument: 'Production Cost',
  applicationDate: formatDate(cost.createdAt),
  totalCost: toNumber(cost.amount),
  status: cost.status,
  projectOfficer: cost.executorName ?? project.projectManager?.name ?? undefined,
  venue: project.venue ?? undefined,
  eventDate: formatDate(project.eventDate),
  ...mapClientInfo(project),
  contractValue: toNumber(project.contractValue),
  estimateCost: toNumber(cost.amount),
  estimateProfit: toNumber(project.contractValue) - toNumber(cost.amount),
  costPercent: project.contractValue
    ? (toNumber(cost.amount) / toNumber(project.contractValue)) * 100
    : 0,
  notes: cost.rejectionNote ?? undefined,
  categories: [
    {
      number: 1,
      categoryName: cost.category,
      items: [
        {
          id: cost.id,
          itemName: cost.description ?? cost.category,
          executorName: cost.executorName ?? '',
          unitPrice: toNumber(cost.unitPrice),
          quantity: cost.quantity,
          unitLabel: '',
          freq: cost.frequency,
          freqUnitLabel: '',
          period: cost.period ?? '',
          subTotal: toNumber(cost.amount),
        },
      ],
    },
  ],
});

const toRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const toRecordList = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value
        .map(toRecord)
        .filter((item): item is Record<string, unknown> => item !== null)
    : [];

const toRiskLevel = (value: unknown): CostReviewRiskLevel => {
  const raw = typeof value === 'string' ? value.toUpperCase() : '';
  if (raw === 'HIGH') return 'HIGH';
  if (raw === 'MEDIUM') return 'MEDIUM';
  return 'LOW';
};

const toOptionalNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
};

const mapCostReview = (raw: unknown): CostReview => {
  const data = toRecord(raw);
  if (!data) {
    throw new Error('Format analisis tidak valid.');
  }

  const ai = toRecord(data.ai) ?? {};
  const metrics = toRecord(data.metrics) ?? {};
  const mode = typeof ai.mode === 'string' ? ai.mode.toUpperCase() : '';

  const findings: CostFinding[] = toRecordList(data.findings).map((finding) => ({
    code: typeof finding.code === 'string' ? finding.code : undefined,
    severity: toRiskLevel(finding.severity),
    message: typeof finding.message === 'string' ? finding.message : '',
  }));

  const observations: AiObservation[] = toRecordList(ai.observations).map(
    (observation) => ({
      text: typeof observation.text === 'string' ? observation.text : '',
      facts: toRecordList(observation.facts).map((fact): CitedFact => ({
        label: typeof fact.label === 'string' ? fact.label : '',
        display: typeof fact.display === 'string' ? fact.display : '',
      })),
    })
  );

  return {
    riskLevel: toRiskLevel(data.riskLevel),
    findings,
    observations,
    checks: Array.isArray(ai.checks) ? ai.checks.map((check) => String(check)) : [],
    unavailableReason:
      typeof ai.reason === 'string' ? ai.reason : undefined,
    usedAgent: mode === 'AGENT',
    projectedShare: toOptionalNumber(metrics.projectedShare),
  };
};

async function loadProjects(): Promise<BackendProject[]> {
  const firstPage = await apiClient.get<BackendProjectsPage>('/projects', {
    params: { page: 1, limit: 100 },
  });
  const projects = [...firstPage.data.data];
  const pageCount = firstPage.data.meta.totalPages;
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      apiClient.get<BackendProjectsPage>('/projects', {
        params: { page: index + 2, limit: 100 },
      })
    )
  );
  remainingPages.forEach((page) => projects.push(...page.data.data));
  return projects;
}

async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  map: (value: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(values.length);
  let nextIndex = 0;

  const workers = Array.from(
    { length: Math.min(concurrency, values.length) },
    async () => {
      while (nextIndex < values.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await map(values[index]);
      }
    }
  );
  await Promise.all(workers);
  return results;
}

async function loadBackendItems(
  options: {
    includeFinancialDocs?: boolean;
    includeProductionCosts?: boolean;
  } = {}
): Promise<ApplicationCostItem[]> {
  const includeFinancialDocs = options.includeFinancialDocs ?? true;
  const includeProductionCosts = options.includeProductionCosts ?? true;

  const [projects, quotationsRes, invoicesRes] = await Promise.all([
    loadProjects(),
    includeFinancialDocs
      ? apiClient.get<{ data: BackendQuotation[] } | BackendQuotation[]>('/quotations', {
          params: { limit: 100 },
        })
      : Promise.resolve(null),
    includeFinancialDocs
      ? apiClient.get<{ data: BackendInvoice[] } | BackendInvoice[]>('/invoices', {
          params: { limit: 100 },
        })
      : Promise.resolve(null),
  ]);

  const projectMap = new Map<string, BackendProject>(
    projects.map((p) => [p.id, p])
  );

  const rawQuotations: BackendQuotation[] = quotationsRes
    ? Array.isArray(quotationsRes.data)
      ? quotationsRes.data
      : (quotationsRes.data as { data: BackendQuotation[] })?.data ?? []
    : [];

  const rawInvoices: BackendInvoice[] = invoicesRes
    ? Array.isArray(invoicesRes.data)
      ? invoicesRes.data
      : (invoicesRes.data as { data: BackendInvoice[] })?.data ?? []
    : [];

  const costLists = includeProductionCosts
    ? await mapWithConcurrency(projects, 6, async (project) => {
        const response = await apiClient.get<BackendProductionCost[]>(
          `/production-costs/project/${project.id}`
        );
        const raw = Array.isArray(response.data)
          ? response.data
          : (response.data as { data: BackendProductionCost[] })?.data ?? [];
        return raw.map((cost) => mapProductionCost(cost, project));
      })
    : [];

  const quotationItems = rawQuotations.map((q) =>
    mapQuotation({ ...q, project: q.project ?? projectMap.get(q.projectId) ?? null })
  );

  const invoiceItems = rawInvoices.map((inv) =>
    mapInvoice({ ...inv, project: inv.project ?? projectMap.get(inv.projectId) ?? null })
  );

  const documents = [
    ...costLists.flat(),
    ...quotationItems,
    ...invoiceItems,
  ];

  return documents.sort((a, b) =>
    b.applicationDate.localeCompare(a.applicationDate)
  );
}

export const applicationCostService = {
  getAll: async (options?: {
    includeFinancialDocs?: boolean;
    includeProductionCosts?: boolean;
  }): Promise<ApplicationCostItem[]> => loadBackendItems(options),

  getById: async (
    id: string,
    documentType?: ApplicationCostDocType
  ): Promise<ApplicationCostItem | null> => {
    if (documentType === 'Quotation') {
      const response = await apiClient.get<BackendQuotation>(`/quotations/${id}`);
      return mapQuotation(response.data);
    }

    if (documentType === 'Invoice') {
      const response = await apiClient.get<BackendInvoice>(`/invoices/${id}`);
      return mapInvoice(response.data);
    }

    return (await loadBackendItems()).find((item) => item.id === id) ?? null;
  },

  getReview: async (id: string): Promise<CostReview> => {
    const response = await apiClient.get<unknown>(
      `/production-costs/${id}/review`,
      { timeout: 60000 }
    );
    return mapCostReview(response.data);
  },

  updateStatus: async (
    id: string,
    documentType: ApplicationCostDocType,
    status: ApplicationCostStatus,
    notes?: string
  ): Promise<void> => {
    if (documentType === 'Production Cost') {
      if (status === 'APPROVED' || status === 'Approved') {
        await apiClient.patch(`/production-costs/${id}/approve`, { note: notes });
        return;
      }
      if (status === 'REJECTED' || status === 'Revise') {
        await apiClient.patch(`/production-costs/${id}/reject`, {
          rejectionNote: notes ?? '',
          note: notes,
        });
        return;
      }
      throw new Error(`Status "${status}" tidak didukung untuk production cost.`);
    }

    if (documentType === 'Quotation') {
      const apiStatus =
        status === 'Approved' || status === 'APPROVED' ? 'APPROVED' :
        status === 'Revise' || status === 'REJECTED' ? 'REJECTED' :
        status;
      if (!['APPROVED', 'REJECTED'].includes(apiStatus)) {
        throw new Error(`Status "${status}" tidak didukung untuk quotation (hanya APPROVED atau REJECTED).`);
      }
      await apiClient.patch(`/quotations/${id}/status`, {
        status: apiStatus,
        note: notes,
      });
      return;
    }

    // Invoice status handling (v2 workflow: DRAFT -> APPROVED|REJECTED -> PAID|OVERDUE)
    let apiStatus: string = status;
    if (status === 'Approved' || status === 'APPROVED') {
      apiStatus = 'APPROVED';
    } else if (status === 'Revise' || status === 'REJECTED') {
      apiStatus = 'REJECTED';
    } else if (status === 'PAID') {
      apiStatus = 'PAID';
    } else if (status === 'OVERDUE') {
      apiStatus = 'OVERDUE';
    }

    await apiClient.patch(`/invoices/${id}/status`, {
      status: apiStatus,
      note: notes,
    });
  },
};
