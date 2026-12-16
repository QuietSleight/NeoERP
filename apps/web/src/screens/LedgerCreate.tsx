import {
  Button,
  Group,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useCurrentCompany } from '../lib/company';
import { advanceOnEnter } from '../lib/enter';
import { safeParse } from '../lib/format';
import { useNav } from '../lib/nav';
import { BOOK_KEYS, useGroups } from '../lib/queries';

/** Ledger master: name, group, opening balance (Dr / Cr). */
export function LedgerCreate({ onCreated }: { onCreated?: (id: string, name: string) => void }) {
  const company = useCurrentCompany();
  const nav = useNav();
  const qc = useQueryClient();
  const groups = useGroups();
  const [name, setName] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [opening, setOpening] = useState('');
  const [side, setSide] = useState<'Dr' | 'Cr'>('Dr');
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const save = async () => {
    setError(null);
    const amt = safeParse(opening);
    if (amt === null || amt < 0n) return setError('Opening balance must be a positive amount');
    if (!name.trim() || !group) return setError('Name and group are required');
    try {
      const signed = side === 'Dr' ? opening || '0' : `-${opening || '0'}`;
      const { id } = await api.createLedger(company.id, {
        name: name.trim(),
        group,
        openingBalance: signed.replace('--', '-'),
      });
      await Promise.all(BOOK_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      notifications.show({ message: `Ledger "${name.trim()}" created`, color: 'green' });
      if (onCreated) onCreated(id, name.trim());
      else {
        setName('');
        setOpening('');
        setGroup(null);
        formRef.current?.querySelector<HTMLInputElement>('input')?.focus();
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <Paper withBorder p="lg" maw={520}>
      <form
        ref={formRef}
        onKeyDown={(e) => advanceOnEnter(e, formRef.current)}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Stack gap="sm">
          <Title order={4}>Ledger creation</Title>
          <TextInput
            label="Name"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            autoFocus
            required
          />
          <Select
            label="Under (group)"
            searchable
            data={(groups.data ?? []).map((g) => g.name)}
            value={group}
            onChange={setGroup}
            placeholder="Type to search groups"
            selectFirstOptionOnChange
          />
          <Group align="flex-end">
            <TextInput
              label="Opening balance"
              value={opening}
              onChange={(e) => setOpening(e.currentTarget.value)}
              w={180}
              className="num"
            />
            <SegmentedControl
              size="xs"
              data={['Dr', 'Cr']}
              value={side}
              onChange={(v) => setSide(v as 'Dr' | 'Cr')}
            />
          </Group>
          {error && (
            <Text c="red" size="sm">
              {error}
            </Text>
          )}
          <Group>
            <Button type="submit">Accept (Ctrl+A)</Button>
            <Button variant="subtle" onClick={nav.back}>
              Cancel (Esc)
            </Button>
          </Group>
        </Stack>
      </form>
    </Paper>
  );
}
