import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/**
 * Tally-style navigation: screens form a stack. Opening something pushes a
 * screen; Esc pops back one level, all the way to the Gateway.
 */
export type Screen =
  | { kind: 'gateway' }
  | { kind: 'ledger-create' }
  | { kind: 'ledger-list' }
  | { kind: 'voucher-entry'; voucherType?: import('@neoerp/ledger').VoucherType }
  | { kind: 'day-book' }
  | { kind: 'trial-balance' }
  | { kind: 'ledger-report'; ledgerId: string }
  | { kind: 'voucher-view'; voucherId: string }
  | { kind: 'tally-export' };

interface Nav {
  stack: Screen[];
  current: Screen;
  push: (s: Screen) => void;
  replace: (s: Screen) => void;
  back: () => void;
  home: () => void;
}

const NavContext = createContext<Nav | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Screen[]>([{ kind: 'gateway' }]);
  const push = useCallback((s: Screen) => setStack((st) => [...st, s]), []);
  const replace = useCallback((s: Screen) => setStack((st) => [...st.slice(0, -1), s]), []);
  const back = useCallback(() => setStack((st) => (st.length > 1 ? st.slice(0, -1) : st)), []);
  const home = useCallback(() => setStack([{ kind: 'gateway' }]), []);
  const value = useMemo(
    () => ({ stack, current: stack[stack.length - 1]!, push, replace, back, home }),
    [stack, push, replace, back, home],
  );
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error('useNav outside NavProvider');
  return nav;
}
