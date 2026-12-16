import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  Select,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import type { VoucherType } from '@neoerp/ledger';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useCurrentCompany } from '../lib/company';
import { advanceOnEnter } from '../lib/enter';
import { inr, safeParse } from '../lib/format';
import { BOOK_KEYS, useLedgers, useVouchers } from '../lib/queries';
import { VOUCHER_KEYS, matches } from '../lib/shortcuts';
import { LedgerCreate } from './LedgerCreate';

export interface Row {
  key: number;
  ledgerId: string | null;
  dr: string;
  cr: string;
}

const PREFIX: Record<VoucherType, string> = {
  Contra: 'C',
  Payment: 'P',
  Receipt: 'R',
  Journal: 'J',
  Sales: 'S',
  Purchase: 'PU',
  'Credit Note': 'CN',
  'Debit Note': 'DN',
};

let nextKey = 1;
const blank = (): Row => ({ key: nextKey++, ledgerId: null, dr: '', cr: '' });
const today = () => new Date().toISOString().slice(0, 10);

/** Net of a row in paise (Dr positive), or null if an amount is not a number. */
function rowNet(r: Row): bigint | null {
  const dr = safeParse(r.dr);
  const cr = safeParse(r.cr);
  if (dr === null || cr === null) return null;
  return dr - cr;
}

const toRupees = (p: bigint) => {
  const abs = (p < 0n ? -p : p).toString().padStart(3, '0');
  return `${abs.slice(0, -2)}.${abs.slice(-2)}`;
};

/**
 * Keep one spare line at the end. While it has no ledger, it carries the
 * amount that would balance the voucher, so Enter-Enter finishes the entry.
 */
export function withBalancingLine(rows: Row[]): Row[] {
  const last = rows[rows.length - 1];
  const spare =
    last && !last.ledgerId && rows.length >= 2 && rows[rows.length - 2]?.ledgerId ? last : null;
  const body = spare ? rows.slice(0, -1) : rows;
  const d = body.reduce((s, r) => s + (rowNet(r) ?? 0n), 0n);
  const bodyLast = body[body.length - 1];
  const needsSpare = d !== 0n && !!bodyLast?.ledgerId && rowNet(bodyLast) !== 0n;
  if (!needsSpare)
    return spare && (spare.dr || spare.cr) ? body.concat({ ...spare, dr: '', cr: '' }) : rows;
  const fill = { dr: d < 0n ? inr(-d) : '', cr: d > 0n ? inr(d) : '' };
  return body.concat(spare ? { ...spare, ...fill } : { ...blank(), ...fill });
}

/**
 * Keyboard-first voucher entry. Enter moves to the next field, F4 to F10
 * switch voucher type, Ctrl+A saves, Alt+C creates a missing ledger. When a
 * line leaves the voucher out of balance, a new line is added with the
 * balancing amount already filled in.
 */
