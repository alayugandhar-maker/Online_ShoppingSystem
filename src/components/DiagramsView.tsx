import { useEffect, useState } from 'react';
import { Check, Copy, FileCode2, ImageIcon } from 'lucide-react';
import type { RepoFilesData } from '../types';

type TabKey = 'er' | 'relational' | 'screenshots' | 'scripts';

export default function DiagramsView() {
  const [data, setData] = useState<RepoFilesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('er');
  const [activeScript, setActiveScript] = useState<'ddl' | 'dml' | 'sqlQueries'>('ddl');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/repo-files')
      .then((res) => res.json())
      .then((json: RepoFilesData) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  const handleCopy = () => {
    if (!data) return;
    navigator.clipboard?.writeText(data[activeScript]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (loading) {
    return <div className="h-96 rounded-lg border border-slate-200 bg-white animate-pulse" />;
  }

  if (!data) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        Unable to load repository diagrams and SQL scripts.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Database Diagrams & Original SQL Scripts
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            ER diagram, relational schema, original query output screenshots, and PostgreSQL source scripts from the repository
          </p>
        </div>

        <div className="flex items-center gap-1 self-start rounded-lg bg-slate-200/70 p-1">
          {(
            [
              { id: 'er', label: 'ER Diagram' },
              { id: 'relational', label: 'Relational Schema' },
              { id: 'screenshots', label: 'Query Screenshots' },
              { id: 'scripts', label: 'SQL Scripts' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'er' && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Entity-Relationship Diagram
              </h2>
              <p className="text-xs text-slate-500">Source: Er3.drawio.png</p>
            </div>
          </div>
          <div className="overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4">
            <img
              src="/repo-assets/Er3.drawio.png"
              alt="Online Shopping System Entity-Relationship Diagram"
              referrerPolicy="no-referrer"
              className="mx-auto max-h-[700px] w-auto object-contain"
            />
          </div>
        </div>
      )}

      {activeTab === 'relational' && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-slate-900">Relational Schema</h2>
            <p className="text-xs text-slate-500">Source: RelationalSchema.jpeg</p>
          </div>
          <div className="overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4">
            <img
              src="/repo-assets/RelationalSchema.jpeg"
              alt="Online Shopping System Relational Schema"
              referrerPolicy="no-referrer"
              className="mx-auto max-h-[700px] w-auto object-contain"
            />
          </div>
        </div>
      )}

      {activeTab === 'screenshots' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.screenshots.map((shot) => (
            <div key={shot.name} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-700">
                <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
                <span>{shot.name}</span>
              </div>
              <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                <img
                  src={shot.url}
                  alt={shot.name}
                  referrerPolicy="no-referrer"
                  className="h-auto w-full object-contain"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'scripts' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'ddl', label: 'sql/ddl.sql' },
                  { id: 'dml', label: 'sql/dml' },
                  { id: 'sqlQueries', label: 'sql/sql_queries' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveScript(s.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                    activeScript === s.id
                      ? 'bg-white font-medium text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy SQL'}</span>
            </button>
          </div>

          <pre className="max-h-[600px] overflow-auto bg-slate-950 p-5 text-xs leading-relaxed text-slate-100">
            <code>{data[activeScript]}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
