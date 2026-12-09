import React, { useEffect, useState } from 'react';
import { CheckCircle, RefreshCw, Store } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface PendingVendor {
  id: string;
  name: string;
  phone: string | null;
  vendor_approved: boolean;
}

export const VendorApprovalsPanel: React.FC = () => {
  const [vendors, setVendors] = useState<PendingVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyVendorId, setBusyVendorId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const loadVendors = async () => {
    if (!supabase) {
      setLoading(false);
      setMessage('Supabase authentication is not configured.');
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, phone, vendor_approved')
      .eq('role', 'vendor')
      .eq('vendor_approved', false)
      .order('name');
    setLoading(false);
    if (error) {
      setMessage('Could not load vendor approval requests.');
      return;
    }
    setVendors(data || []);
    setMessage('');
  };

  useEffect(() => {
    void loadVendors();
  }, []);

  const approveVendor = async (vendorId: string) => {
    if (!supabase) return;
    setBusyVendorId(vendorId);
    setMessage('');
    const { error } = await supabase.rpc('admin_set_vendor_approval', {
      p_vendor_id: vendorId,
      p_approved: true
    });
    setBusyVendorId(null);
    if (error) {
      setMessage('Could not approve this vendor. Confirm that you are signed in as an admin.');
      return;
    }
    setVendors((current) => current.filter((vendor) => vendor.id !== vendorId));
    setMessage('Vendor access approved.');
  };

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
      <div className="mb-3 flex items-center justify-between gap-2 font-extrabold text-sm text-amber-900">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4" />
          <span>Vendor account approvals</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadVendors();
          }}
          disabled={loading}
          className="rounded-lg border border-amber-300 bg-white p-1.5 text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          aria-label="Refresh pending vendors"
          title="Refresh pending vendors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {loading ? (
        <p className="text-sm text-amber-800">Loading approval requests…</p>
      ) : vendors.length === 0 ? (
        <p className="text-sm text-amber-800">No pending vendor accounts.</p>
      ) : (
        <div className="space-y-2">
          {vendors.map((vendor) => (
            <div key={vendor.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3">
              <div>
                <p className="text-sm font-bold text-slate-800">{vendor.name}</p>
                {vendor.phone && <p className="text-xs text-slate-500">{vendor.phone}</p>}
              </div>
              <button
                type="button"
                disabled={busyVendorId !== null}
                onClick={() => void approveVendor(vendor.id)}
                className="flex items-center gap-1.5 rounded-lg bg-brand-teal px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                <CheckCircle className="h-4 w-4" />
                {busyVendorId === vendor.id ? 'Approving…' : 'Approve vendor'}
              </button>
            </div>
          ))}
        </div>
      )}
      {message && <p role="status" className="mt-3 text-sm text-amber-900">{message}</p>}
    </section>
  );
};
