import type { VoucherType } from '@neoerp/ledger';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: { error?: string; message?: string; details?: { message: string }[] },
  ) {
    super(body.details?.map((d) => d.message).join('; ') || body.message || `HTTP ${status}`);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  const text = await res.text();
  const body = text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
  if (!res.ok) throw new ApiError(res.status, typeof body === 'object' ? body : { message: body });
  return body as T;
}

export interface Group {
  id: string;
  name: string;
  parent: string | null;
  nature: 'asset' | 'liability' | 'income' | 'expense';
}
export interface LedgerDto {
  id: string;
  name: string;
  group: string;
  openingBalance: string;
}
export interface VoucherDto {
  id: string;
  type: VoucherType;
  date: string;
  number: string;
  narration?: string;
  lines: { ledgerId: string; amount: string }[];
}
export interface TrialBalanceDto {
  rows: { ledgerId: string; name: string; group: string; debit: string; credit: string }[];
  totalDebit: string;
  totalCredit: string;
}

const c = (companyId: string) => `/companies/${companyId}`;

export const api = {
  createCompany: (name: string, booksFrom: string) =>
    call<{ id: string }>('/companies', {
      method: 'POST',
      body: JSON.stringify({ name, booksFrom }),
    }),
  groups: (companyId: string) => call<Group[]>(`${c(companyId)}/groups`),
  ledgers: (companyId: string) => call<LedgerDto[]>(`${c(companyId)}/ledgers`),
  createLedger: (
    companyId: string,
    body: { name: string; group: string; openingBalance: string },
  ) =>
    call<{ id: string }>(`${c(companyId)}/ledgers`, { method: 'POST', body: JSON.stringify(body) }),
  vouchers: (companyId: string) => call<VoucherDto[]>(`${c(companyId)}/vouchers`),
  postVoucher: (companyId: string, body: Omit<VoucherDto, 'id'>) =>
    call<{ id: string }>(`${c(companyId)}/vouchers`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  trialBalance: (companyId: string) =>
    call<TrialBalanceDto>(`${c(companyId)}/reports/trial-balance`),
  tallyUrl: (companyId: string, kind: 'masters' | 'vouchers', companyName: string) =>
    `/api${c(companyId)}/export/tally/${kind}.xml?company=${encodeURIComponent(companyName)}`,
};
