export function buildUpiPaymentUri({ upiId, riderName, amount, trackingCode }) {
  const cleanPa = String(upiId || '').trim();
  const cleanPn = String(riderName || 'QuickBhej Rider').trim();
  const cleanAm = Number(amount || 0).toFixed(2);
  const note = `QuickBhej ${trackingCode || 'Parcel'}`;

  const params = new URLSearchParams({
    pa: cleanPa,
    pn: cleanPn,
    am: cleanAm,
    cu: 'INR',
    tn: note,
  });

  return `upi://pay?${params.toString()}`;
}

export function getUpiQrImageUrl(upiUri) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(
    upiUri
  )}`;
}