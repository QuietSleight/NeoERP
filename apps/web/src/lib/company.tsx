import { createContext, useContext, useState, type ReactNode } from 'react';

export interface CompanyRef {
  id: string;
  name: string;
}

const KEY = 'neoerp.company';
const Ctx = createContext<{
  company: CompanyRef | null;
  setCompany: (c: CompanyRef | null) => void;
} | null>(null);

export function CompanyProvider({ children }: { children: ReactNode }) {
  const [company, setState] = useState<CompanyRef | null>(() => {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CompanyRef) : null;
  });
  const setCompany = (c: CompanyRef | null) => {
    if (c) localStorage.setItem(KEY, JSON.stringify(c));
    else localStorage.removeItem(KEY);
    setState(c);
  };
  return <Ctx.Provider value={{ company, setCompany }}>{children}</Ctx.Provider>;
}

export function useCompany() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCompany outside CompanyProvider');
  return ctx;
}

/** For screens that only render once a company is chosen. */
export function useCurrentCompany(): CompanyRef {
  const { company } = useCompany();
  if (!company) throw new Error('No company selected');
  return company;
}
