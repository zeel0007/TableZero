import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDB } from '../context/DBContext';
import DatabaseCard from '../components/DatabaseCard';
import { Plus, X, ServerCrash } from 'lucide-react';

export default function Dashboard() {
  const navigate = useNavigate();
  const { databases, createDatabase, selectDatabase, loading } = useDB();
  
  const [modalOpen, setModalOpen] = useState(false);
  const [dbName, setDbName] = useState('');
  const [error, setError] = useState('');

  const handleCardClick = (name) => {
    selectDatabase(name);
    navigate(`/database/${name}`);
  };

  const handleCreateDb = async (e) => {
    e.preventDefault();
    if (!dbName) {
      setError('Database name is required');
      return;
    }
    setError('');

    const res = await createDatabase(dbName);
    if (res.success) {
      setDbName('');
      setModalOpen(false);
      // Navigate to the newly created database schema browser
      handleCardClick(res.db.name);
    } else {
      setError(res.error || 'Failed to create database');
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-4">
      {/* Section Header */}
      <div className="flex justify-between items-center mb-8 border-b border-[#4A6FA5]/25 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-sans text-navy m-0">Database Instances</h1>
          <p className="text-sm text-slate-grey mt-1">Manage schemas and run queries against active clusters.</p>
        </div>

        {/* New Database Pill Button */}
        <button
          onClick={() => setModalOpen(true)}
          className="rounded-full bg-amber hover:bg-amber/90 active:scale-95 text-white font-bold px-5 py-2 text-xs uppercase tracking-wider shadow font-sans border border-amber flex items-center gap-2 transition-all cursor-pointer"
        >
          <Plus size={14} className="stroke-[2.5]" />
          <span>New database</span>
        </button>
      </div>

      {/* Grid of Database Cards */}
      {databases.length === 0 ? (
        <div className="card-blueprint bg-white p-12 text-center text-slate-grey flex flex-col items-center">
          <ServerCrash size={48} className="text-[#4A6FA5] mb-3" />
          <p className="font-mono text-sm">No active database nodes configured.</p>
          <button 
            onClick={() => setModalOpen(true)}
            className="mt-4 text-xs font-mono text-amber hover:underline"
          >
            Deploy First Node &rarr;
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {databases.map((db) => (
            <DatabaseCard 
              key={db.id} 
              db={db} 
              onClick={() => handleCardClick(db.name)} 
            />
          ))}
        </div>
      )}

      {/* Create Database Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-[#1B2A41]/40 backdrop-blur-[1px] flex items-center justify-center z-50 animate-fade-in">
          <div className="card-blueprint bg-white w-full max-w-[400px] overflow-hidden shadow-2xl relative">
            
            {/* Modal Title Bar */}
            <div className="bg-[#1B2A41] text-white px-5 py-3 flex items-center justify-between border-b border-[#4A6FA5]">
              <span className="font-mono font-bold text-xs uppercase tracking-wider">CREATE DATABASE</span>
              <button 
                onClick={() => { setModalOpen(false); setError(''); setDbName(''); }}
                className="text-slate-grey hover:text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateDb} className="p-5 flex flex-col gap-4">
              {error && (
                <div className="bg-red-50 text-red-700 text-xs font-mono p-2.5 rounded border border-red-300">
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="font-mono text-xs text-navy font-bold">
                  DATABASE NAME:
                </label>
                <input 
                  type="text" 
                  value={dbName}
                  onChange={(e) => setDbName(e.target.value)}
                  placeholder="e.g. ecommerce_db"
                  autoFocus
                  className="w-full px-3 py-1.5 rounded border border-[#4A6FA5] font-mono text-xs text-navy placeholder-[#6B7A8D]/45 focus:outline-none focus:border-amber focus:ring-1 focus:ring-amber bg-white"
                />
                <span className="text-[10px] text-slate-grey font-mono mt-0.5">
                  Lowercase alphanumeric and underscores only.
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 mt-4 pt-3 border-t border-[#4A6FA5]/15">
                <button
                  type="button"
                  onClick={() => { setModalOpen(false); setError(''); setDbName(''); }}
                  className="rounded-full border border-[#4A6FA5] text-slate-grey hover:text-navy hover:bg-[#EAF1F7]/50 font-semibold px-4 py-1.5 text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-amber text-white border border-amber hover:bg-amber/90 font-bold px-4 py-1.5 text-xs uppercase tracking-wider shadow transition-colors"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
