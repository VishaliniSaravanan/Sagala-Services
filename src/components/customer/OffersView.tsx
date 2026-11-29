import React from 'react';
import { useApp } from '../../context/AppContext';
import { OfferCard } from './OfferCard';
import { Tag, ArrowLeft } from 'lucide-react';

export const OffersView: React.FC = () => {
  const { offers, shops, filterCategory, setFilterCategory, filterFeed, setFilterFeed, setActiveTab } = useApp();

  const sortedOffers = offers.filter((offer) => {
    if (!offer.is_active) return false;
    if (new Date(offer.ends_at).getTime() < Date.now()) return false;
    const shop = shops.find((s) => s.id === offer.shop_id);
    if (!shop || shop.status !== 'approved') return false;
    if (filterCategory && shop.category_id !== filterCategory) return false;
    if (filterFeed === 'ending_soon' && (new Date(offer.ends_at).getTime() - Date.now()) > 24 * 60 * 60 * 1000) return false;
    if (filterFeed === 'trending' && (offer.discount_pct || 0) < 20 && !offer.is_featured) return false;
    return true;
  }).sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime());

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 pb-24 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 mb-4">
        <button
          onClick={() => setActiveTab('home')}
          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600"
          title="Back to shops"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-base font-extrabold text-brand-deep">See Offers</h1>
          <p className="text-[11px] text-slate-500">Live discounts, promotions and shop deals</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar mb-4">
        {[
          ['all', 'All Offers'],
          ['trending', 'Trending'],
          ['ending_soon', 'Ending Soon']
        ].map(([value, label]) => (
          <button
            key={value}
            onClick={() => setFilterFeed(value as 'all' | 'trending' | 'ending_soon')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex-shrink-0 ${
              filterFeed === value ? 'bg-brand-primary text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
        {filterCategory && (
          <button
            onClick={() => setFilterCategory(null)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold flex-shrink-0 bg-amber-100 text-amber-800"
          >
            Clear category
          </button>
        )}
      </div>

      {sortedOffers.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-slate-100">
          <Tag className="w-9 h-9 mx-auto text-slate-300 mb-2" />
          <h3 className="text-xs font-bold text-slate-700">No offers match this view</h3>
          <button
            onClick={() => {
              setFilterFeed('all');
              setFilterCategory(null);
            }}
            className="mt-3 px-3 py-1.5 rounded-lg bg-brand-light text-brand-primary text-xs font-bold"
          >
            Reset offers
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sortedOffers.map((offer) => <OfferCard key={offer.id} offer={offer} />)}
        </div>
      )}
    </div>
  );
};
