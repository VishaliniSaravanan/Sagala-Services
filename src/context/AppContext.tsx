import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  UserRole,
  ShopStatus,
  Category,
  Locality,
  Shop,
  Product,
  Variant,
  Offer,
  Sale,
  CartItem,
  AnalyticsEvent,
  VendorAnalytics,
  UserProfile,
  UserNotification
} from '../types';
import {
  INITIAL_CATEGORIES,
  INITIAL_LOCALITIES,
  INITIAL_SHOPS,
  INITIAL_PRODUCTS,
  INITIAL_VARIANTS,
  INITIAL_OFFERS,
  INITIAL_SALES,
  INITIAL_EVENTS
} from '../data/seedData';
import { generateCouponCode } from '../lib/utils';
import { supabase, isDemoMode, isSupabaseConfigured } from '../lib/supabase';
import { trackEvent } from '../lib/eventTracker';
import { subscribeToPushNotifications } from '../lib/pushNotifications';

const createUuid = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
        const r = Math.floor(Math.random() * 16);
        const v = char === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });

interface AppContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  authUser: SupabaseUser | null;
  authProfile: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  dataError: string | null;
  refreshAuthProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  notifications: UserNotification[];
  unreadNotificationsCount: number;
  notificationsLoading: boolean;
  notificationsError: string;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (row: UserNotification) => Promise<void>;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  selectedShopId: string | null;
  setSelectedShopId: (id: string | null) => void;

  // Data
  categories: Category[];
  localities: Locality[];
  shops: Shop[];
  products: Product[];
  variants: Variant[];
  offers: Offer[];
  sales: Sale[];
  events: AnalyticsEvent[];

  // Filters
  filterCategory: string | null;
  setFilterCategory: (id: string | null) => void;
  filterLocality: string | null;
  setFilterLocality: (id: string | null) => void;
  filterFeed: 'all' | 'trending' | 'ending_soon';
  setFilterFeed: (feed: 'all' | 'trending' | 'ending_soon') => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filterMinDiscount: number | null;
  setFilterMinDiscount: (discount: number | null) => void;

  // Favourites
  favourites: string[];
  toggleFavourite: (shopId: string) => void;
  isFavourite: (shopId: string) => boolean;

  // Shopping Cart
  cart: CartItem[];
  cartCount: number;
  addToCart: (productId: string, variantId: string) => void;
  updateCartQuantity: (key: string, quantity: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;

  // Product Comparison (up to 3 products)
  compareProducts: Product[];
  addToCompare: (product: Product) => void;
  removeFromCompare: (productId: string) => void;
  clearCompare: () => void;
  isCompareOpen: boolean;
  setIsCompareOpen: (open: boolean) => void;

  // Vendor Functions
  currentVendorShopId: string;
  setCurrentVendorShopId: (shopId: string) => void;
  addOffer: (offerData: Omit<Offer, 'id' | 'coupon_code' | 'created_at'>) => void;
  updateOffer: (offerId: string, updates: Partial<Offer>) => void;
  deleteOffer: (offerId: string) => void;
  toggleOfferActive: (offerId: string) => void;
  addProduct: (productData: Omit<Product, 'id'>, variants: Omit<Variant, 'id' | 'product_id'>[]) => void;
  markSale: (couponCode: string, amount: number) => { success: boolean; message: string; sale?: Sale };
  registerShop: (shopData: Omit<Shop, 'id' | 'status' | 'is_verified' | 'created_at'>) => Promise<void>;
  getVendorAnalytics: (shopId: string) => VendorAnalytics;

  // Admin Functions
  updateShopStatus: (shopId: string, status: ShopStatus) => void;
  toggleFeaturedOffer: (offerId: string) => void;
  addCategory: (cat: Omit<Category, 'id'>) => void;
  updateCategory: (id: string, updates: Partial<Category>) => void;
  deleteCategory: (id: string) => void;
  addLocality: (loc: Omit<Locality, 'id'>) => void;
  deleteLocality: (id: string) => void;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const demoMode = isDemoMode();
  const [role, setRoleState] = useState<UserRole>(() => {
    if (!demoMode) return 'customer';
    const savedRole = localStorage.getItem('sagala_role');
    return savedRole === 'customer' || savedRole === 'vendor' || savedRole === 'admin'
      ? savedRole
      : 'customer';
  });
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null);
  const [authProfile, setAuthProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured());
  const [authError, setAuthError] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(
    () => !demoMode && !isSupabaseConfigured()
      ? 'Supabase is not configured. Add the project URL and publishable key to enable live data.'
      : null
  );
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState('');
  const profileRequests = useRef(new Map<string, Promise<void>>());

  const setRole = (requestedRole: UserRole) => {
    if (demoMode) setRoleState(requestedRole);
  };

  const [activeTab, setActiveTab] = useState<string>('home');
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [currentVendorShopId, setCurrentVendorShopId] = useState<string>('shop-1');

  // Core Data State (Initialized from localStorage or Seed Data with smart upgrade)
  const [categories, setCategories] = useState<Category[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_categories');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length >= INITIAL_CATEGORIES.length) return parsed;
      } catch (e) {}
    }
    return INITIAL_CATEGORIES;
  });

  const [localities, setLocalities] = useState<Locality[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_localities');
    return saved ? JSON.parse(saved) : INITIAL_LOCALITIES;
  });

  const [shops, setShops] = useState<Shop[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_shops');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length >= INITIAL_SHOPS.length) return parsed;
      } catch (e) {}
    }
    return INITIAL_SHOPS;
  });

  const [products, setProducts] = useState<Product[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_products');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length >= INITIAL_PRODUCTS.length) return parsed;
      } catch (e) {}
    }
    return INITIAL_PRODUCTS;
  });

  const [variants, setVariants] = useState<Variant[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_variants');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length >= INITIAL_VARIANTS.length) return parsed;
      } catch (e) {}
    }
    return INITIAL_VARIANTS;
  });

  const [offers, setOffers] = useState<Offer[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_offers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length >= INITIAL_OFFERS.length) return parsed;
      } catch (e) {}
    }
    return INITIAL_OFFERS;
  });

  const [sales, setSales] = useState<Sale[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_sales');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length >= INITIAL_SALES.length) return parsed;
      } catch (e) {}
    }
    return INITIAL_SALES;
  });

  const [events, setEvents] = useState<AnalyticsEvent[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_events');
    return saved ? JSON.parse(saved) : INITIAL_EVENTS;
  });

  // Filters State
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [filterLocality, setFilterLocality] = useState<string | null>(null);
  const [filterFeed, setFilterFeed] = useState<'all' | 'trending' | 'ending_soon'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMinDiscount, setFilterMinDiscount] = useState<number | null>(null);

  // Favourites State
  const [favourites, setFavourites] = useState<string[]>(() => {
    if (!demoMode) return [];
    const saved = localStorage.getItem('sagala_favs');
    return saved ? JSON.parse(saved) : ['shop-1', 'shop-2'];
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = localStorage.getItem('sagala_cart');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  });
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);

  // Compare Drawer State
  const [compareProducts, setCompareProducts] = useState<Product[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState<boolean>(false);

  // Persist State Changes
  useEffect(() => {
    if (demoMode) {
      localStorage.setItem('sagala_role', role);
    } else {
      localStorage.removeItem('sagala_role');
    }
  }, [role]);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;
    const client = supabase;
    const loadProfile = (userId: string): Promise<void> => {
      const currentRequest = profileRequests.current.get(userId);
      if (currentRequest) return currentRequest;

      const request = (async () => {
        const { data, error } = await client
          .from('profiles')
          .select('id, role, name, phone, vendor_approved, signup_complete, notifications_opt_in')
          .eq('id', userId)
          .maybeSingle();

        if (!active) return;
        if (error || !data) {
          setAuthError('Could not load your account details. Please refresh or sign in again.');
          setAuthProfile(null);
          setRoleState('customer');
          return;
        }

        let pendingRole: 'customer' | 'vendor' = 'customer';
        let pendingOptIn = false;
        try {
          const pending = sessionStorage.getItem('sagala_pending_signup');
          if (pending) {
            const parsed = JSON.parse(pending) as { role?: string; notificationsOptIn?: boolean };
            if (parsed.role === 'vendor') pendingRole = 'vendor';
            pendingOptIn = parsed.notificationsOptIn === true;
          }
        } catch {
          sessionStorage.removeItem('sagala_pending_signup');
        }

        if (!data.signup_complete) {

          const { error: completionError } = await client.rpc('complete_signup', {
            p_role: pendingRole,
            p_notifications_opt_in: pendingOptIn
          });
          if (!active) return;
          if (completionError) {
            setAuthError('Account setup could not be completed. Please sign out and try signing in again.');
            setAuthProfile(data as UserProfile);
            setRoleState('customer');
            return;
          }
          sessionStorage.removeItem('sagala_pending_signup');

          const { data: completedProfile, error: completedProfileError } = await client
            .from('profiles')
            .select('id, role, name, phone, vendor_approved, signup_complete, notifications_opt_in')
            .eq('id', userId)
            .single();
          if (!active) return;
          if (completedProfileError || !completedProfile) {
            setAuthError('Your account was created, but its profile could not be loaded. Please refresh.');
            return;
          }
          setAuthProfile(completedProfile as UserProfile);
          setRoleState(completedProfile.role as UserRole);
          setAuthError(null);
          return;
        }

        sessionStorage.removeItem('sagala_pending_signup');
        setAuthProfile(data as UserProfile);
        setRoleState(data.role as UserRole);
        setAuthError(null);
      })().finally(() => {
        profileRequests.current.delete(userId);
        if (active) setAuthLoading(false);
      });

      profileRequests.current.set(userId, request);
      return request;
    };

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setAuthUser(session?.user ?? null);
      setAuthError(null);
      if (session?.user) {
        setAuthLoading(true);
        window.setTimeout(() => {
          if (active) void loadProfile(session.user.id);
        }, 0);
      } else {
        sessionStorage.removeItem('sagala_pending_signup');
        setAuthProfile(null);
        setAuthLoading(false);
        setRoleState('customer');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshAuthProfile = async () => {
    if (!supabase || !authUser) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, role, name, phone, vendor_approved, signup_complete, notifications_opt_in')
      .eq('id', authUser.id)
      .maybeSingle();
    if (error || !data) {
      setAuthError('Could not refresh your account details. Please try again.');
      return;
    }
    setAuthProfile(data as UserProfile);
    setRoleState(data.role as UserRole);
    setAuthError(null);
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error('Could not sign out. Please try again.');
  };

  const refreshNotifications = async () => {
    if (!supabase || !authUser) {
      setNotifications([]);
      setNotificationsError('');
      return;
    }
    setNotificationsLoading(true);
    const { data, error } = await supabase
      .from('user_notifications')
      .select('id, notification_id, user_id, read_at, created_at, notification:notifications(title, body, created_at)')
      .eq('user_id', authUser.id)
      .order('created_at', { ascending: false })
      .limit(20);
    setNotificationsLoading(false);
    if (error) {
      setNotificationsError('Could not load notifications. Please try again later.');
      return;
    }
    setNotificationsError('');
    setNotifications((data || []) as UserNotification[]);
  };

  const markNotificationRead = async (row: UserNotification) => {
    if (!supabase || !authUser || row.read_at) return;
    const readAt = new Date().toISOString();
    const { error } = await supabase
      .from('user_notifications')
      .update({ read_at: readAt })
      .eq('id', row.id)
      .eq('user_id', authUser.id);
    if (error) {
      setNotificationsError('Could not mark this notification as read.');
      return;
    }
    setNotifications((rows) => rows.map((item) => (item.id === row.id ? { ...item, read_at: readAt } : item)));
  };

  const unreadNotificationsCount = notifications.filter((item) => !item.read_at).length;

  useEffect(() => {
    if (!supabase || !authUser) {
      setNotifications([]);
      setNotificationsError('');
      return;
    }

    const client = supabase;
    void refreshNotifications();

    const channel = client
      .channel(`user_notifications:${authUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${authUser.id}`
        },
        () => {
          void refreshNotifications();
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [authUser?.id]);

  useEffect(() => {
    if (
      !authUser ||
      !authProfile?.notifications_opt_in ||
      !import.meta.env.VITE_VAPID_PUBLIC_KEY ||
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }

    void subscribeToPushNotifications(authUser.id).catch(() => {
      // In-app notifications stay active even when browser push fails.
    });
  }, [authUser?.id, authProfile?.notifications_opt_in]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_localities', JSON.stringify(localities));
  }, [localities]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_shops', JSON.stringify(shops));
  }, [shops]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_variants', JSON.stringify(variants));
  }, [variants]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_offers', JSON.stringify(offers));
  }, [offers]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_sales', JSON.stringify(sales));
  }, [sales]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_events', JSON.stringify(events));
  }, [events]);

  useEffect(() => {
    if (demoMode) localStorage.setItem('sagala_favs', JSON.stringify(favourites));
  }, [favourites]);

  useEffect(() => {
    localStorage.setItem('sagala_cart', JSON.stringify(cart));
  }, [cart]);

  // Event Listener for First-Party Analytics Event Dispatch
  useEffect(() => {
    const handleEventTracked = (e: any) => {
      if (e.detail) {
        setEvents((prev) => [e.detail, ...prev]);
      }
    };
    window.addEventListener('sagala_event_tracked', handleEventTracked);
    return () => window.removeEventListener('sagala_event_tracked', handleEventTracked);
  }, []);

  // Supabase Realtime Integration (if credentials configured)
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) return;
    const client = supabase;

    // Load initial data from Supabase (and reload when auth/role changes)
    const loadSupabaseData = async () => {
      try {
        const canReadMetrics =
          authProfile?.role === 'admin' ||
          (authProfile?.role === 'vendor' && authProfile?.vendor_approved);

        const [catRes, locRes, shopRes, offRes, productRes, variantRes, favRes, salesRes, eventsRes] = await Promise.all([
          client.from('categories').select('*'),
          client.from('localities').select('*'),
          client.from('shops').select('*'),
          client.from('offers').select('*'),
          client.from('products').select('*'),
          client.from('variants').select('*'),
          authUser
            ? client.from('favourites').select('shop_id').eq('user_id', authUser.id)
            : Promise.resolve({ data: null, error: null }),
          canReadMetrics
            ? client.from('sales').select('*')
            : Promise.resolve({ data: [], error: null }),
          canReadMetrics
            ? client.from('events').select('*').order('created_at', { ascending: false }).limit(500)
            : Promise.resolve({ data: [], error: null })
        ]);
        const queryError = [catRes, locRes, shopRes, offRes, productRes, variantRes].find((result) => result.error);
        if (queryError?.error) {
          setDataError('Live data could not be loaded. Check the Supabase schema and access policies.');
          return;
        }
        setCategories(catRes.data || []);
        setLocalities(locRes.data || []);
        const loadedShops = (shopRes.data || []) as Shop[];
        setShops(loadedShops);
        if (authUser) {
          const ownShops = loadedShops.filter((s) => s.owner_id === authUser.id);
          if (ownShops.length > 0 && !ownShops.some((s) => s.id === currentVendorShopId)) {
            setCurrentVendorShopId(ownShops[0].id);
          }
        }
        setOffers(offRes.data || []);
        setProducts(productRes.data || []);
        setVariants(variantRes.data || []);
        if (authUser && !favRes.error && favRes.data) {
          setFavourites(favRes.data.map((row: { shop_id: string }) => row.shop_id));
        } else if (!authUser) {
          setFavourites([]);
        }
        if (!salesRes.error && salesRes.data) {
          setSales(salesRes.data as Sale[]);
        } else if (!canReadMetrics) {
          setSales([]);
        }
        if (!eventsRes.error && eventsRes.data) {
          setEvents(eventsRes.data as AnalyticsEvent[]);
        } else if (!canReadMetrics) {
          setEvents([]);
        }
        setDataError(null);
      } catch {
        setDataError('Live data could not be loaded. Check your connection and Supabase configuration.');
      }
    };
    void loadSupabaseData();

    // Subscribe to live offers updates
    const channel = client
      .channel('public:offers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'offers' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setOffers((prev) => [payload.new as Offer, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          setOffers((prev) =>
            prev.map((o) => (o.id === payload.new.id ? (payload.new as Offer) : o))
          );
        } else if (payload.eventType === 'DELETE') {
          setOffers((prev) => prev.filter((o) => o.id === payload.old.id));
        }
      })
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [authUser?.id, authProfile?.role, authProfile?.vendor_approved]);

  // Favourites Toggle
  const toggleFavourite = (shopId: string) => {
    const exists = favourites.includes(shopId);
    setFavourites((prev) =>
      exists ? prev.filter((id) => id !== shopId) : [...prev, shopId]
    );
    if (!exists) {
      trackEvent({
        eventType: 'favourite_add',
        shopId
      });
    }
    if (isSupabaseConfigured() && supabase && authUser) {
      if (exists) {
        void supabase
          .from('favourites')
          .delete()
          .eq('user_id', authUser.id)
          .eq('shop_id', shopId);
      } else {
        void supabase
          .from('favourites')
          .insert({ user_id: authUser.id, shop_id: shopId });
      }
    }
  };

  const isFavourite = (shopId: string) => favourites.includes(shopId);

  const addToCart = (productId: string, variantId: string) => {
    const key = `${productId}:${variantId}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { key, product_id: productId, variant_id: variantId, quantity: 1 }];
    });
  };

  const updateCartQuantity = (key: string, quantity: number) => {
    if (quantity < 1) {
      setCart((prev) => prev.filter((item) => item.key !== key));
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.key === key ? { ...item, quantity } : item))
    );
  };

  const removeFromCart = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const clearCart = () => setCart([]);

  // Product Comparison (max 3)
  const addToCompare = (product: Product) => {
    setCompareProducts((prev) => {
      if (prev.some((p) => p.id === product.id)) return prev;
      if (prev.length >= 3) {
        return [...prev.slice(1), product];
      }
      return [...prev, product];
    });
    setIsCompareOpen(true);
  };

  const removeFromCompare = (productId: string) => {
    setCompareProducts((prev) => prev.filter((p) => p.id !== productId));
  };

  const clearCompare = () => {
    setCompareProducts([]);
    setIsCompareOpen(false);
  };

  // Vendor: Add Offer (under 30s)
  const addOffer = (offerData: Omit<Offer, 'id' | 'coupon_code' | 'created_at'>) => {
    const couponCode = generateCouponCode();
    const newOffer: Offer = {
      ...offerData,
      id: createUuid(),
      coupon_code: couponCode,
      created_at: new Date().toISOString()
    };
    setOffers((prev) => [newOffer, ...prev]);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('offers').insert(newOffer).then();
    }
  };

  const updateOffer = (offerId: string, updates: Partial<Offer>) => {
    setOffers((prev) =>
      prev.map((off) => (off.id === offerId ? { ...off, ...updates } : off))
    );
    if (isSupabaseConfigured() && supabase) {
      supabase.from('offers').update(updates).eq('id', offerId).then();
    }
  };

  const deleteOffer = (offerId: string) => {
    setOffers((prev) => prev.filter((off) => off.id !== offerId));
    if (isSupabaseConfigured() && supabase) {
      supabase.from('offers').delete().eq('id', offerId).then();
    }
  };

  const toggleOfferActive = (offerId: string) => {
    const target = offers.find((off) => off.id === offerId);
    if (!target) return;
    const nextActive = !target.is_active;
    setOffers((prev) =>
      prev.map((off) =>
        off.id === offerId ? { ...off, is_active: nextActive } : off
      )
    );
    if (isSupabaseConfigured() && supabase) {
      supabase.from('offers').update({ is_active: nextActive }).eq('id', offerId).then();
    }
  };

  // Vendor: Add Product with Variants
  const addProduct = (
    productData: Omit<Product, 'id'>,
    newVariants: Omit<Variant, 'id' | 'product_id'>[]
  ) => {
    const productId = createUuid();
    const createdProduct: Product = {
      ...productData,
      id: productId,
      created_at: new Date().toISOString()
    };

    const createdVariants: Variant[] = newVariants.map((v) => ({
      ...v,
      id: createUuid(),
      product_id: productId,
      created_at: new Date().toISOString()
    }));

    setProducts((prev) => [createdProduct, ...prev]);
    setVariants((prev) => [...prev, ...createdVariants]);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('products').insert(createdProduct).then();
      supabase.from('variants').insert(createdVariants).then();
    }
  };

  // Vendor: Mark Sale (Sales Boost confirmation via coupon code)
  const markSale = (couponCode: string, amount: number) => {
    const cleanCode = couponCode.trim().toUpperCase();
    const matchedOffer = offers.find(
      (o) => o.coupon_code.toUpperCase() === cleanCode && o.shop_id === currentVendorShopId
    );

    if (!matchedOffer) {
      return {
        success: false,
        message: 'Invalid Coupon Code or coupon belongs to another shop.'
      };
    }

    const saleAmount = amount > 0 ? amount : matchedOffer.offer_price;
    const newSale: Sale = {
      id: createUuid(),
      offer_id: matchedOffer.id,
      shop_id: matchedOffer.shop_id,
      coupon_code: matchedOffer.coupon_code,
      amount: saleAmount,
      confirmed_at: new Date().toISOString()
    };

    setSales((prev) => [newSale, ...prev]);

    if (isSupabaseConfigured() && supabase) {
      supabase.from('sales').insert(newSale).then();
    }

    return {
      success: true,
      message: `Sale Confirmed! ₹${saleAmount} logged for "${matchedOffer.title}".`,
      sale: newSale
    };
  };

  // Vendor: Simple Signup / Register Shop
  const registerShop = async (shopData: Omit<Shop, 'id' | 'status' | 'is_verified' | 'created_at'>) => {
    if (isSupabaseConfigured()) {
      if (!supabase || !authUser || authProfile?.role !== 'vendor' || !authProfile.vendor_approved) {
        throw new Error('An approved vendor account is required to register a shop.');
      }

      const { data, error } = await supabase
        .from('shops')
        .insert({
          ...shopData,
          owner_id: authUser.id,
          status: 'pending',
          is_verified: false
        })
        .select('*')
        .single();
      if (error || !data) {
        throw new Error('Shop registration could not be submitted. Please check the details and try again.');
      }
      setShops((prev) => [data as Shop, ...prev]);
      setCurrentVendorShopId(data.id);
      setSelectedShopId(null);
      setActiveTab('vendor_dashboard');
      return;
    }

    const newShopId = 'shop-' + Date.now().toString(36);
    const newShop: Shop = {
      ...shopData,
      id: newShopId,
      status: 'pending', // Pending until admin approval
      is_verified: false,
      created_at: new Date().toISOString()
    };
    setShops((prev) => [...prev, newShop]);
    setCurrentVendorShopId(newShopId);
    setRole('vendor');
    setActiveTab('vendor_dashboard');

  };

  // Vendor Analytics Computation
  const getVendorAnalytics = (shopId: string): VendorAnalytics => {
    const shop = shops.find((s) => s.id === shopId);
    const shopEvents = events.filter((e) => e.shop_id === shopId);
    const shopSales = sales.filter((s) => s.shop_id === shopId);

    const shop_views = shopEvents.filter((e) => e.event_type === 'shop_view').length;
    const offer_views = shopEvents.filter((e) => e.event_type === 'offer_view').length;
    const call_taps = shopEvents.filter((e) => e.event_type === 'call_tap').length;
    const whatsapp_taps = shopEvents.filter((e) => e.event_type === 'whatsapp_tap').length;
    const directions_taps = shopEvents.filter((e) => e.event_type === 'directions_tap').length;
    const favourites_count = shopEvents.filter((e) => e.event_type === 'favourite_add').length;
    const total_enquiries = call_taps + whatsapp_taps + directions_taps;

    const confirmed_sales = shopSales.length;
    const total_revenue_influenced = shopSales.reduce((acc, s) => acc + (s.amount || 0), 0);
    const conversion_pct = offer_views > 0 ? Number(((confirmed_sales / offer_views) * 100).toFixed(1)) : 0;

    return {
      shop_id: shopId,
      shop_name: shop ? shop.name : 'My Shop',
      shop_views,
      offer_views,
      total_enquiries,
      call_taps,
      whatsapp_taps,
      directions_taps,
      favourites_count,
      confirmed_sales,
      total_revenue_influenced,
      conversion_pct
    };
  };

  // Admin: Update Shop Status
  const updateShopStatus = (shopId: string, status: ShopStatus) => {
    const isVerified = status === 'approved';
    setShops((prev) =>
      prev.map((s) => (s.id === shopId ? { ...s, status, is_verified: isVerified } : s))
    );
    if (isSupabaseConfigured() && supabase) {
      supabase.from('shops').update({ status, is_verified: isVerified }).eq('id', shopId).then();
    }
  };

  // Admin: Toggle Featured Offer
  const toggleFeaturedOffer = (offerId: string) => {
    setOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, is_featured: !o.is_featured } : o))
    );
    if (isSupabaseConfigured() && supabase) {
      const off = offers.find((o) => o.id === offerId);
      if (off) {
        supabase.from('offers').update({ is_featured: !off.is_featured }).eq('id', offerId).then();
      }
    }
  };

  // Admin: Categories
  const addCategory = (cat: Omit<Category, 'id'>) => {
    const newCat: Category = {
      ...cat,
      id: createUuid()
    };
    setCategories((prev) => [...prev, newCat]);
    if (isSupabaseConfigured() && supabase) {
      supabase.from('categories').insert(newCat).then();
    }
  };

  const updateCategory = (id: string, updates: Partial<Category>) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
    if (isSupabaseConfigured() && supabase) {
      supabase.from('categories').update(updates).eq('id', id).then();
    }
  };

  const deleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    if (isSupabaseConfigured() && supabase) {
      supabase.from('categories').delete().eq('id', id).then();
    }
  };

  // Admin: Localities
  const addLocality = (loc: Omit<Locality, 'id'>) => {
    const newLoc: Locality = {
      ...loc,
      id: createUuid()
    };
    setLocalities((prev) => [...prev, newLoc]);
    if (isSupabaseConfigured() && supabase) {
      supabase.from('localities').insert(newLoc).then();
    }
  };

  const deleteLocality = (id: string) => {
    setLocalities((prev) => prev.filter((l) => l.id !== id));
    if (isSupabaseConfigured() && supabase) {
      supabase.from('localities').delete().eq('id', id).then();
    }
  };

  return (
    <AppContext.Provider
      value={{
        role,
        setRole,
        authUser,
        authProfile,
        authLoading,
        authError,
        dataError,
        refreshAuthProfile,
        signOut,
        notifications,
        unreadNotificationsCount,
        notificationsLoading,
        notificationsError,
        refreshNotifications,
        markNotificationRead,
        activeTab,
        setActiveTab,
        selectedShopId,
        setSelectedShopId,
        categories,
        localities,
        shops,
        products,
        variants,
        offers,
        sales,
        events,
        filterCategory,
        setFilterCategory,
        filterLocality,
        setFilterLocality,
        filterFeed,
        setFilterFeed,
        searchQuery,
        setSearchQuery,
        filterMinDiscount,
        setFilterMinDiscount,
        favourites,
        toggleFavourite,
        isFavourite,
        cart,
        cartCount,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        compareProducts,
        addToCompare,
        removeFromCompare,
        clearCompare,
        isCompareOpen,
        setIsCompareOpen,
        currentVendorShopId,
        setCurrentVendorShopId,
        addOffer,
        updateOffer,
        deleteOffer,
        toggleOfferActive,
        addProduct,
        markSale,
        registerShop,
        getVendorAnalytics,
        updateShopStatus,
        toggleFeaturedOffer,
        addCategory,
        updateCategory,
        deleteCategory,
        addLocality,
        deleteLocality
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
