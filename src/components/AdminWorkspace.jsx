import { useEffect, useState } from 'react';
import { IndianRupee, Package, RefreshCw, TrendingUp, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { calculateParcelPricing } from '../lib/pricing';

export default function AdminWorkspace() {
  const [parcels, setParcels] = useState([]);
  const [riders, setRiders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function initLoad() {
      const [parcelRes, riderRes] = await Promise.all([
        supabase.from('parcels').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('*').eq('role', 'rider'),
      ]);

      if (!active) return;

      setParcels(parcelRes.data || []);
      setRiders(riderRes.data || []);
      setLoading(false);
    }

    initLoad();

    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    const [parcelRes, riderRes] = await Promise.all([
      supabase.from('parcels').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').eq('role', 'rider'),
    ]);

    setParcels(parcelRes.data || []);
    setRiders(riderRes.data || []);
    setLoading(false);
  };

  const delivered = parcels.filter((p) => p.status === 'Delivered');
  const totalGmv = delivered.reduce((sum, p) => sum + (Number(p.fare) || 0), 0);
  const netCommission = delivered.reduce((sum, p) => {
    const fee =
      Number(p.platform_fee) ||
      calculateParcelPricing({
        weightKg: p.weight_kg,
        vehicleType: p.vehicle_type,
        deliverySpeed: p.delivery_speed,
      }).platformFee;
    return sum + fee;
  }, 0);

  return (
    <div
      style={{
        maxWidth: '1080px',
        width: '100%',
        margin: '0 auto',
        padding: '20px',
        display: 'grid',
        gap: '20px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', color: '#0f172a' }}>
            QuickBhej Business &amp; Revenue Overview
          </h2>
          <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
            Live GMV, 15% platform commission &amp; rider fleet wallets
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '10px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            fontWeight: 700,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Business KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px',
        }}
      >
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            borderRadius: '16px',
            padding: '18px',
          }}
        >
          <div style={{ fontSize: '12px', color: '#94a3b8' }}>Your Net Profit (15% Fee)</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#34d399', marginTop: '4px' }}>
            ₹{netCommission}
          </div>
          <TrendingUp size={18} color="#34d399" style={{ marginTop: '6px' }} />
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '18px',
          }}
        >
          <div style={{ fontSize: '12px', color: '#64748b' }}>Total Delivered GMV</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            ₹{totalGmv}
          </div>
          <IndianRupee size={18} color="#059669" style={{ marginTop: '6px' }} />
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '18px',
          }}
        >
          <div style={{ fontSize: '12px', color: '#64748b' }}>Delivered / Total Orders</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {delivered.length} / {parcels.length}
          </div>
          <Package size={18} color="#1d4ed8" style={{ marginTop: '6px' }} />
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '18px',
          }}
        >
          <div style={{ fontSize: '12px', color: '#64748b' }}>Registered Riders</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
            {riders.length}
          </div>
          <Users size={18} color="#d97706" style={{ marginTop: '6px' }} />
        </div>
      </div>

      {/* Order Revenue Ledger */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '18px',
          padding: '18px',
          overflowX: 'auto',
        }}
      >
        <h3 style={{ margin: '0 0 12px', fontSize: '16px', color: '#0f172a' }}>
          Order Revenue Ledger
        </h3>
        {loading ? (
          <p style={{ fontSize: '13px', color: '#64748b' }}>Loading ledger...</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                <th style={{ padding: '8px' }}>Tracking</th>
                <th style={{ padding: '8px' }}>Speed</th>
                <th style={{ padding: '8px' }}>Status</th>
                <th style={{ padding: '8px' }}>Total Fare</th>
                <th style={{ padding: '8px' }}>Your Fee (15%)</th>
                <th style={{ padding: '8px' }}>Rider Payout</th>
                <th style={{ padding: '8px' }}>Payment</th>
              </tr>
            </thead>
            <tbody>
              {parcels.map((p) => {
                const split = calculateParcelPricing({
                  weightKg: p.weight_kg,
                  vehicleType: p.vehicle_type,
                  deliverySpeed: p.delivery_speed,
                });
                const fee = Number(p.platform_fee) || split.platformFee;
                const payout = Number(p.rider_payout) || split.riderPayout;

                return (
                  <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px', fontWeight: 700 }}>{p.tracking_code}</td>
                    <td style={{ padding: '8px' }}>{p.delivery_speed || 'Standard'}</td>
                    <td style={{ padding: '8px' }}>{p.status}</td>
                    <td style={{ padding: '8px', fontWeight: 700 }}>₹{p.fare}</td>
                    <td style={{ padding: '8px', color: '#059669', fontWeight: 700 }}>₹{fee}</td>
                    <td style={{ padding: '8px' }}>₹{payout}</td>
                    <td style={{ padding: '8px' }}>
                      {p.payment_status || 'Pending'} ({p.payment_method || 'Pending'})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}