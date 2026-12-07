import { apiClient } from '@/lib/apiClient';
import { getPeriodFactor, unwrapArray } from '@/lib/utils';
import { Project, ProjectCategory, ProjectLink } from '@/types/project';

interface BackendProject {
  id: string;
  name: string;
  description?: string | null;
  brief?: string | null;
  category?: string;
  clientId: string;
  client?: { name?: string; company?: { name?: string } };
  clientType?: string | null;
  partnershipModel?: string | null;
  projectManagerId?: string | null;
  projectManager?: { id: string; name: string } | null;
  status: string;
  venue?: string | null;
  contractValue?: number | string | null;
  eventDate?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
  links?: Array<{ id: string; label?: string; title?: string; url: string; type?: string }>;
  tasks?: Array<{
    id: string;
    title: string;
    description?: string | null;
    dueDate?: string | null;
    progress?: number;
    status: 'TODO' | 'IN_PROGRESS' | 'DONE';
    assignedToId?: string | null;
    assignedTo?: { name?: string } | null;
  }>;
  payments?: Array<{
    id: string;
    paidAt: string;
    amount: number | string;
    paymentMethod?: string | null;
    bankTo?: string | null;
    bankAccount?: string | null;
    note?: string | null;
  }>;
  productionCosts?: Array<{
    id: string;
    category: string;
    description?: string | null;
    executorName?: string | null;
    unitPrice: number | string;
    quantity: number;
    frequency: number;
    period?: string | null;
    amount: number | string;
  }>;
  quotations?: Array<{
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
  }>;
  invoices?: Array<{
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
  }>;
}

interface BackendPaginatedProjects {
  data: BackendProject[];
  meta: { total: number };
}

type ProjectLinkInput = {
  label: string;
  url: string;
  type: 'DELIVERABLE' | 'ADDITIONAL';
};

const toNumber = (value: number | string | null | undefined): number =>
  Number(value ?? 0);

const categoryFromApi = (category?: string): ProjectCategory => {
  switch (category) {
    case 'CORPORATE_VIDEO':
      return 'Corporate Video';
    case 'FILM_PRODUCTION':
      return 'Film Production';
    case 'WEDDING':
      return 'Wedding';
    case 'OTHER':
      return 'Content Video/Marketing';
    default:
      return 'Event';
  }
};

const categoryToApi = (category?: ProjectCategory | 'ALL'): string | undefined => {
  switch (category) {
    case 'Event':
      return 'EVENT';
    case 'Corporate Video':
      return 'CORPORATE_VIDEO';
    case 'Film Production':
      return 'FILM_PRODUCTION';
    case 'Wedding':
      return 'WEDDING';
    case 'Content Video/Marketing':
      return 'OTHER';
    default:
      return undefined;
  }
};

const statusFromApi = (status: string): Project['status'] => {
  switch (status) {
    case 'DRAFT':
      return 'DRAFT';
    case 'ACTIVE':
      return 'NEW';
    case 'IN_PROGRESS':
      return 'IN_PROGRESS';
    case 'COMPLETED':
    case 'DONE':
      return 'DONE';
    case 'ON_HOLD':
      return 'ON_HOLD';
    case 'CANCELLED':
      return 'CANCELLED';
    default:
      return 'NEW';
  }
};

export const resolveProjectStatus = (
  rawStatus: Project['status'] | string,
  startDate?: string | null,
  projectStarts?: string | null
): Project['status'] => {
  const normalized = typeof rawStatus === 'string' ? statusFromApi(rawStatus) : rawStatus;
  if (
    normalized === 'DONE' ||
    normalized === 'COMPLETED' ||
    normalized === 'CANCELLED' ||
    normalized === 'DRAFT' ||
    normalized === 'ON_HOLD'
  ) {
    return normalized;
  }

  const targetDate = startDate || projectStarts;
  if (targetDate) {
    const today = new Date().toISOString().split('T')[0];
    const cleanDate = targetDate.slice(0, 10);
    return today >= cleanDate ? 'IN_PROGRESS' : 'NEW';
  }

  return normalized || 'NEW';
};

const statusToApi = (status?: Project['status']): string | undefined => {
  switch (status) {
    case 'DRAFT':
      return 'DRAFT';
    case 'NEW':
    case 'QUOTATION_PENDING':
    case 'QUOTATION_APPROVED':
    case 'IN_PROGRESS':
      return 'ACTIVE';
    case 'ON_HOLD':
      return 'ON_HOLD';
    case 'DONE':
    case 'COMPLETED':
      return 'COMPLETED';
    case 'CANCELLED':
      return 'CANCELLED';
    default:
      return undefined;
  }
};

