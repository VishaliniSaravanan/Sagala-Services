import React from 'react';
import { LanguageProvider } from './context/LanguageContext';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/common/Header';
import { BottomNav } from './components/common/BottomNav';
import { PwaInstallPrompt } from './components/common/PwaInstallPrompt';
import { ProductCompareModal } from './components/common/ProductCompareModal';
import { CustomerHomeFeed } from './components/customer/CustomerHomeFeed';
import { ShopDetailView } from './components/customer/ShopDetailView';
import { FavouritesView } from './components/customer/FavouritesView';
import { ProfileView } from './components/customer/ProfileView';
import { SearchModal } from './components/common/SearchModal';
import { VendorDashboard } from './components/vendor/VendorDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CategoryGrid } from './components/customer/CategoryGrid';
import { ShopCard } from './components/customer/ShopCard';
import { CartView } from './components/customer/CartView';
import { OffersView } from './components/customer/OffersView';
import { AuthModal, AuthModalMode } from './components/common/AuthModal';
import { isDemoMode, supabase } from './lib/supabase';

const MainLayout: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    selectedShopId,
    shops,
    filterCategory,
    dataError,
    authUser,
    authProfile,
    authLoading
  } = useApp();
  const demoMode = isDemoMode();
  const [authModalOpen, setAuthModalOpen] = React.useState(
    () => window.location.hash.includes('type=recovery')
  );
  const [authModalMode, setAuthModalMode] = React.useState<AuthModalMode>(
    () => window.location.hash.includes('type=recovery') ? 'updatePassword' : 'signin'
  );

  React.useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setAuthModalMode('updatePassword');
        setAuthModalOpen(true);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const openAuthModal = () => {
    setAuthModalMode('signin');
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    if (authModalMode === 'updatePassword') {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setAuthModalOpen(false);
  };

  const renderContent = () => {
    // 1. If viewing a specific shop page
    if (selectedShopId) {
      return <ShopDetailView />;
    }

    // 2. Tab-based views
    switch (activeTab) {
      case 'home':
        return <CustomerHomeFeed />;

      case 'categories':
        const displayShops = filterCategory
          ? shops.filter((s) => s.category_id === filterCategory && s.status === 'approved')
          : shops.filter((s) => s.status === 'approved');

        return (
          <div className="mx-auto max-w-7xl px-4 py-4 pb-24 sm:px-6 lg:px-8 space-y-4">
            <CategoryGrid />
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-extrabold text-sm text-brand-deep">
                {filterCategory ? 'Shops in Selected Category' : 'Approved Shops in Madurai'}
              </h3>
              <span className="text-xs text-slate-400 font-semibold">
                {displayShops.length} shops
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {displayShops.map((shop) => (
                <ShopCard key={shop.id} shop={shop} />
              ))}
            </div>
          </div>
        );

      case 'search':
        return <SearchModal />;

      case 'favourites':
        return <FavouritesView />;

      case 'cart':
        return <CartView />;

      case 'offers':
        return <OffersView />;

      case 'vendor_dashboard':
        if (!demoMode) {
          if (authLoading) {
            return <div className="p-8 text-center text-sm text-slate-500">Loading vendor access…</div>;
          }
          if (authProfile?.role !== 'vendor' || !authProfile.vendor_approved) {
            return (
              <div className="mx-auto max-w-lg px-4 py-10">
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center space-y-3">
                  <h2 className="text-lg font-extrabold text-brand-deep">
                    {authProfile?.role === 'vendor' ? 'Vendor approval pending' : 'Vendor access required'}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {authProfile?.role === 'vendor'
                      ? 'Your vendor account is waiting for administrator approval.'
                      : 'Sign in with an approved vendor account to manage shops and offers.'}
                  </p>
                  <div className="flex justify-center gap-2">
                    {!authUser && (
                      <button
                        type="button"
                        onClick={openAuthModal}
                        className="rounded-xl bg-brand-primary px-4 py-2 text-sm font-bold text-white"
                      >
                        Sign in
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('home')}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700"
                    >
                      Back to feed
                    </button>
                  </div>
                </div>
              </div>
            );
          }
        }
        return <VendorDashboard />;

      case 'admin_dashboard':
        if (!demoMode) {
          if (authLoading) {
            return <div className="p-8 text-center text-sm text-slate-500">Loading administrator access…</div>;
          }
          if (authProfile?.role !== 'admin') {
            return (
              <div className="mx-auto max-w-lg px-4 py-10">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-card space-y-3">
                  <h2 className="text-lg font-extrabold text-brand-deep">Administrator access required</h2>
                  <p className="text-sm text-slate-600">
                    Sign in with an administrator account to open the SAGALA Admin Console.
                  </p>
                  <div className="flex justify-center gap-2">
                    {!authUser && (
                      <button
                        type="button"
                        onClick={openAuthModal}
                        className="rounded-xl bg-brand-primary px-4 py-2 text-sm font-bold text-white"
                      >
                        Sign in
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('home')}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700"
                    >
                      Back to feed
                    </button>
                  </div>
                </div>
              </div>
            );
          }
        }
        return <AdminDashboard />;

      case 'profile':
        return <ProfileView onOpenAuth={openAuthModal} />;

      default:
        return <CustomerHomeFeed />;
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F7F3EC] flex justify-center">
      <div className="w-full max-w-full lg:w-[calc(100%-6rem)] lg:ml-24 bg-[#FDFBF7] min-h-screen overflow-x-hidden shadow-2xl relative flex flex-col border-x border-[#182B49]/10">
        <Header onOpenAuth={openAuthModal} />
        <AuthModal isOpen={authModalOpen} mode={authModalMode} onClose={closeAuthModal} />
        {dataError && (
          <div role="alert" className="mx-4 mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            {dataError}
          </div>
        )}
        <PwaInstallPrompt />
        <main className="flex-1 overflow-y-auto">{renderContent()}</main>
        <BottomNav />
        <ProductCompareModal />
      </div>
    </div>
  );
};

export function App() {
  return (
    <LanguageProvider>
      <AppProvider>
        <MainLayout />
      </AppProvider>
    </LanguageProvider>
  );
}

export default App;
