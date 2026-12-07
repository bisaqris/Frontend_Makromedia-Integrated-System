import { apiClient } from '@/lib/apiClient';
import { unwrapArray } from '@/lib/utils';
import {
  PaymentHistoryItem,
  ProjectCostItem,
  ProjectLink,
  ProjectProgress,
  ProjectTask,
} from '@/types/project';

export interface ProjectAttachmentItem {
  id: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy?: { id: string; name: string; role?: string } | null;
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
}

interface BackendTask {
  id: string;
  title: string;
  description?: string | null;
  dueDate?: string | null;
  status: ProjectTask['status'];
  progress?: number;
  assignedToId?: string | null;
  assignedTo?: { name?: string } | null;
}

interface BackendPayment {
  id: string;
  paidAt: string;
  amount: number | string;
  paymentMethod?: string | null;
  bankTo?: string | null;
  bankAccount?: string | null;
  note?: string | null;
}

interface BackendDocument {
  items: Array<{
    id: string;
    item: string;
    description?: string | null;
    unitPrice: number | string;
    quantity: number;
    frequency: number;
    period?: string | null;
    subTotal: number | string;
  }>;
}

const toNumber = (value: number | string): number => Number(value);

const mapCost = (item: BackendProductionCost): ProjectCostItem => ({
  id: item.id,
  projectId: item.projectId,
  category: item.category,
  description: item.description ?? '',
  executor: item.executorName ?? '',
  unitCost: toNumber(item.unitPrice),
  quantity: item.quantity,
  unit: '',
  freq: item.frequency,
  period: item.period ?? '',
  totalCost: toNumber(item.amount),
});

const mapTask = (task: BackendTask): ProjectTask => ({
  id: task.id,
  title: task.title,
  description: task.description ?? undefined,
  dueDate: task.dueDate?.slice(0, 10) ?? '',
  picName: task.assignedTo?.name ?? '',
  assignedToId: task.assignedToId ?? undefined,
  progress: task.progress ?? 0,
  status: task.status,
});

const mapPayment = (payment: BackendPayment): PaymentHistoryItem => ({
  id: payment.id,
  date: payment.paidAt.slice(0, 10),
  amount: toNumber(payment.amount),
  paymentMethod: payment.paymentMethod ?? '',
  toAccount: payment.bankTo ?? '',
  fromAccount: payment.bankAccount ?? '',
  notes: payment.note ?? '',
});

const mapDocumentItems = (document: BackendDocument, projectId: string): ProjectCostItem[] =>
  (Array.isArray(document?.items) ? document.items : []).map((item) => ({
    id: item.id,
    projectId,
    category: '',
    description: item.item,
    executor: item.description ?? '',
    unitCost: toNumber(item.unitPrice),
    quantity: item.quantity,
    unit: '',
    freq: item.frequency,
    period: item.period ?? '',
    totalCost: toNumber(item.subTotal),
  }));

