import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Key, Database, AlertCircle } from 'lucide-react';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      setError('Both columns username and password require values.');
      return;
    }
    setError('');
    setLoading(false);

    const res = await login(username, password);
    if (res.success) {
      navigate('/dashboard');
    } else {
      setError(res.error || 'Connection failed. Verify configuration.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 relative select-none">
      {/* Background logo marker */}
      <div className="absolute top-10 flex items-center gap-2.5 font-mono text-[#4A6FA5]/60 select-none pointer-events-none">
        <img src="/favicon.svg" alt="TableZero Logo" className="w-8 h-8 object-contain filter brightness-95 opacity-85" />
        <span className="font-extrabold text-xl tracking-wider">TABLEZERO // DB_ENGINE</span>
      </div>

      <div className="w-full max-w-[480px]">
        {/* CREATE TABLE Card wrapper */}
        <div className="card-blueprint bg-white shadow-xl overflow-hidden">
          {/* Table Header Bar */}
          <div className="bg-[#1B2A41] text-white px-5 py-4 flex items-center justify-between border-b border-[#4A6FA5]">
            <div className="flex items-center gap-2.5 font-mono">
              <Key className="text-amber stroke-[2.5]" size={18} />
              <span className="font-bold text-sm tracking-wide">TABLE: session</span>
            </div>
            <span className="text-[10px] font-mono text-slate-grey uppercase tracking-widest font-bold">
              schema_v1.0
            </span>
          </div>

          <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-6">
            {/* Table Definition Syntax Helpers */}
            <div className="font-mono text-xs text-slate-grey border-b border-[#4A6FA5]/15 pb-2">
              <span className="text-[#4A6FA5]">CREATE TABLE</span> session (
            </div>

            {/* Error handling */}
            {error && (
              <div className="flex items-start gap-2 bg-red-50 text-red-700 text-xs font-mono p-3 rounded border border-red-300">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Column Row: Username */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 font-mono text-xs border-b border-[#4A6FA5]/10 pb-4">
              <div className="flex items-center gap-2 w-32 shrink-0">
                <span className="text-amber font-bold">✦</span>
                <span className="text-navy font-bold">username</span>
              </div>
              <div className="text-slate-grey w-24 shrink-0 font-medium select-none md:block hidden">
                VARCHAR(64)
              </div>
              <div className="flex-grow">
                <input 
                  type="text" 
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full px-3 py-1.5 rounded border border-[#4A6FA5] font-mono text-xs text-navy placeholder-[#6B7A8D]/45 focus:outline-none focus:border-amber focus:ring-1 focus:ring-amber bg-white"
                />
              </div>
            </div>

            {/* Column Row: Password */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 font-mono text-xs border-b border-[#4A6FA5]/10 pb-4">
              <div className="flex items-center gap-2 w-32 shrink-0">
                <span className="text-amber font-bold">✦</span>
                <span className="text-navy font-bold">password</span>
              </div>
              <div className="text-slate-grey w-24 shrink-0 font-medium select-none md:block hidden">
                VARCHAR(128)
              </div>
              <div className="flex-grow">
                <input 
                  type="password" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-1.5 rounded border border-[#4A6FA5] font-mono text-xs text-navy placeholder-[#6B7A8D]/45 focus:outline-none focus:border-amber focus:ring-1 focus:ring-amber bg-white"
                />
              </div>
            </div>

            {/* Closing Table Bracket */}
            <div className="font-mono text-xs text-slate-grey pt-1">
              );
            </div>

            {/* Submit Actions */}
            <div className="flex items-center justify-between mt-4">
              <span className="text-[10px] text-slate-grey font-mono uppercase tracking-wider">
                ENGINE = MEMORY;
              </span>
              <button
                type="submit"
                disabled={loading}
                className="rounded-full bg-amber hover:bg-amber/90 active:scale-95 text-white font-bold px-6 py-2 text-xs uppercase tracking-wider shadow font-sans border border-amber flex items-center gap-2 transition-all cursor-pointer"
              >
                <span>{loading ? 'Connecting...' : 'Connect'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Blueprint footnotes */}
        <p className="text-center font-mono text-[9px] text-[#4A6FA5]/65 mt-4 leading-relaxed">
          SECURE PROTOCOL / ENGINE STATE: MOCK_MEM_DB<br />
          &copy; 2026 TABLEZERO INC. ALL RIGHTS RESERVED.
        </p>
      </div>
    </div>
  );
}
