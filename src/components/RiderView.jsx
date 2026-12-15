/*import { useState } from 'react';
import {
  Bike,
  Check,
  X,
  KeyRound,
  PackageCheck,
  Wallet,
  MapPin,
  Banknote,
  Smartphone,
} from 'lucide-react';

function PickupPinForm({ expectedPin, onVerifyPickupPin }) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (pinInput.trim() !== String(expectedPin)) {
      setPinError(`Galat PIN. Customer ka PIN ${expectedPin} check karein.`);
      return;
    }
    setPinError('');
    onVerifyPickupPin();
  };

  return (
    <form
      onSubmit={handlePinSubmit}
      className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 space-y-3"
    >
      <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
        <KeyRound className="w-4 h-4 text-amber-700" />
        <span>Enter Customer&apos;s 4-Digit Pickup PIN</span>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          maxLength={4}
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value)}
          placeholder="4-digit PIN"
          className="flex-1 px-3 py-2 text-sm font-mono tracking-widest bg-white border border-amber-300 rounded-xl focus:outline-none focus:border-amber-600"
        />
        <button
          type="submit"
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl cursor-pointer"
        >
          Verify Pickup
        </button>
      </div>

      {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}
    </form>
  );
}

export default function RiderView({
  activeOrder,
  earnings,
  onAcceptOrder,
  onDeclineOrder,
  onVerifyPickupPin,
  onMarkDelivered,
  onCollectPayment,
}) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-5">
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              Rider App
            </span>
            <h2 className="text-lg font-bold text-slate-900 mt-1">
              Deliveries & Earnings
            </h2>
          </div>

          <div className="bg-slate-900 text-white px-3.5 py-2 rounded-xl text-right">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center justify-end gap-1">
              <Wallet className="w-3 h-3 text-amber-400" /> Today&apos;s Earnings
            </p>
            <p className="text-sm font-bold text-amber-400">₹{earnings}</p>
          </div>
        </div>

        {!activeOrder ? (
          <div className="border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-2 bg-slate-50/60">
            <div className="w-11 h-11 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center mx-auto">
              <Bike className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">No Active Parcel Request</p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Customer View se order book karte hi yahan live delivery request aur 4-digit PIN verification aayega.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Order #{activeOrder.id} · <span className="text-amber-700">₹{activeOrder.fare}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {activeOrder.vehicleName} · {activeOrder.distanceKm} km · {activeOrder.parcelType}
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                {activeOrder.status}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-500">Pickup: </span>
                  <span className="font-semibold text-slate-900">{activeOrder.pickup}</span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-slate-500">Drop: </span>
                  <span className="font-semibold text-slate-900">{activeOrder.drop}</span>
                </div>
              </div>
            </div>

            {activeOrder.status === 'REQUESTED' && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onDeclineOrder}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" /> Decline
                </button>
                <button
                  type="button"
                  onClick={onAcceptOrder}
                  className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Accept Order
                </button>
              </div>
            )}

            {activeOrder.status === 'ACCEPTED' && (
              <PickupPinForm
                key={`${activeOrder.id}-${activeOrder.status}`}
                expectedPin={activeOrder.pickupPin}
                onVerifyPickupPin={onVerifyPickupPin}
              />
            )}

            {activeOrder.status === 'PICKED_UP' && (
              <div className="space-y-3 bg-blue-50/70 border border-blue-200 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-blue-950">In Transit to Drop</span>
                  <span className="font-mono font-bold text-blue-800">
                    {activeOrder.liveProgress ?? 40}%
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onMarkDelivered}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <PackageCheck className="w-4 h-4" /> Mark Parcel Delivered
                </button>
              </div>
            )}

            {activeOrder.status === 'DELIVERED' && !activeOrder.paid && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-bold text-slate-900">
                  Collect Fare (₹{activeOrder.fare})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onCollectPayment('Cash')}
                    className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Banknote className="w-3.5 h-3.5" /> Cash Collected
                  </button>
                  <button
                    type="button"
                    onClick={() => onCollectPayment('UPI')}
                    className="py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" /> UPI Collected
                  </button>
                </div>
              </div>
            )}

            {activeOrder.paid && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3.5 text-xs font-semibold">
                Payment settled via {activeOrder.paymentMethod} (+₹{activeOrder.fare} added to earnings).
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
*/