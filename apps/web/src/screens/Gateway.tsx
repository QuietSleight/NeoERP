import { Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { parseRupees } from '@neoerp/ledger';
import { useEffect, useState } from 'react';
import { overlayOpen } from '../lib/enter';
import { drCr, inr } from '../lib/format';
import { useNav, type Screen } from '../lib/nav';
import { useTrialBalance, useVouchers } from '../lib/queries';

interface Item {
  label: string;
  key: string;
  screen: Screen;
}
const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: 'Masters',
    items: [
      { label: 'Create ledger', key: 'C', screen: { kind: 'ledger-create' } },
      { label: 'List of ledgers', key: 'L', screen: { kind: 'ledger-list' } },
    ],
  },
  {
    title: 'Transactions',
    items: [{ label: 'Vouchers', key: 'V', screen: { kind: 'voucher-entry' } }],
  },
  {
    title: 'Reports',
    items: [
      { label: 'Day Book', key: 'D', screen: { kind: 'day-book' } },
      { label: 'Trial Balance', key: 'T', screen: { kind: 'trial-balance' } },
    ],
  },
  {
    title: 'Utilities',
    items: [{ label: 'Export to Tally', key: 'E', screen: { kind: 'tally-export' } }],
  },
];
const ITEMS = SECTIONS.flatMap((s) => s.items);

function Label({ text, hotkey }: { text: string; hotkey: string }) {
  const i = text.toUpperCase().indexOf(hotkey);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <span className="hotkey">{text[i]}</span>
      {text.slice(i + 1)}
    </>
  );
}

/** Home screen: Tally-style menu on the left, owner dashboard on the right. */
export function Gateway() {
  const nav = useNav();
  const [sel, setSel] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).tagName === 'INPUT' || overlayOpen()) return;
      if (e.key === 'ArrowDown') setSel((s) => (s + 1) % ITEMS.length);
      else if (e.key === 'ArrowUp') setSel((s) => (s - 1 + ITEMS.length) % ITEMS.length);
      else if (e.key === 'Enter') nav.push(ITEMS[sel]!.screen);
      else {
        const hit = ITEMS.find((it) => it.key.toLowerCase() === e.key.toLowerCase());
        if (hit) {
          e.preventDefault();
          nav.push(hit.screen);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, sel]);

  return (
    <Group align="flex-start" gap="xl" wrap="nowrap">
      <Paper withBorder p="md" w={300} aria-label="Gateway">
        <Title order={4} ta="center" mb="sm">
          Gateway
        </Title>
        {SECTIONS.map((s) => (
          <Stack key={s.title} gap={0} mb="sm">
            <Text size="xs" c="dimmed" tt="uppercase" fw={700} px="sm">
              {s.title}
            </Text>
            {s.items.map((it) => {
              const idx = ITEMS.indexOf(it);
              return (
                <div
                  key={it.label}
                  role="menuitem"
                  className={`gateway-item${idx === sel ? ' selected' : ''}`}
                  onMouseEnter={() => setSel(idx)}
                  onClick={() => nav.push(it.screen)}
                >
                  <Label text={it.label} hotkey={it.key} />
                </div>
              );
            })}
          </Stack>
        ))}
      </Paper>
      <Dashboard />
    </Group>
  );
}

function Dashboard() {
  const tb = useTrialBalance();
  const vouchers = useVouchers();
  const byGroups = (groups: string[]) =>
    (tb.data?.rows ?? [])
      .filter((r) => groups.includes(r.group))
      .reduce((s, r) => s + parseRupees(r.debit) - parseRupees(r.credit), 0n);

  const cards = [
    {
      label: 'Cash and bank',
      value: drCr(byGroups(['Cash-in-Hand', 'Bank Accounts', 'Bank OD A/c'])),
    },
    { label: 'Receivables', value: drCr(byGroups(['Sundry Debtors'])) },
    { label: 'Payables', value: drCr(byGroups(['Sundry Creditors'])) },
    { label: 'Sales', value: inr(-byGroups(['Sales Accounts'])) },
    { label: 'Vouchers entered', value: String(vouchers.data?.length ?? 0) },
  ];
  return (
    <Stack style={{ flex: 1 }} aria-label="Dashboard">
      <Title order={4}>At a glance</Title>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        {cards.map((c) => (
          <Paper key={c.label} withBorder p="md">
            <Text size="xs" c="dimmed">
              {c.label}
            </Text>
            <Text size="xl" fw={700} className="num" ta="left">
              {tb.isLoading ? '…' : c.value}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
