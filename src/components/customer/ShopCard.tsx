import React from 'react';
import { Shop } from '../../types';
import { useApp } from '../../context/AppContext';
import { useLanguage } from '../../context/LanguageContext';
import { MapPin, Clock, CheckCircle2, Heart, ArrowRight } from 'lucide-react';
import { trackEvent } from '../../lib/eventTracker';

interface ShopCardProps {
  shop: Shop;
}

export const ShopCard: React.FC<ShopCardProps> = ({ shop }) => {
  const { setSelectedShopId, setActiveTab, localities, categories, products, offers, isFavourite, toggleFavourite } = useApp();
  const { t } = useLanguage();

  const locality = localities.find((l) => l.id === shop.locality_id);
  const activeOffers = offers.filter((o) => o.shop_id === shop.id && o.is_active);
  const isFav = isFavourite(shop.id);
  const category = categories.find((c) => c.id === shop.category_id);
  const popularProducts = products
    .filter((product) => product.shop_id === shop.id)
    .slice(0, 3);

  const handleOpenShop = () => {
    trackEvent({
      eventType: 'shop_view',
      shopId: shop.id
    });
    setSelectedShopId(shop.id);
    setActiveTab('shop_detail');
  };

  return (
    <div
      onClick={handleOpenShop}
      className="bg-white rounded-2xl border border-slate-100 shadow-card hover:shadow-soft transition-all duration-200 overflow-hidden cursor-pointer mb-3 group min-w-0"
    >
      {/* Banner */}
      <div className="relative aspect-[21/9] overflow-hidden bg-slate-100">
        <img
          src={shop.banner_url}
          alt={shop.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"></div>

        {/* Favourite Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleFavourite(shop.id);
          }}
          className="absolute top-2.5 right-2.5 p-2 rounded-full bg-white/80 hover:bg-white backdrop-blur-sm text-slate-600 transition-colors shadow-sm"
        >
          <Heart
            className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : 'text-slate-600'}`}
          />
        </button>

        {/* Locality badge on banner */}
        <div className="absolute bottom-2.5 left-2.5 flex items-center space-x-1 text-white text-xs font-bold drop-shadow">
          <MapPin className="w-3.5 h-3.5 text-brand-accent" />
          <span>{locality?.name || 'Madurai'}</span>
        </div>
      </div>

      {/* Info Row */}
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <img
              src={shop.logo_url}
              alt={shop.name}
              className="w-14 h-14 rounded-xl object-cover border border-slate-100 shadow-xs flex-shrink-0"
              loading="lazy"
            />
            <div className="min-w-0">
              <h4 className="font-black text-xl leading-tight text-brand-deep flex items-start gap-1.5">
                <span className="line-clamp-2 break-words">{shop.name}</span>
                {shop.is_verified && <CheckCircle2 className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />}
              </h4>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1 min-w-0">
                <span className="flex items-center gap-1 min-w-0">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span className="truncate">{shop.timings.split('(')[0]}</span>
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end flex-shrink-0">
            <span className="bg-amber-100 text-amber-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full mb-1">
              {activeOffers.length} {activeOffers.length === 1 ? 'Offer' : 'Offers'}
            </span>
            <span className="text-[11px] font-bold text-brand-primary flex items-center space-x-0.5">
              <span>{t('action.view_shop')}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </div>
        <div className="mt-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-brand-primary mb-1">
            {category?.name_en || 'Madurai Shop'}
          </p>
          {popularProducts.length > 0 ? (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Popular: {popularProducts.map((product) => product.name).join(' • ')}
            </p>
          ) : (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Browse this shop for available products and varieties.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
