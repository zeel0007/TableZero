import React from 'react';
import { Play, Clock, Database, Layers } from 'lucide-react';

export default function QueryCard({ query, onRerun }) {
  // Get first line of SQL to keep card clean
  const getFirstLine = (sql) => {
    if (!sql) return '';
    const cleanSql = sql.replace(/\s+/g, ' ').trim();
    return cleanSql.length > 60 ? `${cleanSql.substring(0, 57)}...` : cleanSql;
  };

  return (
    <div className="card-blueprint p-4 bg-white hover:border-amber transition-all duration-200 group flex items-center justify-between relative overflow-hidden">
      <div className="flex flex-col gap-2 w-full pr-12">
        {/* SQL Content */}
        <div className="font-mono text-xs font-bold text-navy bg-[#1B2A41]/5 p-2 rounded border border-[#4A6FA5]/15 whitespace-nowrap overflow-hidden text-ellipsis max-w-[600px] md:max-w-full">
          {getFirstLine(query.sql)}
        </div>

        {/* Metadata Details */}
        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-grey font-sans">
          <div className="flex items-center gap-1">
            <Clock size={12} className="text-[#4A6FA5]" />
            <span>{query.timestamp}</span>
          </div>
          <div className="flex items-center gap-1 font-mono">
            <Database size={12} className="text-[#4A6FA5]" />
            <span>{query.database}</span>
          </div>
          <div className="flex items-center gap-1">
            <Layers size={12} className="text-[#4A6FA5]" />
            <span>Returned <b className="text-navy">{query.rows}</b> {query.rows === 1 ? 'row' : 'rows'}</span>
          </div>
        </div>
      </div>

      {/* Row Count Badge (Static display on right) */}
      <div className="flex items-center shrink-0 pr-2">
        <span className="font-mono text-xs font-bold text-white bg-amber px-2.5 py-1 rounded-full">
          {query.rows} rows
        </span>
      </div>

      {/* Rerun Hover overlay button */}
      <div className="absolute right-0 top-0 h-full w-[60px] bg-white border-l border-[#4A6FA5]/10 flex items-center justify-center translate-x-full group-hover:translate-x-0 transition-transform duration-200 ease-out z-10">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRerun(query.sql);
          }}
          className="w-10 h-10 rounded-full bg-amber text-white flex items-center justify-center hover:scale-105 transition-transform"
          title="Rerun query in editor"
        >
          <Play size={14} className="fill-white stroke-none ml-0.5" />
        </button>
      </div>
    </div>
  );
}
