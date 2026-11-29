import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { Home, Grid, Search, Heart, User, Store, Shield, ShoppingCart } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { t } = useLanguage();
  const { role, activeTab, setActiveTab, favourites, cartCount, setSelectedShopId } = useApp();

  const handleNav = (tab: string) => {
    setSelectedShopId(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-lg pb-safe lg:top-0 lg:bottom-0 lg:right-auto lg:w-24 lg:border-t-0 lg:border-r lg:shadow-md lg:pb-0">
      <div className="mx-auto w-full max-w-md px-0 sm:px-2 grid grid-cols-6 items-center h-16 lg:h-full lg:max-w-none lg:flex lg:flex-col lg:justify-start lg:gap-2 lg:px-3 lg:pt-20">
        {/* Home */}
        <button
          onClick={() => handleNav('home')}
          className={`flex flex-col items-center justify-center w-full sm:w-16 py-1 transition-all ${
            activeTab === 'home' ? 'text-brand-primary scale-105' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Home className={`w-5 h-5 ${activeTab === 'home' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          <span className="text-[8px] sm:text-[10px] font-semibold mt-1 leading-none">{t('nav.home')}</span>
        </button>

        {/* Categories */}
        <button
          onClick={() => handleNav('categories')}
          className={`flex flex-col items-center justify-center w-full sm:w-16 py-1 transition-all ${
            activeTab === 'categories' ? 'text-brand-primary scale-105' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Grid className={`w-5 h-5 ${activeTab === 'categories' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          <span className="text-[8px] sm:text-[10px] font-semibold mt-1 leading-none">{t('nav.categories')}</span>
        </button>

        {/* Search */}
        <button
          onClick={() => handleNav('search')}
          className={`flex flex-col items-center justify-center w-full sm:w-16 py-1 transition-all ${
            activeTab === 'search' ? 'text-brand-primary scale-105' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Search className={`w-5 h-5 ${activeTab === 'search' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          <span className="text-[8px] sm:text-[10px] font-semibold mt-1 leading-none">{t('nav.search')}</span>
        </button>

        {/* Favourites */}
        <button
          onClick={() => handleNav('favourites')}
          className={`relative flex flex-col items-center justify-center w-full sm:w-16 py-1 transition-all ${
            activeTab === 'favourites' ? 'text-brand-primary scale-105' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Heart className={`w-5 h-5 ${activeTab === 'favourites' ? 'stroke-[2.5] fill-brand-primary/20' : 'stroke-2'}`} />
          {favourites.length > 0 && (
            <span className="absolute top-1 right-3.5 w-2 h-2 rounded-full bg-brand-accent"></span>
          )}
          <span className="text-[8px] sm:text-[10px] font-semibold mt-1 leading-none">{t('nav.favourites')}</span>
        </button>

        {/* Cart */}
        <button
          onClick={() => handleNav('cart')}
          className={`relative flex flex-col items-center justify-center w-full sm:w-16 py-1 transition-all ${
            activeTab === 'cart' ? 'text-brand-primary scale-105' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <ShoppingCart className={`w-5 h-5 ${activeTab === 'cart' ? 'stroke-[2.5]' : 'stroke-2'}`} />
          {cartCount > 0 && (
            <span className="absolute -top-0.5 right-2.5 min-w-4 h-4 px-1 rounded-full bg-brand-accent text-white text-[9px] font-bold flex items-center justify-center">
              {cartCount}
            </span>
          )}
          <span className="text-[8px] sm:text-[10px] font-semibold mt-1 leading-none">Cart</span>
        </button>

        {/* Customer Profile */}
        <button
          onClick={() => handleNav('profile')}
          className={`flex flex-col items-center justify-center w-full sm:w-16 py-1 transition-all ${
            activeTab === 'profile'
              ? 'text-brand-primary scale-105'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <User className="w-5 h-5 stroke-2" />
          <span className="text-[8px] sm:text-[10px] font-semibold mt-1 leading-none">{t('nav.profile')}</span>
        </button>
      </div>
    </nav>
  );
};
