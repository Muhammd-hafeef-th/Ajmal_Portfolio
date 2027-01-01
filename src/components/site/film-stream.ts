import Hls from "hls.js/light";

/**
 * Adaptive (HLS) playback with hls.js, for browsers without native HLS. This
 * module, and hls.js with it, is downloaded only when such a visitor presses
 * play. Renditions are capped to the size of the player on screen; a visitor
 * asking to save data starts at the lowest one. Returns a function that
 * stops loading and releases everything, or null when unsupported.
 */
const ESTIMATE_KEY = "film-bandwidth";

/**
 * Where to start. hls.js otherwise assumes 0.5 Mbps and plays the first
 * segment (4 s) in a low rendition, which looks blurry. Use the speed measured
 * during an earlier film in this visit, else the connection's own estimate.
 */
function startEstimate(): number | null {
  try {
    const saved = Number(sessionStorage.getItem(ESTIMATE_KEY));
    if (saved > 0) return Math.min(saved, 20e6); // cached segments inflate the measurement
  } catch {}
  const c = (navigator as Navigator & { connection?: { downlink?: number; effectiveType?: string } }).connection;
  if (!c?.downlink) return null;
  // Browsers report a rounded, conservative downlink; a 4G-class connection manages at least ~2 Mbps.
  return Math.max(c.downlink * 1e6 * 0.8, c.effectiveType === "4g" ? 2e6 : 0);
}

export function attachHls(video: HTMLVideoElement, src: string, onFatal: () => void): (() => void) | null {
  if (!Hls.isSupported()) return null;
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  const estimate = saveData ? null : startEstimate();
  const hls = new Hls({
    capLevelToPlayerSize: true,
    startLevel: saveData ? 0 : -1,
    // A known speed picks the first rendition directly, with no test download at the lowest one.
    ...(estimate ? { abrEwmaDefaultEstimate: estimate, testBandwidth: false } : {}),
    maxBufferLength: 30,
    maxMaxBufferLength: 60,
    backBufferLength: 30,
  });
  let networkRetries = 0;
  let mediaRetries = 0;
  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (!data.fatal) return;
    if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries++ < 2) hls.startLoad();
    else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries++ < 1) hls.recoverMediaError();
    else onFatal(); // the player releases hls.js and plays the MP4 instead
  });
  hls.loadSource(src);
  hls.attachMedia(video);
  return () => {
    // Remember the measured speed, so the next film starts at the right quality.
    try {
      if (hls.bandwidthEstimate > 0 && Number.isFinite(hls.bandwidthEstimate)) sessionStorage.setItem(ESTIMATE_KEY, String(Math.round(hls.bandwidthEstimate)));
    } catch {}
    hls.destroy();
  };
}
