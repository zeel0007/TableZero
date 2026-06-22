import React from 'react';
import { Table, ShieldCheck, Zap } from 'lucide-react';

export default function ResultsTable({ result }) {
  if (!result) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-grey py-12">
        <Table size={40} className="stroke-[1.2] mb-3 text-[#4A6FA5]" />
        <p className="font-mono text-sm">No query executed yet.</p>
        <p className="text-xs mt-1">Type a SQL query and click Run or press Ctrl+Enter.</p>
      </div>
    );
  }

  const { headers, rows, executionTimeMs, rowsAffected } = result;

  if (!headers || headers.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-grey py-8">
        <ShieldCheck size={36} className="stroke-[1.5] mb-2 text-green-600" />
        <p className="font-mono text-sm font-bold text-navy">Query completed successfully.</p>
        <p className="text-xs mt-1">Rows affected: {rowsAffected || 0}. Execution time: {executionTimeMs || 0}ms.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white rounded-[8px] overflow-hidden border border-[#4A6FA5]">
      {/* Query Execution Status Header */}
      <div className="bg-[#EAF1F7] px-4 py-2 border-b border-[#4A6FA5] flex justify-between items-center text-xs font-mono">
        <div className="flex items-center gap-1.5 text-navy">
          <Zap size={13} className="text-amber fill-amber/20" />
          <span>STATUS: <span className="text-green-700 font-bold">SUCCESS</span></span>
        </div>
        <div className="flex gap-4 text-slate-grey">
          <span>Rows: <b className="text-navy">{rows.length}</b></span>
          <span>Time: <b className="text-navy">{executionTimeMs}ms</b></span>
        </div>
      </div>

      {/* Grid Container */}
      <div className="overflow-auto max-h-[300px] flex-grow">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#1B2A41]/5 text-navy font-mono text-xs uppercase tracking-wider sticky top-0 border-b border-[#4A6FA5] z-10">
            <tr>
              <th className="py-2.5 px-4 font-bold border-r border-[#4A6FA5]/20 w-12 text-center text-slate-grey select-none">#</th>
              {headers.map((h, i) => (
                <th key={i} className="py-2.5 px-4 font-bold border-r border-[#4A6FA5]/20 last:border-r-0">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#4A6FA5]/15 text-xs font-mono text-navy bg-white">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length + 1} className="text-center py-8 text-slate-grey select-none">
                  Empty set (0 rows)
                </td>
              </tr>
            ) : (
              rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-[#EAF1F7]/30 transition-colors">
                  <td className="py-2 px-4 border-r border-[#4A6FA5]/15 text-center text-slate-grey/65 bg-[#1B2A41]/2 select-none">
                    {rowIdx + 1}
                  </td>
                  {row.map((cell, cellIdx) => (
                    <td key={cellIdx} className="py-2 px-4 border-r border-[#4A6FA5]/15 last:border-r-0 truncate max-w-[200px]" title={cell}>
                      {cell === null || cell === undefined ? <i className="text-red-400">NULL</i> : cell.toString()}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
