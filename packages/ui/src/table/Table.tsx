import { useId, type ReactNode } from 'react';
import styles from './Table.module.css';

export interface TableColumn {
  key: string;
  header: string;
  align?: 'start' | 'end';
  /** This column's cells head their rows. */
  isRowHeader?: boolean;
  /** Keeps the header for assistive technology only, for example above row actions. */
  isHeaderHidden?: boolean;
}

export interface TableRow {
  key: string;
  /** By column key. */
  cells: Record<string, ReactNode>;
}

export interface TableProps {
  /** Names the table. */
  caption: string;
  /** Keeps the caption for assistive technology only, for example under a heading that says the same. */
  isCaptionHidden?: boolean;
  columns: TableColumn[];
  rows: TableRow[];
  /** Shown instead of the table when there are no rows. */
  empty: ReactNode;
}

// A native table from plain data, not React Aria's grid, so server components can render it (ADR 0020).
export function Table({ caption, isCaptionHidden, columns, rows, empty }: TableProps) {
  const captionId = useId();
  if (rows.length === 0) return <>{empty}</>;
  const end = (column: TableColumn) => (column.align === 'end' ? styles['end'] : '');
  return (
    // Focusable so a wide table can be scrolled by keyboard.
    <div role="region" aria-labelledby={captionId} tabIndex={0} className={styles['frame']}>
      <table className={styles['table']}>
        <caption id={captionId} className={styles[isCaptionHidden ? 'hidden' : 'caption']}>
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`${styles['header']} ${end(column)}`}>
                {column.isHeaderHidden ? (
                  <span className={styles['hidden']}>{column.header}</span>
                ) : (
                  column.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={styles['row']}>
              {columns.map((column) => {
                const Cell = column.isRowHeader ? 'th' : 'td';
                return (
                  <Cell
                    key={column.key}
                    scope={column.isRowHeader ? 'row' : undefined}
                    className={`${styles['cell']} ${end(column)}`}
                  >
                    {row.cells[column.key]}
                  </Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
