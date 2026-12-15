export async function registerNotificationWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export async function requestPhoneNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') {
    await registerNotificationWorker();
    return 'granted';
  }
  if (Notification.permission === 'denied') return 'denied';

  const result = await Notification.requestPermission();
  if (result === 'granted') {
    await registerNotificationWorker();
  }
  return result;
}

export function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

export async function triggerPhonePopup({ title, body, tag = 'quickbhej-alert' }) {
  playAlertBeep();

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  try {
    const reg = await navigator.serviceWorker?.getRegistration('/sw.js');
    if (reg && reg.showNotification) {
      await reg.showNotification(title, {
        body,
        tag,
        renotify: true,
        vibrate: [200, 100, 200],
      });
      return true;
    }

    new Notification(title, { body, tag });
    return true;
  } catch {
    return false;
  }
}