const mapBackendProject = (project: BackendProject): Project => {
  const totalPaid =
    project.payments?.reduce((total, payment) => total + toNumber(payment.amount), 0) ?? 0;
  const totalCost =
    project.productionCosts?.reduce((total, item) => total + toNumber(item.amount), 0) ?? 0;

  const deliverablesLinkObj = project.links?.find((link) =>
    link.type === 'DELIVERABLE' ||
    link.label?.toLowerCase().includes('deliverable') ||
    link.title?.toLowerCase().includes('deliverable')
  );
  const deliverablesLink = deliverablesLinkObj?.url;

  const additionalLinks: ProjectLink[] = (
    deliverablesLinkObj
      ? project.links?.filter((link) => link.id !== deliverablesLinkObj.id)
      : project.links
  )?.map((link) => ({
    id: link.id,
    title: link.label ?? link.title ?? '',
    url: link.url,
  })) ?? [];

  return {
    id: project.id,
    name: project.name,
    category: categoryFromApi(project.category),
    clientId: project.clientId,
    clientName: project.client?.company?.name ?? project.client?.name,
    clientType: project.clientType ?? undefined,
    projectManagerId: project.projectManagerId ?? undefined,
    projectManagerName: project.projectManager?.name,
    status: resolveProjectStatus(
      project.status,
      project.startDate?.slice(0, 10),
      project.eventDate?.slice(0, 10) ?? project.startDate?.slice(0, 10)
    ),
    startDate: project.startDate?.slice(0, 10),
    endDate: project.endDate?.slice(0, 10),
    projectStarts: project.eventDate?.slice(0, 10) ?? project.startDate?.slice(0, 10),
    deadline: project.endDate?.slice(0, 10),
    venue: project.venue ?? undefined,
    budget: toNumber(project.contractValue),
    totalPaid,
    restOfBill: Math.max(0, toNumber(project.contractValue) - totalPaid),
    totalCost,
    generalBrief: project.brief ?? project.description ?? '',
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    deliverablesLink,
    additionalLinks,
    tasks: project.tasks?.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description ?? undefined,
      dueDate: task.dueDate?.slice(0, 10) ?? '',
      picName: task.assignedTo?.name ?? '',
      assignedToId: task.assignedToId ?? undefined,
      progress: task.progress ?? 0,
      status: task.status,
    })),
    paymentHistory: project.payments?.map((payment) => ({
      id: payment.id,
      date: payment.paidAt.slice(0, 10),
      amount: toNumber(payment.amount),
      paymentMethod: payment.paymentMethod ?? '',
      toAccount: payment.bankTo ?? '',
      fromAccount: payment.bankAccount ?? '',
      notes: payment.note ?? '',
    })),
    costItems: project.productionCosts?.map((item) => ({
      id: item.id,
      projectId: project.id,
      category: item.category,
      description: item.description ?? '',
      executor: item.executorName ?? '',
      unitCost: toNumber(item.unitPrice),
      quantity: item.quantity,
      unit: '',
      freq: item.frequency,
      period: item.period ?? '',
      totalCost: toNumber(item.amount),
    })),
    quotationItems: project.quotations?.flatMap((quotation) =>
      quotation.items.map((item) => ({
        id: item.id,
        projectId: project.id,
        category: 'Quotation',
        description: item.item,
        executor: item.description ?? '',
        unitCost: toNumber(item.unitPrice),
        quantity: item.quantity,
        unit: '',
        freq: item.frequency,
        period: item.period ?? '',
        totalCost: toNumber(item.subTotal),
      }))
    ),
    invoiceItems: project.invoices?.flatMap((invoice) =>
      invoice.items.map((item) => ({
        id: item.id,
        projectId: project.id,
        category: 'Invoice',
        description: item.item,
        executor: item.description ?? '',
        unitCost: toNumber(item.unitPrice),
        quantity: item.quantity,
        unit: '',
        freq: item.frequency,
        period: item.period ?? '',
        totalCost: toNumber(item.subTotal),
      }))
    ),
  };
};

const projectToApi = (project: Partial<Project>, includeStatus = true) => ({
  ...(project.name !== undefined && { name: project.name }),
  ...((project.picClientId || project.clientId) && {
    clientId: project.picClientId || project.clientId,
  }),
  ...(project.projectManagerId &&
    /^[0-9a-fA-F-]{36}$/.test(project.projectManagerId) && {
      projectManagerId: project.projectManagerId,
    }),
  ...(project.clientType && { clientType: project.clientType }),
  ...(project.partnershipModel && { partnershipModel: project.partnershipModel }),
  ...(project.category && { category: categoryToApi(project.category) }),
  ...(project.venue && { venue: project.venue }),
  ...(project.budget !== undefined && { contractValue: project.budget }),
  ...((project.startDate || project.projectStarts) && {
    startDate: project.startDate || project.projectStarts,
  }),
  ...((project.endDate || project.deadline) && {
    endDate: project.endDate || project.deadline,
  }),
  ...(project.projectStarts && { eventDate: project.projectStarts }),
  ...(project.generalBrief !== undefined && { brief: project.generalBrief }),
  ...((project.description !== undefined || project.generalBrief !== undefined) && {
    description: project.description ?? project.generalBrief,
  }),
  ...(includeStatus && project.status && { status: statusToApi(project.status) }),
});

