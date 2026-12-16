import { TextInput } from '@mantine/core';
import { overlayOpen } from '../lib/enter';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
  /** Text used by the filter box; defaults to the cell when it is a string. */
  text?: (row: T) => string;
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onOpen?: (row: T) => void;
  footer?: ReactNode;
  label: string;
}

/**
 * Report table driven from the keyboard: ↑/↓ move, Enter drills down, "/"
 * focuses the filter box. Used by every list and report screen.
 */
export function KeyTable<T>({ rows, columns, rowKey, onOpen, footer, label }: Props<T>) {
  const [filter, setFilter] = useState('');
  const [sel, setSel] = useState(0);
  const filterRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      columns.some((c) => {
        const t = c.text ? c.text(r) : c.cell(r);
        return typeof t === 'string' && t.toLowerCase().includes(q);
      }),
    );
  }, [rows, columns, filter]);

  useEffect(() => setSel((s) => Math.min(s, Math.max(visible.length - 1, 0))), [visible.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (overlayOpen()) return;
      const inFilter = document.activeElement === filterRef.current;
      if (e.key === '/' && !inFilter) {
        e.preventDefault();
        filterRef.current?.focus();
        return;
      }
      const t = e.target as HTMLElement;
      if (!inFilter && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSel((s) => Math.min(s + 1, visible.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSel((s) => Math.max(s - 1, 0));
      } else if (e.key === 'Enter' && onOpen && visible[sel]) {
        e.preventDefault();
        onOpen(visible[sel]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, sel, onOpen]);

  useEffect(() => {
    tableRef.current?.querySelector('tr.selected')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  return (
    <div>
      <TextInput
        ref={filterRef}
        placeholder="Filter (press /)"
        value={filter}
        onChange={(e) => setFilter(e.currentTarget.value)}
        mb="sm"
        w={280}
        aria-label={`Filter ${label}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && filter) {
            e.stopPropagation();
            setFilter('');
          }
        }}
      />
      <table className="keytable" ref={tableRef} aria-label={label}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.header} className={c.numeric ? 'num' : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((r, i) => (
            <tr
              key={rowKey(r)}
              className={i === sel ? 'selected' : undefined}
              aria-selected={i === sel}
              onClick={() => setSel(i)}
              onDoubleClick={() => onOpen?.(r)}
            >
              {columns.map((c) => (
                <td key={c.header} className={c.numeric ? 'num' : undefined}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
          {visible.length === 0 && (
            <tr>
              <td colSpan={columns.length}>Nothing to show</td>
            </tr>
          )}
        </tbody>
        {footer && <tfoot>{footer}</tfoot>}
      </table>
    </div>
  );
}
