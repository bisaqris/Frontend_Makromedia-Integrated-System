import { apiClient } from '@/lib/apiClient';
import {
  CreateManpowerDTO,
  ManpowerCreateResult,
  ManpowerRecord,
  UpdateManpowerDTO,
} from '@/types/manpower';
import { Role } from '@/types/user';
import { positionService } from './positionService';
import { skillService } from './skillService';

interface BackendManpower {
  id: string;
  name: string;
  position?: string | null;
  positionId?: string | null;
  positionRef?: { id: string; name: string; isActive?: boolean } | null;
  role?: string | null;
  type?: 'INDIVIDUAL' | 'VENDOR' | null;
  email?: string | null;
  phone?: string | null;
  skill?: string | null;
  employmentStatus?: string | null;
  gender?: 'MALE' | 'FEMALE' | string | null;
  dateOfBirth?: string | null;
  joinDate?: string | null;
  createdAt?: string;
  userId?: string | null;
  user?: { id: string; email?: string | null; role?: string | null } | null;
  province?: string | null;
  city?: string | null;
  subdistrict?: string | null;
  village?: string | null;
  detailAddress?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  accountHolder?: string | null;
  skills?: Array<{ skill: { id?: string; name: string; isActive?: boolean } }>;
}

interface BackendPaginatedManpower {
  data: BackendManpower[];
  meta?: { total?: number; page?: number; limit?: number; totalPages?: number };
}

interface BackendCreateResponse {
  generatedPassword?: string | null;
  password?: string | null;
  user?: { id: string; email?: string | null; role?: string | null } | null;
  manpower?: BackendManpower | null;
  data?: unknown;
}

const employmentStatusFromApi = (value?: string | null): ManpowerRecord['employmentStatus'] => {
  switch (value?.toUpperCase()) {
    case 'PART_TIME':
    case 'PARTTIME':
      return 'Parttime';
    case 'INTERNSHIP':
      return 'Internship';
    case 'FREELANCE':
      return 'Freelance';
    default:
      return 'Fulltime';
  }
};

const toIsoDate = (value?: string): string | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  return isNaN(date.getTime()) ? value : date.toISOString();
};

const asBackendManpower = (raw: unknown): BackendManpower => {
  let value = raw;
  for (let i = 0; i < 2 && value && typeof value === 'object' && !('id' in value) && 'data' in value; i++) {
    value = (value as { data: unknown }).data;
  }
  if (!value || typeof value !== 'object' || !('id' in value) || !('name' in value)) {
    throw new Error('Respons backend tidak memuat data manpower yang valid.');
  }
  return value as BackendManpower;
};

const mapManpower = (record: BackendManpower): ManpowerRecord => ({
  id: record.id,
  fullName: record.name,
  phoneNumber: record.phone ?? '',
  email: record.email ?? undefined,
  gender: record.gender === 'FEMALE' ? 'Female' : record.gender === 'MALE' ? 'Male' : undefined,
  dateOfBirth: record.dateOfBirth ? record.dateOfBirth.slice(0, 10) : '',
  position: record.positionRef && record.positionRef.isActive === false ? '' : (record.position ?? ''),
  positionId: record.positionId ?? record.positionRef?.id,
  role: (record.role as ManpowerRecord['role']) || 'PRODUKSI',
  type: record.type === 'VENDOR' ? 'VENDOR' : 'INDIVIDUAL',
  userId: record.userId ?? record.user?.id,
  employmentStatus: employmentStatusFromApi(record.employmentStatus),
  skills:
    record.skills
      ?.filter(({ skill }) => skill.isActive !== false)
      .map(({ skill }) => skill.name) ??
    (record.skill ? record.skill.split(',').map((name) => name.trim()).filter(Boolean) : []),
  province: record.province ?? '',
  city: record.city ?? '',
  subdistrict: record.subdistrict ?? '',
  village: record.village ?? '',
  detailAddress: record.detailAddress ?? '',
  bankName: record.bankName ?? '',
  accountNumber: record.bankAccountNo ?? '',
  accountHolder: record.accountHolder ?? '',
  joinDate: record.joinDate ? record.joinDate.slice(0, 10) : '',
});

const manpowerToApi = (
  record: Partial<CreateManpowerDTO> & { positionId?: string }
): Record<string, unknown> => ({
  ...(record.fullName !== undefined && { name: record.fullName }),
  ...(record.position !== undefined && { position: record.position }),
  ...(record.positionId !== undefined && { positionId: record.positionId }),
  ...(record.role !== undefined && { role: record.role }),
  ...(record.type !== undefined && { type: record.type }),
  ...(record.joinDate !== undefined && record.joinDate !== '' && { joinDate: toIsoDate(record.joinDate) }),
  ...(record.email !== undefined && { email: record.email || undefined }),
  ...(record.phoneNumber !== undefined && { phone: record.phoneNumber }),
  ...(record.employmentStatus !== undefined && { employmentStatus: record.employmentStatus }),
  ...(record.gender !== undefined && {
    gender: record.gender ? (record.gender.toUpperCase() as 'MALE' | 'FEMALE') : undefined,
  }),
  ...(record.dateOfBirth !== undefined && { dateOfBirth: toIsoDate(record.dateOfBirth) }),
  ...(record.province !== undefined && { province: record.province }),
  ...(record.city !== undefined && { city: record.city }),
  ...(record.subdistrict !== undefined && { subdistrict: record.subdistrict }),
  ...(record.village !== undefined && { village: record.village }),
  ...(record.detailAddress !== undefined && { detailAddress: record.detailAddress }),
  ...(record.bankName !== undefined && { bankName: record.bankName }),
  ...(record.accountNumber !== undefined && { bankAccountNo: record.accountNumber }),
  ...(record.accountHolder !== undefined && { accountHolder: record.accountHolder }),
  ...(record.skills !== undefined && { skill: record.skills.join(', ') }),
});

