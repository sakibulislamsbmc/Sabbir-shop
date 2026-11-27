import React, { useState } from 'react';
import { BusinessProvider, useBusiness } from './context/BusinessContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { Layout } from './components/Layout';
import { OfflineIndicator } from './components/OfflineIndicator';
import { NavSection } from './types/accounting';
import { DashboardPage } from './pages/DashboardPage';
import { SalesPage } from './pages/SalesPage';
import { ProductsPage } from './pages/ProductsPage';
import { RecipesPage } from './pages/RecipesPage';
import { InventoryPage } from './pages/InventoryPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { CapitalPage } from './pages/CapitalPage';
import { CashBankPage } from './pages/CashBankPage';
import { DuesPage } from './pages/DuesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const AppContent: React.FC = () => {
  const {
    user,
    authReady,
    loadingData,
    authError,
    business,
    signInWithGoogle,
    retryLoadBusiness,
    logout,
  } = useBusiness();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');

  if (!authReady || loadingData) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#14452F] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#5B645E]">
            Sabbir Shop: Healthy Bites লোড হচ্ছে...
          </p>
        </div>
      </div>
    );
  }

  if (!user || !business) {
    return (
      <LoginScreen
        onLogin={signInWithGoogle}
        onRetry={user ? retryLoadBusiness : undefined}
        onLogout={user ? logout : undefined}
        signedInEmail={user?.email}
        error={authError}
      />
    );
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActiveSection} />;
      case 'sales':
        return <SalesPage />;
      case 'products':
        return <ProductsPage />;
      case 'recipes':
        return <RecipesPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'capital':
        return <CapitalPage />;
      case 'cash':
        return <CashBankPage />;
      case 'dues':
        return <DuesPage />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setActiveSection} />;
    }
  };

  return (
    <Layout activeSection={activeSection} onNavigate={setActiveSection}>
      {renderSection()}
    </Layout>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <BusinessProvider>
        <AppContent />
        <OfflineIndicator />
      </BusinessProvider>
    </ErrorBoundary>
  );
}
