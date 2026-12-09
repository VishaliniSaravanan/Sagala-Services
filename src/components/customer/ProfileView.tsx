import React, { useEffect, useState } from 'react';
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
  Globe2,
  LogOut,
  RefreshCw,
  LayoutDashboard
} from 'lucide-react';
import { VendorSignupModal } from '../vendor/VendorSignupModal';
import { PrivacyNote } from '../common/PrivacyNote';
import { isDemoMode, supabase } from '../../lib/supabase';
import { removePushSubscription, requestPushPermission, subscribeToPushNotifications } from '../../lib/pushNotifications';
import { UserNotification, UserNotificationItem } from '../../types';

const getNotificationContent = (row: UserNotification): UserNotificationItem | null => {
  if (!row.notification) return null;
  return Array.isArray(row.notification) ? row.notification[0] ?? null : row.notification;
};

interface ProfileViewProps {
  onOpenAuth: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onOpenAuth }) => {
  const {
    role,
    setRole,
    setActiveTab,
    favourites,
    authUser,
    authProfile,
    authLoading,
    authError,
    refreshAuthProfile,
    signOut,
    notifications,
    unreadNotificationsCount,
    notificationsLoading,
    notificationsError,
    refreshNotifications,
    markNotificationRead
  } = useApp();
  const { language, setLanguage, t } = useLanguage();
  const [isSignupOpen, setIsSignupOpen] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [notificationBusy, setNotificationBusy] = useState(false);
  const demoMode = isDemoMode();
  const displayName = authProfile?.name || (demoMode ? localStorage.getItem('sagala_customer_name') : null) || 'Madurai Shopper';
  const phoneNumber = authProfile?.phone || (demoMode ? localStorage.getItem('sagala_customer_phone') : null) || '';
  const isSignedIn = Boolean(authUser);

  const updateNotificationsPreference = async (enabled: boolean) => {
    if (!authUser || !supabase) {
      onOpenAuth();
      return;
    }

    setNotificationBusy(true);
    setNotificationMessage('');
    try {
      const permission = enabled ? await requestPushPermission() : 'unsupported';
      if (!enabled) {
        await removePushSubscription(authUser.id);
      }

      const { error } = await supabase
        .from('profiles')
        .update({ notifications_opt_in: enabled })
        .eq('id', authUser.id);
      if (error) throw new Error('Could not update your notification preference.');
      await refreshAuthProfile();

      if (enabled && permission === 'granted' && import.meta.env.VITE_VAPID_PUBLIC_KEY) {
        try {
          await subscribeToPushNotifications(authUser.id);
          setNotificationMessage('In-app and browser push notifications are now active.');
        } catch (pushError) {
          setNotificationMessage(
            pushError instanceof Error
              ? `In-app notifications are on. ${pushError.message}`
              : 'In-app notifications are on, but browser push could not be connected.'
          );
        }
      } else if (enabled && permission === 'denied') {
        setNotificationMessage('In-app notifications are on. Browser notifications are blocked in your browser settings.');
      } else if (enabled) {
        setNotificationMessage('In-app notifications are on. Browser push is not configured or supported on this device.');
      } else {
        setNotificationMessage('Notifications are turned off. Your saved push subscription was removed.');
      }
    } catch (error) {
      setNotificationMessage(error instanceof Error ? error.message : 'Could not change your notification preference.');
    } finally {
      setNotificationBusy(false);
    }
  };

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
                {isSignedIn ? authUser?.email : 'Sign in to save shops and sync preferences'}
              </p>
              {isSignedIn && authProfile && (
                <span className="mt-2 inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold capitalize text-white">
                  {authProfile.role === 'vendor'
                    ? authProfile.vendor_approved
                      ? 'Approved vendor'
                      : 'Vendor (pending approval)'
                    : authProfile.role}
                </span>
              )}
            </div>
          </div>
          {isSignedIn ? (
            <button
              onClick={() => void signOut().catch(() => setNotificationMessage('Could not sign out. Please try again.'))}
              className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-white text-brand-deep font-bold text-sm shadow-md flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          ) : (
            <button
              onClick={onOpenAuth}
              disabled={authLoading}
              className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-white text-brand-deep font-bold text-sm shadow-md flex items-center gap-2 disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{authLoading ? 'Loading account…' : 'Sign in / Register'}</span>
            </button>
          )}
        </div>
      </section>

      {authError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{authError}</p>}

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
            { icon: User, label: 'Personal information', detail: displayName },
            { icon: MapPin, label: 'My addresses', detail: 'Location settings coming soon' },
            { icon: Phone, label: 'Mobile number', detail: isSignedIn ? phoneNumber || 'Not added' : 'Sign in to add' }
          ].map((item) => (
            <div key={item.label} className="w-full px-5 py-4 border-t border-slate-100 flex items-center gap-3 text-left">
              <div className="w-9 h-9 rounded-xl bg-brand-light text-brand-primary flex items-center justify-center">
                <item.icon className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-slate-800">{item.label}</div>
                <div className="text-sm text-slate-500 truncate">{item.detail}</div>
              </div>
            </div>
          ))}
          <div className="border-t border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-light text-brand-primary">
                <Bell className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-slate-800">Deal notifications</div>
                <div className="text-sm text-slate-500">Offers and local updates</div>
              </div>
              {authUser ? (
                <input
                  type="checkbox"
                  aria-label="Get offers and updates from us"
                  checked={authProfile?.notifications_opt_in ?? false}
                  disabled={notificationBusy || !authProfile}
                  onChange={(event) => void updateNotificationsPreference(event.target.checked)}
                  className="h-5 w-5 accent-brand-primary disabled:opacity-50"
                />
              ) : (
                <button onClick={onOpenAuth} className="text-xs font-bold text-brand-primary hover:underline">
                  Sign in
                </button>
              )}
            </div>
            {notificationMessage && (
              <p role="status" className="mt-3 text-xs text-slate-600">{notificationMessage}</p>
            )}
          </div>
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

          {!demoMode && authProfile?.role === 'admin' && (
            <div className="m-4 mt-2 rounded-2xl border border-brand-deep/15 bg-slate-50 p-4">
              <div className="flex items-center gap-2 font-extrabold text-brand-deep">
                <Shield className="w-5 h-5 text-brand-deep" />
                <span>Administrator access</span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Approve vendors, manage categories and localities, and send notifications.
              </p>
              <button
                onClick={() => setActiveTab('admin_dashboard')}
                className="mt-3 px-4 py-2 rounded-xl bg-brand-deep text-white text-sm font-bold flex items-center gap-1.5"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Open Admin Console</span>
              </button>
            </div>
          )}

          <div className="m-4 mt-2 rounded-2xl bg-brand-light p-4">
            <div className="flex items-center gap-2 font-extrabold text-brand-deep">
              <Store className="w-5 h-5 text-brand-primary" />
              <span>Own a shop in Madurai?</span>
            </div>
            {demoMode ? (
              <>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">Demo mode: register a sample shop on this device.</p>
                <button
                  onClick={() => setIsSignupOpen(true)}
                  className="mt-3 px-4 py-2 rounded-xl bg-brand-primary text-white text-sm font-bold flex items-center gap-1.5"
                >
                  Register shop <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : authProfile?.role === 'vendor' && !authProfile.vendor_approved ? (
              <p className="mt-1 text-sm leading-relaxed text-amber-800">Vendor access is waiting for admin approval.</p>
            ) : authProfile?.role === 'vendor' ? (
              <>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">Your vendor account is approved. Manage your shop or register a new shop.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => setActiveTab('vendor_dashboard')}
                    className="px-4 py-2 rounded-xl bg-brand-accent text-white text-sm font-bold flex items-center gap-1.5"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span>Vendor Dashboard</span>
                  </button>
                  <button
                    onClick={() => setIsSignupOpen(true)}
                    className="px-4 py-2 rounded-xl bg-brand-primary text-white text-sm font-bold flex items-center gap-1.5"
                  >
                    Register shop <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                To register as a vendor, create an account and choose “Shop vendor”. Vendor access requires admin approval.
              </p>
            )}
          </div>
        </section>
      </div>

      {isSignedIn && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          <div className="flex items-center justify-between px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div>
                <h2 className="font-extrabold text-brand-deep flex items-center gap-2">
                  <span>Notifications</span>
                  {unreadNotificationsCount > 0 && (
                    <span className="rounded-full bg-brand-primary px-2 py-0.5 text-[11px] font-bold text-white">
                      {unreadNotificationsCount} new
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500">Updates sent to your account</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshNotifications()}
                disabled={notificationsLoading}
                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
                aria-label="Refresh notifications"
                title="Refresh notifications"
              >
                <RefreshCw className={`h-4 w-4 ${notificationsLoading ? 'animate-spin' : ''}`} />
              </button>
              <Bell className="h-5 w-5 text-brand-primary" />
            </div>
          </div>
          {notificationsError && (
            <p role="alert" className="border-t border-slate-100 px-5 py-3 text-sm text-rose-700">
              {notificationsError}
            </p>
          )}
          {notificationsLoading && notifications.length === 0 ? (
            <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-500">
              Loading notifications…
            </p>
          ) : notifications.length === 0 ? (
            <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-500">
              No notifications yet.
            </p>
          ) : notifications.map((row) => {
            const content = getNotificationContent(row);
            return (
              <button
                type="button"
                key={row.id}
                onClick={() => void markNotificationRead(row)}
                className={`w-full border-t border-slate-100 px-5 py-4 text-left hover:bg-slate-50 ${row.read_at ? '' : 'bg-blue-50/40'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm font-bold text-slate-800">{content?.title || 'SAGALA notification'}</span>
                  {!row.read_at && <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-brand-primary" />}
                </div>
                {content?.body && <p className="mt-1 text-sm text-slate-600">{content.body}</p>}
                <time className="mt-2 block text-xs text-slate-400" dateTime={content?.created_at || row.created_at}>
                  {new Date(content?.created_at || row.created_at).toLocaleString()}
                </time>
              </button>
            );
          })}
        </section>
      )}

      {/* Demo role switcher kept separate for prototype review */}
      {demoMode && <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-card space-y-3">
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
      </div>}

      <PrivacyNote />

      {/* Vendor Signup Modal */}
      <VendorSignupModal
        isOpen={isSignupOpen && (demoMode || (authProfile?.role === 'vendor' && authProfile.vendor_approved))}
        onClose={() => setIsSignupOpen(false)}
      />
    </div>
  );
};
