import { apiClient } from '@/lib/apiClient';
import { Role, UpdateUserProfileDTO, User, UserProfile } from '@/types/user';

interface BackendUserProfile {
  id: string;
  name: string;
  email: string;
  role?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  country?: string | null;
  province?: string | null;
  city?: string | null;
  subdistrict?: string | null;
  village?: string | null;
  postalCode?: string | null;
  detailAddress?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  accountHolder?: string | null;
  position?: { id: string; name: string } | null;
  skills?: Array<{ skill: { id?: string; name: string } }> | string[] | null;
  skillIds?: string[] | null;
  avatarUrl?: string | null;
  photoUrl?: string | null;
  joinDate?: string | null;
  mustChangePassword?: boolean;
}

type AvatarResponse = BackendUserProfile | { avatarUrl?: string | null; photoUrl?: string | null } | string | null;

const isFullProfile = (value: unknown): value is BackendUserProfile =>
  typeof value === 'object' &&
  value !== null &&
  'id' in value &&
  'name' in value &&
  'email' in value;

const normalizeRole = (value?: string | null): Role | undefined => {
  if (
    value === 'SALES' ||
    value === 'FINANCE' ||
    value === 'PROJECT_MANAGER' ||
    value === 'PRODUKSI' ||
    value === 'DIREKTUR'
  ) {
    return value;
  }
  return undefined;
};

const mapProfileSkills = (skills: BackendUserProfile['skills']): { names: string[]; ids: string[] } => {
  if (!Array.isArray(skills)) return { names: [], ids: [] };

  const names: string[] = [];
  const ids: string[] = [];
  skills.forEach((entry) => {
    if (typeof entry === 'string') {
      if (entry) names.push(entry);
      return;
    }
    if (entry?.skill?.name) {
      names.push(entry.skill.name);
      if (entry.skill.id) ids.push(entry.skill.id);
    }
  });
  return { names, ids };
};

const mapBackendProfile = (api: BackendUserProfile): UserProfile => {
  const { names, ids } = mapProfileSkills(api.skills);
  const avatarUrl = api.avatarUrl ?? api.photoUrl ?? undefined;
  const skillIds = api.skillIds?.length ? api.skillIds : ids;

  return {
    id: api.id,
    name: api.name,
    email: api.email,
    role: normalizeRole(api.role),
    phone: api.phone ?? '',
    dateOfBirth: api.dateOfBirth ? api.dateOfBirth.slice(0, 10) : '',
    country: api.country ?? '',
    province: api.province ?? '',
    city: api.city ?? '',
    subdistrict: api.subdistrict ?? '',
    village: api.village ?? '',
    postalCode: api.postalCode ?? '',
    detailAddress: api.detailAddress ?? '',
    position: api.position?.name ?? '',
    positionId: api.position?.id,
    skills: names,
    skillIds,
    joinDate: api.joinDate ? api.joinDate.slice(0, 10) : undefined,
    bankName: api.bankName ?? '',
    accountNumber: api.bankAccountNo ?? '',
    accountHolder: api.accountHolder ?? '',
    avatarUrl,
    photoUrl: avatarUrl,
    mustChangePassword: api.mustChangePassword,
  };
};

const avatarUrlFromResponse = (payload: AvatarResponse): string | undefined => {
  if (!payload || typeof payload !== 'object') return undefined;
  return payload.avatarUrl ?? payload.photoUrl ?? undefined;
};

export const getProfile = async (): Promise<UserProfile> => {
  const response = await apiClient.get<BackendUserProfile>('/auth/me');
  return mapBackendProfile(response.data);
};

/** Memetakan respons avatar; jika backend hanya mengembalikan URL, ambil profil lengkap dari API. */
const mapAvatarResponse = async (payload: AvatarResponse): Promise<UserProfile> => {
  if (isFullProfile(payload)) return mapBackendProfile(payload);

  const profile = await getProfile();
  const avatarUrl = avatarUrlFromResponse(payload);
  if (avatarUrl === undefined) return profile;
  return { ...profile, avatarUrl, photoUrl: avatarUrl };
};

export const updateProfile = async (data: UpdateUserProfileDTO): Promise<UserProfile> => {
  const payload: Record<string, unknown> = {};
  if (data.name !== undefined) payload.name = data.name;
  if (data.email !== undefined) payload.email = data.email;
  if (data.phone !== undefined) payload.phone = data.phone;
  if (data.dateOfBirth !== undefined) {
    if (!data.dateOfBirth) {
      payload.dateOfBirth = null;
    } else {
      const d = new Date(data.dateOfBirth);
      payload.dateOfBirth = isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    }
  }
  if (data.country !== undefined) payload.country = data.country;
  if (data.province !== undefined) payload.province = data.province;
  if (data.city !== undefined) payload.city = data.city;
  if (data.subdistrict !== undefined) payload.subdistrict = data.subdistrict;
  if (data.village !== undefined) payload.village = data.village;
  if (data.postalCode !== undefined) payload.postalCode = data.postalCode;
  if (data.detailAddress !== undefined) payload.detailAddress = data.detailAddress;
  if (data.bankName !== undefined) payload.bankName = data.bankName;
  if (data.accountNumber !== undefined) payload.bankAccountNo = data.accountNumber;
  if (data.accountHolder !== undefined) payload.accountHolder = data.accountHolder;
  if (data.positionId !== undefined) payload.positionId = data.positionId;
  if (data.skillIds !== undefined) payload.skillIds = data.skillIds;

  const response = await apiClient.patch<AvatarResponse>('/auth/me', payload);
  if (isFullProfile(response.data)) return mapBackendProfile(response.data);
  return getProfile();
};

export const uploadAvatar = async (file: File): Promise<UserProfile> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await apiClient.patch<AvatarResponse>('/auth/me/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return mapAvatarResponse(response.data);
};

export const deleteAvatar = async (): Promise<UserProfile> => {
  const response = await apiClient.delete<AvatarResponse>('/auth/me/avatar');
  return mapAvatarResponse(response.data);
};

export const updateAccountRole = async (userId: string, role: Role): Promise<User> => {
  const response = await apiClient.patch<User>(`/users/${userId}`, { role });
  return response.data;
};

export const userService = {
  getProfile,
  updateProfile,
  uploadAvatar,
  deleteAvatar,

  changePassword: async (oldPassword: string, newPassword: string): Promise<void> => {
    await apiClient.patch('/auth/me/password', { oldPassword, newPassword });
  },

  /** User dengan role PROJECT_MANAGER, untuk dropdown filter & form project. */
  getProjectManagers: async (): Promise<User[]> => {
    const response = await apiClient.get<User[]>('/users/project-managers');
    return Array.isArray(response.data) ? response.data : [];
  },

  /** User dengan role PRODUKSI aktif, untuk assign task produksi. */
  getProductionTeam: async (): Promise<User[]> => {
    const response = await apiClient.get<User[]>('/users/production-team');
    return Array.isArray(response.data) ? response.data : [];
  },

  getUsers: async (): Promise<User[]> => {
    const response = await apiClient.get<User[]>('/users');
    return Array.isArray(response.data) ? response.data : [];
  },

  updateAccountRole,
};
