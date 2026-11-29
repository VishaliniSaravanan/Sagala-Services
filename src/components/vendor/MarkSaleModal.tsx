import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { X, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';
import { formatINR } from '../../lib/utils';
import confetti from 'canvas-confetti';

interface MarkSaleModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MarkSaleModal: React.FC<MarkSaleModalProps> = ({ isOpen, onClose }) => {
  const { markSale, currentVendorShopId, offers } = useApp();
  const [amount, setAmount] = useState('');
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [resultMessage, setResultMessage] = useState<{ success: boolean; text: string } | null>(null);

  if (!isOpen) return null;

  const currentShopOffers = offers.filter((o) => o.shop_id === currentVendorShopId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedOffer = currentShopOffers.find((offer) => offer.id === selectedOfferId);
    if (!selectedOffer) return;

    const res = markSale(selectedOffer.coupon_code, parseFloat(amount) || 0);
    setResultMessage({ success: res.success, text: res.message });

    if (res.success) {
      confetti({
        particleCount: 50,
        spread: 70,
        origin: { y: 0.6 }
      });
      setTimeout(() => {
        onClose();
        setAmount('');
        setSelectedOfferId('');
        setResultMessage(null);
      }, 1800);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 overflow-hidden animate-in slide-in-from-bottom duration-200">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="text-base font-extrabold text-brand-deep flex items-center space-x-1.5">
              <Sparkles className="w-4 h-4 text-brand-accent" />
              <span>Mark Confirmed Sale</span>
            </h3>
            <p className="text-xs text-slate-500">Record a confirmed sale</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message Banner */}
        {resultMessage && (
          <div
            className={`p-3 rounded-xl mb-4 text-xs font-semibold flex items-center space-x-2 ${
              resultMessage.success
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {resultMessage.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span>{resultMessage.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {currentShopOffers.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Select Offer</label>
              <select
                required
                value={selectedOfferId}
                onChange={(event) => setSelectedOfferId(event.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                <option value="">Choose an offer</option>
                {currentShopOffers.map((offer) => (
                  <option key={offer.id} value={offer.id}>{offer.title}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Sale Bill Amount (Optional, ₹)
            </label>
            <input
              type="number"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 9499 (Defaults to offer price)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
            />
          </div>


          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-3 bg-brand-primary hover:bg-brand-deep active:scale-95 text-white font-extrabold text-sm rounded-xl shadow-md transition-all flex items-center justify-center space-x-1"
            >
              <span>Confirm & Record Sale</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
