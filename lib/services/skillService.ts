import { apiClient } from '@/lib/apiClient';
import { CreateSkillDTO, Skill, UpdateSkillDTO } from '@/types/manpower';

interface BackendSkill {
  id: string;
  name: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  _count?: { manpower: number; users?: number };
}

const mapBackendSkill = (item: BackendSkill): Skill => ({
  id: item.id,
  name: item.name,
  status: item.isActive ? 'ACTIVE' : 'INACTIVE',
  usedBy: (item._count?.manpower ?? 0) + (item._count?.users ?? 0),
  createdAt: item.createdAt,
});

export const skillService = {
  async getAll(): Promise<Skill[]> {
    const response = await apiClient.get<BackendSkill[]>('/manpower/skills');
    return Array.isArray(response.data) ? response.data.map(mapBackendSkill) : [];
  },

  async getActive(): Promise<Skill[]> {
    const response = await apiClient.get<BackendSkill[]>('/manpower/skills', {
      params: { active: true },
    });
    return Array.isArray(response.data) ? response.data.map(mapBackendSkill) : [];
  },

  async getActiveNames(): Promise<string[]> {
    const active = await skillService.getActive();
    return active.map((s) => s.name);
  },

  async getById(id: string): Promise<Skill> {
    const skills = await skillService.getAll();
    const skill = skills.find((item) => item.id === id);
    if (!skill) throw new Error(`Skill dengan id "${id}" tidak ditemukan.`);
    return skill;
  },

  async create(data: CreateSkillDTO): Promise<Skill> {
    const response = await apiClient.post<BackendSkill>('/manpower/skills', {
      name: data.name.trim(),
      ...(data.status && { isActive: data.status === 'ACTIVE' }),
    });
    return mapBackendSkill(response.data);
  },

  async update(id: string, data: UpdateSkillDTO): Promise<Skill> {
    const payload: { name?: string; isActive?: boolean } = {};
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.status !== undefined) payload.isActive = data.status === 'ACTIVE';

    const response = await apiClient.patch<BackendSkill>(`/manpower/skills/${id}`, payload);
    return mapBackendSkill(response.data);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/manpower/skills/${id}`);
  },
};
