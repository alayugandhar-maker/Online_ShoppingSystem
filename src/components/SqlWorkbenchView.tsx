import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ListChecks,
  Play,
  Search,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import type { ParsedQuery, RunAllReportItem, SqlExecutionResponse } from '../types';

interface SqlWorkbenchViewProps {
  onDataMutated: () => void;
}

export default function SqlWorkbenchView({ onDataMutated }: SqlWorkbenchViewProps) {
  const [queries, setQueries] = useState<ParsedQuery[]>([]);
  const [selectedQueryId, setSelectedQueryId] = useState<string>('Q1');
  const [sqlInput, setSqlInput] = useState<string>('');
  const [filterText, setFilterText] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [execResult, setExecResult] = useState<SqlExecutionResponse | null>(null);
  const [runAllReport, setRunAllReport] = useState<RunAllReportItem[] | null>(null);

  useEffect(() => {
    fetch('/api/queries')
      .then((res) => res.json())
      .then((json) => {
        const list: ParsedQuery[] = json.queries || [];
        setQueries(list);
        if (list.length > 0) {
          setSelectedQueryId(list[0].id);
          setSqlInput(list[0].sql);
        }
      })
      .catch(() => {
        setQueries([]);
      });
  }, []);

  const executeSql = async (sqlToRun: string) => {
    if (!sqlToRun.trim()) return;
    setRunning(true);
    setRunAllReport(null);
    try {
      const res = await fetch('/api/sql/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: sqlToRun }),
      });
      const json: SqlExecutionResponse = await res.json();
      setExecResult(json);
      if (json.ok) {
        onDataMutated();
      }
    } catch (err) {
      setExecResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleRunAll = async () => {
    setRunningAll(true);
    setExecResult(null);
    try {
      const res = await fetch('/api/sql/run-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetFirst: true }),
      });
      const json = await res.json();
      if (json.ok) {
        setRunAllReport(json.report || []);
        onDataMutated();
      } else {
        setExecResult({ ok: false, message: json.message || 'Batch run failed' });
      }
    } catch (err) {
      setExecResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Batch run failed',
      });
    } finally {
      setRunningAll(false);
    }
  };

  const handleSelectQuery = (q: ParsedQuery, runImmediately = false) => {
    setSelectedQueryId(q.id);
    setSqlInput(q.sql);
    if (runImmediately) {
      executeSql(q.sql);
    }
  };

  const filteredQueries = queries.filter((q) => {
    const t = filterText.trim().toLowerCase();
    if (!t) return true;
    return (
      q.id.toLowerCase().includes(t) ||
      q.title.toLowerCase().includes(t) ||
      q.phase.toLowerCase().includes(t) ||
      q.sql.toLowerCase().includes(t)
    );
  });

  // Group queries by phase preserving order
  const phases: { phase: string; items: ParsedQuery[] }[] = [];
  for (const q of filteredQueries) {
    const existing = phases.find((p) => p.phase === q.phase);
    if (existing) {
      existing.items.push(q);
    } else {
      phases.push({ phase: q.phase, items: [q] });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            SQL Query Workbench (Q1–Q32)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Execute any of the 32 queries from sql/sql_queries or custom PostgreSQL queries against the live engine
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunAll}
          disabled={runningAll || running}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <ListChecks className="h-4 w-4 text-blue-600" />
          <span>{runningAll ? 'Running Q1–Q32...' : 'Verify All Q1–Q32'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Query Catalog */}
        <aside className="rounded-lg border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Search Q1–Q32 (e.g. JOIN, VIEW, SAVEPOINT)..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-200">
            {phases.map((group) => (
              <div key={group.phase}>
                <div className="bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600">
                  {group.phase}
                </div>
                <div className="divide-y divide-slate-100">
                  {group.items.map((q) => {
                    const active = q.id === selectedQueryId && !runAllReport;
                    return (
                      <div
                        key={q.id}
                        className={`flex items-center justify-between gap-2 px-4 py-2.5 text-xs transition-colors ${
                          active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectQuery(q, true)}
                          className="flex-1 text-left"
                        >
                          <span className="font-mono font-semibold text-blue-700">{q.id}</span>
                          <span className="ml-2 font-medium text-slate-800">{q.title}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectQuery(q, true)}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-blue-600"
                          title={`Run ${q.id}`}
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Editor & Results */}
        <section className="space-y-4 lg:col-span-8">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <TerminalSquare className="h-4 w-4 text-slate-500" />
                <span>PostgreSQL Editor</span>
                <span className="text-slate-400">· Ctrl/Cmd + Enter to execute</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSqlInput('')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
                <button
                  type="button"
                  onClick={() => executeSql(sqlInput)}
                  disabled={running || !sqlInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{running ? 'Running...' : 'Run SQL'}</span>
                </button>
              </div>
            </div>

            <textarea
              value={sqlInput}
              onChange={(e) => setSqlInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  executeSql(sqlInput);
                }
              }}
              rows={9}
              spellCheck={false}
              placeholder="Write PostgreSQL query here..."
              className="sql-editor w-full resize-y bg-slate-950 p-4 text-xs leading-relaxed text-slate-100 focus:outline-none"
            />
          </div>

          {/* Single Execution Output */}
          {execResult && (
            <div className="rounded-lg border border-slate-200 bg-white">
              {!execResult.ok ? (
                <div className="flex items-start gap-2.5 p-5 text-sm text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div>
                    <div className="font-semibold">PostgreSQL Execution Error</div>
                    <p className="mt-1 font-mono text-xs text-red-700">{execResult.message}</p>
                    {execResult.detail && (
                      <p className="mt-1 text-xs text-red-600">{execResult.detail}</p>
                    )}
                    {execResult.message?.includes('v_customer_basic') && (
                      <p className="mt-2 text-xs text-slate-600">
                        Tip: Run Q22 first to create the view{' '}
                        <code className="font-mono">v_customer_basic</code>, then run Q32.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Query executed successfully</span>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {execResult.results?.length ?? 0} statement(s) · {execResult.durationMs} ms
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200">
                    {(execResult.results || []).map((stmt) => (
                      <div key={stmt.statementIndex}>
                        {stmt.fields.length === 0 ? (
                          <div className="px-5 py-4 text-xs text-slate-600">
                            Statement #{stmt.statementIndex} completed · Affected rows:{' '}
                            <span className="font-mono font-medium tabular-nums">
                              {stmt.affectedRows}
                            </span>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                  {stmt.fields.map((col) => (
                                    <th key={col} className="px-4 py-2 font-mono whitespace-nowrap">
                                      {col}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {stmt.rows.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={stmt.fields.length}
                                      className="px-4 py-6 text-center text-slate-500"
                                    >
                                      0 rows returned
                                    </td>
                                  </tr>
                                ) : (
                                  stmt.rows.map((row, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/70">
                                      {stmt.fields.map((col) => {
                                        const val = row[col];
                                        const isNull = val === null || val === undefined;
                                        return (
                                          <td
                                            key={col}
                                            className={`px-4 py-2 whitespace-nowrap ${
                                              typeof val === 'number'
                                                ? 'font-mono tabular-nums'
                                                : ''
                                            } ${isNull ? 'italic text-slate-400' : 'text-slate-800'}`}
                                          >
                                            {isNull
                                              ? 'NULL'
                                              : typeof val === 'string' &&
                                                /^\d{4}-\d{2}-\d{2}T/.test(val)
                                              ? val.slice(0, 10)
                                              : String(val)}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Batch Verification Report Q1-Q32 */}
          {runAllReport && (
            <div className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Full Suite Verification Report (Q1–Q32)
                </h3>
                <span className="text-xs font-medium text-emerald-700 tabular-nums">
                  {runAllReport.filter((i) => i.ok).length} / {runAllReport.length} Passed
                </span>
              </div>
              <div className="max-h-[420px] overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-2">Query</th>
                      <th className="px-4 py-2">Title</th>
                      <th className="px-4 py-2">Status</th>
                      <th className="px-4 py-2 text-right">Rows</th>
                      <th className="px-4 py-2 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {runAllReport.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => {
                          const found = queries.find((q) => q.id === item.id);
                          if (found) handleSelectQuery(found, true);
                        }}
                        className="cursor-pointer hover:bg-slate-50"
                      >
                        <td className="px-4 py-2 font-mono font-semibold text-blue-700">
                          {item.id}
                        </td>
                        <td className="px-4 py-2 text-slate-800">{item.title}</td>
                        <td className="px-4 py-2">
                          {item.ok ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Passed</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-700">
                              <AlertCircle className="h-3.5 w-3.5" />
                              <span>{item.error || 'Failed'}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-700">
                          {item.rowCount}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-500">
                          {item.durationMs} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
