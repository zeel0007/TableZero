import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { LayoutGrid, Database, Terminal, Settings, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDB } from '../context/DBContext';

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();
  const { activeDatabase } = useDB();

  const currentDbName = activeDatabase?.name || 'orders_db';

  const menuItems = [
    {
      id: 'dashboard',
      icon: LayoutGrid,
      path: '/dashboard',
      tooltip: 'Dashboard',
    },
    {
      id: 'database',
      icon: Database,
      path: `/database/${currentDbName}`,
      tooltip: 'Schema Browser',
    },
    {
      id: 'editor',
      icon: Terminal,
      path: `/database/${currentDbName}/editor`,
      tooltip: 'Query Editor',
    },
    {
      id: 'settings',
      icon: Settings,
      path: '#settings',
      tooltip: 'Settings',
      onClick: () => alert('Settings are pre-configured. TableZero is running in blueprint mode!'),
    },
  ];

  const handleNav = (item) => {
    if (item.onClick) {
      item.onClick();
      return;
    }
    navigate(item.path);
  };

  const isActive = (item) => {
    if (item.id === 'dashboard') {
      return location.pathname === '/dashboard';
    }
    if (item.id === 'database') {
      return location.pathname.startsWith('/database/') && 
        !location.pathname.endsWith('/editor') && 
        !location.pathname.endsWith('/history');
    }
    if (item.id === 'editor') {
      return location.pathname.endsWith('/editor') || location.pathname.endsWith('/history');
    }
    return false;
  };

  return (
    <aside className="w-[70px] bg-white border-r border-[#4A6FA5] flex flex-col justify-between items-center py-6 h-screen sticky top-0 shrink-0">
      <div className="flex flex-col items-center gap-8 w-full">
        {/* Monogram Logo */}
        <div 
          onClick={() => navigate('/dashboard')}
          className="w-10 h-10 rounded-[6px] border border-[#faff69] bg-[#faff69] flex items-center justify-center font-mono font-bold text-black cursor-pointer hover:opacity-95 transition-opacity"
        >
          T0
        </div>

        {/* Navigation Icons */}
        <nav className="flex flex-col gap-6 w-full items-center">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <div key={item.id} className="relative group flex flex-col items-center">
                <button
                  onClick={() => handleNav(item)}
                  className={`w-12 h-12 rounded-[8px] flex items-center justify-center border transition-all ${
                    active 
                      ? 'border-[#4A6FA5] bg-[#EAF1F7] text-navy' 
                      : 'border-transparent text-slate-grey hover:text-navy hover:bg-[#EAF1F7]/50'
                  }`}
                  title={item.tooltip}
                >
                  <Icon size={20} className={active ? 'stroke-[2.5px]' : 'stroke-[1.8px]'} />
                </button>
                {/* Active Indicator Dot */}
                {active && (
                  <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-amber" />
                )}
                {/* Custom Tooltip */}
                <div className="absolute left-[65px] bg-navy text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap font-sans border border-slate-blue z-50">
                  {item.tooltip}
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      {/* Disconnect / Logout Button */}
      <div className="relative group">
        <button
          onClick={logout}
          className="w-12 h-12 rounded-[8px] flex items-center justify-center border border-transparent text-slate-grey hover:text-red-600 hover:bg-red-50 transition-all"
          title="Disconnect Session"
        >
          <LogOut size={20} />
        </button>
        <div className="absolute left-[65px] bg-red-950 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap font-sans border border-red-800 z-50">
          Disconnect Session
        </div>
      </div>
    </aside>
  );
}
