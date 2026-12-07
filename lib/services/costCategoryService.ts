import { CostCategory, CreateCostCategoryDTO } from '@/types/cost-category';
import { apiClient } from '@/lib/apiClient';
import { unwrapArray } from '@/lib/utils';

interface BackendCostCategory {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { productionCosts: number };
}

const mapBackendCategory = (item: BackendCostCategory): CostCategory => ({
  id: item.id,
  name: item.name,
  status: item.isActive ? 'ACTIVE' : 'INACTIVE',
  usedCount: item._count?.productionCosts ?? 0,
  createdAt: item.createdAt ? item.createdAt.slice(0, 10) : undefined,
  updatedAt: item.updatedAt ? item.updatedAt.slice(0, 10) : undefined,
});

export const costCategoryService = {
  getAll: async (): Promise<CostCategory[]> => {
    const response = await apiClient.get<BackendCostCategory[]>('/production-cost-categories');
    if (!Array.isArray(response.data)) {
      throw new Error('Format data kategori biaya tidak valid dari server.');
    }
    return response.data.map(mapBackendCategory);
  },

  getActiveNames: async (): Promise<string[]> => {
    const all = await costCategoryService.getAll();
    return all.filter((c) => c.status === 'ACTIVE').map((c) => c.name);
  },

  create: async (data: CreateCostCategoryDTO): Promise<CostCategory> => {
    const response = await apiClient.post<BackendCostCategory>('/production-cost-categories', {
      name: data.name.trim(),
      isActive: data.status === 'ACTIVE',
    });
    return mapBackendCategory(response.data);
  },

  update: async (id: string, data: Partial<CreateCostCategoryDTO>): Promise<CostCategory> => {
    const response = await apiClient.patch<BackendCostCategory>(
      `/production-cost-categories/${id}`,
      {
        ...(data.name && { name: data.name.trim() }),
        ...(data.status && { isActive: data.status === 'ACTIVE' }),
      }
    );
    return mapBackendCategory(response.data);
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/production-cost-categories/${id}`);
  },
};
