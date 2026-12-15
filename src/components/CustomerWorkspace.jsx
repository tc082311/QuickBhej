import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  KeyRound,
  MapPin,
  Navigation,
  Package,
  PlusCircle,
  QrCode,
  RefreshCw,
  Search,
  Star,
  Truck,
  XCircle,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  requestPhoneNotificationPermission,
  triggerPhonePopup,
} from '../lib/notifications';
import { buildUpiPaymentUri, getUpiQrImageUrl } from '../lib/upiQr';
import { calculateParcelPricing } from '../lib/pricing';

const generateTrackingCode = () =>
  `QB-${Math.floor(1000 + Math.random() * 9000)}`;

const generateDeliveryPin = () =>
  String(Math.floor(1000 + Math.random() * 9000));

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

const stageProgressPercent = (status) => {
  switch (status) {
    case 'Booked':
      return 20;
    case 'Accepted':
      return 45;
    case 'Picked Up':
      return 70;
    case 'Out for Delivery':
      return 90;
    case 'Delivered':
      return 100;
    case 'Cancelled':
      return 0;
    default:
      return 15;
  }
};

const formatTime = (isoString) => {
  if (!isoString) return null;
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const getRiderJourneyMessage = (parcel) => {
  const rider = parcel.rider_name || 'Rider';
  const speedTag = parcel.delivery_speed === 'Express' ? ' (Express)' : '';
  switch (parcel.status) {
    case 'Accepted':
      return `${rider} ne aapka${speedTag} parcel accept kar liya hai aur pickup location (${parcel.pickup_address}) par pahunch raha hai.`;
    case 'Picked Up':
      return `${rider} ne parcel pickup kar liya hai aur drop location (${parcel.drop_address}) ki taraf nikalne wala hai.`;
    case 'Out for Delivery':
      return `${rider} parcel lekar drop location (${parcel.drop_address}) ki taraf aa raha hai. Delivery PIN ${parcel.delivery_pin} ready rakhein.`;
    case 'Delivered':
      return `Parcel ${rider} dwara safely deliver kar diya gaya hai.`;
    case 'Cancelled':
      return 'Yeh booking customer dwara cancel kar di gayi hai.';
    default:
      return 'Aapke parcel ke liye nearby rider search ho raha hai...';
  }
};

const resolveRiderUpi = (parcel) => {
  if (parcel?.rider_upi_id && String(parcel.rider_upi_id).trim()) {
    return String(parcel.rider_upi_id).trim();
  }
  const digits = String(parcel?.rider_phone || '').replace(/\D/g, '').slice(-10);
  return digits ? `${digits}@upi` : '';
};

export default function CustomerWorkspace({ userProfile }) {
  const [pickupAddress, setPickupAddress] = useState(() => userProfile?.address || '');
  const [dropAddress, setDropAddress] = useState('');
  const [itemNote, setItemNote] = useState('');
  const [weightKg, setWeightKg] = useState('1');
  const [vehicleType, setVehicleType] = useState('Bike');
  const [deliverySpeed, setDeliverySpeed] = useState('Standard'); // 'Standard' | 'Express'

  const [parcels, setParcels] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(Boolean(userProfile?.phone));
  const [bookingLoading, setBookingLoading] = useState(false);
  const [busyParcelId, setBusyParcelId] = useState(null);
  const [ratingDrafts, setRatingDrafts] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleRefreshParcels = useCallback(async () => {
    if (!userProfile?.phone) return;
    setLoadingList(true);
    setErrorMsg('');

    try {
      const { data, error } = await supabase
        .from('parcels')
        .select('*')
        .eq('customer_phone', userProfile.phone)
        .order('created_at', { ascending: false });

      if (error) {
        setErrorMsg(`Parcels load nahi ho sake: ${error.message}`);
      } else {
        setParcels(data || []);
      }
    } finally {
      setLoadingList(false);
    }
  }, [userProfile?.phone]);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialParcels() {
      if (!userProfile?.phone) return;

      const { data, error } = await supabase
        .from('parcels')
        .select('*')
        .eq('customer_phone', userProfile.phone)
        .order('created_at', { ascending: false });

      if (!isMounted) return;

      if (error) {
        setErrorMsg(`Parcels load nahi ho sake: ${error.message}`);
      } else {
        setParcels(data || []);
      }
      setLoadingList(false);
    }

    loadInitialParcels();
    requestPhoneNotificationPermission();

    return () => {
      isMounted = false;
    };
  }, [userProfile?.phone]);

  // Strict customer isolation: only listen to updates for this customer's phone
  useEffect(() => {
    if (!userProfile?.phone) return;

    const channel = supabase
      .channel(`customer-parcels-${userProfile.phone}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'parcels',
          filter: `customer_phone=eq.${userProfile.phone}`,
        },
        (payload) => {
          const updated = payload.new;
          const oldStatus = payload.old?.status;

          setParcels((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );

          if (updated.status && updated.status !== oldStatus) {
            triggerPhonePopup({
              title: `${updated.tracking_code} · ${updated.status}`,
              body: getRiderJourneyMessage(updated),
              tag: `parcel-status-${updated.id}`,
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userProfile?.phone]);

  const pricing = calculateParcelPricing({
    weightKg,
    vehicleType,
    deliverySpeed,
  });

  const handleBookParcel = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!userProfile?.phone) {
      setErrorMsg('Customer phone missing hai. Dobara login karein.');
      return;
    }
    if (!pickupAddress.trim()) {
      setErrorMsg('Kripya pickup address enter karein.');
      return;
    }
    if (!dropAddress.trim()) {
      setErrorMsg('Kripya drop address enter karein.');
      return;
    }

    const parsedWeight = Number(weightKg);
    if (!parsedWeight || parsedWeight <= 0) {
      setErrorMsg('Weight 0 se zyada hona chahiye.');
      return;
    }

    setBookingLoading(true);
    const trackingCode = generateTrackingCode();
    const deliveryPin = generateDeliveryPin();

    const payload = {
      tracking_code: trackingCode,
      customer_id: userProfile?.id || null,
      customer_name: userProfile?.name || 'Customer',
      customer_phone: userProfile.phone,
      pickup_address: pickupAddress.trim(),
      drop_address: dropAddress.trim(),
      item_note: itemNote.trim() || 'Parcel',
      weight_kg: parsedWeight,
      vehicle_type: vehicleType,
      delivery_speed: deliverySpeed,
      fare: pricing.totalFare,
      platform_fee: pricing.platformFee,
      rider_payout: pricing.riderPayout,
      delivery_pin: deliveryPin,
      status: 'Booked',
      payment_method: 'Pending',
      payment_status: 'Pending',
    };

    const { data, error } = await supabase
      .from('parcels')
      .insert(payload)
      .select()
      .single();

    setBookingLoading(false);

    if (error) {
      setErrorMsg(`Booking failed: ${error.message}`);
      return;
    }

    setParcels((prev) => [data, ...prev]);
    setDropAddress('');
    setItemNote('');
    setWeightKg('1');
    setVehicleType('Bike');
    setDeliverySpeed('Standard');
    setSuccessMsg(
      `${data.delivery_speed || 'Standard'} parcel booked! Tracking ID: ${data.tracking_code} · Delivery PIN: ${data.delivery_pin}`
    );
  };

  const handleCancelParcel = async (parcel) => {
    if (parcel.status !== 'Booked') {
      setErrorMsg('Sirf "Booked" status wali parcel booking cancel ki ja sakti hai.');
      return;
    }

    const confirmed = window.confirm(
      `Kya aap booking ${parcel.tracking_code} cancel karna chahte hain?`
    );
    if (!confirmed) return;

    setBusyParcelId(parcel.id);
    setErrorMsg('');
    setSuccessMsg('');

    const { data, error } = await supabase
      .from('parcels')
      .update({ status: 'Cancelled' })
      .eq('id', parcel.id)
      .eq('customer_phone', userProfile.phone)
      .eq('status', 'Booked')
      .select()
      .single();

    setBusyParcelId(null);

    if (error) {
      setErrorMsg(`Booking cancel nahi ho saki: ${error.message}`);
      return;
    }

    setParcels((prev) => prev.map((item) => (item.id === parcel.id ? data : item)));
    setSuccessMsg(`Booking ${data.tracking_code} cancel kar di gayi hai.`);
  };

  const handleSelectPaymentMethod = async (parcel, method) => {
    setBusyParcelId(parcel.id);
    setErrorMsg('');
    setSuccessMsg('');

    const { data, error } = await supabase
      .from('parcels')
      .update({ payment_method: method })
      .eq('id', parcel.id)
      .eq('customer_phone', userProfile.phone)
      .select()
      .single();

    setBusyParcelId(null);

    if (error) {
      setErrorMsg(`Payment mode update nahi ho saka: ${error.message}`);
      return;
    }

    setParcels((prev) => prev.map((item) => (item.id === parcel.id ? data : item)));
    setSuccessMsg(
      method === 'UPI QR'
        ? `${parcel.tracking_code}: PhonePe / GPay se QR scan karke ₹${parcel.fare} pay karein.`
        : `${parcel.tracking_code}: Cash payment selected. Delivery par ₹${parcel.fare} rider ko dein.`
    );
  };

  const handleSubmitRating = async (parcel) => {
    const draft = ratingDrafts[parcel.id] || {};
    const score = Number(draft.score || parcel.rider_rating || 0);
    const note = (draft.note ?? parcel.rating_note ?? '').trim();

    if (score < 1 || score > 5) {
      setErrorMsg('Kripya 1 se 5 stars ke beech rating select karein.');
      return;
    }

    setBusyParcelId(parcel.id);
    setErrorMsg('');
    setSuccessMsg('');

    const { data, error } = await supabase
      .from('parcels')
      .update({
        rider_rating: score,
        rating_note: note,
      })
      .eq('id', parcel.id)
      .eq('customer_phone', userProfile.phone)
      .select()
      .single();

    setBusyParcelId(null);

    if (error) {
      setErrorMsg(`Rating save nahi ho saki: ${error.message}`);
      return;
    }

    setParcels((prev) => prev.map((item) => (item.id === parcel.id ? data : item)));
    setSuccessMsg(`${parcel.tracking_code} ke liye ${score}-star rating save ho gayi!`);
  };

  const filteredParcels = parcels.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.tracking_code?.toLowerCase().includes(q) ||
      p.drop_address?.toLowerCase().includes(q) ||
      p.status?.toLowerCase().includes(q) ||
      p.vehicle_type?.toLowerCase().includes(q) ||
      p.delivery_speed?.toLowerCase().includes(q)
    );
  });

  return (
    <div
      style={{
        maxWidth: '1040px',
        width: '100%',
        margin: '0 auto',
        padding: '20px',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '24px',
        alignItems: 'start',
      }}
    >
      {/* Left: Book a Parcel */}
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
            <PlusCircle size={20} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', color: '#0f172a' }}>Book a Parcel</h2>
            <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
              Instant pickup, speed options &amp; 4-digit PIN
            </p>
          </div>
        </div>

        <form onSubmit={handleBookParcel} style={{ display: 'grid', gap: '12px' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '4px',
              }}
            >
              Pickup Address
            </label>
            <input
              type="text"
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              placeholder="Pickup area, street, city"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
              }}
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '4px',
              }}
            >
              Drop Address
            </label>
            <input
              type="text"
              value={dropAddress}
              onChange={(e) => setDropAddress(e.target.value)}
              placeholder="Receiver address, area, city"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
              }}
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '4px',
              }}
            >
              Parcel Contents / Note
            </label>
            <input
              type="text"
              value={itemNote}
              onChange={(e) => setItemNote(e.target.value)}
              placeholder="Documents, charger, box..."
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#334155',
                  marginBottom: '4px',
                }}
              >
                Vehicle Type
              </label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '14px',
                  backgroundColor: '#ffffff',
                }}
              >
                <option value="Bike">Bike</option>
                <option value="Scooter">Scooter</option>
                <option value="Mini Van">Mini Van</option>
              </select>
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#334155',
                  marginBottom: '4px',
                }}
              >
                Weight (kg)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '14px',
                }}
              />
            </div>
          </div>

          {/* Standard vs Express Speed Selector */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '6px',
              }}
            >
              Delivery Speed
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setDeliverySpeed('Standard')}
                style={{
                  padding: '9px 10px',
                  borderRadius: '10px',
                  border:
                    deliverySpeed === 'Standard'
                      ? '2px solid #059669'
                      : '1px solid #cbd5e1',
                  backgroundColor: deliverySpeed === 'Standard' ? '#ecfdf5' : '#ffffff',
                  color: '#0f172a',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Standard (60–90 min)
              </button>

              <button
                type="button"
                onClick={() => setDeliverySpeed('Express')}
                style={{
                  padding: '9px 10px',
                  borderRadius: '10px',
                  border:
                    deliverySpeed === 'Express'
                      ? '2px solid #d97706'
                      : '1px solid #cbd5e1',
                  backgroundColor: deliverySpeed === 'Express' ? '#fffbeb' : '#ffffff',
                  color: '#0f172a',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                }}
              >
                <Zap size={13} color="#d97706" />
                <span>Express (+₹25)</span>
              </button>
            </div>
          </div>

          {/* Fare Summary */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '10px 14px',
              marginTop: '2px',
              display: 'grid',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', color: '#475569' }}>Estimated Fare</span>
              <strong style={{ fontSize: '18px', color: '#059669' }}>
                ₹{pricing.totalFare}
              </strong>
            </div>
            {pricing.expressFee > 0 && (
              <div style={{ fontSize: '11px', color: '#b45309', fontWeight: 600 }}>
                Includes Express Priority Surcharge (+₹{pricing.expressFee})
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              style={{
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '10px 12px',
                borderRadius: '10px',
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
                padding: '10px 12px',
                borderRadius: '10px',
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

          <button
            type="submit"
            disabled={bookingLoading}
            style={{
              width: '100%',
              padding: '12px 16px',
              borderRadius: '12px',
              border: 'none',
              backgroundColor: '#059669',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '14px',
              cursor: bookingLoading ? 'not-allowed' : 'pointer',
            }}
          >
            {bookingLoading ? 'Booking Parcel...' : 'Confirm & Book Parcel'}
          </button>
        </form>
      </section>

      {/* Right: My Private Parcels, Live Tracker & Payment */}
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
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                backgroundColor: '#f1f5f9',
                color: '#0f172a',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Truck size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', color: '#0f172a' }}>
                My Parcels ({parcels.length})
              </h2>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                Private tracker, UPI QR payment &amp; PIN
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefreshParcels}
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

        <div style={{ position: 'relative', marginBottom: '14px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#64748b',
            }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Tracking ID (QB-...) or drop area"
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
            }}
          />
        </div>

        {loadingList ? (
          <p style={{ fontSize: '13px', color: '#64748b' }}>Loading your parcels...</p>
        ) : filteredParcels.length === 0 ? (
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
            <Package size={24} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
            <div>Abhi koi parcel nahi mila. Left form se pehla parcel book karein.</div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {filteredParcels.map((parcel) => {
              const badge = statusBadgeStyle(parcel.status);
              const progress = stageProgressPercent(parcel.status);
              const updatedClock = formatTime(parcel.location_updated_at);
              const hasCoords =
                parcel.rider_lat !== null &&
                parcel.rider_lat !== undefined &&
                parcel.rider_lng !== null &&
                parcel.rider_lng !== undefined;
              const isBusy = busyParcelId === parcel.id;
              const draftScore =
                ratingDrafts[parcel.id]?.score ?? parcel.rider_rating ?? 0;
              const draftNote =
                ratingDrafts[parcel.id]?.note ?? parcel.rating_note ?? '';
              const effectiveUpi = resolveRiderUpi(parcel);
              const upiLink = buildUpiPaymentUri({
                upiId: effectiveUpi,
                riderName: parcel.rider_name,
                amount: parcel.fare,
                trackingCode: parcel.tracking_code,
              });
              const showPaymentBox =
                parcel.status === 'Out for Delivery' || parcel.status === 'Delivered';

              return (
                <div
                  key={parcel.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '14px',
                    backgroundColor: '#f8fafc',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '8px',
                    }}
                  >
                    <strong style={{ fontSize: '14px', color: '#0f172a' }}>
                      {parcel.tracking_code}{' '}
                      {parcel.delivery_speed === 'Express' && (
                        <span
                          style={{
                            marginLeft: '6px',
                            fontSize: '10px',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            backgroundColor: '#fef3c7',
                            color: '#b45309',
                            fontWeight: 700,
                          }}
                        >
                          Express
                        </span>
                      )}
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

                  {/* Delivery Stage Progress Bar */}
                  <div
                    style={{
                      height: '6px',
                      width: '100%',
                      backgroundColor: '#e2e8f0',
                      borderRadius: '999px',
                      overflow: 'hidden',
                      marginBottom: '10px',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${progress}%`,
                        backgroundColor:
                          parcel.status === 'Cancelled'
                            ? '#ef4444'
                            : parcel.status === 'Delivered'
                            ? '#16a34a'
                            : '#059669',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>

                  <div style={{ fontSize: '12px', color: '#475569', display: 'grid', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={13} color="#059669" />
                      <span>
                        <strong>From:</strong> {parcel.pickup_address}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={13} color="#dc2626" />
                      <span>
                        <strong>To:</strong> {parcel.drop_address}
                      </span>
                    </div>
                  </div>

                  {/* Live Rider Location & Journey Banner */}
                  <div
                    style={{
                      marginTop: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                      color: '#334155',
                      display: 'grid',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        backgroundColor:
                          parcel.status === 'Accepted'
                            ? '#ecfdf5'
                            : parcel.status === 'Cancelled'
                            ? '#fef2f2'
                            : '#f1f5f9',
                        border:
                          parcel.status === 'Accepted'
                            ? '1px solid #a7f3d0'
                            : parcel.status === 'Cancelled'
                            ? '1px solid #fecaca'
                            : '1px solid #e2e8f0',
                        color:
                          parcel.status === 'Accepted'
                            ? '#065f46'
                            : parcel.status === 'Cancelled'
                            ? '#991b1b'
                            : '#0f172a',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        fontWeight: 600,
                      }}
                    >
                      {getRiderJourneyMessage(parcel)}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <Navigation size={13} color="#059669" />
                        <strong>Live Rider:</strong>{' '}
                        {parcel.rider_name
                          ? `${parcel.rider_name}${parcel.rider_phone ? ` (${parcel.rider_phone})` : ''}`
                          : parcel.status === 'Cancelled'
                          ? 'Cancelled'
                          : 'Searching nearby rider...'}
                      </span>

                      {hasCoords && (
                        <a
                          href={`https://www.google.com/maps?q=${parcel.rider_lat},${parcel.rider_lng}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            color: '#059669',
                            fontWeight: 700,
                            textDecoration: 'none',
                          }}
                        >
                          <span>Map</span>
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>

                    <div>
                      <strong>Location:</strong>{' '}
                      {hasCoords
                        ? `${parcel.rider_lat}, ${parcel.rider_lng}${updatedClock ? ` · Updated ${updatedClock}` : ''}`
                        : 'Live coordinates will appear once rider accepts'}
                    </div>
                  </div>

                  {/* Payment Options: Cash or Scan Rider UPI QR */}
                  {showPaymentBox && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '12px',
                        borderRadius: '10px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                        display: 'grid',
                        gap: '8px',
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
                          Pay ₹{parcel.fare} ·{' '}
                          {parcel.payment_status === 'Paid'
                            ? `Paid (${parcel.payment_method})`
                            : 'Payment Pending'}
                        </strong>
                        {parcel.payment_method && parcel.payment_method !== 'Pending' && (
                          <span style={{ fontWeight: 700, color: '#059669' }}>
                            Mode: {parcel.payment_method}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          disabled={isBusy || parcel.payment_status === 'Paid'}
                          onClick={() => handleSelectPaymentMethod(parcel, 'Cash')}
                          style={{
                            flex: 1,
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border:
                              parcel.payment_method === 'Cash'
                                ? '2px solid #059669'
                                : '1px solid #cbd5e1',
                            backgroundColor:
                              parcel.payment_method === 'Cash' ? '#ecfdf5' : '#ffffff',
                            color: '#0f172a',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor:
                              isBusy || parcel.payment_status === 'Paid'
                                ? 'not-allowed'
                                : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          <IndianRupee size={13} />
                          <span>Cash</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || parcel.payment_status === 'Paid'}
                          onClick={() => handleSelectPaymentMethod(parcel, 'UPI QR')}
                          style={{
                            flex: 1,
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border:
                              parcel.payment_method === 'UPI QR'
                                ? '2px solid #059669'
                                : '1px solid #cbd5e1',
                            backgroundColor:
                              parcel.payment_method === 'UPI QR' ? '#ecfdf5' : '#ffffff',
                            color: '#0f172a',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor:
                              isBusy || parcel.payment_status === 'Paid'
                                ? 'not-allowed'
                                : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          <QrCode size={13} />
                          <span>Scan QR / UPI</span>
                        </button>
                      </div>

                      {effectiveUpi && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            paddingTop: '4px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <img
                            src={getUpiQrImageUrl(upiLink)}
                            alt="Scan QR to pay rider via PhonePe or GPay"
                            style={{
                              width: '110px',
                              height: '110px',
                              borderRadius: '8px',
                              border: '1px solid #cbd5e1',
                            }}
                          />
                          <div style={{ display: 'grid', gap: '4px', color: '#334155' }}>
                            <div>
                              <strong>Rider Name:</strong> {parcel.rider_name || 'Rider'}
                            </div>
                            <div>
                              <strong>Rider UPI ID:</strong> {effectiveUpi}
                            </div>
                            <div>
                              <strong>Rider Mobile:</strong> {parcel.rider_phone}
                            </div>
                            <a
                              href={upiLink}
                              style={{
                                display: 'inline-block',
                                marginTop: '4px',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                backgroundColor: '#059669',
                                color: '#ffffff',
                                fontWeight: 700,
                                textDecoration: 'none',
                                width: 'fit-content',
                              }}
                            >
                              Open UPI App (PhonePe / GPay)
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cancel Booking while still Booked */}
                  {parcel.status === 'Booked' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCancelParcel(parcel)}
                      style={{
                        marginTop: '10px',
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        border: '1px solid #fecaca',
                        backgroundColor: '#fef2f2',
                        color: '#b91c1c',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: isBusy ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      <XCircle size={14} />
                      <span>{isBusy ? 'Cancelling...' : 'Cancel Booking'}</span>
                    </button>
                  )}

                  {/* Rider Rating box once Delivered */}
                  {parcel.status === 'Delivered' && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        display: 'grid',
                        gap: '8px',
                        fontSize: '12px',
                      }}
                    >
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>
                        Rate {parcel.rider_name || 'Rider'}
                        {parcel.rider_rating ? ` · Rated ${parcel.rider_rating}/5` : ''}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {[1, 2, 3, 4, 5].map((starVal) => {
                          const active = starVal <= draftScore;
                          return (
                            <button
                              key={starVal}
                              type="button"
                              onClick={() =>
                                setRatingDrafts((prev) => ({
                                  ...prev,
                                  [parcel.id]: { ...prev[parcel.id], score: starVal },
                                }))
                              }
                              style={{
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                padding: '2px',
                              }}
                              aria-label={`${starVal} stars`}
                            >
                              <Star
                                size={18}
                                color={active ? '#f59e0b' : '#cbd5e1'}
                                fill={active ? '#f59e0b' : 'none'}
                              />
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          value={draftNote}
                          onChange={(e) =>
                            setRatingDrafts((prev) => ({
                              ...prev,
                              [parcel.id]: { ...prev[parcel.id], note: e.target.value },
                            }))
                          }
                          placeholder="Optional feedback..."
                          style={{
                            flex: 1,
                            padding: '7px 10px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                          }}
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSubmitRating(parcel)}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: '#0f172a',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {parcel.rider_rating ? 'Update' : 'Submit'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: '10px',
                      paddingTop: '10px',
                      borderTop: '1px solid #e2e8f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '12px',
                      color: '#334155',
                    }}
                  >
                    <span>
                      {parcel.item_note} · {parcel.vehicle_type || 'Bike'} · {parcel.weight_kg} kg ·{' '}
                      <strong>₹{parcel.fare}</strong>
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontWeight: 700,
                        color: '#0f172a',
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
                        padding: '3px 8px',
                        borderRadius: '8px',
                      }}
                    >
                      <KeyRound size={12} />
                      PIN: {parcel.delivery_pin}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}