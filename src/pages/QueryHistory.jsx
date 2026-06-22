import React from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useDB } from '../context/DBContext';
import QueryCard from '../components/QueryCard';
import { Eye, Terminal, History, Activity, Database } from 'lucide-react';

export default function QueryHistory() {
  const { name: dbRouteName } = useParams();
  const navigate = useNavigate();
  const { queryHistory, activeDatabase } = useDB();

  const handleRerun = (sqlText) => {
    // Navigate back to editor, query text will be loaded via selected query state
    navigate(`/database/${dbRouteName}/editor`, { state: { sql: sqlText } });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Database Context Header / Secondary Tab Bar */}
      <div className="flex justify-between items-center mb-6 border-b border-[#4A6FA5]/25 pb-3">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-1 text-slate-grey font-mono text-xs">
            <span className="font-semibold text-navy uppercase">Cluster Node:</span>
            <span>sqlite-memory://{activeDatabase?.name || dbRouteName}</span>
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
            <Link 
              to={`/database/${dbRouteName}/editor`} 
              className="text-slate-grey hover:bg-[#EAF1F7]/50 hover:text-navy px-3 py-1.5 font-sans font-medium flex items-center gap-1 border-l border-[#4A6FA5]/20"
            >
              <Terminal size={13} />
              Query Editor
            </Link>
            <span className="bg-[#1B2A41] text-white px-3 py-1.5 font-sans font-bold flex items-center gap-1 border-l border-[#4A6FA5]/20">
              <History size={13} />
              Query History
            </span>
          </div>
        </div>
      </div>

      {/* History Checklist Card Container */}
      <div className="card-blueprint bg-white p-6 flex flex-col gap-6 min-h-[480px]">
        <div className="flex justify-between items-center border-b border-[#4A6FA5]/20 pb-3">
          <div>
            <h2 className="text-lg font-bold font-sans text-navy m-0 flex items-center gap-2">
              <Activity size={18} className="text-amber" />
              Global Audit Logs
            </h2>
            <p className="text-xs text-slate-grey mt-0.5">Historical executions recorded across active memory regions.</p>
          </div>
          <span className="font-mono text-xs text-slate-grey flex items-center gap-1 bg-[#EAF1F7] px-2.5 py-1 rounded border border-[#4A6FA5]/15">
            <Database size={13} className="text-[#4A6FA5]" />
            <span>DB_ROUTE: {dbRouteName}</span>
          </span>
        </div>

        {/* Query Log cards list */}
        <div className="flex flex-col gap-4 overflow-y-auto max-h-[550px] pr-2">
          {queryHistory.length === 0 ? (
            <div className="text-center py-16 text-slate-grey font-mono text-xs">
              No query history records exist in logs.
            </div>
          ) : (
            queryHistory.map((q) => (
              <QueryCard 
                key={q.id} 
                query={q} 
                onRerun={() => handleRerun(q.sql)} 
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
