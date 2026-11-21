import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  User,
  Store,
  Shield,
  Phone,
  Mail,
  CheckCircle,
  HelpCircle,
  ArrowRight,
  Heart,
  MapPin,
  MessageCircle,
  Package,
  Scale,
  Bell,
  Settings,
  ChevronRight,
  LogIn,
  Globe2
} from 'lucide-react';
import { VendorSignupModal } from '../vendor/VendorSignupModal';
import { PrivacyNote } from '../common/PrivacyNote';

export const ProfileView: React.FC = () => {
  const { role, setRole, setActiveTab, favourites } = useApp();
  const { language, setLanguage, t } = useLanguage();
  const [isSignupOpen, setIsSignupOpen] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState(() => localStorage.getItem('sagala_customer_phone') || '');
  const [customerName, setCustomerName] = useState(() => localStorage.getItem('sagala_customer_name') || '');
  const [savedMessage, setSavedMessage] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const handleSavePhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneNumber.trim()) {
      localStorage.setItem('sagala_customer_phone', phoneNumber);
      localStorage.setItem('sagala_customer_name', customerName.trim() || 'Madurai Shopper');
      setSavedMessage(true);
      setTimeout(() => setSavedMessage(false), 2000);
      setIsAccountOpen(false);
    }
  };

  const displayName = customerName || 'Madurai Shopper';
  const isSignedIn = Boolean(phoneNumber);

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 pb-24 sm:px-6 lg:px-8 space-y-5">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-brand-deep via-[#243C68] to-brand-primary text-white shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 p-5 sm:p-7">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-white/15 border border-white/25 flex items-center justify-center">
              <User className="w-8 h-8" />
            </div>
            <div>
              <p className="text-sm text-blue-100">{isSignedIn ? 'Welcome back' : 'Hello, shopper'}</p>
              <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5">{displayName}</h1>
              <p className="text-sm text-blue-100 mt-1">
                {isSignedIn ? phoneNumber : 'Sign in to save shops and sync preferences'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsAccountOpen(!isAccountOpen)}
            className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-white text-brand-deep font-bold text-sm shadow-md flex items-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            <span>{isSignedIn ? 'Manage account' : 'Sign in / Register'}</span>
          </button>
        </div>
      </section>

      {isAccountOpen && (
        <form onSubmit={handleSavePhone} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-card">
          <h2 className="text-base font-extrabold text-brand-deep mb-1">Customer account</h2>
          <p className="text-sm text-slate-500 mb-4">Use your name and mobile number to personalize this device.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-sm font-semibold text-slate-700">
              Name
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Enter your name"
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Mobile number
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+91 Mobile number"
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              />
            </label>
          </div>
          <button type="submit" className="mt-4 px-5 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-bold">
            {savedMessage ? 'Saved' : 'Save account'}
          </button>
        </form>
      )}

      <section>
        <h2 className="text-lg font-extrabold text-brand-deep mb-3">My activity</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Saved shops', value: favourites.length, icon: Heart, action: () => setActiveTab('favourites'), color: 'text-brand-primary', bg: 'bg-red-50' },
            { label: 'Shop enquiries', value: 0, icon: MessageCircle, action: () => setActiveTab('search'), color: 'text-brand-teal', bg: 'bg-teal-50' },
            { label: 'Compare', value: 0, icon: Scale, action: () => setActiveTab('search'), color: 'text-brand-accent', bg: 'bg-amber-50' },
            { label: 'Recent offers', value: 0, icon: Package, action: () => setActiveTab('home'), color: 'text-brand-deep', bg: 'bg-slate-100' }
          ].map((item) => (
            <button key={item.label} onClick={item.action} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-card text-left hover:border-brand-primary/30 transition-colors">
              <div className={`w-10 h-10 rounded-xl ${item.bg} ${item.color} flex items-center justify-center mb-3`}>
                <item.icon className="w-5 h-5" />
              </div>
              <div className="text-2xl font-black text-brand-deep">{item.value}</div>
              <div className="text-sm font-semibold text-slate-600 mt-0.5">{item.label}</div>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
          <h2 className="px-5 pt-5 pb-3 text-lg font-extrabold text-brand-deep">Account</h2>
          {[
            { icon: User, label: 'Personal information', detail: displayName, action: () => setIsAccountOpen(true) },
            { icon: MapPin, label: 'My addresses', detail: 'Madurai, Tamil Nadu', action: () => setIsAccountOpen(true) },
            { icon: Phone, label: 'Mobile number', detail: isSignedIn ? phoneNumber : 'Not added', action: () => setIsAccountOpen(true) },
            { icon: Bell, label: 'Deal notifications', detail: 'Offers and local updates', action: () => {} }
          ].map((item) => (
            <button key={item.label} onClick={item.action} className="w-full px-5 py-4 border-t border-slate-100 flex items-center gap-3 text-left hover:bg-slate-50">
              <div className="w-9 h-9 rounded-xl bg-brand-light text-brand-primary flex items-center justify-center">
                <item.icon className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-slate-800">{item.label}</div>
                <div className="text-sm text-slate-500 truncate">{item.detail}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          ))}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
          <h2 className="px-5 pt-5 pb-3 text-lg font-extrabold text-brand-deep">Help & business</h2>
          {[
            { icon: Globe2, label: 'Language', detail: language === 'en' ? 'English' : 'தமிழ்', action: () => setLanguage(language === 'en' ? 'ta' : 'en') },
            { icon: HelpCircle, label: 'Help centre', detail: 'Questions and support', action: () => {} },
            { icon: Settings, label: 'Privacy settings', detail: 'App permissions and preferences', action: () => {} }
          ].map((item) => (
            <button key={item.label} onClick={item.action} className="w-full px-5 py-4 border-t border-slate-100 flex items-center gap-3 text-left hover:bg-slate-50">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-brand-deep flex items-center justify-center">
                <item.icon className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-slate-800">{item.label}</div>
                <div className="text-sm text-slate-500">{item.detail}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          ))}

          <div className="m-4 mt-2 rounded-2xl bg-brand-light p-4">
            <div className="flex items-center gap-2 font-extrabold text-brand-deep">
              <Store className="w-5 h-5 text-brand-primary" />
              <span>Own a shop in Madurai?</span>
            </div>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">Publish offers and reach local customers.</p>
            <button
              onClick={() => setIsSignupOpen(true)}
              className="mt-3 px-4 py-2 rounded-xl bg-brand-primary text-white text-sm font-bold flex items-center gap-1.5"
            >
              Register shop <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </div>

      {/* Demo role switcher kept separate for prototype review */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-card space-y-3">
        <h3 className="font-extrabold text-xs text-slate-800 uppercase tracking-wider text-[10px]">
          Demo Persona Switcher
        </h3>

        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => {
              setRole('customer');
              setActiveTab('home');
            }}
            className={`py-2 rounded-xl font-bold text-xs flex flex-col items-center justify-center transition-all ${
              role === 'customer'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <User className="w-4 h-4 mb-1" />
            <span>Customer</span>
          </button>

          <button
            onClick={() => {
              setRole('vendor');
              setActiveTab('vendor_dashboard');
            }}
            className={`py-2 rounded-xl font-bold text-xs flex flex-col items-center justify-center transition-all ${
              role === 'vendor'
                ? 'bg-brand-accent text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Store className="w-4 h-4 mb-1" />
            <span>Merchant</span>
          </button>

          <button
            onClick={() => {
              setRole('admin');
              setActiveTab('admin_dashboard');
            }}
            className={`py-2 rounded-xl font-bold text-xs flex flex-col items-center justify-center transition-all ${
              role === 'admin'
                ? 'bg-brand-deep text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Shield className="w-4 h-4 mb-1" />
            <span>Admin</span>
          </button>
        </div>
      </div>

      <PrivacyNote />

      {/* Vendor Signup Modal */}
      <VendorSignupModal isOpen={isSignupOpen} onClose={() => setIsSignupOpen(false)} />
    </div>
  );
};
