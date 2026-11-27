import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ChefHat,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Receipt,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { NavSection } from '../types/accounting';
import { useBusiness } from '../context/BusinessContext';
import { PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (sec: NavSection) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { id: 'sales', label: 'দৈনিক বিক্রি', icon: ShoppingBag },
  { id: 'products', label: 'পণ্য তালিকা', icon: BookOpen },
  { id: 'recipes', label: 'রেসিপি ও কস্টিং', icon: ChefHat },
  { id: 'inventory', label: 'ক্রয় ও স্টক', icon: Package },
  { id: 'expenses', label: 'দৈনিক খরচ', icon: Receipt },
  { id: 'capital', label: 'মূলধন ও উত্তোলন', icon: Landmark },
  { id: 'cash', label: 'নগদ ও ব্যাংক', icon: Wallet },
  { id: 'dues', label: 'বাকি ও দেনা', icon: Users },
  { id: 'reports', label: 'লাভ-ক্ষতি ও রিপোর্ট', icon: BarChart3 },
  { id: 'settings', label: 'সেটিংস', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({ activeSection, onNavigate, children }) => {
  const { business, user, logout } = useBusiness();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];

  const handleSelect = (sec: NavSection) => {
    onNavigate(sec);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1E2421] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#E6E0D4] no-print z-30">
        <div className="px-5 py-5 border-b border-[#E6E0D4]">
          <button
            onClick={() => handleSelect('dashboard')}
            className="text-left w-full focus:outline-none"
          >
            <div className="font-display font-bold text-lg text-[#14452F] leading-snug">
              {business?.name || 'Sabbir Shop: Healthy Bites'}
            </div>
            <p className="text-xs text-[#5B645E] mt-0.5">ব্যবসায়িক হিসাব ও কস্টিং</p>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap min-h-[42px] cursor-pointer ${
                  active
                    ? 'bg-[#14452F] text-white'
                    : 'text-[#1E2421] hover:bg-[#FAF8F3] hover:text-[#14452F]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E6E0D4] space-y-3">
          <PWAInstallButton variant="sidebar" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1E2421] truncate">
                {business?.ownerName || user?.displayName || 'মালিক'}
              </p>
              <p className="text-xs text-[#5B645E] truncate">{user?.email}</p>
            </div>
            <button
              onClick={logout}
              title="লগআউট"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#5B645E] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (3-zone contract, <=56px on mobile) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-[#E6E0D4] px-4 lg:px-8 h-14 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display font-bold text-sm text-[#14452F] truncate">
              Sabbir Shop
            </span>
            <span className="hidden lg:inline text-sm text-[#5B645E]">/</span>
            <h1 className="text-base lg:text-lg font-bold text-[#1E2421] truncate">
              {currentNav.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {business?.isDemoMode && (
              <span className="hidden sm:inline text-xs font-medium text-[#D96B27]">
                নমুনা ডেটা সক্রিয়
              </span>
            )}
            <PWAInstallButton variant="header" />
            <button
              onClick={() => handleSelect('sales')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14452F] text-white text-xs sm:text-sm font-medium hover:bg-[#0f3624] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>বিক্রি যোগ</span>
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (4 core tabs + More Drawer) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E6E0D4] grid grid-cols-5 h-15 no-print">
        {[
          { id: 'dashboard' as NavSection, label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
          { id: 'sales' as NavSection, label: 'বিক্রি', icon: ShoppingBag },
          { id: 'inventory' as NavSection, label: 'স্টক/ক্রয়', icon: Package },
          { id: 'expenses' as NavSection, label: 'খরচ', icon: Receipt },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleSelect(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                active ? 'text-[#14452F] font-semibold' : 'text-[#5B645E]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] leading-tight">{tab.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[#5B645E]"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[11px] leading-tight">আরও</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end no-print">
          <div className="bg-white w-full rounded-t-3xl p-5 max-h-[82vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
              <div>
                <p className="font-bold text-[#14452F]">{business?.name || 'Sabbir Shop: Healthy Bites'}</p>
                <p className="text-xs text-[#5B645E]">{user?.email}</p>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B645E] hover:bg-[#FAF8F3]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelect(item.id)}
                    className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl text-sm font-medium border min-h-[46px] ${
                      active
                        ? 'bg-[#14452F] text-white border-[#14452F]'
                        : 'bg-[#FAF8F3] text-[#1E2421] border-[#E6E0D4]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <PWAInstallButton variant="drawer" />

            <button
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-200 text-red-700 font-medium text-sm min-h-[46px]"
            >
              <LogOut className="w-4 h-4" />
              লগআউট করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
