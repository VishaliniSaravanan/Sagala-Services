import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';
import { CategoryGrid } from './CategoryGrid';
import { ShopCard } from './ShopCard';
import { Store, Search, Mic, Camera, Tag, X } from 'lucide-react';
import { PrivacyNote } from '../common/PrivacyNote';

export const CustomerHomeFeed: React.FC = () => {
  const {
    shops,
    filterCategory,
    setFilterCategory,
    setActiveTab,
    searchQuery,
    setSearchQuery
  } = useApp();
  const { language } = useLanguage();
  const [isListening, setIsListening] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const recognitionRef = useRef<any>(null);
  const voiceTimeoutRef = useRef<number | null>(null);
  const approvedShops = shops.filter((shop) =>
    shop.status === 'approved' &&
    (!filterCategory || shop.category_id === filterCategory)
  );

  const openSearch = () => setActiveTab('search');

  useEffect(() => () => {
    if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
    recognitionRef.current?.stop();
  }, []);

  const startVoiceSearch = () => {
    const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setActiveTab('search');
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognitionRef.current = recognition;
    setIsListening(true);
    const resetTimeout = () => {
      if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
      voiceTimeoutRef.current = window.setTimeout(() => {
        setIsListening(false);
        recognition.stop();
      }, 7000);
    };
    resetTimeout();
    recognition.onresult = (event: any) => {
      const text = Array.from(event.results)
        .map((result: any) => result[0].transcript)
        .join('');
      setSearchQuery(text);
      setActiveTab('search');
      resetTimeout();
    };
    recognition.onerror = () => {
      setIsListening(false);
      if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
    };
    recognition.onend = () => {
      setIsListening(false);
      if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
    };
    recognition.start();
  };

  const openCameraMenu = () => setCameraMenuOpen((open) => !open);

  const openGallery = () => {
    setCameraMenuOpen(false);
    setActiveTab('search');
  };

  return (
    <div className="pb-24">
      {/* Main Container */}
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') openSearch();
              }}
              placeholder={language === 'ta' ? 'பொருள் அல்லது பிராண்ட் தேடுங்கள்...' : 'Search products or brands...'}
              className={`w-full py-3 pl-10 pr-20 rounded-2xl border text-sm bg-white shadow-sm outline-none transition-all ${
                isListening
                  ? 'border-rose-500 ring-4 ring-rose-100 text-rose-700'
                  : 'border-slate-200 focus:border-brand-primary/40'
              }`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-16 top-1/2 -translate-y-1/2 p-1 text-slate-400"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={startVoiceSearch}
              className={`absolute right-9 top-1/2 -translate-y-1/2 p-1.5 rounded-lg ${
                isListening ? 'bg-rose-600 text-white animate-pulse shadow-[0_0_14px_rgba(244,63,94,0.8)]' : 'text-rose-500'
              }`}
              aria-label="Voice search"
            >
              <Mic className="w-4 h-4" />
            </button>
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
              <button
                onClick={openCameraMenu}
                className="p-1.5 rounded-lg text-brand-primary"
                aria-label="Camera or gallery search"
              >
                <Camera className="w-4 h-4" />
              </button>
              {cameraMenuOpen && (
                <div className="absolute right-0 top-9 z-40 w-36 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  <button
                    onClick={openSearch}
                    className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Camera
                  </button>
                  <button
                    onClick={openGallery}
                    className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Gallery
                  </button>
                </div>
              )}
            </div>
          </div>
          <button
            onClick={() => setActiveTab('offers')}
            className="hidden sm:flex flex-shrink-0 px-3 py-3 rounded-2xl bg-brand-accent text-white text-xs font-extrabold items-center gap-1.5 shadow-sm"
          >
            <Tag className="w-4 h-4" />
            See All Offers
          </button>
        </div>

        <button
          onClick={() => setActiveTab('offers')}
          className="sm:hidden mb-3 w-full py-2.5 rounded-xl bg-brand-accent text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
        >
          <Tag className="w-4 h-4" />
          See All Offers
        </button>

        <CategoryGrid />
        {filterCategory && (
          <button
            onClick={() => setFilterCategory(null)}
            className="mb-3 text-xs font-bold text-brand-primary"
          >
            Clear category filter
          </button>
        )}

        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-extrabold text-sm text-brand-deep flex items-center gap-1.5">
              <Store className="w-4 h-4 text-brand-primary" />
              Available Shops
            </h2>
            <span className="text-[11px] text-slate-400 font-semibold">{approvedShops.length} shops</span>
          </div>
          {approvedShops.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
              <Store className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="text-xs text-slate-500">No shops found in this category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {approvedShops.map((shop) => <ShopCard key={shop.id} shop={shop} />)}
            </div>
          )}
        </section>

        {/* Privacy transparent tracking note */}
        <PrivacyNote />
      </div>
    </div>
  );
};
