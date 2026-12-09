import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';
import { Search, X, Mic, Camera, Image as ImageIcon, ShoppingCart, Scale, Store, Sparkles } from 'lucide-react';
import { searchProducts } from '../../lib/productSearch';
import { formatINR } from '../../lib/utils';

export const SearchModal: React.FC = () => {
  const {
    searchQuery, setSearchQuery, filterCategory, setFilterCategory,
    filterLocality, setFilterLocality, categories, localities, shops,
    products, variants, offers, addToCart, addToCompare,
    setSelectedShopId, setActiveTab
  } = useApp();
  const { language } = useLanguage();
  const [isListening, setIsListening] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [visualTerms, setVisualTerms] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const [searchError, setSearchError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);
  const voiceTimeoutRef = useRef<number | null>(null);

  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const names = products.map((p) => p.name);
    const terms = [...names, ...categories.map((c) => c.name_en), ...shops.map((s) => s.name)];
    return [...new Set(terms)].filter((term) => term.toLowerCase().includes(q)).slice(0, 6);
  }, [searchQuery, products, categories, shops]);

  const results = useMemo(() => searchProducts(
    searchQuery,
    products,
    variants,
    shops,
    categories,
    offers,
    visualTerms
  ).filter((result) => {
    if (filterCategory && result.product.category_id !== filterCategory && result.shop.category_id !== filterCategory) return false;
    if (filterLocality && result.shop.locality_id !== filterLocality) return false;
    return true;
  }), [searchQuery, products, variants, shops, categories, offers, visualTerms, filterCategory, filterLocality]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
    recognitionRef.current?.stop();
  }, []);

  const resetVoiceTimeout = (recognition: any) => {
    if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
    voiceTimeoutRef.current = window.setTimeout(() => {
      setIsListening(false);
      recognition.stop();
    }, 7000);
  };

  const startVoiceSearch = () => {
    setSearchError('');
    const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setSearchError('Voice search is not supported by this browser. Type or use Tamil/English text search.');
      return;
    }
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognitionRef.current = recognition;
    setIsListening(true);
    resetVoiceTimeout(recognition);
    recognition.onresult = (event: any) => {
      const text = Array.from(event.results)
        .map((result: any) => result[0].transcript)
        .join('');
      setSearchQuery(text);
      resetVoiceTimeout(recognition);
    };
    recognition.onerror = () => {
      setIsListening(false);
      if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
      setSearchError('Could not recognize speech. Please edit or retry.');
    };
    recognition.onend = () => {
      setIsListening(false);
      if (voiceTimeoutRef.current) window.clearTimeout(voiceTimeoutRef.current);
    };
    recognition.start();
  };

  const handleImageFile = (file?: File) => {
    if (!file) return;
    setSearchError('');
    const reader = new FileReader();
    reader.onload = () => {
      const preview = String(reader.result);
      setImagePreview(preview);
      const filename = file.name.toLowerCase();
      const terms = [
        'phone mobile', 'saree silk clothing', 'tv television electronics',
        'rice grocery', 'furniture dining', 'gift frame', 'drill hardware',
        'oil agro', 'dress blouse kids'
      ].filter((term) => term.split(' ').some((word) => filename.includes(word)));
      setVisualTerms(terms.flatMap((term) => term.split(' ')));
    };
    reader.readAsDataURL(file);
  };

  const openCamera = async () => {
    setSearchError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setSearchError('Camera access is not supported by this browser. You can upload an image instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
    } catch {
      setSearchError('Camera permission was not granted. You can upload an image instead.');
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const preview = canvas.toDataURL('image/jpeg', 0.85);
    setImagePreview(preview);
    setVisualTerms(['phone', 'mobile', 'electronics', 'gift', 'clothing', 'food']);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    setCameraOpen(false);
  };

  const clearImage = () => {
    setImagePreview(null);
    setVisualTerms([]);
  };

  const clearAll = () => {
    setSearchQuery('');
    setFilterCategory(null);
    setFilterLocality(null);
    clearImage();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 pb-24 sm:px-6 lg:px-8">
      <div className="relative mb-2">
        <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={language === 'ta' ? 'பொருள் அல்லது பிராண்ட் தேடுங்கள்...' : 'Search products or brands...'}
          className="w-full pl-10 pr-24 py-3 bg-white rounded-2xl border border-slate-200 shadow-sm text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
        />
        <div className="absolute right-2 top-2 flex gap-1">
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="p-2 text-slate-400" title="Clear text">
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={startVoiceSearch}
            className={`relative p-2.5 rounded-xl transition-all ${
              isListening
                ? 'bg-rose-600 text-white shadow-[0_0_0_5px_rgba(244,63,94,0.25)] animate-pulse ring-4 ring-rose-300'
                : 'bg-brand-light text-brand-primary'
            }`}
            title="Voice search"
            aria-label="Start voice search"
          >
            <Mic className="w-4 h-4" />
          </button>
          <div className="relative">
            <button
              onClick={() => setCameraMenuOpen((open) => !open)}
              className="p-2 rounded-lg bg-brand-light text-brand-primary"
              title="Camera or gallery search"
              aria-label="Search with camera or gallery"
            >
              <Camera className="w-4 h-4" />
            </button>
            {cameraMenuOpen && (
              <div className="absolute right-0 top-10 z-40 w-36 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <button
                  onClick={() => { setCameraMenuOpen(false); openCamera(); }}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Camera className="w-3.5 h-3.5" /> Camera
                </button>
                <button
                  onClick={() => { setCameraMenuOpen(false); fileInputRef.current?.click(); }}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Gallery
                </button>
              </div>
            )}
          </div>
        </div>
        {suggestions.length > 0 && (
          <div className="absolute z-30 left-0 right-0 top-[52px] bg-white border border-slate-100 rounded-xl shadow-xl p-1.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => setSearchQuery(suggestion)}
                className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 rounded-lg"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>


      <div className="flex gap-2 mb-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleImageFile(e.target.files?.[0])}
        />
        {imagePreview && (
          <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200 px-2">
            <img src={imagePreview} alt="Search preview" className="w-8 h-8 rounded-lg object-cover" />
            <button onClick={() => fileInputRef.current?.click()} className="text-[11px] font-bold text-brand-primary">Replace</button>
            <button onClick={clearImage} className="p-1 text-slate-400" title="Remove image"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}
      </div>

      {searchError && <p className="mb-3 text-xs text-rose-600 bg-rose-50 rounded-xl px-3 py-2">{searchError}</p>}

      {imagePreview && (
        <p className="mb-3 text-[10px] text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
          Image preview search currently uses filename and category characteristics for local matching. Exact visual recognition requires a configured AI/vision service.
        </p>
      )}

      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 p-4 flex flex-col items-center justify-center">
          <video ref={videoRef} autoPlay playsInline muted className="max-h-[70vh] w-full max-w-lg rounded-2xl object-cover" />
          <div className="mt-4 flex gap-3">
            <button onClick={capturePhoto} className="px-5 py-2.5 rounded-full bg-white text-brand-deep text-xs font-black">Capture</button>
            <button onClick={() => { streamRef.current?.getTracks().forEach((t) => t.stop()); setCameraOpen(false); }} className="px-5 py-2.5 rounded-full bg-white/20 text-white text-xs font-bold">Cancel</button>
          </div>
        </div>
      )}

      <div className="mb-4 flex gap-1.5 overflow-x-auto no-scrollbar">
        {categories.slice(0, 12).map((category) => (
          <button
            key={category.id}
            onClick={() => setFilterCategory(filterCategory === category.id ? null : category.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex-shrink-0 ${
              filterCategory === category.id ? 'bg-brand-primary text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {language === 'ta' ? category.name_ta : category.name_en}
          </button>
        ))}
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-brand-deep">Product Results ({results.length})</h2>
        {(searchQuery || filterCategory || filterLocality || imagePreview) && (
          <button onClick={clearAll} className="text-xs font-bold text-rose-600">Clear all</button>
        )}
      </div>

      {results.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
          <Search className="w-8 h-8 mx-auto mb-2 text-slate-300" />
          <p className="text-xs font-bold text-slate-700">No products match this search</p>
          <p className="text-[11px] text-slate-400 mt-1">Try a product name, category or a different image.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {results.map((result) => {
            const cheapest = result.variants.filter((v) => v.in_stock).sort((a, b) => a.price - b.price)[0];
            const badge = result.matchType === 'exact'
              ? 'Exact match'
              : result.matchType === 'brand_model'
                ? 'Brand / model match'
                : result.matchType === 'visual'
                  ? 'Visual / similar match'
                  : 'Alternative';
            return (
              <article key={result.product.id} className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
                <button
                  onClick={() => { setSelectedShopId(result.shop.id); setActiveTab('shop_detail'); }}
                  className="w-full p-3 flex items-center gap-2 border-b border-slate-100 text-left"
                >
                  <img src={result.shop.logo_url} alt="" className="w-12 h-12 rounded-xl object-cover flex-shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xl font-black leading-tight text-brand-deep">{result.shop.name}</span>
                    <span className="block text-[10px] text-slate-400 mt-0.5">{result.category?.name_en || 'Shop product'}</span>
                  </span>
                  <Store className="w-4 h-4 text-brand-primary" />
                </button>
                <div className="p-3">
                  <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 mb-3">
                    <img src={result.product.image_url} alt={result.product.name} className="w-full h-full object-cover" />
                    <span className={`absolute top-2 left-2 px-2 py-1 rounded-lg text-[10px] font-black ${
                      result.matchType === 'exact' ? 'bg-emerald-600 text-white' : 'bg-white/95 text-brand-deep'
                    }`}>
                      {badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-800 line-clamp-2">{result.product.name}</h3>
                  <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">{result.reason}</p>
                  {cheapest && (
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-base font-black text-brand-deep">{formatINR(cheapest.price)}</span>
                      {result.offer?.old_price && result.offer.old_price > cheapest.price && (
                        <span className="text-[11px] text-slate-400 line-through">{formatINR(result.offer.old_price)}</span>
                      )}
                    </div>
                  )}
                  {result.offer && (
                    <div className="mt-2 px-2 py-1.5 rounded-lg bg-amber-50 text-[10px] font-bold text-amber-800 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {result.offer.title}
                    </div>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => cheapest && addToCart(result.product.id, cheapest.id)}
                      disabled={!cheapest}
                      className="py-2 rounded-xl bg-brand-primary text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" /> Add
                    </button>
                    <button
                      onClick={() => addToCompare({ ...result.product, variants: result.variants })}
                      className="py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Scale className="w-3.5 h-3.5" /> Compare
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
