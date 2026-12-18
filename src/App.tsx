import { useState } from 'react';
import {
  Database,
  GitBranch,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Table2,
  TerminalSquare,
  X,
} from 'lucide-react';
import OverviewView from './components/OverviewView';
import TableExplorerView from './components/TableExplorerView';
import SqlWorkbenchView from './components/SqlWorkbenchView';
import DiagramsView from './components/DiagramsView';

type SectionId = 'overview' | 'tables' | 'sql' | 'diagrams';

const NAV_ITEMS: { id: SectionId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tables', label: 'Table Explorer', icon: Table2 },
  { id: 'sql', label: 'SQL Workbench', icon: TerminalSquare },
  { id: 'diagrams', label: 'Diagrams & Scripts', icon: GitBranch },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [selectedTable, setSelectedTable] = useState<string>('customer');
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [resetting, setResetting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleNavigateTable = (tableName: string) => {
    setSelectedTable(tableName);
    setActiveSection('tables');
    setMobileNavOpen(false);
  };

  const handleResetDatabase = async () => {
    setResetting(true);
    setResetFeedback(null);
    try {
      const res = await fetch('/api/sql/reset', { method: 'POST' });
      if (!res.ok) throw new Error('Reset failed');
      setRefreshSignal((s) => s + 1);
      setResetFeedback('Database restored to initial DDL/DML seed');
      setTimeout(() => setResetFeedback(null), 3000);
    } catch {
      setResetFeedback('Failed to reset database');
      setTimeout(() => setResetFeedback(null), 3000);
    } finally {
      setResetting(false);
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeSection)!;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-blue-600 shrink-0" />
            <span className="font-semibold tracking-tight text-slate-900 whitespace-nowrap">
              Online Shopping DBMS
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <div className="font-medium text-slate-700">PostgreSQL Engine</div>
          <div className="mt-1">10 Base Tables · 32 Queries (Q1–Q32)</div>
          <div className="mt-2 text-slate-400">Aditya University DBMS Project</div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb left, primary action right */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 truncate">Online Shopping System</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {resetFeedback && (
              <span className="hidden text-xs text-slate-600 sm:inline whitespace-nowrap">
                {resetFeedback}
              </span>
            )}
            <button
              type="button"
              onClick={handleResetDatabase}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
              <span>{resetting ? 'Resetting...' : 'Reset Database'}</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
          {activeSection === 'overview' && (
            <OverviewView
              refreshSignal={refreshSignal}
              onNavigateTable={handleNavigateTable}
              onNavigateSql={() => setActiveSection('sql')}
            />
          )}

          {activeSection === 'tables' && (
            <TableExplorerView
              initialTable={selectedTable}
              refreshSignal={refreshSignal}
              onDataMutated={() => setRefreshSignal((s) => s + 1)}
            />
          )}

          {activeSection === 'sql' && (
            <SqlWorkbenchView onDataMutated={() => setRefreshSignal((s) => s + 1)} />
          )}

          {activeSection === 'diagrams' && <DiagramsView />}
        </main>
      </div>
    </div>
  );
}
