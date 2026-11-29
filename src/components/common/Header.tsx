import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useApp } from '../../context/AppContext';
import { MapPin, Sparkles, Scale, Shield, Store, User, ShoppingCart } from 'lucide-react';
import { UserRole } from '../../types';

export const Header: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const { role, setRole, setActiveTab, compareProducts, setIsCompareOpen, cartCount, setSelectedShopId } = useApp();

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-100 shadow-sm transition-all">
      <div className="w-full max-w-full px-2 py-2 sm:px-6 lg:px-8 lg:py-3 flex items-center justify-between gap-1">
        {/* Brand & City */}
        <div
          className="flex items-center cursor-pointer min-w-0 flex-shrink"
          onClick={() => setActiveTab('home')}
        >
          <img
            src="/sagala-logo.png"
            alt="Sagala Services"
            className="h-9 sm:h-14 lg:h-16 w-auto max-w-[112px] sm:max-w-[260px] lg:max-w-[300px] object-contain"
          />
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => {
              setSelectedShopId(null);
              setActiveTab('cart');
            }}
            className="hidden sm:flex relative w-9 h-9 rounded-full border border-brand-primary/20 bg-brand-light text-brand-primary hover:bg-brand-primary hover:text-white transition-colors items-center justify-center"
            title="Open cart"
            aria-label="Open cart"
          >
            <ShoppingCart className="w-4 h-4" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-brand-accent text-white text-[9px] font-bold flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('profile')}
            className="hidden sm:flex w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-brand-primary/20 bg-brand-light text-brand-primary hover:bg-brand-primary hover:text-white transition-colors items-center justify-center"
            title="Open profile"
            aria-label="Open profile"
          >
            <User className="w-4 h-4" />
          </button>
          {/* Compare Badge */}
          {compareProducts.length > 0 && (
            <button
              onClick={() => setIsCompareOpen(true)}
              className="relative p-1.5 sm:p-2 rounded-xl bg-brand-light text-brand-primary hover:bg-blue-100 transition-colors"
              title="Compare Products"
            >
              <Scale className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 bg-brand-accent text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                {compareProducts.length}
              </span>
            </button>
          )}

          {/* Language Toggle (EN / தமிழ்) */}
          <button
            onClick={() => setLanguage(language === 'en' ? 'ta' : 'en')}
            className="hidden sm:flex px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-brand-deep transition-all active:scale-95 items-center space-x-1"
          >
            <span>{language === 'en' ? 'தமிழ்' : 'English'}</span>
          </button>

          {/* Quick Role Switcher Pill */}
          <div className="relative group">
            <button
              className={`flex items-center space-x-1 px-1.5 sm:px-2 py-1 rounded-lg text-[10px] sm:text-xs font-semibold shadow-sm transition-all ${
                role === 'admin'
                  ? 'bg-brand-deep text-white'
                  : role === 'vendor'
                  ? 'bg-brand-accent text-white'
                  : 'bg-brand-primary text-white'
              }`}
            >
              {role === 'admin' && <Shield className="w-3.5 h-3.5" />}
              {role === 'vendor' && <Store className="w-3.5 h-3.5" />}
              {role === 'customer' && <User className="w-3.5 h-3.5" />}
              <span className="capitalize">{role}</span>
            </button>

            {/* Role dropdown on hover/click */}
            <div className="absolute right-0 top-full mt-1.5 w-40 bg-white rounded-xl shadow-xl border border-slate-100 py-1 hidden group-hover:block group-focus-within:block z-50">
              <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Switch Mode
              </div>
              <button
                onClick={() => {
                  setRole('customer');
                  setActiveTab('home');
                }}
                className={`w-full px-3 py-1.5 text-left text-xs font-medium flex items-center space-x-2 hover:bg-slate-50 ${
                  role === 'customer' ? 'text-brand-primary font-bold bg-blue-50/50' : 'text-slate-700'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Customer</span>
              </button>
              <button
                onClick={() => {
                  setRole('vendor');
                  setActiveTab('vendor_dashboard');
                }}
                className={`w-full px-3 py-1.5 text-left text-xs font-medium flex items-center space-x-2 hover:bg-slate-50 ${
                  role === 'vendor' ? 'text-brand-accent font-bold bg-amber-50/50' : 'text-slate-700'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                <span>Shop Vendor</span>
              </button>
              <button
                onClick={() => {
                  setRole('admin');
                  setActiveTab('admin_dashboard');
                }}
                className={`w-full px-3 py-1.5 text-left text-xs font-medium flex items-center space-x-2 hover:bg-slate-50 ${
                  role === 'admin' ? 'text-brand-deep font-bold bg-brand-light' : 'text-slate-700'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>SAGALA Admin</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