export function VoucherEntry({ initialType = 'Journal' }: { initialType?: VoucherType }) {
  const company = useCurrentCompany();
  const qc = useQueryClient();
  const ledgers = useLedgers();
  const vouchers = useVouchers();
  const [type, setType] = useState<VoucherType>(initialType);
  const [date, setDate] = useState(today);
  const [number, setNumber] = useState('');
  const [narration, setNarration] = useState('');
  const [rows, setRows] = useState<Row[]>([blank(), blank()]);
  const [error, setError] = useState<string | null>(null);
  const [creatingLedger, setCreatingLedger] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const suggestedNumber = useMemo(() => {
    const n = (vouchers.data ?? []).filter((v) => v.type === type).length + 1;
    return `${PREFIX[type]}/${String(n).padStart(4, '0')}`;
  }, [vouchers.data, type]);

  useEffect(() => setNumber(suggestedNumber), [suggestedNumber]);

  const ledgerOptions = useMemo(
    () => (ledgers.data ?? []).map((l) => ({ value: l.id, label: `${l.name}  ·  ${l.group}` })),
    [ledgers.data],
  );

  // Lines without a ledger (the pre-filled spare line) are not part of the voucher yet.
  const nets = rows.filter((r) => r.ledgerId).map(rowNet);
  const totalDr = nets.reduce<bigint>((s, n) => s + (n && n > 0n ? n : 0n), 0n);
  const totalCr = nets.reduce<bigint>((s, n) => s + (n && n < 0n ? -n : 0n), 0n);
  const diff = totalDr - totalCr;
  const badAmount = nets.some((n) => n === null);

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => {
      const next = rs.map((r) => (r.key === key ? { ...r, ...patch } : r));
      // Typing an amount into the spare line itself should not be overwritten.
      const editingSpare = rs[rs.length - 1]?.key === key && !next[next.length - 1]?.ledgerId;
      return editingSpare ? next : withBalancingLine(next);
    });

  /** On leaving an amount field, show it Tally-style: 118000 -> 1,18,000.00. */
  const tidy = (key: number, field: 'dr' | 'cr') =>
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        const p = safeParse(r[field]);
        return p === null || p === 0n || !r[field].trim() ? r : { ...r, [field]: inr(p) };
      }),
    );

  const reset = useCallback(() => {
    setRows([blank(), blank()]);
    setNarration('');
    setError(null);
  }, []);

  const save = useCallback(async () => {
    setError(null);
    const lines = rows
      .filter((r) => r.ledgerId && rowNet(r) !== 0n)
      .map((r) => {
        const n = rowNet(r)!;
        return { ledgerId: r.ledgerId!, amount: `${n < 0n ? '-' : ''}${toRupees(n)}` };
      });
    if (badAmount) return setError('An amount is not a valid number');
    if (lines.length < 2) return setError('Enter at least two ledger lines');
    if (diff !== 0n) return setError(`Debit and credit differ by ${inr(diff < 0n ? -diff : diff)}`);
    try {
      await api.postVoucher(company.id, {
        type,
        date,
        number,
        ...(narration ? { narration } : {}),
        lines,
      });
      await Promise.all(BOOK_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      notifications.show({ message: `${type} ${number} saved`, color: 'green' });
      reset();
      formRef.current?.querySelector<HTMLInputElement>('[data-first-ledger] input')?.focus();
    } catch (err) {
      setError((err as Error).message);
    }
  }, [rows, badAmount, diff, company.id, type, date, number, narration, qc, reset]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (creatingLedger) return;
      for (const v of VOUCHER_KEYS) {
        if (matches(e, v.key)) {
          e.preventDefault();
          setType(v.type);
          return;
        }
      }
      if (matches(e, 'Ctrl+A')) {
        e.preventDefault();
        void save();
      } else if (matches(e, 'Alt+C')) {
        e.preventDefault();
        setCreatingLedger(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, creatingLedger]);

  const onFormKeyDown = (e: React.KeyboardEvent) => advanceOnEnter(e, formRef.current);

  return (
    <Paper withBorder p="lg" ref={formRef} onKeyDown={onFormKeyDown} aria-label="Voucher entry">
      <Group justify="space-between" mb="md">
        <Group>
          <Title order={4}>Accounting voucher</Title>
          <Badge size="lg" variant="filled" aria-label="Voucher type">
            {type}
          </Badge>
        </Group>
        <Group>
          <TextInput
            label="No."
            value={number}
            onChange={(e) => setNumber(e.currentTarget.value)}
            w={120}
          />
          <TextInput
            label="Date"
            value={date}
            onChange={(e) => setDate(e.currentTarget.value)}
            w={120}
          />
        </Group>
      </Group>

      <table className="keytable" aria-label="Voucher lines">
        <thead>
          <tr>
            <th>Particulars</th>
            <th className="num" style={{ width: 150 }}>
              Debit
            </th>
            <th className="num" style={{ width: 150 }}>
              Credit
            </th>
            <th style={{ width: 30 }} />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key}>
              <td {...(i === 0 ? { 'data-first-ledger': true } : {})}>
                <Select
                  aria-label={`Ledger line ${i + 1}`}
                  searchable
                  data={ledgerOptions}
                  value={r.ledgerId}
                  onChange={(v) => update(r.key, { ledgerId: v })}
                  placeholder="Type a ledger name"
                  autoFocus={i === 0}
                  nothingFoundMessage="No ledger. Alt+C to create one"
                  selectFirstOptionOnChange
                />
              </td>
              <td>
                <TextInput
                  aria-label={`Debit line ${i + 1}`}
                  value={r.dr}
                  onChange={(e) => update(r.key, { dr: e.currentTarget.value })}
                  onBlur={() => tidy(r.key, 'dr')}
                  classNames={{ input: 'num' }}
                />
              </td>
              <td>
                <TextInput
                  aria-label={`Credit line ${i + 1}`}
                  value={r.cr}
                  onChange={(e) => update(r.key, { cr: e.currentTarget.value })}
                  onBlur={() => tidy(r.key, 'cr')}
                  classNames={{ input: 'num' }}
                />
              </td>
              <td>
                {rows.length > 2 && (
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    tabIndex={-1}
                    aria-label={`Remove line ${i + 1}`}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  >
                    ×
                  </ActionIcon>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td className="num" aria-label="Total debit">
              {inr(totalDr)}
            </td>
            <td className="num" aria-label="Total credit">
              {inr(totalCr)}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>

      <Stack mt="md" gap="sm">
        {diff !== 0n && (
          <Text c="orange" size="sm" role="status">
            Difference: {inr(diff < 0n ? -diff : diff)}{' '}
            {diff > 0n ? 'more on debit' : 'more on credit'}
          </Text>
        )}
        <Textarea
          label="Narration"
          value={narration}
          onChange={(e) => setNarration(e.currentTarget.value)}
          autosize
          minRows={1}
        />
        {error && (
          <Text c="red" size="sm" role="alert">
            {error}
          </Text>
        )}
        <Group>
          <Button onClick={() => void save()}>Accept (Ctrl+A)</Button>
          <Button variant="subtle" onClick={reset}>
            Clear
          </Button>
        </Group>
      </Stack>

      <Modal
        opened={creatingLedger}
        onClose={() => setCreatingLedger(false)}
        title="Create ledger"
        size="lg"
      >
        <LedgerCreate onCreated={() => setCreatingLedger(false)} />
      </Modal>
    </Paper>
  );
}
