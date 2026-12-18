import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type { ColumnSchema, TableSchema } from '../types';

interface TableExplorerViewProps {
  initialTable?: string;
  refreshSignal: number;
  onDataMutated: () => void;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
    return val.slice(0, 10);
  }
  return String(val);
}

function isNumericCol(col: ColumnSchema): boolean {
  return (
    col.udtName.startsWith('int') ||
    col.udtName === 'float4' ||
    col.udtName === 'float8' ||
    col.dataType === 'integer' ||
    col.dataType === 'real' ||
    col.dataType === 'numeric'
  );
}

export default function TableExplorerView({
  initialTable,
  refreshSignal,
  onDataMutated,
}: TableExplorerViewProps) {
  const [schemaTables, setSchemaTables] = useState<TableSchema[]>([]);
  const [selectedTableName, setSelectedTableName] = useState<string>(initialTable || 'customer');
  const [activeTable, setActiveTable] = useState<TableSchema | null>(null);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loadingSchema, setLoadingSchema] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [subView, setSubView] = useState<'data' | 'schema'>('data');
  const [searchQuery, setSearchQuery] = useState('');
  const [tableError, setTableError] = useState<string | null>(null);

  // Add / Edit Modal State
  const [modalMode, setModalMode] = useState<'insert' | 'edit' | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [editingPkValue, setEditingPkValue] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadSchema = useCallback(async () => {
    setLoadingSchema(true);
    try {
      const res = await fetch('/api/schema');
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to load schema');
      setSchemaTables(data.tables || []);
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Failed to load schema');
    } finally {
      setLoadingSchema(false);
    }
  }, []);

  const loadTableData = useCallback(async (tblName: string) => {
    setLoadingRows(true);
    setTableError(null);
    try {
      const res = await fetch(`/api/tables/${encodeURIComponent(tblName)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to load table rows');
      setActiveTable(data.table);
      setRows(data.rows || []);
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Failed to fetch table');
    } finally {
      setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    if (initialTable) {
      setSelectedTableName(initialTable);
    }
  }, [initialTable]);

  useEffect(() => {
    loadSchema();
  }, [loadSchema, refreshSignal]);

  useEffect(() => {
    if (selectedTableName) {
      loadTableData(selectedTableName);
    }
  }, [selectedTableName, loadTableData, refreshSignal]);

  const openInsertModal = () => {
    if (!activeTable) return;
    const initial: Record<string, string> = {};
    for (const col of activeTable.columns) {
      if (col.isPrimaryKey && isNumericCol(col)) {
        const maxPk = rows.reduce((max, r) => {
          const n = Number(r[col.name]);
          return Number.isFinite(n) && n > max ? n : max;
        }, 0);
        initial[col.name] = maxPk > 0 ? String(maxPk + 1) : '1';
      } else if (col.dataType === 'date') {
        initial[col.name] = new Date().toISOString().slice(0, 10);
      } else {
        initial[col.name] = '';
      }
    }
    setFormValues(initial);
    setEditingPkValue(null);
    setFormError(null);
    setModalMode('insert');
  };

  const openEditModal = (row: Record<string, unknown>) => {
    if (!activeTable || !activeTable.primaryKeyColumn) return;
    const initial: Record<string, string> = {};
    for (const col of activeTable.columns) {
      const val = row[col.name];
      initial[col.name] = val === null || val === undefined ? '' : formatCellValue(val);
    }
    setFormValues(initial);
    setEditingPkValue(String(row[activeTable.primaryKeyColumn]));
    setFormError(null);
    setModalMode('edit');
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTable || !modalMode) return;
    setSaving(true);
    setFormError(null);

    try {
      const url =
        modalMode === 'insert'
          ? `/api/tables/${encodeURIComponent(activeTable.name)}`
          : `/api/tables/${encodeURIComponent(activeTable.name)}/${encodeURIComponent(
              editingPkValue || ''
            )}`;
      const method = modalMode === 'insert' ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formValues),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = [json.message, json.detail].filter(Boolean).join(' — ');
        throw new Error(msg || 'Database constraint rejected operation');
      }

      setModalMode(null);
      await loadTableData(activeTable.name);
      await loadSchema();
      onDataMutated();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (row: Record<string, unknown>) => {
    if (!activeTable || !activeTable.primaryKeyColumn) return;
    const pkVal = String(row[activeTable.primaryKeyColumn]);
    setTableError(null);
    try {
      const res = await fetch(
        `/api/tables/${encodeURIComponent(activeTable.name)}/${encodeURIComponent(pkVal)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok) {
        const msg = [json.message, json.detail].filter(Boolean).join(' — ');
        throw new Error(msg || 'Failed to delete row');
      }
      await loadTableData(activeTable.name);
      await loadSchema();
      onDataMutated();
    } catch (err) {
      setTableError(err instanceof Error ? err.message : 'Failed to delete row');
    }
  };

  const filteredRows = rows.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
  });

  const baseTables = schemaTables.filter((t) => t.type === 'BASE TABLE');
  const views = schemaTables.filter((t) => t.type === 'VIEW');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Table Explorer & Live CRUD
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect all PostgreSQL tables, views, keys, and CHECK constraints with live insert, update, and delete
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Table List Sidebar */}
        <aside className="rounded-lg border border-slate-200 bg-white lg:col-span-3">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Base Tables ({baseTables.length})
            </h2>
          </div>

          {loadingSchema && schemaTables.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">Loading schema...</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {baseTables.map((tbl) => {
                const isSelected = tbl.name.toLowerCase() === selectedTableName.toLowerCase();
                return (
                  <button
                    key={tbl.name}
                    type="button"
                    onClick={() => setSelectedTableName(tbl.name)}
                    className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${
                      isSelected
                        ? 'bg-slate-900 font-medium text-white'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Table2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      <span className="truncate capitalize">{tbl.name}</span>
                    </span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isSelected ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {tbl.rowCount}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {views.length > 0 && (
            <>
              <div className="border-t border-b border-slate-200 px-4 py-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Views ({views.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {views.map((vw) => {
                  const isSelected = vw.name.toLowerCase() === selectedTableName.toLowerCase();
                  return (
                    <button
                      key={vw.name}
                      type="button"
                      onClick={() => setSelectedTableName(vw.name)}
                      className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${
                        isSelected
                          ? 'bg-slate-900 font-medium text-white'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate font-mono text-xs">{vw.name}</span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          isSelected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {vw.rowCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </aside>

        {/* Active Table Workspace */}
        <section className="rounded-lg border border-slate-200 bg-white lg:col-span-9">
          {activeTable ? (
            <>
              <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold capitalize text-slate-900">
                      {activeTable.name}
                    </h2>
                    <span className="text-xs text-slate-500">
                      · {activeTable.type === 'VIEW' ? 'SQL View' : 'Base Table'} ·{' '}
                      <span className="tabular-nums">{activeTable.rowCount} rows</span> ·{' '}
                      <span className="tabular-nums">{activeTable.columns.length} columns</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setSubView('data')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        subView === 'data'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Data Rows
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubView('schema')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        subView === 'schema'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Schema & Constraints ({activeTable.constraints.length})
                    </button>
                  </div>

                  {activeTable.type === 'BASE TABLE' && (
                    <button
                      type="button"
                      onClick={openInsertModal}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Row</span>
                    </button>
                  )}
                </div>
              </div>

              {tableError && (
                <div className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div className="flex-1">
                    <span className="font-semibold">PostgreSQL Error: </span>
                    <span>{tableError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTableError(null)}
                    className="text-red-500 hover:text-red-700"
                    aria-label="Dismiss error"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {subView === 'data' ? (
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                    <div className="relative w-full max-w-xs">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Search ${activeTable.name}...`}
                        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      Showing {filteredRows.length} of {rows.length}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-600">
                          {activeTable.columns.map((col) => (
                            <th
                              key={col.name}
                              className={`px-4 py-2.5 whitespace-nowrap ${
                                isNumericCol(col) ? 'text-right' : 'text-left'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1">
                                {col.isPrimaryKey && (
                                  <KeyRound className="h-3 w-3 text-amber-600" />
                                )}
                                <span>{col.name}</span>
                              </span>
                            </th>
                          ))}
                          {activeTable.type === 'BASE TABLE' && activeTable.primaryKeyColumn && (
                            <th className="px-4 py-2.5 text-right whitespace-nowrap">Actions</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {loadingRows ? (
                          <tr>
                            <td
                              colSpan={activeTable.columns.length + 1}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Loading rows...
                            </td>
                          </tr>
                        ) : filteredRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={activeTable.columns.length + 1}
                              className="px-4 py-10 text-center text-slate-500"
                            >
                              <p>
                                {rows.length === 0
                                  ? `No rows in ${activeTable.name} yet.`
                                  : 'No rows match your search filter.'}
                              </p>
                              {rows.length === 0 && activeTable.type === 'BASE TABLE' && (
                                <button
                                  type="button"
                                  onClick={openInsertModal}
                                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Insert First Row</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : (
                          filteredRows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-50/80">
                              {activeTable.columns.map((col) => {
                                const rawVal = row[col.name];
                                const formatted = formatCellValue(rawVal);
                                const isNull = rawVal === null || rawVal === undefined;
                                return (
                                  <td
                                    key={col.name}
                                    className={`px-4 py-2.5 whitespace-nowrap ${
                                      isNumericCol(col)
                                        ? 'text-right font-mono tabular-nums'
                                        : 'text-left'
                                    } ${isNull ? 'italic text-slate-400' : 'text-slate-800'}`}
                                  >
                                    {formatted}
                                  </td>
                                );
                              })}
                              {activeTable.type === 'BASE TABLE' &&
                                activeTable.primaryKeyColumn && (
                                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => openEditModal(row)}
                                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                        title="Edit row"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteRow(row)}
                                        className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                        title="Delete row"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  <div className="p-5">
                    <h3 className="text-sm font-semibold text-slate-900">Columns</h3>
                    <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="px-4 py-2">Column Name</th>
                            <th className="px-4 py-2">Data Type</th>
                            <th className="px-4 py-2">Nullable</th>
                            <th className="px-4 py-2">Key / Reference</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeTable.columns.map((col) => (
                            <tr key={col.name}>
                              <td className="px-4 py-2 font-mono font-medium text-slate-900">
                                {col.name}
                              </td>
                              <td className="px-4 py-2 font-mono text-slate-600">
                                {col.dataType}
                                {col.maxLength ? `(${col.maxLength})` : ''}
                              </td>
                              <td className="px-4 py-2 text-slate-600">
                                {col.isNullable ? 'NULL' : 'NOT NULL'}
                              </td>
                              <td className="px-4 py-2 font-mono text-slate-600">
                                {col.isPrimaryKey && 'PRIMARY KEY'}
                                {col.isPrimaryKey && col.foreignKey && ' · '}
                                {col.foreignKey &&
                                  `FK → ${col.foreignKey.table}(${col.foreignKey.column})`}
                                {!col.isPrimaryKey && !col.foreignKey && '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      PostgreSQL Constraints
                    </h3>
                    {activeTable.constraints.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">
                        No table constraints defined.
                      </p>
                    ) : (
                      <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                              <th className="px-4 py-2">Constraint Name</th>
                              <th className="px-4 py-2">Type</th>
                              <th className="px-4 py-2">Definition</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {activeTable.constraints.map((c) => (
                              <tr key={c.name}>
                                <td className="px-4 py-2 font-mono text-slate-900">{c.name}</td>
                                <td className="px-4 py-2 text-slate-700">{c.type}</td>
                                <td className="px-4 py-2 font-mono text-slate-600">
                                  {c.definition}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">
              Select a table from the left panel to inspect its records and schema.
            </div>
          )}
        </section>
      </div>

      {/* Insert / Edit Modal */}
      {modalMode && activeTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold capitalize text-slate-900">
                {modalMode === 'insert'
                  ? `Insert Row into ${activeTable.name}`
                  : `Edit ${activeTable.name} (#${editingPkValue})`}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 p-5">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div>{formError}</div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {activeTable.columns.map((col) => {
                  const disabled = modalMode === 'edit' && col.isPrimaryKey;
                  const inputType =
                    col.dataType === 'date'
                      ? 'date'
                      : isNumericCol(col)
                      ? 'number'
                      : 'text';
                  return (
                    <div
                      key={col.name}
                      className={
                        col.name.includes('comment') || col.name.includes('reason') || col.name.includes('street')
                          ? 'sm:col-span-2'
                          : ''
                      }
                    >
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        <span className="font-mono">{col.name}</span>
                        <span className="ml-1.5 font-normal text-slate-400">
                          {!col.isNullable ? 'required' : 'optional'}
                          {col.foreignKey ? ` · FK→${col.foreignKey.table}` : ''}
                        </span>
                      </label>
                      <input
                        type={inputType}
                        step={
                          col.udtName === 'float4' ||
                          col.udtName === 'float8' ||
                          col.dataType === 'real'
                            ? 'any'
                            : undefined
                        }
                        disabled={disabled}
                        required={!col.isNullable}
                        value={formValues[col.name] ?? ''}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving
                    ? 'Executing...'
                    : modalMode === 'insert'
                    ? 'Execute INSERT'
                    : 'Execute UPDATE'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
