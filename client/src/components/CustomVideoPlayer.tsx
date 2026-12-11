/**
 * CustomVideoPlayer — branded HTML5 player for videos hosted by Course360,
 * styled after the Thinkific player.
 *
 * Look and feel:
 *  - Flat rectangular play button in the theme color, centered on the video
 *  - Solid theme-colored control strip along the bottom: play/pause, time,
 *    thin white progress line with a small knob, volume, settings (playback
 *    speed) and fullscreen
 *  - Hover time preview, buffering spinner, replay state at the end
 *  - Controls and cursor auto-hide after a few seconds while playing
 *  - Keyboard (when the player has focus): Space/K play, ←/J −10s, →/L +10s,
 *    ↑/↓ volume, M mute, F fullscreen; double-click toggles fullscreen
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
.c360-vp .vp-btn { display:flex; align-items:center; justify-content:center; width:34px; height:34px; color:#fff; flex-shrink:0; opacity:.92; transition: opacity .15s, background-color .15s; }
.c360-vp .vp-btn:hover { opacity:1; background: rgba(255,255,255,.14); }
.c360-vp .vp-btn:focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
.c360-vp .vp-big { background: color-mix(in srgb, var(--vp-color) 88%, transparent); transition: background-color .15s; }
.c360-vp .vp-big:hover { background: var(--vp-color); }
@keyframes c360-vp-spin { to { transform: rotate(360deg); } }
.c360-vp .vp-spinner { border: 4px solid rgba(255,255,255,.25); border-top-color: var(--vp-color); border-radius:9999px; animation: c360-vp-spin .8s linear infinite; }
.c360-vp .vp-bar { background: var(--vp-color); }
.c360-vp .vp-track { height:2px; transition: height .15s; }
.c360-vp .vp-progress:hover .vp-track, .c360-vp .vp-progress.vp-active .vp-track { height:4px; }
.c360-vp .vp-knob { transform: translate(-50%,-50%); transition: width .15s, height .15s; width:7px; height:7px; }
.c360-vp .vp-progress:hover .vp-knob, .c360-vp .vp-progress.vp-active .vp-knob, .c360-vp .vp-progress:focus-visible .vp-knob { width:12px; height:12px; }
.c360-vp .vp-progress:focus-visible { outline: none; }
.c360-vp .vp-progress:focus-visible .vp-track { box-shadow: 0 0 0 2px rgba(255,255,255,.6); }
.c360-vp .vp-volume { width:0; opacity:0; transition: width .2s, opacity .2s; }
.c360-vp .vp-vol-group:hover .vp-volume, .c360-vp .vp-vol-group:focus-within .vp-volume { width:64px; opacity:1; }
.c360-vp input.vp-range { -webkit-appearance:none; appearance:none; height:3px; border-radius:9999px; cursor:pointer; outline:none; }
.c360-vp input.vp-range::-webkit-slider-thumb { -webkit-appearance:none; appearance:none; width:10px; height:10px; border-radius:9999px; background:#fff; border:none; }
.c360-vp input.vp-range::-moz-range-thumb { width:10px; height:10px; border-radius:9999px; background:#fff; border:none; }
.c360-vp .vp-menu { background: var(--vp-color); box-shadow: 0 8px 24px rgba(0,0,0,.35); }
.c360-vp .vp-menu-item:hover { background: rgba(255,255,255,.16); }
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

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
type IconSize = { size?: number | string };

const PlayIcon = ({ size = 18 }: IconSize) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
    <path d="M6 3.5v17l15-8.5z" />
  </svg>
);
const PauseIcon = ({ size = 18 }: IconSize) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
    <rect x="5" y="4" width="5" height="16" />
    <rect x="14" y="4" width="5" height="16" />
  </svg>
);
const ReplayIcon = ({ size = 18 }: IconSize) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} strokeWidth={2.6} aria-hidden>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <polyline points="3 3 3 9 9 9" />
  </svg>
);
const VolumeIcon = ({ level, size = 18 }: { level: "mute" | "low" | "high" } & IconSize) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" />
    {level === "mute" && (<><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" /></>)}
    {level !== "mute" && <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />}
    {level === "high" && <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />}
  </svg>
);
const SettingsIcon = ({ size = 17 }: IconSize) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
  </svg>
);
const FullscreenIcon = ({ exit, size = 17 }: { exit: boolean } & IconSize) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden>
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

  menuOpenRef.current = showSettings;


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

  // ── Fullscreen ─────────────────────────────────────────────────────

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
          {/* ── Buffering spinner ── */}
          {playing && waiting && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="vp-spinner" style={{ width: 48, height: 48 }} />
            </div>
          )}

          {/* ── Big centered play / replay button: flat rectangle in the theme color ── */}
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none transition-opacity duration-200"
            style={{ opacity: showBigButton ? 1 : 0, paddingBottom: 34 }}
          >
            <button
              type="button"
              data-controls
              tabIndex={-1}
              aria-hidden
              className="vp-big relative flex items-center justify-center text-white"
              style={{ width: "clamp(72px, 13cqw, 128px)", aspectRatio: "1.55 / 1", borderRadius: 2, pointerEvents: showBigButton ? "auto" : "none" }}
              onClick={(e) => { e.stopPropagation(); togglePlay(); }}
            >
              <span className="relative flex items-center justify-center" style={{ height: "42%", aspectRatio: "1 / 1", marginLeft: ended ? 0 : "4%" }}>
                {ended ? <ReplayIcon size="100%" /> : <PlayIcon size="100%" />}
              </span>
            </button>
          </div>

          {/* ── Controls: solid strip in the theme color ── */}
          <div
            data-controls
            className="vp-bar absolute bottom-0 left-0 right-0 flex items-center gap-0.5 pr-1 transition-opacity duration-300"
            style={{
              height: 34,
              opacity: controlsVisible ? 1 : 0,
              pointerEvents: controlsVisible ? "auto" : "none",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="vp-btn" onClick={togglePlay} aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}>
              {ended ? <ReplayIcon size={16} /> : playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
            </button>

            <span className="text-white text-[12px] font-medium tabular-nums whitespace-nowrap px-1">
              {hasStarted ? formatTime(currentTime) : formatTime(duration)}
            </span>

            {/* Progress line */}
            <div
              ref={progressRef}
              className={`vp-progress relative flex-1 flex items-center cursor-pointer mx-2 ${seeking ? "vp-active" : ""}`}
              style={{ height: 34, touchAction: "none" }}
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
              <div className="vp-track relative w-full rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,.35)" }}>
                <div className="absolute inset-y-0 left-0" style={{ width: `${bufferedPct}%`, background: "rgba(255,255,255,.3)" }} />
                <div className="absolute inset-y-0 left-0" style={{ width: `${progressPct}%`, background: "#fff" }} />
              </div>
              <div className="vp-knob absolute top-1/2 rounded-full pointer-events-none bg-white" style={{ left: `${progressPct}%` }} />
              {hoverTime && (
                <div
                  className="vp-bar absolute bottom-full mb-1 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums pointer-events-none whitespace-nowrap"
                  style={{ left: hoverTime.x, transform: "translateX(-50%)", borderRadius: 2 }}
                >
                  {formatTime(hoverTime.t)}
                </div>
              )}
            </div>

            {/* Volume */}
            <div className="vp-vol-group vp-hide-sm flex items-center">
              <div className="vp-volume overflow-hidden flex items-center" style={{ height: 34 }}>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={effectiveVolume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  aria-label="Volume"
                  className="vp-range mx-1"
                  style={{ width: 56, background: `linear-gradient(to right, #fff ${effectiveVolume * 100}%, rgba(255,255,255,.35) ${effectiveVolume * 100}%)` }}
                />
              </div>
              <button type="button" className="vp-btn" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
                <VolumeIcon level={volumeLevel} size={17} />
              </button>
            </div>

            {/* Settings (playback speed) */}
            <div className="relative">
              {showSettings && (
                <div className="vp-menu absolute bottom-full right-0 mb-1 overflow-hidden z-50 min-w-[128px] py-1" role="menu" style={{ borderRadius: 2 }}>
                  <div className="px-3 pt-1.5 pb-1 text-white/75 text-[10px] font-semibold uppercase tracking-wider">Speed</div>
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="menuitemradio"
                      aria-checked={s === speed}
                      onClick={() => setPlaybackSpeed(s)}
                      className="vp-menu-item flex items-center justify-between w-full text-left px-3 py-1.5 text-xs text-white"
                      style={{ fontWeight: s === speed ? 700 : 500 }}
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
                onClick={() => setShowSettings((p) => !p)}
                aria-label="Settings"
                aria-haspopup="menu"
                aria-expanded={showSettings}
              >
                <SettingsIcon />
              </button>
            </div>

            <button type="button" className="vp-btn" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}>
              <FullscreenIcon exit={fullscreen} />
            </button>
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
      className={`c360-vp relative w-full overflow-hidden ${className}`}
      style={{ ["--vp-color" as any]: color, aspectRatio: "16 / 9", background: "linear-gradient(135deg, #1f2937 0%, #374151 50%, #111827 100%)" }}
      aria-label="Video player preview"
      role="img"
    >
      <div className="absolute inset-0 flex items-center justify-center" style={{ paddingBottom: 26 }}>
        <div className="vp-big flex items-center justify-center text-white" style={{ width: "24%", aspectRatio: "1.55 / 1", borderRadius: 2 }}>
          <span className="flex items-center justify-center" style={{ height: "42%", aspectRatio: "1 / 1", marginLeft: "4%" }}>
            <PlayIcon size="100%" />
          </span>
        </div>
      </div>
      <div className="vp-bar absolute bottom-0 left-0 right-0 flex items-center gap-2 px-2 text-white" style={{ height: 26 }}>
        <PlayIcon size={12} />
        <span className="text-[10px] font-medium tabular-nums">4:30</span>
        <div className="relative flex-1 h-[2px] rounded-full" style={{ background: "rgba(255,255,255,.35)" }}>
          <div className="absolute top-1/2 left-0 rounded-full bg-white" style={{ width: 6, height: 6, transform: "translate(-50%,-50%)" }} />
        </div>
        <SettingsIcon size={13} />
        <FullscreenIcon exit={false} size={13} />
      </div>
    </div>
  );
}
