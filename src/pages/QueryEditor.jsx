import React, { useState, useEffect } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { sql } from '@codemirror/lang-sql';
import { useDB } from '../context/DBContext';
import ResultsTable from '../components/ResultsTable';
import QueryCard from '../components/QueryCard';
import { Play, Eye, Terminal, History, Info, ChevronRight, CornerDownRight } from 'lucide-react';

export default function QueryEditor() {
  const { name: dbRouteName } = useParams();
  const location = useLocation();
  const { 
    activeDatabase, 
    queryHistory, 
    selectDatabase, 
    runQuery 
  } = useDB();

  const [query, setQuery] = useState('SELECT * FROM users LIMIT 100;');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [activeTab, setActiveTab] = useState('results'); // 'results' | 'history' | 'explain'
  const [explainPlan, setExplainPlan] = useState('');

  // Load query passed from navigation history state (Rerun)
  useEffect(() => {
    if (location.state?.sql) {
      setQuery(location.state.sql);
      // Clear navigation state to avoid re-triggering on fresh loads
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // Make sure correct database is selected
  useEffect(() => {
    if (dbRouteName && (!activeDatabase || activeDatabase.name !== dbRouteName)) {
      selectDatabase(dbRouteName);
    }
  }, [dbRouteName, activeDatabase, selectDatabase]);

  // Set default query placeholder depending on database tables
  useEffect(() => {
    if (activeDatabase) {
      if (activeDatabase.name === 'analytics') {
        setQuery('SELECT * FROM page_views ORDER BY timestamp DESC LIMIT 50;');
      } else if (activeDatabase.name === 'logs') {
        setQuery('SELECT level, message, count(*) FROM system_logs GROUP BY level;');
      } else if (activeDatabase.name === 'users_db') {
        setQuery('SELECT * FROM profiles JOIN credentials ON profiles.id = credentials.id;');
      } else {
        setQuery('SELECT * FROM users LIMIT 100;');
      }
    }
  }, [activeDatabase]);

  const handleRunQuery = async () => {
    if (!query.trim()) return;
    setRunning(true);
    setError('');
    setResult(null);

    const dbName = activeDatabase?.name || dbRouteName;
    const res = await runQuery(query);
    
    if (res.success) {
      setResult(res.result);
      // Generate a mock explain plan based on the query SQL text
      generateExplainPlan(query, dbName);
      // Switch back to results if we were on explain/history
      setActiveTab('results');
    } else {
      setError(res.error || 'Syntax Error: Failed to parse query tokens.');
    }
    setRunning(false);
  };

  const generateExplainPlan = (sqlText, db) => {
    const sqlLower = sqlText.toLowerCase();
    let plan = '';
    
    if (sqlLower.includes('join')) {
      plan = `EXPLAIN QUERY PLAN\n` + 
             `└─ SCAN TABLE profiles\n` + 
             `└─ SEARCH TABLE credentials USING INTEGER PRIMARY KEY (rowid=?)`;
    } else if (sqlLower.includes('where')) {
      const match = sqlLower.match(/where\s+(\w+)/);
      const filterCol = match ? match[1] : 'condition';
      plan = `EXPLAIN QUERY PLAN\n` +
             `└─ SCAN TABLE ${db === 'analytics' ? 'events' : 'users'}\n` +
             `   └─ USING FILTER INDEX (${filterCol}=?) [estimated rows: 12]`;
    } else if (sqlLower.includes('group by') || sqlLower.includes('sum') || sqlLower.includes('count')) {
      plan = `EXPLAIN QUERY PLAN\n` +
             `├─ SCAN TABLE ${db === 'logs' ? 'system_logs' : 'order_items'}\n` +
             `├─ USE TEMP B-TREE FOR GROUP BY\n` +
             `└─ RESOLVE AGGREGATION EXPRESSIONS`;
    } else {
      plan = `EXPLAIN QUERY PLAN\n` +
             `└─ SCAN TABLE ${sqlLower.includes('users') ? 'users' : 'data'} [estimated cost: 0.05, rows: 100]`;
    }
    setExplainPlan(plan);
  };

  // Keyboard shortcut Ctrl+Enter and Cmd+Enter handler
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRunQuery();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [query, activeDatabase]);

  // Filter query history to show only those matching current database
  const localHistory = queryHistory.filter(q => q.database === (activeDatabase?.name || dbRouteName));

  return (
    <div className="flex flex-col h-full">
      {/* Database Context Header / Secondary Tab Bar */}
      <div className="flex justify-between items-center mb-6 border-b border-[#4A6FA5]/25 pb-3">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-1 text-slate-grey font-mono text-xs">
            <span className="font-semibold text-navy uppercase">Cluster Node:</span>
            <span>sqlite-memory://{activeDatabase?.name}</span>
          </div>

          {/* Sub Navigation tabs */}
          <div className="flex border border-[#4A6FA5] rounded-[6px] overflow-hidden text-xs bg-white">
            <Link 
              to={`/database/${dbRouteName}`} 
              className="text-slate-grey hover:bg-[#EAF1F7]/50 hover:text-navy px-3 py-1.5 font-sans font-medium flex items-center gap-1"
            >
              <Eye size={13} />
              Schema Browser
            </Link>
            <span className="bg-[#1B2A41] text-white px-3 py-1.5 font-sans font-bold flex items-center gap-1 border-l border-[#4A6FA5]/20">
              <Terminal size={13} />
              Query Editor
            </span>
            <Link 
              to={`/database/${dbRouteName}/history`} 
              className="text-slate-grey hover:bg-[#EAF1F7]/50 hover:text-navy px-3 py-1.5 font-sans font-medium flex items-center gap-1 border-l border-[#4A6FA5]/20"
            >
              <History size={13} />
              Query History
            </Link>
          </div>
        </div>

        {/* Action Run Button */}
        <button
          onClick={handleRunQuery}
          disabled={running}
          className="rounded-full bg-amber hover:bg-amber/90 active:scale-95 text-white font-bold px-5 py-1.5 text-xs uppercase tracking-wider shadow font-sans border border-amber flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
        >
          <Play size={13} className="fill-white stroke-none" />
          <span>{running ? 'Running...' : 'Run Query'}</span>
        </button>
      </div>

      {/* Editor & Results Area */}
      <div className="flex flex-col gap-6 flex-grow">
        
        {/* Top: SQL CodeMirror Editor wrapper */}
        <div className="flex flex-col border border-[#4A6FA5] bg-[#1B2A41] rounded-[10px] shadow overflow-hidden">
          {/* Editor header */}
          <div className="px-4 py-2 border-b border-[#4A6FA5]/35 bg-[#1B2A41]/95 text-white flex justify-between items-center text-xs font-mono select-none">
            <span className="text-slate-grey font-bold">SQL WORKSPACE</span>
            <span className="text-slate-grey text-[10px]">Ctrl+Enter to Execute</span>
          </div>

          {/* Actual CodeMirror Editor */}
          <div className="cm-theme-blueprint">
            <CodeMirror
              value={query}
              height="180px"
              extensions={[sql()]}
              onChange={(value) => setQuery(value)}
              theme="dark"
              className="text-sm"
              basicSetup={{
                lineNumbers: true,
                foldGutter: false,
                dropCursor: true,
                allowMultipleSelections: false,
                indentOnInput: true,
              }}
            />
          </div>
        </div>

        {/* Bottom Tab Layout */}
        <div className="flex flex-col flex-grow bg-white border border-[#4A6FA5] rounded-[10px] overflow-hidden min-h-[350px]">
          {/* Tab Selector Bar */}
          <div className="bg-[#EAF1F7] px-4 py-1.5 border-b border-[#4A6FA5] flex justify-between items-center text-xs">
            <div className="flex gap-2">
              <button
                onClick={() => setActiveTab('results')}
                className={`px-3 py-1 font-sans font-bold rounded-md transition-colors ${
                  activeTab === 'results' 
                    ? 'bg-[#1B2A41] text-white' 
                    : 'text-slate-grey hover:bg-[#4A6FA5]/10 hover:text-navy'
                }`}
              >
                Results Panel
              </button>
              <button
                onClick={() => setActiveTab('history')}
                className={`px-3 py-1 font-sans font-bold rounded-md transition-colors ${
                  activeTab === 'history' 
                    ? 'bg-[#1B2A41] text-white' 
                    : 'text-slate-grey hover:bg-[#4A6FA5]/10 hover:text-navy'
                }`}
              >
                Local History ({localHistory.length})
              </button>
              <button
                onClick={() => setActiveTab('explain')}
                className={`px-3 py-1 font-sans font-bold rounded-md transition-colors ${
                  activeTab === 'explain' 
                    ? 'bg-[#1B2A41] text-white' 
                    : 'text-slate-grey hover:bg-[#4A6FA5]/10 hover:text-navy'
                }`}
              >
                Explain Plan
              </button>
            </div>
            
            <div className="text-[10px] font-mono text-slate-grey">
              ACTIVE DATABASE: {activeDatabase?.name}
            </div>
          </div>

          {/* Tab Panels */}
          <div className="p-4 flex-grow overflow-auto bg-[#EAF1F7]/5">
            {error && (
              <div className="bg-red-50 border border-red-300 text-red-700 text-xs font-mono p-4 rounded-[6px]">
                <h4 className="font-bold mb-1">SQL SYNTAX EXCEPTION:</h4>
                <p className="whitespace-pre-line">{error}</p>
              </div>
            )}

            {!error && activeTab === 'results' && (
              <ResultsTable result={result} />
            )}

            {!error && activeTab === 'history' && (
              <div className="flex flex-col gap-3">
                {localHistory.length === 0 ? (
                  <div className="text-center font-mono text-xs text-slate-grey py-8 select-none">
                    No queries run inside "{activeDatabase?.name}" during this session.
                  </div>
                ) : (
                  localHistory.map((q) => (
                    <QueryCard 
                      key={q.id} 
                      query={q} 
                      onRerun={(sqlText) => {
                        setQuery(sqlText);
                        // Optional auto-run
                      }} 
                    />
                  ))
                )}
              </div>
            )}

            {!error && activeTab === 'explain' && (
              <div className="h-full flex flex-col justify-start">
                {!explainPlan ? (
                  <div className="text-center font-mono text-xs text-slate-grey py-12 select-none">
                    No execution statistics compiled yet. Run a query first!
                  </div>
                ) : (
                  <div className="bg-[#1B2A41] text-[#EAF1F7] p-5 rounded-[8px] border border-[#4A6FA5] font-mono text-xs leading-relaxed max-w-2xl">
                    <div className="border-b border-[#4A6FA5]/50 pb-2 mb-3 text-slate-grey flex items-center gap-1">
                      <Info size={14} />
                      <span>SQLITE QUERY PLAN EXPLAINER</span>
                    </div>
                    <pre className="whitespace-pre">{explainPlan}</pre>
                    <div className="mt-4 pt-3 border-t border-[#4A6FA5]/30 text-[10px] text-slate-grey leading-tight">
                      This execution plan estimates operations based on indexes and nested loop scans.<br />
                      Rows parsed: {result?.rows?.length || 5} records | Execution engine: tablezero-core-v1
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