const resolvePositionId = async (payload: Record<string, unknown>, position?: string): Promise<void> => {
  if (payload.positionId || !position) return;
  const positions = await positionService.getAll();
  const matched = positions.find(
    (p) => p.name.trim().toLowerCase() === position.trim().toLowerCase()
  );
  if (!matched) {
    throw new Error(`Posisi "${position}" tidak ditemukan di master data position.`);
  }
  payload.positionId = matched.id;
};

/** Skill ditulis lewat endpoint khusus; skill baru dibuat dulu via API master data. */
const syncSkills = async (id: string, names: string[]): Promise<void> => {
  const allSkills = await skillService.getAll();
  const skillIds: string[] = [];

  for (const rawName of names) {
    const name = rawName.trim();
    if (!name) continue;
    let matched = allSkills.find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
    if (!matched) {
      matched = await skillService.create({ name });
      allSkills.push(matched);
    }
    if (!skillIds.includes(matched.id)) skillIds.push(matched.id);
  }

  await apiClient.put(`/manpower/${id}/skills`, { skillIds });
};

const extractCreateResponse = (
  raw: unknown
): { record: BackendManpower; generatedPassword?: string; user?: BackendCreateResponse['user'] } => {
  let current: unknown = raw;
  let generatedPassword: string | undefined;
  let user: BackendCreateResponse['user'];

  for (let depth = 0; depth < 3 && current && typeof current === 'object'; depth++) {
    const value = current as BackendCreateResponse;
    if (typeof value.generatedPassword === 'string') generatedPassword = value.generatedPassword;
    else if (typeof value.password === 'string') generatedPassword = value.password;
    if (value.user && typeof value.user === 'object') user = value.user;
    if (value.manpower && typeof value.manpower === 'object') {
      return { record: value.manpower, generatedPassword, user };
    }
    if ('id' in value && 'name' in value) {
      return { record: value as unknown as BackendManpower, generatedPassword, user };
    }
    if (value.data && typeof value.data === 'object') {
      current = value.data;
      continue;
    }
    break;
  }

  throw new Error('Backend tidak mengembalikan data manpower yang valid.');
};

export const manpowerService = {
  getAll: async (): Promise<ManpowerRecord[]> => {
    const response = await apiClient.get<BackendPaginatedManpower>('/manpower', {
      params: { page: 1, limit: 100 },
    });
    const records = (response.data.data ?? []).map(asBackendManpower).map(mapManpower);
    const totalPages = response.data.meta?.totalPages ?? 1;

    for (let page = 2; page <= totalPages; page++) {
      const next = await apiClient.get<BackendPaginatedManpower>('/manpower', {
        params: { page, limit: 100 },
      });
      records.push(...(next.data.data ?? []).map(asBackendManpower).map(mapManpower));
    }

    return records;
  },

  getById: async (id: string): Promise<ManpowerRecord | null> => {
    const response = await apiClient.get<unknown>(`/manpower/${id}`);
    return mapManpower(asBackendManpower(response.data));
  },

  /** Create Manpower / Vendor tanpa membuat akun login; dipakai importer Excel. */
  createManpowerOnly: async (
    data: Partial<CreateManpowerDTO> & { fullName: string }
  ): Promise<ManpowerRecord> => {
    const payload = manpowerToApi(data);
    await resolvePositionId(payload, data.position);

    const response = await apiClient.post<unknown>('/manpower', payload);
    const { record } = extractCreateResponse(response.data);
    const created = mapManpower(record);

    if (Array.isArray(data.skills)) {
      await syncSkills(created.id, data.skills);
    }

    return created;
  },

  create: async (data: CreateManpowerDTO): Promise<ManpowerCreateResult> => {
    const payload = manpowerToApi(data);
    await resolvePositionId(payload, data.position);

    // Frontend tidak pernah mengirim password; backend membuatnya saat createAccount=true.
    const hasPassword = Boolean((data as { password?: unknown }).password);
    if (data.email && !hasPassword) payload.createAccount = true;

    const response = await apiClient.post<unknown>('/manpower', payload);
    const { record, generatedPassword, user } = extractCreateResponse(response.data);
    const created = mapManpower(record);

    if (Array.isArray(data.skills)) {
      await syncSkills(created.id, data.skills);
    }

    return {
      ...created,
      generatedPassword,
      user: user ? { id: user.id, email: user.email ?? undefined, role: user.role as Role } : undefined,
    };
  },

  update: async (id: string, data: UpdateManpowerDTO): Promise<ManpowerRecord> => {
    const payload = manpowerToApi(data);
    await resolvePositionId(payload, data.position);

    const response = await apiClient.patch<unknown>(`/manpower/${id}`, payload);
    const updated = mapManpower(asBackendManpower(response.data));

    if (Array.isArray(data.skills)) {
      await syncSkills(id, data.skills);
    }

    return updated;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/manpower/${id}`);
  },
};
