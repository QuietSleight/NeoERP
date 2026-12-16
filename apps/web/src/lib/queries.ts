import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useCurrentCompany } from './company';

export function useLedgers() {
  const { id } = useCurrentCompany();
  return useQuery({ queryKey: ['ledgers', id], queryFn: () => api.ledgers(id) });
}
export function useGroups() {
  const { id } = useCurrentCompany();
  return useQuery({ queryKey: ['groups', id], queryFn: () => api.groups(id) });
}
export function useVouchers() {
  const { id } = useCurrentCompany();
  return useQuery({ queryKey: ['vouchers', id], queryFn: () => api.vouchers(id) });
}
export function useTrialBalance() {
  const { id } = useCurrentCompany();
  return useQuery({ queryKey: ['tb', id], queryFn: () => api.trialBalance(id) });
}

/** Everything that changes after a posting. */
export const BOOK_KEYS = ['ledgers', 'vouchers', 'tb'];