const buildLinkInputs = (project: Partial<Project>): ProjectLinkInput[] => {
  const links: ProjectLinkInput[] = [];
  if (project.deliverablesLink) {
    links.push({
      label: 'Deliverables',
      url: project.deliverablesLink,
      type: 'DELIVERABLE',
    });
  }
  for (const link of project.additionalLinks ?? []) {
    if (!link.url) continue;
    links.push({
      label: link.label ?? link.title ?? 'Additional Link',
      url: link.url,
      type: 'ADDITIONAL',
    });
  }
  return links;
};

/** Links are a separate backend resource; keep them in sync with the project payload. */
const syncProjectLinks = async (projectId: string, project: Partial<Project>) => {
  if (project.deliverablesLink === undefined && project.additionalLinks === undefined) return;

  const existing = await apiClient.get<Array<{ id: string }>>(`/projects/${projectId}/links`);
  const existingLinks = unwrapArray<{ id: string }>(existing.data);
  await Promise.all(
    existingLinks.map((link) => apiClient.delete(`/projects/${projectId}/links/${link.id}`))
  );

  for (const link of buildLinkInputs(project)) {
    await apiClient.post(`/projects/${projectId}/links`, link);
  }
};

export interface GetProjectsParams {
  search?: string;
  category?: ProjectCategory | 'ALL';
  projectManagerId?: string | 'ALL';
  status?: string;
  year?: number;
  month?: number;
  dateField?: 'eventDate' | 'startDate';
  page?: number;
  limit?: number;
}

export const projectService = {
  getProjects: async (
    params?: GetProjectsParams
  ): Promise<{ data: Project[]; total: number }> => {
    const apiParams: Record<string, unknown> = {
      ...params,
      category: categoryToApi(params?.category),
      status:
        params?.status === 'DONE'
          ? 'COMPLETED'
          : params?.status
            ? statusToApi(params.status as Project['status'])
            : undefined,
    };
    // projectManagerId is filtered locally because the backend query DTO does not support it.
    delete apiParams.projectManagerId;

    const response = await apiClient.get<BackendPaginatedProjects | BackendProject[]>('/projects', {
      params: apiParams,
    });
    const rawList = unwrapArray<BackendProject>(response.data);
    let list = rawList.map(mapBackendProject);
    const metaTotal =
      response.data && !Array.isArray(response.data) && response.data.meta?.total != null
        ? response.data.meta.total
        : list.length;
    const projectManagerFilter = params?.projectManagerId;
    if (projectManagerFilter && projectManagerFilter !== 'ALL') {
      list = list.filter(
        (p) =>
          p.projectManagerId === projectManagerFilter ||
          p.projectManagerName?.toLowerCase() === projectManagerFilter.toLowerCase()
      );
    }
    return {
      data: list,
      total:
        projectManagerFilter && projectManagerFilter !== 'ALL'
          ? list.length
          : metaTotal,
    };
  },

  getProjectById: async (id: string): Promise<Project | null> => {
    const response = await apiClient.get<BackendProject>(`/projects/${id}`);
    return mapBackendProject(response.data);
  },

  createProject: async (projectData: Partial<Project>): Promise<Project> => {
    const response = await apiClient.post<BackendProject>(
      '/projects',
      projectToApi(projectData, false)
    );
    const created = response.data;

    const patchPayload: Record<string, unknown> = {};
    if (projectData.generalBrief !== undefined) {
      patchPayload.brief = projectData.generalBrief;
      patchPayload.description = projectData.generalBrief;
    }
    if (projectData.status) {
      patchPayload.status = statusToApi(projectData.status) ?? 'ACTIVE';
    }

    let result = created;
    if (Object.keys(patchPayload).length > 0) {
      const patched = await apiClient.patch<BackendProject>(
        `/projects/${created.id}`,
        patchPayload
      );
      result = patched.data;
    }

    await syncProjectLinks(created.id, projectData);
    return mapBackendProject(result);
  },

  updateProject: async (id: string, projectData: Partial<Project>): Promise<Project> => {
    const response = await apiClient.patch<BackendProject>(
      `/projects/${id}`,
      projectToApi(projectData)
    );
    await syncProjectLinks(id, projectData);
    return mapBackendProject(response.data);
  },

  deleteProject: async (id: string): Promise<boolean> => {
    await apiClient.delete(`/projects/${id}`);
    return true;
  },
};

export default projectService;
