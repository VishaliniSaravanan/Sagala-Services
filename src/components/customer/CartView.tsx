import React from 'react';
import { Minus, Plus, Trash2, ShoppingBag, Tag, Store } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../lib/utils';

export const CartView: React.FC = () => {
  const {
    cart,
    products,
    variants,
    shops,
    offers,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    setActiveTab,
    setSelectedShopId
  } = useApp();

  const now = Date.now();
  const rows = cart.map((item) => {
    const product = products.find((p) => p.id === item.product_id);
    const variant = variants.find((v) => v.id === item.variant_id);
    const shop = product ? shops.find((s) => s.id === product.shop_id) : undefined;
    const offer = offers.find((o) =>
      o.product_id === item.product_id &&
      o.is_active &&
      new Date(o.starts_at).getTime() <= now &&
      new Date(o.ends_at).getTime() >= now
    );
    const eligibleOffer =
      offer && variant && (variant.price === offer.offer_price || variant.price === offer.old_price)
        && (!offer.minimum_purchase_amount || variant.price * item.quantity >= offer.minimum_purchase_amount)
        && (!offer.eligible_category_ids?.length ||
          (product?.category_id ? offer.eligible_category_ids.includes(product.category_id) : false))
        ? offer
        : undefined;
    const originalPrice = eligibleOffer?.old_price && eligibleOffer.old_price > (variant?.price || 0)
      ? eligibleOffer.old_price
      : (variant?.price || 0);
    const discountedPrice = eligibleOffer
      ? (eligibleOffer.offer_price < originalPrice ? eligibleOffer.offer_price : originalPrice)
      : originalPrice;

    return { item, product, variant, shop, offer: eligibleOffer, originalPrice, discountedPrice };
  }).filter((row) => row.product && row.variant && row.shop);

  const grouped = rows.reduce<Record<string, typeof rows>>((groups, row) => {
    const shopId = row.shop!.id;
    groups[shopId] = [...(groups[shopId] || []), row];
    return groups;
  }, {});

  const originalTotal = rows.reduce((sum, row) => sum + row.originalPrice * row.item.quantity, 0);
  const estimatedTotal = rows.reduce((sum, row) => sum + row.discountedPrice * row.item.quantity, 0);
  const estimatedSavings = originalTotal - estimatedTotal;

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 pb-24 text-center">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-brand-light text-brand-primary flex items-center justify-center mb-4">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-extrabold text-brand-deep">Your cart is empty</h2>
        <p className="text-xs text-slate-500 mt-2 mb-5">Add products from any shop to estimate your purchase.</p>
        <button
          onClick={() => setActiveTab('home')}
          className="px-5 py-2.5 bg-brand-primary text-white text-xs font-bold rounded-xl"
        >
          Explore shops
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-4 pb-28 sm:px-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-base font-extrabold text-brand-deep">Shopping Cart</h1>
          <p className="text-[11px] text-slate-500">{cart.reduce((n, i) => n + i.quantity, 0)} items across {Object.keys(grouped).length} shops</p>
        </div>
        <button onClick={clearCart} className="text-xs font-bold text-rose-500 hover:text-rose-700">
          Clear cart
        </button>
      </div>

      <div className="grid lg:grid-cols-[1fr_300px] gap-4">
        <div className="space-y-4">
          {Object.entries(grouped).map(([shopId, shopRows]) => {
            const shop = shops.find((s) => s.id === shopId);
            const shopSubtotal = shopRows.reduce(
              (sum, row) => sum + row.discountedPrice * row.item.quantity,
              0
            );
            return (
              <section key={shopId} className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
                <button
                  onClick={() => {
                    setSelectedShopId(shopId);
                    setActiveTab('shop_detail');
                  }}
                  className="w-full px-4 py-3 border-b border-slate-100 flex items-center space-x-2 text-left hover:bg-slate-50"
                >
                  <Store className="w-5 h-5 text-brand-primary flex-shrink-0" />
                  <span className="flex-1 text-xl font-black leading-tight text-brand-deep">{shop?.name}</span>
                  <span className="text-xs font-bold text-slate-600">Subtotal {formatINR(shopSubtotal)}</span>
                </button>

                {shopRows.map((row) => (
                  <div key={row.item.key} className="p-3.5 flex gap-3 border-b border-slate-100 last:border-b-0">
                    <img
                      src={row.product!.image_url}
                      alt={row.product!.name}
                      className="w-20 h-20 rounded-xl object-cover bg-slate-100 flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-xs font-bold text-slate-800 line-clamp-2">{row.product!.name}</h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">{row.variant!.label}</p>
                        </div>
                        <button
                          onClick={() => removeFromCart(row.item.key)}
                          className="p-1 text-slate-400 hover:text-rose-500 h-fit"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {row.offer ? (
                        <div className="mt-2 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-1.5">
                          <div className="flex items-center text-[10px] font-bold text-emerald-700">
                            <Tag className="w-3 h-3 mr-1" />
                            {row.offer.title} - {row.offer.discount_pct || 0}% OFF
                          </div>
                          <p className="text-[9px] text-emerald-700 mt-0.5">
                            Verified active offer. Valid until {new Date(row.offer.ends_at).toLocaleDateString('en-IN')}
                            {row.offer.minimum_purchase_amount && ` Minimum purchase: ${formatINR(row.offer.minimum_purchase_amount)}.`}
                            {row.offer.eligibility_conditions && ` ${row.offer.eligibility_conditions}`}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-2 text-[10px] text-slate-400">
                          {row.offer ? 'Offer conditions could not be verified for this variety.' : 'No verified offer for this variety.'}
                        </p>
                      )}

                      <div className="mt-2 flex items-end justify-between gap-2">
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            {row.offer && row.originalPrice > row.discountedPrice && (
                              <span className="text-[11px] text-slate-400 line-through">{formatINR(row.originalPrice)}</span>
                            )}
                            <span className="text-sm font-black text-brand-deep">{formatINR(row.discountedPrice)}</span>
                          </div>
                          <p className="text-[9px] text-slate-400">Estimated item price: {formatINR(row.discountedPrice * row.item.quantity)}</p>
                        </div>
                        <div className="flex items-center rounded-xl border border-slate-200 overflow-hidden">
                          <button
                            onClick={() => updateCartQuantity(row.item.key, row.item.quantity - 1)}
                            className="p-2 hover:bg-slate-50"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-bold">{row.item.quantity}</span>
                          <button
                            onClick={() => updateCartQuantity(row.item.key, row.item.quantity + 1)}
                            className="p-2 hover:bg-slate-50"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
        </div>

        <aside className="lg:sticky lg:top-24 h-fit bg-white rounded-2xl border border-slate-100 shadow-card p-4">
          <h2 className="text-sm font-extrabold text-brand-deep mb-3">Price breakdown</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Original subtotal</span>
              <span>{formatINR(originalTotal)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Estimated offer savings</span>
              <span>-{formatINR(estimatedSavings)}</span>
            </div>
          </div>
          <div className="border-t border-slate-200 my-3 pt-3 flex justify-between items-end">
            <div>
              <p className="text-xs text-slate-500">Estimated cost</p>
              <p className="text-lg font-black text-brand-deep">{formatINR(estimatedTotal)}</p>
            </div>
          </div>
          <p className="text-[10px] leading-relaxed text-slate-400">
            Estimated only. Final price and offer eligibility must be confirmed by the shop. No checkout or live pricing is connected.
          </p>
        </aside>
      </div>
    </div>
  );
};
