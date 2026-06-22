import React from 'react';
import { Database, Calendar, Grid } from 'lucide-react';

export default function DatabaseCard({ db, onClick }) {
  return (
    <div 
      onClick={onClick}
      className="card-blueprint p-5 flex flex-col justify-between cursor-pointer hover:border-amber group transition-all duration-200"
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-[6px] border border-[#4A6FA5] bg-[#EAF1F7] text-navy group-hover:bg-[#D98C2B]/10 group-hover:text-amber group-hover:border-amber transition-colors">
            <Database size={22} className="stroke-[1.8]" />
          </div>
          <div>
            <h3 className="font-mono font-bold text-base text-navy group-hover:text-amber transition-colors">
              {db.name}
            </h3>
            <p className="text-xs text-slate-grey font-sans">sqlite3 engine</p>
          </div>
        </div>
        <span className="text-[10px] font-mono border border-green-500 bg-green-50 text-green-700 px-2 py-0.5 rounded-full font-bold tracking-wider">
          ACTIVE
        </span>
      </div>

      <div className="mt-8 pt-4 border-t border-[#4A6FA5]/20 flex justify-between items-center text-xs">
        <div className="flex items-center gap-1.5 text-slate-grey font-sans">
          <Grid size={14} className="text-[#4A6FA5]" />
          <span>{db.tableCount} {db.tableCount === 1 ? 'table' : 'tables'}</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-grey font-sans">
          <Calendar size={14} className="text-[#4A6FA5]" />
          <span>Connected {db.lastConnected}</span>
        </div>
      </div>
    </div>
  );
}
