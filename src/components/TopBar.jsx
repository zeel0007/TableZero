import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useDB } from '../context/DBContext';
import { Link } from 'react-router-dom';

export default function TopBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { activeDatabase } = useDB();

  // Parse path for breadcrumb info
  const pathParts = location.pathname.split('/').filter(Boolean);
  
  // Check if we are inside a database route
  const isDbRoute = pathParts[0] === 'database' && pathParts[1];
  const dbName = pathParts[1] || activeDatabase?.name;
  
  let subView = '';
  if (pathParts[2] === 'editor') {
    subView = 'query editor';
  } else if (pathParts[2] === 'history') {
    subView = 'history logs';
  } else if (isDbRoute) {
    subView = 'schema';
  }

  return (
    <header className="h-[60px] bg-white border-b border-[#4A6FA5] px-6 flex justify-between items-center w-full sticky top-0 z-40 shrink-0">
      {/* Breadcrumb / Title area */}
      <div className="flex items-center gap-4">
        <Link 
          to="/dashboard" 
          className="flex items-center gap-2.5 font-sans font-extrabold text-lg text-navy tracking-tight hover:text-amber transition-colors"
        >
          <img src="/favicon.svg" alt="TableZero Logo" className="w-6 h-6 object-contain" />
          <span>TableZero</span>
        </Link>
        
        {isDbRoute && dbName && (
          <div className="flex items-center gap-2 text-sm select-none font-mono">
            <span className="text-[#4A6FA5] font-light">/</span>
            <Link 
              to={`/database/${dbName}`} 
              className="text-navy font-bold hover:text-amber transition-colors"
            >
              {dbName}
            </Link>
            {subView && (
              <>
                <span className="text-slate-grey font-light">/</span>
                <span className="text-slate-grey font-medium">{subView}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* User Info / Connection Indicator */}
      <div className="flex items-center gap-4">
        {/* Connected Indicator */}
        <div className="flex items-center gap-2 bg-[#EAF1F7] px-3 py-1.5 rounded-full border border-[#4A6FA5]/45">
          <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
          <span className="text-xs text-navy font-mono font-medium uppercase tracking-wider">CONNECTED</span>
        </div>

        {/* User Card */}
        {user && (
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs text-slate-grey font-sans">Session User</p>
              <p className="text-sm text-navy font-mono font-semibold">{user.username}</p>
            </div>
            <img 
              src={user.avatarUrl} 
              alt={user.username} 
              className="w-9 h-9 rounded-full border border-[#4A6FA5] bg-[#EAF1F7] p-0.5 object-cover"
              onError={(e) => {
                // Fallback avatar in case dicebear fails
                e.target.src = `https://api.dicebear.com/7.x/initials/svg?seed=${user.username}`;
              }}
            />
          </div>
        )}
      </div>
    </header>
  );
}
