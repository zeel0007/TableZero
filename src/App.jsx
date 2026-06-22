import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DBProvider } from './context/DBContext';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import SchemaEditor from './pages/SchemaEditor';
import QueryEditor from './pages/QueryEditor';
import QueryHistory from './pages/QueryHistory';

const AuthLayout = () => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#EAF1F7] flex items-center justify-center font-mono text-xs text-slate-grey">
        VERIFYING SESSION SECURE TOKENS...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#EAF1F7] select-none">
      <Sidebar />
      <div className="flex flex-col flex-grow overflow-hidden">
        <TopBar />
        <main className="flex-grow overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

const PublicRoute = () => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#EAF1F7] flex items-center justify-center font-mono text-xs text-slate-grey">
        VERIFYING SESSION SECURE TOKENS...
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};

function App() {
  return (
    <AuthProvider>
      <DBProvider>
        <BrowserRouter>
          <Routes>
            {/* Public route */}
            <Route element={<PublicRoute />}>
              <Route path="/" element={<Login />} />
            </Route>

            {/* Protected routes */}
            <Route element={<AuthLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/database/:name" element={<SchemaEditor />} />
              <Route path="/database/:name/editor" element={<QueryEditor />} />
              <Route path="/database/:name/history" element={<QueryHistory />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </DBProvider>
    </AuthProvider>
  );
}

export default App;
