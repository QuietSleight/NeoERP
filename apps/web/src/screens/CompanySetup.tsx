import { Button, Paper, Stack, Text, TextInput, Title } from '@mantine/core';
import { useState } from 'react';
import { api } from '../lib/api';
import { useCompany } from '../lib/company';

/** First run: create the company. Groups are seeded server-side. */
export function CompanySetup() {
  const { setCompany } = useCompany();
  const [name, setName] = useState('');
  const [booksFrom, setBooksFrom] = useState('2026-04-01');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { id } = await api.createCompany(name.trim(), booksFrom);
      setCompany({ id, name: name.trim() });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper maw={420} mx="auto" mt={80} p="xl" withBorder>
      <form onSubmit={submit}>
        <Stack>
          <Title order={3}>Create company</Title>
          <Text size="sm" c="dimmed">
            The standard account groups (Sundry Debtors, Duties &amp; Taxes and so on) are set up
            for you.
          </Text>
          <TextInput
            label="Company name"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            required
            autoFocus
          />
          <TextInput
            label="Books beginning from (YYYY-MM-DD)"
            value={booksFrom}
            onChange={(e) => setBooksFrom(e.currentTarget.value)}
            required
          />
          {error && (
            <Text c="red" size="sm">
              {error}
            </Text>
          )}
          <Button type="submit" loading={busy} disabled={!name.trim()}>
            Create
          </Button>
        </Stack>
      </form>
    </Paper>
  );
}
