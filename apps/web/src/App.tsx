import { AppShell, Group, Text, UnstyledButton } from '@mantine/core';
import { Spotlight, spotlight, type SpotlightActionData } from '@mantine/spotlight';
import { useEffect, useMemo } from 'react';
import { ButtonBar } from './components/ButtonBar';
import { useCompany } from './lib/company';
import { useNav, type Screen } from './lib/nav';
import { useLedgers } from './lib/queries';
import { SCREEN_SHORTCUTS, VOUCHER_KEYS } from './lib/shortcuts';
import { CompanySetup } from './screens/CompanySetup';
import { Gateway } from './screens/Gateway';
import { LedgerCreate } from './screens/LedgerCreate';
import { LedgerList } from './screens/LedgerList';
import { DayBook, LedgerReport, TallyExport, TrialBalance, VoucherView } from './screens/Reports';
import { VoucherEntry } from './screens/VoucherEntry';

const TITLES: Record<Screen['kind'], string> = {
  gateway: 'Gateway',
  'ledger-create': 'Ledger creation',
  'ledger-list': 'List of ledgers',
  'voucher-entry': 'Voucher entry',
  'day-book': 'Day Book',
  'trial-balance': 'Trial Balance',
  'ledger-report': 'Ledger',
  'voucher-view': 'Voucher',
  'tally-export': 'Export to Tally',
};

function render(s: Screen) {
  switch (s.kind) {
    case 'gateway':
      return <Gateway />;
    case 'ledger-create':
      return <LedgerCreate />;
    case 'ledger-list':
      return <LedgerList />;
    case 'voucher-entry':
      return <VoucherEntry initialType={s.voucherType} />;
    case 'day-book':
      return <DayBook />;
    case 'trial-balance':
      return <TrialBalance />;
    case 'ledger-report':
      return <LedgerReport ledgerId={s.ledgerId} />;
    case 'voucher-view':
      return <VoucherView voucherId={s.voucherId} />;
    case 'tally-export':
      return <TallyExport />;
  }
}

function shortcutsFor(s: Screen) {
  if (s.kind === 'gateway') return SCREEN_SHORTCUTS.gateway!;
  if (s.kind === 'voucher-entry') return SCREEN_SHORTCUTS['voucher-entry']!;
  if (['day-book', 'trial-balance', 'ledger-report', 'ledger-list'].includes(s.kind))
    return SCREEN_SHORTCUTS.report!;
  return [];
}

function Workspace() {
  const nav = useNav();
  const { company, setCompany } = useCompany();
  const ledgers = useLedgers();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Escape') {
        if (document.querySelector('[role=dialog]') || t.getAttribute('aria-expanded') === 'true')
          return;
        if (e.defaultPrevented) return;
        nav.back();
      } else if (e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        nav.home();
      } else if (e.key === 'F5' || e.key === 'F6' || e.key === 'F7') {
        // Stop the browser's own use of these keys (reload, address bar) everywhere.
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav]);

  const actions: SpotlightActionData[] = useMemo(
    () => [
      { id: 'gw', label: 'Gateway', onClick: () => nav.home() },
      { id: 'lc', label: 'Create ledger', onClick: () => nav.push({ kind: 'ledger-create' }) },
      { id: 'll', label: 'List of ledgers', onClick: () => nav.push({ kind: 'ledger-list' }) },
      ...VOUCHER_KEYS.map((v) => ({
        id: `v-${v.type}`,
        label: `${v.type} voucher`,
        description: v.key,
        onClick: () => nav.push({ kind: 'voucher-entry', voucherType: v.type }),
      })),
      { id: 'db', label: 'Day Book', onClick: () => nav.push({ kind: 'day-book' }) },
      { id: 'tb', label: 'Trial Balance', onClick: () => nav.push({ kind: 'trial-balance' }) },
      { id: 'tx', label: 'Export to Tally', onClick: () => nav.push({ kind: 'tally-export' }) },
      ...(ledgers.data ?? []).map((l) => ({
        id: `l-${l.id}`,
        label: l.name,
        description: `Ledger · ${l.group}`,
        onClick: () => nav.push({ kind: 'ledger-report', ledgerId: l.id }),
      })),
    ],
    [nav, ledgers.data],
  );

  const breadcrumb = nav.stack.map((s) => TITLES[s.kind]).join('  ›  ');

  return (
    <AppShell header={{ height: 40 }} padding="md">
      <AppShell.Header style={{ background: 'var(--neo-header)', color: 'white' }}>
        <Group h="100%" px="md" justify="space-between">
          <Group gap="lg">
            <Text fw={800} c="var(--neo-accent)">
              NeoERP
            </Text>
            <Text size="sm" aria-label="Breadcrumb">
              {breadcrumb}
            </Text>
          </Group>
          <Group gap="lg">
            <UnstyledButton c="white" fz="sm" onClick={() => spotlight.open()}>
              Search (Ctrl+K)
            </UnstyledButton>
            <Text size="sm">{company?.name}</Text>
            <UnstyledButton c="dimmed" fz="xs" onClick={() => setCompany(null)}>
              Change company
            </UnstyledButton>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Main style={{ display: 'flex', minHeight: 'calc(100vh - 40px)', paddingRight: 0 }}>
        <div style={{ flex: 1, paddingRight: 16 }} key={nav.stack.length}>
          {render(nav.current)}
        </div>
        <ButtonBar shortcuts={shortcutsFor(nav.current)} />
      </AppShell.Main>
      <Spotlight
        actions={actions}
        shortcut={['mod + K']}
        nothingFound="Nothing found"
        highlightQuery
        limit={12}
        searchProps={{ placeholder: 'Search ledgers, vouchers, reports…' }}
      />
    </AppShell>
  );
}

export function App() {
  const { company } = useCompany();
  return company ? <Workspace /> : <CompanySetup />;
}
