import { Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { parseRupees } from '@neoerp/ledger';
import { useMemo } from 'react';
import { KeyTable } from '../components/KeyTable';
import type { VoucherDto } from '../lib/api';
import { api } from '../lib/api';
import { useCurrentCompany } from '../lib/company';
import { drCr, inr } from '../lib/format';
import { useNav } from '../lib/nav';
import { useLedgers, useTrialBalance, useVouchers } from '../lib/queries';

function useLedgerNames() {
  const ledgers = useLedgers();
  return useMemo(() => new Map((ledgers.data ?? []).map((l) => [l.id, l.name])), [ledgers.data]);
}

/** Amount of a voucher = sum of its debit lines. */
const voucherAmount = (v: VoucherDto) =>
  v.lines.reduce((s, l) => {
    const p = parseRupees(l.amount);
    return p > 0n ? s + p : s;
  }, 0n);

export function TrialBalance() {
  const nav = useNav();
  const tb = useTrialBalance();
  type R = NonNullable<typeof tb.data>['rows'][number];
  return (
    <>
      <Title order={4} mb="sm">
        Trial Balance
      </Title>
      <KeyTable<R>
        label="Trial balance"
        rows={tb.data?.rows ?? []}
        rowKey={(r) => r.ledgerId}
        onOpen={(r) => nav.push({ kind: 'ledger-report', ledgerId: r.ledgerId })}
        columns={[
          { header: 'Particulars', cell: (r) => r.name },
          { header: 'Group', cell: (r) => r.group },
          { header: 'Debit', cell: (r) => inr(r.debit, true), numeric: true },
          { header: 'Credit', cell: (r) => inr(r.credit, true), numeric: true },
        ]}
        footer={
          tb.data && (
            <tr>
              <td colSpan={2}>Grand total</td>
              <td className="num" aria-label="Grand total debit">
                {inr(tb.data.totalDebit)}
              </td>
              <td className="num" aria-label="Grand total credit">
                {inr(tb.data.totalCredit)}
              </td>
            </tr>
          )
        }
      />
    </>
  );
}

export function DayBook() {
  const nav = useNav();
  const vouchers = useVouchers();
  const names = useLedgerNames();
  const rows = useMemo(() => [...(vouchers.data ?? [])].reverse(), [vouchers.data]);
  const particulars = (v: VoucherDto) => {
    const first = v.lines[0];
    return first ? (names.get(first.ledgerId) ?? '') : '';
  };
  return (
    <>
      <Title order={4} mb="sm">
        Day Book
      </Title>
      <KeyTable<VoucherDto>
        label="Day book"
        rows={rows}
        rowKey={(v) => v.id}
        onOpen={(v) => nav.push({ kind: 'voucher-view', voucherId: v.id })}
        columns={[
          { header: 'Date', cell: (v) => v.date },
          { header: 'Particulars', cell: particulars },
          { header: 'Type', cell: (v) => v.type },
          { header: 'No.', cell: (v) => v.number },
          { header: 'Amount', cell: (v) => inr(voucherAmount(v)), numeric: true },
        ]}
      />
    </>
  );
}

export function LedgerReport({ ledgerId }: { ledgerId: string }) {
  const nav = useNav();
  const ledgers = useLedgers();
  const vouchers = useVouchers();
  const names = useLedgerNames();
  const ledger = ledgers.data?.find((l) => l.id === ledgerId);

  const rows = useMemo(() => {
    let running = ledger ? parseRupees(ledger.openingBalance) : 0n;
    const out: { v: VoucherDto; amount: bigint; balance: bigint; against: string }[] = [];
    for (const v of vouchers.data ?? []) {
      const mine = v.lines.filter((l) => l.ledgerId === ledgerId);
      if (!mine.length) continue;
      const amount = mine.reduce((s, l) => s + parseRupees(l.amount), 0n);
      running += amount;
      const others = v.lines
        .filter((l) => l.ledgerId !== ledgerId)
        .map((l) => names.get(l.ledgerId) ?? '');
      out.push({
        v,
        amount,
        balance: running,
        against: others.length > 1 ? `${others[0]} and others` : (others[0] ?? ''),
      });
    }
    return out;
  }, [vouchers.data, ledgerId, ledger, names]);

  if (!ledger) return <Text>Loading…</Text>;
  return (
    <>
      <Title order={4}>Ledger: {ledger.name}</Title>
      <Text size="sm" c="dimmed" mb="sm">
        Under {ledger.group} · Opening {drCr(parseRupees(ledger.openingBalance))}
      </Text>
      <KeyTable
        label="Ledger vouchers"
        rows={rows}
        rowKey={(r) => r.v.id}
        onOpen={(r) => nav.push({ kind: 'voucher-view', voucherId: r.v.id })}
        columns={[
          { header: 'Date', cell: (r) => r.v.date },
          { header: 'Particulars', cell: (r) => r.against },
          { header: 'Type', cell: (r) => r.v.type },
          { header: 'No.', cell: (r) => r.v.number },
          { header: 'Debit', cell: (r) => (r.amount > 0n ? inr(r.amount) : ''), numeric: true },
          { header: 'Credit', cell: (r) => (r.amount < 0n ? inr(-r.amount) : ''), numeric: true },
          { header: 'Balance', cell: (r) => drCr(r.balance), numeric: true },
        ]}
      />
    </>
  );
}

export function VoucherView({ voucherId }: { voucherId: string }) {
  const vouchers = useVouchers();
  const names = useLedgerNames();
  const v = vouchers.data?.find((x) => x.id === voucherId);
  if (!v) return <Text>Loading…</Text>;
  return (
    <Paper withBorder p="lg" maw={720}>
      <Group justify="space-between" mb="sm">
        <Title order={4}>
          {v.type} {v.number}
        </Title>
        <Text>{v.date}</Text>
      </Group>
      <table className="keytable" aria-label="Voucher detail">
        <thead>
          <tr>
            <th>Particulars</th>
            <th className="num">Debit</th>
            <th className="num">Credit</th>
          </tr>
        </thead>
        <tbody>
          {v.lines.map((l, i) => {
            const p = parseRupees(l.amount);
            return (
              <tr key={i}>
                <td>{names.get(l.ledgerId)}</td>
                <td className="num">{p > 0n ? inr(p) : ''}</td>
                <td className="num">{p < 0n ? inr(-p) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {v.narration && (
        <Text mt="sm" size="sm">
          Narration: {v.narration}
        </Text>
      )}
      <Text mt="md" size="xs" c="dimmed">
        Posted vouchers are read-only in this release. Every change is kept in the audit trail.
      </Text>
    </Paper>
  );
}

export function TallyExport() {
  const company = useCurrentCompany();
  return (
    <Paper withBorder p="lg" maw={620}>
      <Stack>
        <Title order={4}>Export to Tally</Title>
        <Text size="sm">
          Download your masters and vouchers as Tally XML. In TallyPrime, open the same company and
          use Import &gt; Masters, then Import &gt; Transactions. Each record carries a stable ID,
          so importing again updates entries instead of duplicating them.
        </Text>
        <Group>
          <Button
            component="a"
            href={api.tallyUrl(company.id, 'masters', company.name)}
            download="neoerp-masters.xml"
          >
            Masters XML
          </Button>
          <Button
            component="a"
            href={api.tallyUrl(company.id, 'vouchers', company.name)}
            download="neoerp-vouchers.xml"
          >
            Vouchers XML
          </Button>
        </Group>
        <Text size="xs" c="dimmed">
          The company name in Tally must match "{company.name}" exactly.
        </Text>
      </Stack>
    </Paper>
  );
}
