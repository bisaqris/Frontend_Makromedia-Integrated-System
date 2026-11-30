import { apiClient } from '@/lib/apiClient';
import { ApplicationCostBankAccount, CompanyProfile } from '@/types/application-cost';

interface BackendCompanySetting {
  id?: string;
  name?: string | null;
  legalName?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  npwp?: string | null;
  logoUrl?: string | null;
  bankAccounts?: Array<{
    id?: string;
    bankName?: string | null;
    accountHolder?: string | null;
    accountNumber?: string | null;
  }> | null;
}

const unwrap = <T>(payload: unknown): T => {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
};

const toText = (value: string | null | undefined): string => value ?? '';

const mapBankAccounts = (
  accounts: BackendCompanySetting['bankAccounts']
): ApplicationCostBankAccount[] =>
  (accounts ?? []).map((account, index) => ({
    id: toText(account.id) || `bank-${index + 1}`,
    bankName: toText(account.bankName),
    accountHolder: toText(account.accountHolder),
    accountNumber: toText(account.accountNumber),
  }));

// Identitas vendor penerbit dokumen (kop surat & rekening) berasal dari company-settings backend.
export const companyService = {
  getProfile: async (): Promise<CompanyProfile | null> => {
    const response = await apiClient.get<unknown>('/company-settings');
    const raw = unwrap<BackendCompanySetting | null>(response.data);
    if (!raw) return null;

    const name = toText(raw.name) || toText(raw.legalName);

    return {
      name,
      legalName: toText(raw.legalName) || name,
      tagline: '',
      instagram: '',
      address: toText(raw.address),
      email: toText(raw.email),
      phone: toText(raw.phone),
      website: toText(raw.website),
      npwp: toText(raw.npwp),
      logoUrl: toText(raw.logoUrl),
      bankAccounts: mapBankAccounts(raw.bankAccounts),
    };
  },
};
