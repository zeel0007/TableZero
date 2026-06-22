import React from 'react';
import { Key, Link2 } from 'lucide-react';

export default function TableCard({ table, position, isHighlighted }) {
  const { name, columns } = table;

  return (
    <div 
      className={`absolute card-blueprint w-[240px] bg-white transition-all duration-300 z-10 select-none overflow-hidden ${
        isHighlighted 
          ? 'border-amber ring-1 ring-amber shadow-md shadow-amber/10' 
          : 'border-[#4A6FA5]'
      }`}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
      }}
    >
      {/* Table Title Bar */}
      <div className={`px-4 py-2 border-b font-mono font-bold text-sm tracking-wide flex items-center justify-between transition-colors ${
        isHighlighted 
          ? 'bg-amber/10 text-amber border-amber' 
          : 'bg-[#1B2A41]/5 text-navy border-[#4A6FA5]/25'
      }`}>
        <span className="truncate">CREATE TABLE {name}</span>
        <div className="flex gap-1 shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#4A6FA5]/30" />
          <span className="w-2 h-2 rounded-full bg-[#4A6FA5]/30" />
        </div>
      </div>

      {/* Columns Listing */}
      <div className="p-3 flex flex-col gap-1.5 bg-white">
        {columns.map((col, idx) => (
          <div 
            key={idx} 
            className={`flex items-center justify-between text-xs py-1 px-1.5 rounded transition-all ${
              col.isPK ? 'bg-amber/5' : 'hover:bg-[#EAF1F7]/40'
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              {col.isPK && (
                <Key size={12} className="text-amber stroke-[2.5px] fill-amber/20 shrink-0" />
              )}
              {col.isFK && (
                <Link2 size={12} className="text-slate-blue stroke-[2.5px] shrink-0" />
              )}
              <span className={`font-mono font-semibold tracking-tight ${col.isPK ? 'text-amber' : 'text-navy'} truncate`}>
                {col.name}
              </span>
            </div>
            <span className="font-mono text-[10px] text-slate-grey uppercase tracking-wider shrink-0 pl-2">
              {col.type}
            </span>
          </div>
        ))}
      </div>
      
      {/* Table Footer decoration */}
      <div className="bg-[#EAF1F7]/30 px-3 py-1 border-t border-[#4A6FA5]/10 text-[9px] font-mono text-slate-grey flex justify-between">
        <span>COLUMNS: {columns.length}</span>
        <span>ENGINE: InnoDB</span>
      </div>
    </div>
  );
}
