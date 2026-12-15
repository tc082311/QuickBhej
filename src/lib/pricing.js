export const PLATFORM_COMMISSION_RATE = 0.15; // 15% platform commission
export const EXPRESS_SURCHARGE = 25; // ₹25 extra for Express 30-min delivery
export const MIN_RIDER_WALLET_BALANCE = 50; // Minimum ₹50 required to accept new rides

export function calculateParcelPricing({
  weightKg = 1,
  vehicleType = 'Bike',
  deliverySpeed = 'Standard',
}) {
  const w = Math.max(0.5, Number(weightKg) || 1);
  const baseMap = {
    Bike: 39,
    Scooter: 45,
    'Mini Van': 99,
  };

  const base = baseMap[vehicleType] ?? 39;
  const extraWeightFee = Math.max(0, Math.ceil(w - 1)) * 15;
  const expressFee = deliverySpeed === 'Express' ? EXPRESS_SURCHARGE : 0;

  const totalFare = base + extraWeightFee + expressFee;
  const platformFee = Math.round(totalFare * PLATFORM_COMMISSION_RATE);
  const riderPayout = Math.max(0, totalFare - platformFee);

  return {
    totalFare,
    platformFee,
    riderPayout,
    expressFee,
  };
}