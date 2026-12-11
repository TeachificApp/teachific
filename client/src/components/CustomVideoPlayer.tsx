/**
 * CustomVideoPlayer — branded HTML5 player for videos hosted by Course360.
 *
 * Look and feel:
 *  - Large round play button in the theme color, with a soft pulsing halo
 *    before the first play and the video length shown underneath
 *  - Controls float over the video on a dark gradient instead of a solid bar
 *  - Theme-colored progress fill, scrubber knob, volume fill, active menu items
 *    and play/pause button; every other icon is white and lights up in the
 *    theme color on hover
 *  - Hover time preview over the progress bar, buffering spinner, replay state
 *  - Back/forward 10s, volume slider, playback speed, picture-in-picture,
 *    fullscreen (double-click also toggles fullscreen)
 *  - Controls and cursor auto-hide after a few seconds while playing
 *  - Keyboard (when the player has focus): Space/K play, ←/J −10s, →/L +10s,
 *    ↑/↓ volume, M mute, F fullscreen
 *
 * The color comes from the `playerColor` prop (any CSS color). Default teal.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export const DEFAULT_PLAYER_COLOR = "#00b4b4";

/** True when a URL points straight at a video file we can play ourselves. */
export function isDirectVideoUrl(url: string | null | undefined): boolean {
  return !!url && /\.(mp4|webm|ogg|ogv|mov|m4v)([?#]|$)/i.test(url);
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || isNaN(seconds) || seconds < 0) return "0:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Styles that can't be expressed with inline styles (range thumbs, keyframes).
// Everything reads the theme color from the --vp-color custom property.
const PLAYER_CSS = `
.c360-vp { container-type: inline-size; --vp-color: ${DEFAULT_PLAYER_COLOR}; }
.c360-vp:focus-visible { outline: 3px solid var(--vp-color); outline-offset: 2px; }
.c360-vp .vp-btn { display:flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:8px; color:#fff; flex-shrink:0; transition: background-color .15s, color .15s, transform .15s; }
.c360-vp .vp-btn:hover { background: color-mix(in srgb, var(--vp-color) 85%, transparent); }
.c360-vp .vp-btn:focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
.c360-vp .vp-btn-primary { background: var(--vp-color); }
.c360-vp .vp-btn-primary:hover { background: color-mix(in srgb, var(--vp-color) 85%, #fff); transform: scale(1.05); }
.c360-vp .vp-big { background: var(--vp-color); box-shadow: 0 12px 32px rgba(0,0,0,.35); transition: transform .2s ease, box-shadow .2s ease, background-color .2s; }
.c360-vp .vp-big:hover { transform: scale(1.08); background: color-mix(in srgb, var(--vp-color) 88%, #fff); box-shadow: 0 16px 40px rgba(0,0,0,.45); }
.c360-vp .vp-halo { position:absolute; inset:0; border-radius:9999px; background: var(--vp-color); opacity:.45; animation: c360-vp-pulse 2.2s ease-out infinite; pointer-events:none; }
@keyframes c360-vp-pulse { 0% { transform: scale(1); opacity:.45; } 80%,100% { transform: scale(1.55); opacity:0; } }
@keyframes c360-vp-spin { to { transform: rotate(360deg); } }
.c360-vp .vp-spinner { border: 4px solid rgba(255,255,255,.25); border-top-color: var(--vp-color); border-radius:9999px; animation: c360-vp-spin .8s linear infinite; }
.c360-vp .vp-track { height:4px; transition: height .15s; }
.c360-vp .vp-progress:hover .vp-track, .c360-vp .vp-progress.vp-active .vp-track { height:7px; }
.c360-vp .vp-knob { transform: translate(-50%,-50%) scale(0); transition: transform .15s; }
.c360-vp .vp-progress:hover .vp-knob, .c360-vp .vp-progress.vp-active .vp-knob, .c360-vp .vp-progress:focus-visible .vp-knob { transform: translate(-50%,-50%) scale(1); }
.c360-vp .vp-progress:focus-visible { outline: none; }
.c360-vp .vp-progress:focus-visible .vp-track { box-shadow: 0 0 0 2px #fff; }
.c360-vp .vp-volume { width:0; opacity:0; transition: width .2s, opacity .2s; }
.c360-vp .vp-vol-group:hover .vp-volume, .c360-vp .vp-vol-group:focus-within .vp-volume { width:72px; opacity:1; }
.c360-vp input.vp-range { -webkit-appearance:none; appearance:none; height:4px; border-radius:9999px; cursor:pointer; outline:none; }
.c360-vp input.vp-range::-webkit-slider-thumb { -webkit-appearance:none; appearance:none; width:12px; height:12px; border-radius:9999px; background:#fff; border:none; box-shadow:0 0 0 3px var(--vp-color); }
.c360-vp input.vp-range::-moz-range-thumb { width:12px; height:12px; border-radius:9999px; background:#fff; border:none; box-shadow:0 0 0 3px var(--vp-color); }
.c360-vp .vp-menu { background: rgba(17,24,39,.94); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
.c360-vp .vp-menu-item:hover { background: rgba(255,255,255,.1); }
.c360-vp .vp-hide-sm { display:flex; }
@container (max-width: 420px) { .c360-vp .vp-hide-sm { display:none; } }
`;

let playerCssInjected = false;
function usePlayerCss() {
  useEffect(() => {
    if (playerCssInjected || typeof document === "undefined") return;
    if (document.getElementById("c360-video-player-css")) { playerCssInjected = true; return; }
    const style = document.createElement("style");
    style.id = "c360-video-player-css";
    style.textContent = PLAYER_CSS;
    document.head.appendChild(style);
    playerCssInjected = true;
  }, []);
}

// ── SVG Icons ─────────────────────────────────────────────────────────────────

const ic = { width: 20, height: 20, viewBox: "0 0 24 24" } as const;
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const PlayIcon = ({ size = 20 }: { size?: number | string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
    <path d="M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z" />
  </svg>
);
const PauseIcon = () => (
  <svg {...ic} fill="currentColor" aria-hidden>
    <rect x="6" y="4" width="4" height="16" rx="1.2" />
    <rect x="14" y="4" width="4" height="16" rx="1.2" />
  </svg>
);
const ReplayIcon = ({ size = 20 }: { size?: number | string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} strokeWidth={2.4} aria-hidden>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <polyline points="3 3 3 9 9 9" />
  </svg>
);
const Back10Icon = () => (
  <svg {...ic} {...stroke} aria-hidden>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <polyline points="3 3 3 9 9 9" />
    <text x="12.5" y="15.5" fontSize="7.5" fontWeight="700" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="system-ui, sans-serif">10</text>
  </svg>
);
const Fwd10Icon = () => (
  <svg {...ic} {...stroke} aria-hidden>
    <path d="M21 12a9 9 0 1 1-3-6.7" />
    <polyline points="21 3 21 9 15 9" />
    <text x="11.5" y="15.5" fontSize="7.5" fontWeight="700" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="system-ui, sans-serif">10</text>
  </svg>
);
const VolumeIcon = ({ level }: { level: "mute" | "low" | "high" }) => (
  <svg {...ic} {...stroke} aria-hidden>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
    {level === "mute" && (<><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" /></>)}
    {level !== "mute" && <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />}
    {level === "high" && <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />}
  </svg>
);
const PipIcon = () => (
  <svg {...ic} {...stroke} aria-hidden>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor" />
  </svg>
);
const FullscreenIcon = ({ exit }: { exit: boolean }) => (
  <svg {...ic} {...stroke} aria-hidden>
    {exit
      ? <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
      : <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />}
  </svg>
);

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CustomVideoPlayerProps {
  /** Direct video URL (.mp4, .webm, .mov, etc.) */
  src: string;
  /** Theme color for the play button, progress bar and highlights (default teal #00b4b4). Any CSS color. */
  playerColor?: string | null;
  /** Poster image shown before play */
  poster?: string;
  /** Auto-play on mount */
  autoPlay?: boolean;
  /** Start muted */
  muted?: boolean;
  /** Loop the video */
  loop?: boolean;
  /** Show the player controls (default true). With false the video plays with no UI. */
  controls?: boolean;
  /** Called when video ends */
  onEnded?: () => void;
  /** Called with current time about every 5 seconds of playback */
  onProgress?: (currentTime: number, duration: number) => void;
  /** Resume from this time (seconds) */
  startTime?: number;
  /** Accessible name for the player */
  title?: string;
  /** Additional className on the wrapper */
  className?: string;
  /** Extra inline styles on the wrapper */
  style?: React.CSSProperties;
  /** Overlays (e.g. a watermark) drawn above the video but below the controls */
  children?: React.ReactNode;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

// ── Component ─────────────────────────────────────────────────────────────────

export function CustomVideoPlayer({
  src,
  playerColor,
  poster,
  autoPlay = false,
  muted: initialMuted = false,
  loop = false,
  controls = true,
  onEnded,
  onProgress,
  startTime = 0,
  title,
  className = "",
  style,
  children,
}: CustomVideoPlayerProps) {
  usePlayerCss();
  const color = (playerColor && playerColor.trim()) || DEFAULT_PLAYER_COLOR;

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuOpenRef = useRef(false);
  const lastReportedRef = useRef(-1);
  const startAppliedRef = useRef(false);
  const onEndedRef = useRef(onEnded);
  const onProgressRef = useRef(onProgress);
  onEndedRef.current = onEnded;
  onProgressRef.current = onProgress;

  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [ended, setEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(initialMuted);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [hoverTime, setHoverTime] = useState<{ x: number; t: number } | null>(null);
  const [pipSupported, setPipSupported] = useState(false);

  menuOpenRef.current = showSettings;

  useEffect(() => {
    setPipSupported(typeof document !== "undefined" && !!(document as any).pictureInPictureEnabled);
  }, []);

  // Reset when the source changes (e.g. moving to the next lesson)
  useEffect(() => {
    setPlaying(false); setEnded(false); setHasStarted(false); setCurrentTime(0);
    setDuration(0); setBuffered(0); setWaiting(false);
    startAppliedRef.current = false; lastReportedRef.current = -1;
  }, [src]);

  // React doesn't reliably reflect the `muted` attribute, so set it directly.
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = initialMuted;
    setMuted(initialMuted);
  }, [initialMuted]);

  // ── Playback control ──────────────────────────────────────────────────────

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) v.play().catch(() => {});
    else v.pause();
  }, []);

  const skip = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
    setCurrentTime(v.currentTime);
  }, []);

  // ── Controls visibility ───────────────────────────────────────────────────

  const resetHideTimer = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      const v = videoRef.current;
      if (v && !v.paused && !menuOpenRef.current) setShowControls(false);
    }, 2800);
  }, []);

  useEffect(() => () => { if (hideTimerRef.current) clearTimeout(hideTimerRef.current); }, []);

  // ── Progress bar seeking (mouse + touch via pointer events) ──────────────

  const ratioAt = useCallback((clientX: number) => {
    const bar = progressRef.current;
    if (!bar) return 0;
    const rect = bar.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }, []);

  const seekTo = useCallback((clientX: number) => {
    const v = videoRef.current;
    if (!v || !duration) return;
    const t = ratioAt(clientX) * duration;
    v.currentTime = t;
    setCurrentTime(t);
    if (ended && t < duration) setEnded(false);
  }, [duration, ended, ratioAt]);

  const onProgressPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
    setSeeking(true);
    seekTo(e.clientX);
  };
  const onProgressPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const bar = progressRef.current;
    if (bar && duration) {
      const r = ratioAt(e.clientX);
      setHoverTime({ x: r * bar.getBoundingClientRect().width, t: r * duration });
    }
    if (seeking) seekTo(e.clientX);
  };
  const onProgressPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLDivElement).releasePointerCapture?.(e.pointerId);
    setSeeking(false);
  };
  const onProgressKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); skip(-5); }
    if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); skip(5); }
    if (e.key === "Home") { e.preventDefault(); e.stopPropagation(); skip(-Infinity); }
    if (e.key === "End") { e.preventDefault(); e.stopPropagation(); skip(Infinity); }
  };

  // ── Volume ────────────────────────────────────────────────────────────────

  const handleVolumeChange = useCallback((val: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(1, val));
    v.volume = clamped;
    v.muted = clamped === 0;
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.5;
  }, []);

  // ── Speed ─────────────────────────────────────────────────────────────────

  const setPlaybackSpeed = useCallback((s: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = s;
    setSpeed(s);
    setShowSettings(false);
  }, []);

  // ── Fullscreen / PiP ─────────────────────────────────────────────────────

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    const v = videoRef.current as any;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (v?.webkitEnterFullscreen) {
      v.webkitEnterFullscreen(); // iOS Safari
    }
  }, []);

  const togglePip = useCallback(() => {
    const v = videoRef.current as any;
    if (!v) return;
    if ((document as any).pictureInPictureElement) (document as any).exitPictureInPicture?.().catch(() => {});
    else v.requestPictureInPicture?.().catch(() => {});
  }, []);

  useEffect(() => {
    const handler = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  // ── Keyboard shortcuts (only while the player has focus) ─────────────────

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const v = videoRef.current;
    if (!v) return;
    let handled = true;
    switch (e.key) {
      case " ":
      case "k":
      case "K":
        if (tag === "BUTTON") { handled = false; break; }
        togglePlay(); break;
      case "ArrowLeft": case "j": case "J": skip(-10); break;
      case "ArrowRight": case "l": case "L": skip(10); break;
      case "ArrowUp": handleVolumeChange((v.muted ? 0 : v.volume) + 0.1); break;
      case "ArrowDown": handleVolumeChange((v.muted ? 0 : v.volume) - 0.1); break;
      case "m": case "M": toggleMute(); break;
      case "f": case "F": toggleFullscreen(); break;
      case "Escape": if (showSettings) setShowSettings(false); else handled = false; break;
      default: handled = false;
    }
    if (handled) { e.preventDefault(); resetHideTimer(); }
  };

  // ── Video event listeners ─────────────────────────────────────────────────

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    const onPlay = () => { setPlaying(true); setHasStarted(true); setEnded(false); resetHideTimer(); };
    const onPause = () => { setPlaying(false); setShowControls(true); if (hideTimerRef.current) clearTimeout(hideTimerRef.current); };
    const onTimeUpdate = () => {
      setCurrentTime(v.currentTime);
      if (v.buffered.length > 0) setBuffered(v.buffered.end(v.buffered.length - 1));
      const bucket = Math.floor(v.currentTime / 5);
      if (onProgressRef.current && bucket !== lastReportedRef.current) {
        lastReportedRef.current = bucket;
        onProgressRef.current(v.currentTime, v.duration);
      }
    };
    const onProgressEvt = () => { if (v.buffered.length > 0) setBuffered(v.buffered.end(v.buffered.length - 1)); };
    const onDurationChange = () => setDuration(isFinite(v.duration) ? v.duration : 0);
    const onVolumeChange = () => { setVolume(v.volume); setMuted(v.muted); };
    const onEnded_ = () => { setPlaying(false); setEnded(true); setShowControls(true); onEndedRef.current?.(); };
    const onWaiting = () => setWaiting(true);
    const onPlaying = () => setWaiting(false);
    const onLoadedMetadata = () => {
      setDuration(isFinite(v.duration) ? v.duration : 0);
      if (startTime > 0 && !startAppliedRef.current) {
        startAppliedRef.current = true;
        v.currentTime = startTime;
        setCurrentTime(startTime);
      }
    };

    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("timeupdate", onTimeUpdate);
    v.addEventListener("progress", onProgressEvt);
    v.addEventListener("durationchange", onDurationChange);
    v.addEventListener("volumechange", onVolumeChange);
    v.addEventListener("ended", onEnded_);
    v.addEventListener("waiting", onWaiting);
    v.addEventListener("playing", onPlaying);
    v.addEventListener("canplay", onPlaying);
    v.addEventListener("loadedmetadata", onLoadedMetadata);
    if (v.readyState >= 1) onLoadedMetadata();

    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("timeupdate", onTimeUpdate);
      v.removeEventListener("progress", onProgressEvt);
      v.removeEventListener("durationchange", onDurationChange);
      v.removeEventListener("volumechange", onVolumeChange);
      v.removeEventListener("ended", onEnded_);
      v.removeEventListener("waiting", onWaiting);
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("canplay", onPlaying);
      v.removeEventListener("loadedmetadata", onLoadedMetadata);
    };
  }, [resetHideTimer, startTime, src]);

  // ── Derived values ────────────────────────────────────────────────────────

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;
  const effectiveVolume = muted ? 0 : volume;
  const volumeLevel: "mute" | "low" | "high" = effectiveVolume === 0 ? "mute" : effectiveVolume < 0.5 ? "low" : "high";
  const controlsVisible = controls && (showControls || !playing);
  const showBigButton = controls && (!playing || ended) && !seeking;
  const bigSize = hasStarted ? "clamp(52px, 12cqw, 76px)" : "clamp(60px, 15cqw, 96px)";

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      ref={containerRef}
      className={`c360-vp relative w-full h-full bg-black overflow-hidden select-none ${className}`}
      style={{ ["--vp-color" as any]: color, cursor: playing && !controlsVisible ? "none" : undefined, ...style }}
      tabIndex={0}
      role="region"
      aria-label={title ? `Video player: ${title}` : "Video player"}
      onKeyDown={controls ? onKeyDown : undefined}
      onPointerMove={(e) => { if (e.pointerType === "mouse") resetHideTimer(); }}
      onMouseLeave={() => { if (playing && !showSettings) setShowControls(false); }}
      onClick={(e) => {
        if (!controls) return;
        if ((e.target as HTMLElement).closest("[data-controls]")) return;
        if (showSettings) { setShowSettings(false); return; }
        // On touch, the first tap only reveals the controls while playing
        if (playing && !showControls) { resetHideTimer(); return; }
        togglePlay();
        resetHideTimer();
      }}
      onDoubleClick={(e) => {
        if (!controls || (e.target as HTMLElement).closest("[data-controls]")) return;
        toggleFullscreen();
      }}
    >
      {/* ── Video element ── */}
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        autoPlay={autoPlay}
        muted={initialMuted}
        loop={loop}
        playsInline
        className="w-full h-full object-contain"
        style={{ display: "block" }}
        preload="metadata"
        title={title}
      />

      {children}

      {controls && (
        <>
          {/* Soft shade over the poster before the first play */}
          <div
            className="absolute inset-0 pointer-events-none transition-opacity duration-300"
            style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,.05) 0%, rgba(0,0,0,.35) 100%)", opacity: hasStarted && !ended ? 0 : 1 }}
          />

          {/* ── Buffering spinner ── */}
          {playing && waiting && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="vp-spinner" style={{ width: 52, height: 52 }} />
            </div>
          )}

          {/* ── Big centered play / replay button ── */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 pointer-events-none transition-opacity duration-200"
            style={{ opacity: showBigButton ? 1 : 0 }}
          >
            <button
              type="button"
              data-controls
              tabIndex={-1}
              aria-hidden
              className="vp-big relative rounded-full flex items-center justify-center text-white"
              style={{ width: bigSize, height: bigSize, pointerEvents: showBigButton ? "auto" : "none" }}
              onClick={(e) => { e.stopPropagation(); togglePlay(); }}
            >
              {!hasStarted && <span className="vp-halo" />}
              <span className="relative flex items-center justify-center" style={{ width: "42%", height: "42%", marginLeft: ended ? 0 : "8%" }}>
                {ended ? <ReplayIcon size="100%" /> : <PlayIcon size="100%" />}
              </span>
            </button>
            {!hasStarted && duration > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white tabular-nums" style={{ background: "rgba(0,0,0,.55)" }}>
                {formatTime(duration)}
              </span>
            )}
          </div>

          {/* ── Controls ── */}
          <div
            data-controls
            className="absolute bottom-0 left-0 right-0 transition-opacity duration-300"
            style={{
              opacity: controlsVisible && hasStarted ? 1 : 0,
              pointerEvents: controlsVisible && hasStarted ? "auto" : "none",
              background: "linear-gradient(to top, rgba(0,0,0,.78) 0%, rgba(0,0,0,.45) 55%, rgba(0,0,0,0) 100%)",
              paddingTop: 36,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Progress bar */}
            <div className="px-3">
              <div
                ref={progressRef}
                className={`vp-progress relative flex items-center cursor-pointer ${seeking ? "vp-active" : ""}`}
                style={{ height: 16, touchAction: "none" }}
                role="slider"
                tabIndex={0}
                aria-label="Seek"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
                onPointerDown={onProgressPointerDown}
                onPointerMove={onProgressPointerMove}
                onPointerUp={onProgressPointerUp}
                onPointerCancel={onProgressPointerUp}
                onPointerLeave={() => setHoverTime(null)}
                onKeyDown={onProgressKeyDown}
              >
                <div className="vp-track relative w-full rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,.25)" }}>
                  <div className="absolute inset-y-0 left-0" style={{ width: `${bufferedPct}%`, background: "rgba(255,255,255,.35)" }} />
                  {hoverTime && (
                    <div className="absolute inset-y-0 left-0" style={{ width: hoverTime.x, background: "rgba(255,255,255,.25)" }} />
                  )}
                  <div className="absolute inset-y-0 left-0" style={{ width: `${progressPct}%`, background: color }} />
                </div>
                <div
                  className="vp-knob absolute top-1/2 rounded-full pointer-events-none"
                  style={{ left: `${progressPct}%`, width: 14, height: 14, background: color, boxShadow: "0 0 0 2px #fff, 0 1px 4px rgba(0,0,0,.5)" }}
                />
                {hoverTime && (
                  <div
                    className="absolute bottom-full mb-2 px-2 py-0.5 rounded text-[11px] font-semibold text-white tabular-nums pointer-events-none whitespace-nowrap"
                    style={{ left: hoverTime.x, transform: "translateX(-50%)", background: color }}
                  >
                    {formatTime(hoverTime.t)}
                  </div>
                )}
              </div>
            </div>

            {/* Buttons row */}
            <div className="flex items-center gap-1 px-2 pb-2 pt-0.5">
              <button type="button" className="vp-btn vp-btn-primary" onClick={togglePlay} aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}>
                {ended ? <ReplayIcon /> : playing ? <PauseIcon /> : <PlayIcon />}
              </button>
              <button type="button" className="vp-btn vp-hide-sm" onClick={() => skip(-10)} aria-label="Back 10 seconds" title="Back 10s">
                <Back10Icon />
              </button>
              <button type="button" className="vp-btn vp-hide-sm" onClick={() => skip(10)} aria-label="Forward 10 seconds" title="Forward 10s">
                <Fwd10Icon />
              </button>

              {/* Volume */}
              <div className="vp-vol-group flex items-center">
                <button type="button" className="vp-btn" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
                  <VolumeIcon level={volumeLevel} />
                </button>
                <div className="vp-volume overflow-hidden flex items-center" style={{ height: 36 }}>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={effectiveVolume}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    aria-label="Volume"
                    className="vp-range mx-1.5"
                    style={{ width: 60, background: `linear-gradient(to right, ${color} ${effectiveVolume * 100}%, rgba(255,255,255,.3) ${effectiveVolume * 100}%)` }}
                  />
                </div>
              </div>

              <span className="text-white text-xs font-medium tabular-nums whitespace-nowrap px-1.5" style={{ textShadow: "0 1px 2px rgba(0,0,0,.5)" }}>
                {formatTime(currentTime)} <span className="opacity-60">/ {formatTime(duration)}</span>
              </span>

              <div className="flex-1" />

              {/* Speed */}
              <div className="relative">
                {showSettings && (
                  <div className="vp-menu absolute bottom-full right-0 mb-2 rounded-lg overflow-hidden shadow-2xl z-50 min-w-[128px] py-1" role="menu">
                    <div className="px-3 pt-1.5 pb-1 text-white/60 text-[10px] font-semibold uppercase tracking-wider">Playback speed</div>
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="menuitemradio"
                        aria-checked={s === speed}
                        onClick={() => setPlaybackSpeed(s)}
                        className="vp-menu-item flex items-center justify-between w-full text-left px-3 py-1.5 text-xs text-white"
                        style={{ color: s === speed ? color : undefined, fontWeight: s === speed ? 700 : 500 }}
                      >
                        {s === 1 ? "Normal" : `${s}×`}
                        {s === speed && <span aria-hidden>✓</span>}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className="vp-btn"
                  style={{ width: "auto", padding: "0 8px" }}
                  onClick={() => setShowSettings((p) => !p)}
                  aria-label="Playback speed"
                  aria-haspopup="menu"
                  aria-expanded={showSettings}
                >
                  <span className="text-[11px] font-bold leading-none px-1.5 py-1 rounded border border-white/70 tabular-nums">
                    {speed === 1 ? "1x" : `${speed}x`}
                  </span>
                </button>
              </div>

              {pipSupported && (
                <button type="button" className="vp-btn vp-hide-sm" onClick={togglePip} aria-label="Picture in picture" title="Picture in picture">
                  <PipIcon />
                </button>
              )}

              <button type="button" className="vp-btn" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}>
                <FullscreenIcon exit={fullscreen} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default CustomVideoPlayer;

/**
 * Static mock of the player for settings screens, so a color choice can be
 * previewed without loading a video.
 */
export function VideoPlayerPreview({ playerColor, className = "" }: { playerColor?: string | null; className?: string }) {
  usePlayerCss();
  const color = (playerColor && playerColor.trim()) || DEFAULT_PLAYER_COLOR;
  return (
    <div
      className={`c360-vp relative w-full overflow-hidden rounded-lg ${className}`}
      style={{ ["--vp-color" as any]: color, aspectRatio: "16 / 9", background: "linear-gradient(135deg, #1f2937 0%, #374151 50%, #111827 100%)" }}
      aria-label="Video player preview"
      role="img"
    >
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="vp-big relative rounded-full flex items-center justify-center text-white" style={{ width: "22%", aspectRatio: "1 / 1", maxWidth: 72 }}>
          <span className="relative flex items-center justify-center" style={{ width: "42%", height: "42%", marginLeft: "8%" }}>
            <PlayIcon size="100%" />
          </span>
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 px-2.5 pb-2 pt-6" style={{ background: "linear-gradient(to top, rgba(0,0,0,.78), rgba(0,0,0,0))" }}>
        <div className="relative h-1 rounded-full mb-2" style={{ background: "rgba(255,255,255,.25)" }}>
          <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: "38%", background: color }} />
          <div className="absolute top-1/2 rounded-full" style={{ left: "38%", width: 10, height: 10, transform: "translate(-50%,-50%)", background: color, boxShadow: "0 0 0 2px #fff" }} />
        </div>
        <div className="flex items-center gap-2 text-white">
          <span className="flex items-center justify-center rounded-md" style={{ width: 22, height: 22, background: color }}><PauseIcon /></span>
          <span className="text-[10px] font-medium tabular-nums">1:42 <span className="opacity-60">/ 4:30</span></span>
          <span className="flex-1" />
          <span className="text-[9px] font-bold px-1 py-0.5 rounded border border-white/70">1x</span>
        </div>
      </div>
    </div>
  );
}
