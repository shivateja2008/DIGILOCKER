import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { useVault } from './context/VaultContext';

// Components
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import VaultModal from './components/VaultModal';
import ConfirmModal from './components/ConfirmModal';

// Pages
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import DocumentsPage from './pages/DocumentsPage';
import PersonalInfoPage from './pages/PersonalInfoPage';
import FileToolsPage from './pages/FileToolsPage';
import ShareLinksPage from './pages/ShareLinksPage';
import ActivityLogPage from './pages/ActivityLogPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import PasswordsPage from './pages/PasswordsPage';
import BillingPage from './pages/BillingPage';
import PublicSharePage from './pages/PublicSharePage';

function ProtectedLayout() {
  const { isAuthenticated, isLoading, logout } = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-lightBg dark:bg-darkBg flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-brandBlue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const getPageTitle = (pathname) => {
    switch (pathname) {
      case '/': return 'Dashboard';
      case '/documents': return 'Documents & Folders';
      case '/personal-info': return 'Personal Credentials';
      case '/file-tools': return 'File Tools & Converter';
      case '/share-links': return 'Share Links';
      case '/activity-log': return 'Activity Audit Log';
      case '/profile': return 'Student Profile';
      case '/settings': return 'Settings & Preferences';
      case '/passwords': return 'Passwords & Vault Security';
      case '/billing': return 'Billing & Storage Plans';
      default: return 'Student Digital Locker';
    }
  };

  return (
    <div className="min-h-screen bg-lightBg dark:bg-darkBg text-slate-800 dark:text-slate-100 flex transition-colors">
      {/* Sidebar */}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onLogoutClick={() => setIsLogoutModalOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-72 flex flex-col min-w-0">
        <Header
          onMenuClick={() => setIsSidebarOpen(true)}
          title={getPageTitle(location.pathname)}
        />

        <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/personal-info" element={<PersonalInfoPage />} />
            <Route path="/file-tools" element={<FileToolsPage />} />
            <Route path="/opportunity-packs" element={<Navigate to="/" replace />} />
            <Route path="/eligibility" element={<Navigate to="/" replace />} />
            <Route path="/eligibility-check" element={<Navigate to="/" replace />} />
            <Route path="/eligibility-checker" element={<Navigate to="/" replace />} />
            <Route path="/share-links" element={<ShareLinksPage />} />
            <Route path="/activity-log" element={<ActivityLogPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/passwords" element={<PasswordsPage />} />
            <Route path="/billing" element={<BillingPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      {/* Global Vault Modal */}
      <VaultModal />

      {/* Logout Confirmation Modal */}
      <ConfirmModal
        isOpen={isLogoutModalOpen}
        title="Sign Out of Locker"
        message="Are you sure you want to end your current session? Your Protected Vault will automatically lock."
        confirmText="Log Out"
        confirmVariant="danger"
        onConfirm={() => {
          setIsLogoutModalOpen(false);
          logout();
        }}
        onCancel={() => setIsLogoutModalOpen(false)}
      />
    </div>
  );
}

function LoginRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-lightBg dark:bg-darkBg flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-brandBlue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isAuthenticated) {
    const target = location.state?.from?.pathname;
    const redirectTo = target && target !== '/login' ? `${target}${location.state?.from?.search || ''}` : '/';
    return <Navigate to={redirectTo} replace />;
  }

  return <AuthPage initialOpen />;
}

export default function App() {
  const { isAuthenticated, isLoading } = useAuth();
  const basename = (typeof window !== 'undefined' && window.location.pathname.startsWith('/DIGILOCKER'))
    ? '/DIGILOCKER'
    : (import.meta.env.BASE_URL || '/');

  return (
    <BrowserRouter basename={basename}>
      <Routes>
        {/* Public Share Route (/s/:token) */}
        <Route path="/s/:token" element={<PublicSharePage />} />

        {/* Public Auth Route */}
        <Route path="/login" element={<LoginRoute />} />

        {/* Root Route: If authenticated -> ProtectedLayout (Dashboard), if unauthenticated -> Landing Page */}
        <Route
          path="/"
          element={
            isLoading ? (
              <div className="min-h-screen bg-lightBg dark:bg-darkBg flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-brandBlue border-t-transparent rounded-full animate-spin" />
              </div>
            ) : isAuthenticated ? (
              <ProtectedLayout />
            ) : (
              <AuthPage />
            )
          }
        />

        {/* Protected App Routes */}
        <Route path="/*" element={<ProtectedLayout />} />
      </Routes>
    </BrowserRouter>
  );
}
