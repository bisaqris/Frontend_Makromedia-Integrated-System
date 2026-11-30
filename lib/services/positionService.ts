import { apiClient } from '@/lib/apiClient';
import { CreatePositionDTO, Position, UpdatePositionDTO } from '@/types/manpower';

interface BackendPosition {
  id: string;
  name: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  _count?: { users: number; manpower: number };
}

const mapBackendPosition = (item: BackendPosition): Position => ({
  id: item.id,
  name: item.name,
  status: item.isActive ? 'ACTIVE' : 'INACTIVE',
  usedBy: (item._count?.users ?? 0) + (item._count?.manpower ?? 0),
  createdAt: item.createdAt,
});

export const positionService = {
  async getAll(): Promise<Position[]> {
    const response = await apiClient.get<BackendPosition[]>('/positions');
    return Array.isArray(response.data) ? response.data.map(mapBackendPosition) : [];
  },

  async getActive(): Promise<Position[]> {
    const all = await positionService.getAll();
    return all.filter((p) => p.status === 'ACTIVE');
  },

  async getActiveNames(): Promise<string[]> {
    const active = await positionService.getActive();
    return active.map((p) => p.name);
  },

  async getById(id: string): Promise<Position> {
    const response = await apiClient.get<BackendPosition>(`/positions/${id}`);
    return mapBackendPosition(response.data);
  },

  async create(data: CreatePositionDTO): Promise<Position> {
    const response = await apiClient.post<BackendPosition>('/positions', {
      name: data.name.trim(),
      ...(data.status && { isActive: data.status === 'ACTIVE' }),
    });
    return mapBackendPosition(response.data);
  },

  async update(id: string, data: UpdatePositionDTO): Promise<Position> {
    const payload: { name?: string; isActive?: boolean } = {};
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.status !== undefined) payload.isActive = data.status === 'ACTIVE';

    const response = await apiClient.patch<BackendPosition>(`/positions/${id}`, payload);
    return mapBackendPosition(response.data);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/positions/${id}`);
  },
};
