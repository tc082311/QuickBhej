import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Bike,
  CheckCircle2,
  Compass,
  IndianRupee,
  KeyRound,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  QrCode,
  RefreshCw,
  Star,
  Wallet,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  requestPhoneNotificationPermission,
  triggerPhonePopup,
} from '../lib/notifications';
import { buildUpiPaymentUri, getUpiQrImageUrl } from '../lib/upiQr';

const statusBadgeStyle = (status) => {
  switch (status) {
    case 'Delivered':
      return { bg: '#dcfce7', color: '#166534' };
    case 'Out for Delivery':
      return { bg: '#dbeafe', color: '#1d4ed8' };
    case 'Picked Up':
      return { bg: '#fef3c7', color: '#92400e' };
    case 'Accepted':
      return { bg: '#e0e7ff', color: '#3730a3' };
    case 'Cancelled':
      return { bg: '#fee2e2', color: '#991b1b' };
    default:
      return { bg: '#f1f5f9', color: '#0f172a' };
  }
};

const defaultUpiFromPhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  return digits ? `${digits}@upi` : '';
};

export default function RiderWorkspace({ userProfile }) {
  const [availableParcels, setAvailableParcels] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [pinInputs, setPinInputs] = useState({});
  const [liveCoords, setLiveCoords] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('Idle');
  const [upiId, setUpiId] = useState(
    () => userProfile?.upi_id || defaultUpiFromPhone(userProfile?.phone)
  );
  const [savingUpi, setSavingUpi] = useState(false);
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [livePopupBanner, setLivePopupBanner] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleEnableAlerts = async () => {
    const perm = await requestPhoneNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      setSuccessMsg('Phone popup alerts enabled! Nayi booking aate hi notification milega.');
    } else if (perm === 'denied') {
      setErrorMsg(
        'Browser settings me Notifications blocked hain. Please site settings se Allow karein.'
      );
    }
  };

  const handleSaveUpiId = async (e) => {
    e.preventDefault();
    const cleaned = upiId.trim();
    if (!cleaned || !cleaned.includes('@')) {
      setErrorMsg('Kripya valid UPI ID enter karein (jaise name@okicici ya 9876543210@ybl).');
      return;
    }

    setSavingUpi(true);
    setErrorMsg('');
    setSuccessMsg('');

    const { error } = await supabase
      .from('profiles')
      .update({ upi_id: cleaned })
      .eq('phone', userProfile.phone);

    setSavingUpi(false);

    if (error) {
      setErrorMsg(`UPI ID save nahi ho saki: ${error.message}`);
      return;
    }

    setSuccessMsg(`UPI ID (${cleaned}) save ho gayi! Ab customer QR scan karke pay kar payega.`);
  };

  const loadRiderData = useCallback(async () => {
    if (!userProfile?.phone) return;
    setLoading(true);
    setErrorMsg('');

    try {
      const [openRes, mineRes] = await Promise.all([
        supabase
          .from('parcels')
          .select('*')
          .eq('status', 'Booked')
          .is('rider_phone', null)
          .order('created_at', { ascending: false }),
        supabase
          .from('parcels')
          .select('*')
          .eq('rider_phone', userProfile.phone)
          .order('created_at', { ascending: false }),
      ]);

      if (openRes.error) {
        setErrorMsg(`Open bookings load nahi ho sake: ${openRes.error.message}`);
      } else {
        setAvailableParcels(openRes.data || []);
      }

      if (mineRes.error) {
        setErrorMsg(`Rider deliveries load nahi ho sake: ${mineRes.error.message}`);
      } else {
        setMyDeliveries(mineRes.data || []);
      }
    } finally {
      setLoading(false);
    }
  }, [userProfile?.phone]);

  useEffect(() => {
    let isMounted = true;

    async function fetchInitial() {
      if (!userProfile?.phone) return;

      const [openRes, mineRes, profileRes] = await Promise.all([
        supabase
          .from('parcels')
          .select('*')
          .eq('status', 'Booked')
          .is('rider_phone', null)
          .order('created_at', { ascending: false }),
        supabase
          .from('parcels')
          .select('*')
          .eq('rider_phone', userProfile.phone)
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('upi_id')
          .eq('phone', userProfile.phone)
          .maybeSingle(),
      ]);

      if (!isMounted) return;

      if (profileRes.data?.upi_id) {
        setUpiId(profileRes.data.upi_id);
      }

      if (openRes.error) {
        setErrorMsg(`Open bookings load nahi ho sake: ${openRes.error.message}`);
      } else {
        setAvailableParcels(openRes.data || []);
      }

      if (mineRes.error) {
        setErrorMsg(`Rider deliveries load nahi ho sake: ${mineRes.error.message}`);
      } else {
        setMyDeliveries(mineRes.data || []);
      }
      setLoading(false);
    }

    fetchInitial();
    requestPhoneNotificationPermission().then((perm) => {
      if (isMounted) setNotifPermission(perm);
    });

    return () => {
      isMounted = false;
    };
  }, [userProfile?.phone]);

  // Realtime listener:
  // 1) New booking -> notifies nearby online riders
  // 2) Any rider accepts or customer cancels -> immediately removes from all other riders' screens
  useEffect(() => {
    if (!userProfile?.phone) return;

    const channel = supabase
      .channel(`rider-stream-${userProfile.phone}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'parcels',
        },
        (payload) => {
          const newParcel = payload.new;
          if (newParcel.status !== 'Booked' || newParcel.rider_phone) return;

          setAvailableParcels((prev) => {
            if (prev.some((p) => p.id === newParcel.id)) return prev;
            return [newParcel, ...prev];
          });

          setLivePopupBanner(newParcel);
          triggerPhonePopup({
            title: `New Parcel Request · ₹${newParcel.fare}`,
            body: `${newParcel.tracking_code}: ${newParcel.pickup_address} → ${newParcel.drop_address}`,
            tag: `booking-${newParcel.id}`,
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'parcels',
        },
        (payload) => {
          const updated = payload.new;

          // If accepted by ANY rider or cancelled, remove from open pool immediately
          if (updated.status !== 'Booked' || updated.rider_phone) {
            setAvailableParcels((prev) => prev.filter((p) => p.id !== updated.id));
            setLivePopupBanner((curr) => (curr?.id === updated.id ? null : curr));
          }

          // Strict user isolation: only sync My Deliveries belonging to THIS rider
          if (updated.rider_phone === userProfile.phone) {
            setMyDeliveries((prev) => {
              const exists = prev.some((item) => item.id === updated.id);
              if (exists) {
                return prev.map((item) => (item.id === updated.id ? updated : item));
              }
              return [updated, ...prev];
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userProfile?.phone]);

  const activeDeliveries = myDeliveries.filter(
    (p) => p.status !== 'Delivered' && p.status !== 'Cancelled'
  );

  useEffect(() => {
    if (!userProfile?.phone || activeDeliveries.length === 0) return;
    if (!('geolocation' in navigator)) return;

    const activeIds = activeDeliveries.map((item) => item.id);

    const watchId = navigator.geolocation.watchPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const nowIso = new Date().toISOString();

        setLiveCoords({ lat, lng, updatedAt: nowIso });
        setGpsStatus('Live GPS Active');

        const { data } = await supabase
          .from('parcels')
          .update({
            rider_lat: lat,
            rider_lng: lng,
            location_updated_at: nowIso,
          })
          .in('id', activeIds)
          .eq('rider_phone', userProfile.phone)
          .select();

        if (data && data.length > 0) {
          setMyDeliveries((prev) =>
            prev.map((p) => {
              const updated = data.find((d) => d.id === p.id);
              return updated || p;
            })
          );
        }
      },
      () => {
        setGpsStatus('GPS Unavailable (Use Simulate)');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [userProfile?.phone, activeDeliveries.length]);

  const handleSimulateLocationMove = async (parcel) => {
    const baseLat = Number(parcel.rider_lat) || 22.3072;
    const baseLng = Number(parcel.rider_lng) || 73.1812;
    const nextLat = Number((baseLat + 0.0025).toFixed(6));
    const nextLng = Number((baseLng + 0.0032).toFixed(6));
    const nowIso = new Date().toISOString();

    setActionLoadingId(parcel.id);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('parcels')
      .update({
        rider_lat: nextLat,
        rider_lng: nextLng,
        location_updated_at: nowIso,
      })
      .eq('id', parcel.id)
      .eq('rider_phone', userProfile.phone)
      .select()
      .single();

    setActionLoadingId(null);

    if (error) {
      setErrorMsg(`Location update failed: ${error.message}`);
      return;
    }

    setLiveCoords({ lat: nextLat, lng: nextLng, updatedAt: nowIso });
    setGpsStatus('Simulated Movement');
    setMyDeliveries((prev) => prev.map((item) => (item.id === parcel.id ? data : item)));
    setSuccessMsg(`${parcel.tracking_code} live location updated (${nextLat}, ${nextLng}).`);
  };

  // Atomic First-Accept-Wins handler
  const handleAcceptParcel = async (parcel) => {
    if (!userProfile?.phone) {
      setErrorMsg('Rider phone missing hai. Dobara login karein.');
      return;
    }

    const activeUpi = upiId.trim() || defaultUpiFromPhone(userProfile.phone);
    setActionLoadingId(parcel.id);
    setErrorMsg('');
    setSuccessMsg('');

    const initialLat = liveCoords?.lat ?? 22.3072;
    const initialLng = liveCoords?.lng ?? 73.1812;

    const { data, error } = await supabase
      .from('parcels')
      .update({
        status: 'Accepted',
        rider_name: userProfile.name || 'Rider',
        rider_phone: userProfile.phone,
        rider_upi_id: activeUpi,
        rider_lat: initialLat,
        rider_lng: initialLng,
        location_updated_at: new Date().toISOString(),
      })
      .eq('id', parcel.id)
      .eq('status', 'Booked')
      .is('rider_phone', null)
      .select()
      .maybeSingle();

    setActionLoadingId(null);

    if (error) {
      setErrorMsg(`Accept nahi ho saka: ${error.message}`);
      return;
    }

    // Another rider accepted milliseconds earlier
    if (!data) {
      setAvailableParcels((prev) => prev.filter((item) => item.id !== parcel.id));
      if (livePopupBanner?.id === parcel.id) setLivePopupBanner(null);
      setErrorMsg(
        `Booking ${parcel.tracking_code} kisi aur rider ne pehle accept kar li hai.`
      );
      return;
    }

    setAvailableParcels((prev) => prev.filter((item) => item.id !== parcel.id));
    setMyDeliveries((prev) => {
      if (prev.some((item) => item.id === data.id)) return prev;
      return [data, ...prev];
    });
    if (livePopupBanner?.id === parcel.id) {
      setLivePopupBanner(null);
    }
    setSuccessMsg(`Parcel ${data.tracking_code} accept ho gaya! Pickup location ki taraf niklein.`);
  };

  const handleUpdateStatus = async (parcel, nextStatus) => {
    setActionLoadingId(parcel.id);
    setErrorMsg('');
    setSuccessMsg('');

    const { data, error } = await supabase
      .from('parcels')
      .update({
        status: nextStatus,
        location_updated_at: new Date().toISOString(),
      })
      .eq('id', parcel.id)
      .eq('rider_phone', userProfile.phone)
      .select()
      .single();

    setActionLoadingId(null);

    if (error) {
      setErrorMsg(`Status update failed: ${error.message}`);
      return;
    }

    setMyDeliveries((prev) => prev.map((item) => (item.id === parcel.id ? data : item)));
    setSuccessMsg(`${data.tracking_code} ka status ab "${nextStatus}" hai.`);
  };

  const handleVerifyPinAndDeliver = async (parcel) => {
    const enteredPin = (pinInputs[parcel.id] || '').trim();
    setErrorMsg('');
    setSuccessMsg('');

    if (enteredPin.length !== 4) {
      setErrorMsg('Customer se mila 4-digit delivery PIN enter karein.');
      return;
    }

    if (enteredPin !== String(parcel.delivery_pin)) {
      setErrorMsg(`Galat PIN (${enteredPin})! Customer se sahi 4-digit PIN poochhein.`);
      return;
    }

    setActionLoadingId(parcel.id);

    const { data, error } = await supabase
      .from('parcels')
      .update({
        status: 'Delivered',
        location_updated_at: new Date().toISOString(),
      })
      .eq('id', parcel.id)
      .eq('rider_phone', userProfile.phone)
      .select()
      .single();

    setActionLoadingId(null);

    if (error) {
      setErrorMsg(`Delivery complete nahi ho saki: ${error.message}`);
      return;
    }

    setMyDeliveries((prev) => prev.map((item) => (item.id === parcel.id ? data : item)));
    setPinInputs((prev) => ({ ...prev, [parcel.id]: '' }));
    setSuccessMsg(
      `Parcel ${data.tracking_code} deliver ho gaya! Customer se ₹${data.fare} Cash ya UPI QR par collect karein.`
    );
  };

  const handleConfirmPaymentReceived = async (parcel, method) => {
    setActionLoadingId(parcel.id);
    setErrorMsg('');
    setSuccessMsg('');

    const { data, error } = await supabase
      .from('parcels')
      .update({
        payment_method: method,
        payment_status: 'Paid',
      })
      .eq('id', parcel.id)
      .eq('rider_phone', userProfile.phone)
      .select()
      .single();

    setActionLoadingId(null);

    if (error) {
      setErrorMsg(`Payment confirm nahi ho saka: ${error.message}`);
      return;
    }

    setMyDeliveries((prev) => prev.map((item) => (item.id === parcel.id ? data : item)));
    setSuccessMsg(`${parcel.tracking_code} ka ₹${data.fare} (${method}) payment confirm ho gaya!`);
  };

  const completedDeliveries = myDeliveries.filter((p) => p.status === 'Delivered');
  const totalEarnings = completedDeliveries.reduce(
    (sum, p) => sum + (Number(p.fare) || 0),
    0
  );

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
      {/* Top Stats Bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>Open Requests</div>
            <strong style={{ fontSize: '22px', color: '#0f172a' }}>
              {availableParcels.length}
            </strong>
          </div>
          <Bike size={22} color="#059669" />
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>My Active Rides</div>
            <strong style={{ fontSize: '22px', color: '#1d4ed8' }}>
              {activeDeliveries.length}
            </strong>
          </div>
          <Navigation size={22} color="#1d4ed8" />
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>My Earnings</div>
            <strong style={{ fontSize: '22px', color: '#059669' }}>
              {completedDeliveries.length} · ₹{totalEarnings}
            </strong>
          </div>
          <Wallet size={22} color="#059669" />
        </div>
      </div>

      {/* Rider Payout Details: Mobile Number + UPI ID + QR Preview */}
      <form
        onSubmit={handleSaveUpiId}
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '14px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
          <QrCode size={18} color="#059669" />
          <div>
            <strong style={{ color: '#0f172a' }}>Rider Payout &amp; UPI QR</strong>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Mobile: <strong>{userProfile?.phone}</strong> · Name:{' '}
              <strong>{userProfile?.name}</strong>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="yourname@okicici"
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
              minWidth: '200px',
            }}
          />
          <button
            type="submit"
            disabled={savingUpi}
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#059669',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '12px',
              cursor: savingUpi ? 'not-allowed' : 'pointer',
            }}
          >
            {savingUpi ? 'Saving...' : 'Save UPI ID'}
          </button>
        </div>
      </form>

      {/* Live GPS & Phone Notification Strip */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '12px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          fontSize: '12px',
          color: '#334155',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Compass size={16} color="#059669" />
          <span>
            <strong>Rider Live Location:</strong>{' '}
            {liveCoords
              ? `${liveCoords.lat}, ${liveCoords.lng}`
              : 'Waiting for active ride / GPS fix'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              padding: '4px 10px',
              borderRadius: '999px',
              backgroundColor: '#ecfdf5',
              color: '#065f46',
              fontWeight: 700,
            }}
          >
            {gpsStatus}
          </span>

          {notifPermission !== 'granted' ? (
            <button
              type="button"
              onClick={handleEnableAlerts}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 12px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              <Bell size={13} />
              <span>Enable Phone Alerts</span>
            </button>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: '#dbeafe',
                color: '#1d4ed8',
                fontWeight: 700,
              }}
            >
              <Bell size={12} />
              <span>Phone Alerts ON</span>
            </span>
          )}
        </div>
      </div>

      {/* Live Incoming Parcel Popup Banner */}
      {livePopupBanner && (
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            borderRadius: '16px',
            padding: '16px 18px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.2)',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '11px',
                textTransform: 'uppercase',
                color: '#34d399',
                fontWeight: 700,
              }}
            >
              New Parcel Booking Alert
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, marginTop: '2px' }}>
              {livePopupBanner.tracking_code} · ₹{livePopupBanner.fare} (
              {livePopupBanner.vehicle_type || 'Bike'})
            </div>
            <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }}>
              {livePopupBanner.pickup_address} → {livePopupBanner.drop_address}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => handleAcceptParcel(livePopupBanner)}
              style={{
                padding: '9px 14px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#10b981',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Accept Now
            </button>
            <button
              type="button"
              onClick={() => setLivePopupBanner(null)}
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                border: '1px solid #334155',
                backgroundColor: 'transparent',
                color: '#cbd5e1',
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            padding: '12px 14px',
            borderRadius: '12px',
            fontSize: '13px',
          }}
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            padding: '12px 14px',
            borderRadius: '12px',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '24px',
          alignItems: 'start',
        }}
      >
        {/* Left: Available Pickup Requests */}
        <section
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '20px',
            padding: '22px',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', color: '#0f172a' }}>
                Available Bookings ({availableParcels.length})
              </h2>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                First rider to accept locks the ride
              </p>
            </div>

            <button
              type="button"
              onClick={loadRiderData}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          </div>

          {loading ? (
            <p style={{ fontSize: '13px', color: '#64748b' }}>Loading available parcels...</p>
          ) : availableParcels.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '28px 16px',
                border: '1px dashed #cbd5e1',
                borderRadius: '14px',
                color: '#64748b',
                fontSize: '13px',
              }}
            >
              Abhi koi naya &quot;Booked&quot; parcel available nahi hai.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {availableParcels.map((parcel) => (
                <div
                  key={parcel.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '14px',
                    backgroundColor: '#f8fafc',
                    display: 'grid',
                    gap: '10px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ fontSize: '14px', color: '#0f172a' }}>
                      {parcel.tracking_code} · {parcel.vehicle_type || 'Bike'}
                    </strong>
                    <strong style={{ fontSize: '16px', color: '#059669' }}>₹{parcel.fare}</strong>
                  </div>

                  <div style={{ fontSize: '12px', color: '#475569', display: 'grid', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={13} color="#059669" />
                      <span>
                        <strong>Pickup:</strong> {parcel.pickup_address}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={13} color="#dc2626" />
                      <span>
                        <strong>Drop:</strong> {parcel.drop_address}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Phone size={13} color="#64748b" />
                      <span>
                        {parcel.customer_name} ({parcel.customer_phone}) · {parcel.item_note} (
                        {parcel.weight_kg} kg)
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={actionLoadingId === parcel.id}
                    onClick={() => handleAcceptParcel(parcel)}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: '#0f172a',
                      color: '#ffffff',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: actionLoadingId === parcel.id ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {actionLoadingId === parcel.id ? 'Accepting...' : 'Accept Parcel Ride'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: My Private Deliveries, PIN Verification & QR Payment Collection */}
        <section
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '20px',
            padding: '22px',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                backgroundColor: '#ecfdf5',
                color: '#059669',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <PackageCheck size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', color: '#0f172a' }}>
                My Deliveries ({myDeliveries.length})
              </h2>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                Private rider rides, PIN verification &amp; UPI QR
              </p>
            </div>
          </div>

          {myDeliveries.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '28px 16px',
                border: '1px dashed #cbd5e1',
                borderRadius: '14px',
                color: '#64748b',
                fontSize: '13px',
              }}
            >
              Left side se koi parcel accept karein, woh sirf aapke panel me yahan dikhega.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {myDeliveries.map((parcel) => {
                const badge = statusBadgeStyle(parcel.status);
                const isBusy = actionLoadingId === parcel.id;
                const isActive =
                  parcel.status !== 'Delivered' && parcel.status !== 'Cancelled';
                const rideUpi =
                  parcel.rider_upi_id || upiId.trim() || defaultUpiFromPhone(userProfile?.phone);
                const upiUri = buildUpiPaymentUri({
                  upiId: rideUpi,
                  riderName: userProfile?.name || parcel.rider_name,
                  amount: parcel.fare,
                  trackingCode: parcel.tracking_code,
                });
                const showQrSection =
                  parcel.status === 'Out for Delivery' || parcel.status === 'Delivered';

                return (
                  <div
                    key={parcel.id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '14px',
                      padding: '14px',
                      backgroundColor: '#f8fafc',
                      display: 'grid',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong style={{ fontSize: '14px', color: '#0f172a' }}>
                        {parcel.tracking_code} · ₹{parcel.fare}
                      </strong>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '4px 10px',
                          borderRadius: '999px',
                          backgroundColor: badge.bg,
                          color: badge.color,
                        }}
                      >
                        {parcel.status}
                      </span>
                    </div>

                    <div style={{ fontSize: '12px', color: '#475569', display: 'grid', gap: '4px' }}>
                      <div>
                        <strong>Pickup:</strong> {parcel.pickup_address}
                      </div>
                      <div>
                        <strong>Drop:</strong> {parcel.drop_address}
                      </div>
                      <div>
                        <strong>Customer:</strong> {parcel.customer_name} ({parcel.customer_phone})
                      </div>
                      <div>
                        <strong>Live Coords:</strong>{' '}
                        {parcel.rider_lat && parcel.rider_lng
                          ? `${parcel.rider_lat}, ${parcel.rider_lng}`
                          : 'Pending'}
                      </div>
                      {parcel.rider_rating && (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            color: '#92400e',
                            fontWeight: 600,
                            marginTop: '2px',
                          }}
                        >
                          <Star size={13} color="#f59e0b" fill="#f59e0b" />
                          <span>
                            Customer Rating: {parcel.rider_rating}/5
                            {parcel.rating_note ? ` — "${parcel.rating_note}"` : ''}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Rider QR Code & Payment Collection Box */}
                    {showQrSection && (
                      <div
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '12px',
                          display: 'grid',
                          gap: '8px',
                          fontSize: '12px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <strong style={{ color: '#0f172a' }}>
                            Collect ₹{parcel.fare} ·{' '}
                            {parcel.payment_status === 'Paid'
                              ? `Paid (${parcel.payment_method})`
                              : 'Payment Pending'}
                          </strong>
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor:
                                parcel.payment_status === 'Paid' ? '#dcfce7' : '#fef3c7',
                              color:
                                parcel.payment_status === 'Paid' ? '#166534' : '#92400e',
                            }}
                          >
                            {parcel.payment_status === 'Paid' ? 'PAID' : 'UNPAID'}
                          </span>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <img
                            src={getUpiQrImageUrl(upiUri)}
                            alt="Rider UPI QR"
                            style={{
                              width: '104px',
                              height: '104px',
                              borderRadius: '8px',
                              border: '1px solid #e2e8f0',
                            }}
                          />
                          <div style={{ display: 'grid', gap: '4px', color: '#334155' }}>
                            <div>
                              <strong>Rider:</strong> {userProfile?.name}
                            </div>
                            <div>
                              <strong>Mobile:</strong> {userProfile?.phone}
                            </div>
                            <div>
                              <strong>UPI ID:</strong> {rideUpi}
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              Customer PhonePe / GPay se scan karke pay kar sakta hai
                            </div>
                          </div>
                        </div>

                        {parcel.status === 'Delivered' && parcel.payment_status !== 'Paid' && (
                          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirmPaymentReceived(parcel, 'Cash')}
                              style={{
                                flex: 1,
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#0f172a',
                                fontWeight: 700,
                                fontSize: '12px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                              }}
                            >
                              <IndianRupee size={13} />
                              <span>Cash Received</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirmPaymentReceived(parcel, 'UPI QR')}
                              style={{
                                flex: 1,
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor: '#059669',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '12px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '5px',
                              }}
                            >
                              <QrCode size={13} />
                              <span>UPI Received</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {isActive && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSimulateLocationMove(parcel)}
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#0f172a',
                          fontWeight: 600,
                          fontSize: '12px',
                          cursor: isBusy ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Simulate Live Location Step
                      </button>
                    )}

                    {parcel.status === 'Accepted' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(parcel, 'Picked Up')}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: '#d97706',
                          color: '#ffffff',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: isBusy ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {isBusy ? 'Updating...' : 'Mark as Picked Up'}
                      </button>
                    )}

                    {parcel.status === 'Picked Up' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(parcel, 'Out for Delivery')}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: '#1d4ed8',
                          color: '#ffffff',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: isBusy ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {isBusy ? 'Updating...' : 'Start Out for Delivery'}
                      </button>
                    )}

                    {parcel.status === 'Out for Delivery' && (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <div style={{ position: 'relative', flex: 1 }}>
                          <KeyRound
                            size={14}
                            style={{
                              position: 'absolute',
                              left: '10px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              color: '#64748b',
                            }}
                          />
                          <input
                            type="text"
                            maxLength={4}
                            value={pinInputs[parcel.id] || ''}
                            onChange={(e) =>
                              setPinInputs((prev) => ({
                                ...prev,
                                [parcel.id]: e.target.value.replace(/\D/g, ''),
                              }))
                            }
                            placeholder="Enter 4-digit PIN"
                            style={{
                              width: '100%',
                              padding: '9px 10px 9px 32px',
                              borderRadius: '10px',
                              border: '1px solid #cbd5e1',
                              fontSize: '13px',
                              fontWeight: 700,
                            }}
                          />
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleVerifyPinAndDeliver(parcel)}
                          style={{
                            padding: '9px 14px',
                            borderRadius: '10px',
                            border: 'none',
                            backgroundColor: '#059669',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '13px',
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {isBusy ? 'Verifying...' : 'Complete Delivery'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}