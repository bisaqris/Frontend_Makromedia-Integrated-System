import { apiClient } from '@/lib/apiClient';
import { unwrapArray } from '@/lib/utils';
import {
  ClientCompany,
  ClientPIC,
  CreateClientCompanyDTO,
  CreateClientPICDTO,
} from '@/types/client';

interface BackendCompanyClient {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  npwp?: string | null;
  country?: string | null;
  province?: string | null;
  city?: string | null;
  subdistrict?: string | null;
  village?: string | null;
  postalCode?: string | null;
  clients?: BackendClient[];
}

interface BackendClient {
  id: string;
  companyClientId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  country?: string | null;
  province?: string | null;
  city?: string | null;
  subdistrict?: string | null;
  village?: string | null;
  postalCode?: string | null;
  company?: { id: string; name: string };
}

const mapPIC = (pic: BackendClient): ClientPIC => ({
  id: pic.id,
  clientId: pic.companyClientId,
  name: pic.name,
  company: pic.company?.name,
  email: pic.email ?? '',
  phone: pic.phone ?? '',
  companyAddress: pic.address ?? undefined,
  country: pic.country ?? undefined,
  province: pic.province ?? undefined,
  city: pic.city ?? undefined,
  subdistrict: pic.subdistrict ?? undefined,
  village: pic.village ?? undefined,
  postalCode: pic.postalCode ?? undefined,
});

const mapCompany = (company: BackendCompanyClient): ClientCompany => ({
  id: company.id,
  code: company.id,
  name: company.name,
  email: company.email ?? undefined,
  phone: company.phone ?? undefined,
  address: company.address ?? undefined,
  npwp: company.npwp ?? undefined,
  country: company.country ?? undefined,
  province: company.province ?? undefined,
  city: company.city ?? undefined,
  subdistrict: company.subdistrict ?? undefined,
  village: company.village ?? undefined,
  postalCode: company.postalCode ?? undefined,
  pics: company.clients?.map(mapPIC),
});

const companyPayload = (data: Partial<CreateClientCompanyDTO>) => ({
  name: data.name,
  email: data.email,
  phone: data.phone,
  address: data.address,
  npwp: data.npwp,
  country: data.country,
  province: data.province,
  city: data.city,
  subdistrict: data.subdistrict,
  village: data.village,
  postalCode: data.postalCode,
});

const picPayload = (data: Partial<CreateClientPICDTO>, companyClientId?: string) => ({
  ...(companyClientId && { companyClientId }),
  name: data.name,
  email: data.email,
  phone: data.phone,
  address: data.companyAddress,
  country: data.country,
  province: data.province,
  city: data.city,
  subdistrict: data.subdistrict,
  village: data.village,
  postalCode: data.postalCode,
});

export const companyClientService = {
  getCompanies: async (): Promise<ClientCompany[]> => {
    const response = await apiClient.get<BackendCompanyClient[]>('/company-clients');
    return unwrapArray<BackendCompanyClient>(response.data).map(mapCompany);
  },

  getById: async (id: string): Promise<ClientCompany | null> => {
    const response = await apiClient.get<BackendCompanyClient>(`/company-clients/${id}`);
    return mapCompany(response.data);
  },

  create: async (data: CreateClientCompanyDTO): Promise<ClientCompany> => {
    const response = await apiClient.post<BackendCompanyClient>(
      '/company-clients',
      companyPayload(data)
    );
    return mapCompany(response.data);
  },

  update: async (
    id: string,
    data: Partial<CreateClientCompanyDTO>
  ): Promise<ClientCompany> => {
    const response = await apiClient.patch<BackendCompanyClient>(
      `/company-clients/${id}`,
      companyPayload(data)
    );
    return mapCompany(response.data);
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/company-clients/${id}`);
  },
};

export const picClientService = {
  getPICs: async (): Promise<ClientPIC[]> => {
    const response = await apiClient.get<BackendClient[]>('/clients');
    return unwrapArray<BackendClient>(response.data).map(mapPIC);
  },

  getById: async (id: string): Promise<ClientPIC | null> => {
    const response = await apiClient.get<BackendClient>(`/clients/${id}`);
    return mapPIC(response.data);
  },

  create: async (data: CreateClientPICDTO): Promise<ClientPIC> => {
    let companyClientId = data.clientId;
    if (!companyClientId && data.company) {
      const response = await apiClient.get<BackendCompanyClient[]>('/company-clients');
      const company = response.data.find(
        (item) => item.name === data.company || item.id === data.company
      );
      if (!company) {
        throw new Error(`Perusahaan "${data.company}" tidak ditemukan.`);
      }
      companyClientId = company.id;
    }
    if (!companyClientId) {
      throw new Error('Company client wajib dipilih.');
    }

    const response = await apiClient.post<BackendClient>('/clients', picPayload(data, companyClientId));
    return mapPIC(response.data);
  },

  update: async (
    id: string,
    data: Partial<CreateClientPICDTO>
  ): Promise<ClientPIC> => {
    let companyClientId = data.clientId;
    if (!companyClientId && data.company) {
      const response = await apiClient.get<BackendCompanyClient[]>('/company-clients');
      const company = response.data.find(
        (item) => item.name === data.company || item.id === data.company
      );
      if (!company) {
        throw new Error(`Perusahaan "${data.company}" tidak ditemukan.`);
      }
      companyClientId = company.id;
    }

    const response = await apiClient.patch<BackendClient>(
      `/clients/${id}`,
      picPayload(data, companyClientId)
    );
    return mapPIC(response.data);
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/clients/${id}`);
  },

  importBulk: async (
    items: Array<{
      companyName: string;
      name: string;
      email?: string;
      phone?: string;
      address?: string;
    }>
  ): Promise<{ created?: number; count?: number }> => {
    const response = await apiClient.post<{ created?: number; count?: number }>('/clients/import', {
      items,
    });
    return response.data;
  },
};

/** Backward-compatible name for consumers that still use the combined service. */
export const clientService = {
  getCompanies: companyClientService.getCompanies,
  getCompanyById: companyClientService.getById,
  createCompany: companyClientService.create,
  updateCompany: companyClientService.update,
  deleteCompany: companyClientService.delete,
  getPICs: picClientService.getPICs,
  getPICById: picClientService.getById,
  createPIC: picClientService.create,
  updatePIC: picClientService.update,
  deletePIC: picClientService.delete,
};
