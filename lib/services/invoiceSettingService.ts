import { InvoiceSetting, InvoiceBankAccount } from '@/types/invoice-setting';
import { apiClient } from '@/lib/apiClient';

interface BackendBankAccount {
  id?: string | null;
  bankName?: string | null;
  accountHolder?: string | null;
  accountNumber?: string | null;
}

interface BackendInvoiceSetting {
  pphPercent?: number | string | null;
  termsOfCondition?: string[] | null;
  paymentInstruction?: string | null;
  bankAccounts?: BackendBankAccount[] | null;
  signerName?: string | null;
  signerPosition?: string | null;
  signerSignatureUrl?: string | null;
  signerUserId?: string | null;
  updatedAt?: string | null;
}

export const cleanSignerName = (name?: string): string => {
  if (!name) return '';
  return name.replace(/\s*\([^)]*\)/g, '').trim();
};

export const EMPTY_INVOICE_SETTING: InvoiceSetting = {
  pphPercent: 0,
  termsOfCondition: [],
  bankAccounts: [],
};

let memorySetting: InvoiceSetting = {
  ...EMPTY_INVOICE_SETTING,
  termsOfCondition: [],
  bankAccounts: [],
};

const unwrap = <T>(payload: unknown): T => {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
};

const toText = (value: string | null | undefined): string => value ?? '';

const mapBankAccounts = (accounts: BackendBankAccount[] | null | undefined): InvoiceBankAccount[] =>
  (accounts ?? []).map((account, index) => ({
    id: toText(account.id) || `bank-${index + 1}`,
    bankName: toText(account.bankName),
    accountHolder: toText(account.accountHolder),
    accountNumber: toText(account.accountNumber),
  }));

const mapSetting = (raw: BackendInvoiceSetting | null | undefined): InvoiceSetting => ({
  pphPercent: raw?.pphPercent === undefined || raw.pphPercent === null
    ? 0
    : Number(raw.pphPercent),
  termsOfCondition: Array.isArray(raw?.termsOfCondition)
    ? raw.termsOfCondition.filter((term): term is string => typeof term === 'string')
    : [],
  paymentInstruction: toText(raw?.paymentInstruction),
  bankAccounts: mapBankAccounts(raw?.bankAccounts),
  signerName: cleanSignerName(toText(raw?.signerName)),
  signerPosition: toText(raw?.signerPosition),
  signerSignatureUrl: toText(raw?.signerSignatureUrl),
  signerUserId: toText(raw?.signerUserId),
  updatedAt: raw?.updatedAt ?? undefined,
});

const notifySettingUpdate = (setting: InvoiceSetting) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('makromedia:invoice-setting-updated', { detail: setting })
  );
};

export const invoiceSettingService = {
  getSetting: (): InvoiceSetting => memorySetting,

  updateSetting: (updates: Partial<InvoiceSetting>): InvoiceSetting => {
    const cleanUpdates = { ...updates };
    if (cleanUpdates.signerName !== undefined) {
      cleanUpdates.signerName = cleanSignerName(cleanUpdates.signerName);
    }
    memorySetting = { ...memorySetting, ...cleanUpdates };
    notifySettingUpdate(memorySetting);
    return memorySetting;
  },

  saveSetting: async (updates: Partial<InvoiceSetting>): Promise<InvoiceSetting> => {
    const updated = invoiceSettingService.updateSetting(updates);
    await apiClient.patch('/invoice-settings', {
      pphPercent: updated.pphPercent,
      termsOfCondition: updated.termsOfCondition,
      paymentInstruction: updated.paymentInstruction ?? '',
      bankAccounts: updated.bankAccounts,
      signerName: updated.signerName ?? '',
      signerPosition: updated.signerPosition ?? '',
      signerSignatureUrl: updated.signerSignatureUrl ?? '',
      signerUserId: updated.signerUserId ?? '',
    });
    return updated;
  },

  fetchFromBackend: async (): Promise<InvoiceSetting> => {
    const response = await apiClient.get<unknown>('/invoice-settings');
    const setting = mapSetting(unwrap<BackendInvoiceSetting | null>(response.data));
    memorySetting = setting;
    notifySettingUpdate(setting);
    return setting;
  },

  getTerms: async (): Promise<string[]> => {
    const setting = await invoiceSettingService.fetchFromBackend();
    return setting.termsOfCondition;
  },
};
