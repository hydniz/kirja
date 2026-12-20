export type SqlValue = string | number | null | Uint8Array;

/** The little that is needed from SQLite, so that tests can run on the one built into Node. */
export interface SqlDriver {
  /** Runs one statement. Rows are arrays in the order of the selected columns. */
  all(sql: string, params: SqlValue[]): Promise<unknown[][]>;
  /** Runs one statement without a result. */
  run(sql: string, params: SqlValue[]): Promise<void>;
  /** Runs several statements. */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}
