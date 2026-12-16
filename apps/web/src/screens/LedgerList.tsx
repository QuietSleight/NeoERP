import { Title } from '@mantine/core';
import { parseRupees } from '@neoerp/ledger';
import { KeyTable } from '../components/KeyTable';
import type { LedgerDto } from '../lib/api';
import { drCr } from '../lib/format';
import { useNav } from '../lib/nav';
import { useLedgers } from '../lib/queries';

export function LedgerList() {
  const nav = useNav();
  const ledgers = useLedgers();
  return (
    <>
      <Title order={4} mb="sm">
        List of ledgers
      </Title>
      <KeyTable<LedgerDto>
        label="Ledgers"
        rows={ledgers.data ?? []}
        rowKey={(l) => l.id}
        onOpen={(l) => nav.push({ kind: 'ledger-report', ledgerId: l.id })}
        columns={[
          { header: 'Name', cell: (l) => l.name },
          { header: 'Under', cell: (l) => l.group },
          {
            header: 'Opening balance',
            cell: (l) => drCr(parseRupees(l.openingBalance)),
            numeric: true,
          },
        ]}
      />
    </>
  );
}
