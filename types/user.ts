import { AddressFields } from './client';

export type Role = 'SALES' | 'FINANCE' | 'PROJECT_MANAGER' | 'PRODUKSI' | 'DIREKTUR';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string;
  phone?: string;
  department?: string;
  createdAt?: string;
}

/** Profil pengguna yang sedang login (halaman Profile). */
export interface UserProfile extends AddressFields {
  id: string;
  name: string;
  dateOfBirth?: string;
  phone: string;
  email: string;
  role?: Role;
  detailAddress?: string;
  position?: string;
  positionId?: string;
  skills: string[];
  skillIds?: string[];
  joinDate?: string;
  bankName?: string;
  accountNumber?: string;
  accountHolder?: string;
  /** URL avatar dari backend (/auth/me/avatar). */
  avatarUrl?: string;
  photoUrl?: string;
  mustChangePassword?: boolean;
}

export type UpdateUserProfileDTO = Partial<Omit<UserProfile, 'id'>> & {
  positionId?: string;
  skillIds?: string[];
};

/** Payload untuk membuat akun user baru (POST /users). */
export interface CreateUserDTO {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}