export const projectWorkflowService = {
  async getProductionCosts(projectId: string): Promise<ProjectCostItem[]> {
    const response = await apiClient.get<BackendProductionCost[]>(
      `/production-costs/project/${projectId}`
    );
    return unwrapArray<BackendProductionCost>(response.data).map(mapCost);
  },

  async getTasks(projectId: string): Promise<ProjectTask[]> {
    const response = await apiClient.get<BackendTask[]>(`/projects/${projectId}/tasks`);
    return unwrapArray<BackendTask>(response.data).map(mapTask);
  },

  async getPayments(projectId: string): Promise<PaymentHistoryItem[]> {
    const response = await apiClient.get<BackendPayment[]>(`/projects/${projectId}/payments`);
    return unwrapArray<BackendPayment>(response.data).map(mapPayment);
  },

  async createProductionCost(
    projectId: string,
    item: Omit<ProjectCostItem, 'id' | 'projectId'>
  ): Promise<ProjectCostItem> {
    const response = await apiClient.post<BackendProductionCost>('/production-costs', {
      projectId,
      category: item.category,
      description: item.description,
      executorName: item.executor,
      unitPrice: item.unitCost,
      quantity: item.quantity,
      frequency: item.freq,
      period: item.period,
    });
    return mapCost(response.data);
  },

  async updateProductionCost(
    id: string,
    item: Omit<ProjectCostItem, 'id' | 'projectId'>
  ): Promise<ProjectCostItem> {
    const response = await apiClient.patch<BackendProductionCost>(`/production-costs/${id}`, {
      category: item.category,
      description: item.description,
      executorName: item.executor,
      unitPrice: item.unitCost,
      quantity: item.quantity,
      frequency: item.freq,
      period: item.period,
    });
    return mapCost(response.data);
  },

  deleteProductionCost: async (id: string): Promise<void> => {
    await apiClient.delete(`/production-costs/${id}`);
  },

  async createQuotation(
    projectId: string,
    items: ProjectCostItem[],
    options?: { discountPercent?: number; discountAmount?: number; taxAmount?: number; notes?: string }
  ): Promise<ProjectCostItem[]> {
    const sanitizedItems = items.map((item) => ({
      item: String(item.description || 'Item').trim() || 'Item',
      description: item.executor ? String(item.executor) : undefined,
      unitPrice: Math.max(0, Number(item.unitCost) || 0),
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
      frequency: Math.max(1, Math.round(Number(item.freq) || 1)),
      period:
        item.period !== null && item.period !== undefined && String(item.period).trim() !== ''
          ? String(item.period).trim()
          : undefined,
    }));

    const basePayload = {
      projectId,
      quotationNumber: `QUO-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      discountPercent: Math.max(0, Number(options?.discountPercent) || 0),
      taxAmount: Math.max(0, Number(options?.taxAmount) || 0),
      ...(options?.notes ? { notes: options.notes } : {}),
      items: sanitizedItems,
    };

    try {
      const response = await apiClient.post<BackendDocument>('/quotations', {
        ...basePayload,
        discountAmount: Math.max(0, Number(options?.discountAmount) || 0),
      });
      return mapDocumentItems(response.data, projectId);
    } catch (err: unknown) {
      const msg = JSON.stringify(
        (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message ?? ''
      );
      if (msg.includes('should not exist')) {
        const response = await apiClient.post<BackendDocument>('/quotations', basePayload);
        return mapDocumentItems(response.data, projectId);
      }
      throw err;
    }
  },

  async createInvoice(
    projectId: string,
    items: ProjectCostItem[],
    options?: {
      dueDate?: string;
      notes?: string;
      downPayment?: number;
      paymentTermLabel?: string;
      discountAmount?: number;
      taxPercent?: number;
      taxAmount?: number;
      termsOfCondition?: string[];
    }
  ): Promise<ProjectCostItem[]> {
    const sanitizedItems = items.map((item) => ({
      item: String(item.description || 'Item').trim() || 'Item',
      description: item.executor ? String(item.executor) : undefined,
      unitPrice: Math.max(0, Number(item.unitCost) || 0),
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
      frequency: Math.max(1, Math.round(Number(item.freq) || 1)),
      period:
        item.period !== null && item.period !== undefined && String(item.period).trim() !== ''
          ? String(item.period).trim()
          : undefined,
    }));

    const basePayload = {
      projectId,
      invoiceNumber: `INV-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      ...(options?.dueDate ? { dueDate: options.dueDate } : {}),
      ...(options?.notes ? { notes: options.notes } : {}),
      downPayment: Math.max(0, Number(options?.downPayment) || 0),
      ...(options?.paymentTermLabel?.trim()
        ? { paymentTermLabel: options.paymentTermLabel.trim() }
        : {}),
      items: sanitizedItems,
    };

    const fullPayload = {
      ...basePayload,
      discountAmount: Math.max(0, Number(options?.discountAmount) || 0),
      taxPercent: Math.min(100, Math.max(0, Number(options?.taxPercent) || 0)),
      ...(options?.taxAmount !== undefined
        ? { taxAmount: Math.max(0, Number(options.taxAmount) || 0) }
        : {}),
      ...(Array.isArray(options?.termsOfCondition) && options.termsOfCondition.length > 0
        ? { termsOfCondition: options.termsOfCondition }
        : {}),
    };

    try {
      const response = await apiClient.post<BackendDocument>('/invoices', fullPayload);
      return mapDocumentItems(response.data, projectId);
    } catch (err: unknown) {
      const msg = JSON.stringify(
        (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message ?? ''
      );
      if (msg.includes('should not exist')) {
        const response = await apiClient.post<BackendDocument>('/invoices', basePayload);
        return mapDocumentItems(response.data, projectId);
      }
      throw err;
    }
  },

  async createTask(
    projectId: string,
    task: Omit<ProjectTask, 'id'>
  ): Promise<ProjectTask> {
    const response = await apiClient.post<BackendTask>(`/projects/${projectId}/tasks`, {
      title: task.title,
      description: task.description,
      dueDate: task.dueDate || undefined,
      status: task.status,
      assignedToId: task.assignedToId || undefined,
      progress: task.progress ?? (task.status === 'DONE' ? 100 : 0),
    });
    return mapTask(response.data);
  },

  async updateTask(id: string, task: Omit<ProjectTask, 'id'>): Promise<ProjectTask> {
    const response = await apiClient.patch<BackendTask>(`/tasks/${id}`, {
      title: task.title,
      description: task.description,
      dueDate: task.dueDate || undefined,
      status: task.status,
      assignedToId: task.assignedToId || undefined,
    });
    return mapTask(response.data);
  },

  async updateTaskProgress(id: string, progress: number): Promise<ProjectTask> {
    const response = await apiClient.patch<BackendTask>(`/tasks/${id}/progress`, { progress });
    return mapTask(response.data);
  },

  deleteTask: async (id: string): Promise<void> => {
    await apiClient.delete(`/tasks/${id}`);
  },

  async createPayment(
    projectId: string,
    payment: Omit<PaymentHistoryItem, 'id'>
  ): Promise<PaymentHistoryItem> {
    const response = await apiClient.post<BackendPayment>(
      `/projects/${projectId}/payments`,
      {
        amount: payment.amount,
        paymentMethod: payment.paymentMethod,
        bankTo: payment.toAccount,
        bankAccount: payment.fromAccount,
        note: payment.notes,
        paidAt: payment.date,
      }
    );
    return mapPayment(response.data);
  },

  async getLinks(projectId: string): Promise<ProjectLink[]> {
    const response = await apiClient.get<ProjectLink[]>(`/projects/${projectId}/links`);
    return unwrapArray<ProjectLink>(response.data);
  },

  async createLink(
    projectId: string,
    link: { label: string; url: string; type?: 'DELIVERABLE' | 'ADDITIONAL' }
  ): Promise<ProjectLink> {
    const response = await apiClient.post<ProjectLink>(`/projects/${projectId}/links`, link);
    return response.data;
  },

  async updateLink(
    projectId: string,
    linkId: string,
    link: { label?: string; url?: string; type?: 'DELIVERABLE' | 'ADDITIONAL' }
  ): Promise<ProjectLink> {
    const response = await apiClient.patch<ProjectLink>(
      `/projects/${projectId}/links/${linkId}`,
      link
    );
    return response.data;
  },

  async deleteLink(projectId: string, linkId: string): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/links/${linkId}`);
  },

  async getProgress(projectId: string): Promise<ProjectProgress[]> {
    const response = await apiClient.get<ProjectProgress[]>(`/projects/${projectId}/progress`);
    return unwrapArray<ProjectProgress>(response.data);
  },

  async createProgress(
    projectId: string,
    progress: { percentage: number; notes?: string }
  ): Promise<ProjectProgress> {
    const response = await apiClient.post<ProjectProgress>(
      `/projects/${projectId}/progress`,
      progress
    );
    return response.data;
  },

  async deleteProgress(projectId: string, progressId: string): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/progress/${progressId}`);
  },

  async getAttachments(projectId: string): Promise<ProjectAttachmentItem[]> {
    const response = await apiClient.get<ProjectAttachmentItem[]>(
      `/projects/${projectId}/attachments`
    );
    return unwrapArray<ProjectAttachmentItem>(response.data);
  },

  async uploadAttachment(projectId: string, file: File): Promise<ProjectAttachmentItem> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post<ProjectAttachmentItem>(
      `/projects/${projectId}/attachments`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
  },

  async downloadAttachment(
    projectId: string,
    attachmentId: string,
    fileName: string
  ): Promise<void> {
    const response = await apiClient.get<Blob>(
      `/projects/${projectId}/attachments/${attachmentId}/download`,
      { responseType: 'blob' }
    );
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  async deleteAttachment(projectId: string, attachmentId: string): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/attachments/${attachmentId}`);
  },
};
