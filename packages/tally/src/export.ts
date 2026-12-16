import { toDecimalString, type Ledger, type Voucher } from '@neoerp/ledger';
import { el, esc } from './xml.js';

/**
 * Builds TallyPrime "Import Data" XML envelopes from NeoERP masters and vouchers.
 *
 * NeoERP is the system of record; this output is only for the CA's copy of the
 * books in Tally. Each record carries a stable REMOTEID derived from the NeoERP
 * id, so re-sending a record alters it in Tally instead of duplicating it.
 *
 * Sign convention in Tally XML: a debit line has ISDEEMEDPOSITIVE=Yes and a
 * negative AMOUNT; a credit line has ISDEEMEDPOSITIVE=No and a positive AMOUNT.
 * NeoERP stores debit as positive, so the amount is negated on the way out.
 *
 * The exact tags must be confirmed against the CA's TallyPrime release with a
 * real import round-trip before go-live (see the plan's testing section).
 */

export type TallyAction = 'Create' | 'Alter' | 'Delete';

export interface ExportOptions {
  /** Company name exactly as it appears in the target Tally. */
  company: string;
}

export const remoteId = (kind: 'ledger' | 'voucher', id: string) => `neoerp-${kind}-${id}`;

/** Tally dates are YYYYMMDD. */
export const tallyDate = (iso: string) => iso.replaceAll('-', '');

function envelope(reportName: 'All Masters' | 'Vouchers', opts: ExportOptions, body: string) {
  return [
    '<ENVELOPE>',
    '<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>',
    '<BODY><IMPORTDATA>',
    `<REQUESTDESC>${el('REPORTNAME', reportName)}<STATICVARIABLES>${el('SVCURRENTCOMPANY', opts.company)}</STATICVARIABLES></REQUESTDESC>`,
    '<REQUESTDATA>',
    body,
    '</REQUESTDATA>',
    '</IMPORTDATA></BODY>',
    '</ENVELOPE>',
    '',
  ].join('\n');
}

export function ledgerMessage(ledger: Ledger, action: TallyAction = 'Create'): string {
  // Tally stores a debit opening balance as negative, like voucher amounts.
  const opening = toDecimalString(-ledger.openingBalance);
  return [
    '<TALLYMESSAGE xmlns:UDF="TallyUDF">',
    `<LEDGER NAME="${esc(ledger.name)}" REMOTEID="${esc(remoteId('ledger', ledger.id))}" ACTION="${action}">`,
    `<NAME.LIST>${el('NAME', ledger.name)}</NAME.LIST>`,
    el('PARENT', ledger.group),
    el('OPENINGBALANCE', opening),
    '</LEDGER>',
    '</TALLYMESSAGE>',
  ].join('\n');
}

export function exportLedgers(ledgers: readonly Ledger[], opts: ExportOptions): string {
  return envelope('All Masters', opts, ledgers.map((l) => ledgerMessage(l)).join('\n'));
}

export function voucherMessage(
  voucher: Voucher,
  ledgerNames: ReadonlyMap<string, string>,
  action: TallyAction = 'Create',
): string {
  const name = (id: string) => {
    const n = ledgerNames.get(id);
    if (!n) throw new Error(`Voucher ${voucher.id} uses unknown ledger ${id}`);
    return n;
  };
  const head = `<VOUCHER REMOTEID="${esc(remoteId('voucher', voucher.id))}" VCHTYPE="${esc(voucher.type)}" ACTION="${action}">`;
  if (action === 'Delete') {
    return ['<TALLYMESSAGE xmlns:UDF="TallyUDF">', head, '</VOUCHER>', '</TALLYMESSAGE>'].join(
      '\n',
    );
  }
  const lines = voucher.lines.map((l) =>
    [
      '<ALLLEDGERENTRIES.LIST>',
      el('LEDGERNAME', name(l.ledgerId)),
      el('ISDEEMEDPOSITIVE', l.amount > 0n ? 'Yes' : 'No'),
      el('AMOUNT', toDecimalString(-l.amount)),
      '</ALLLEDGERENTRIES.LIST>',
    ].join('\n'),
  );
  return [
    '<TALLYMESSAGE xmlns:UDF="TallyUDF">',
    head,
    el('DATE', tallyDate(voucher.date)),
    el('VOUCHERTYPENAME', voucher.type),
    el('VOUCHERNUMBER', voucher.number),
    ...(voucher.narration ? [el('NARRATION', voucher.narration)] : []),
    ...lines,
    '</VOUCHER>',
    '</TALLYMESSAGE>',
  ].join('\n');
}

export interface VoucherChange {
  voucher: Voucher;
  action: TallyAction;
}

export function exportVouchers(
  changes: readonly VoucherChange[],
  ledgers: readonly Ledger[],
  opts: ExportOptions,
): string {
  const names = new Map(ledgers.map((l) => [l.id, l.name]));
  return envelope(
    'Vouchers',
    opts,
    changes.map((c) => voucherMessage(c.voucher, names, c.action)).join('\n'),
  );
}
