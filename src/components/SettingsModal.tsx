import React, { useEffect, useState } from 'react';
import { soundEngine } from '../game/audio';
import { DEFAULT_SETTINGS } from '../game/controls';
import { GameSettings, TexturePackId } from '../game/types';

type MobileBtnKey = keyof GameSettings['mobileLayout'];

const MOBILE_BTN_LABELS: Record<MobileBtnKey, string> = {
  jump: 'Jump',
  sneak: 'Sneak',
  attack: 'Attack',
  place: 'Place',
  shop: 'Shop',
  drop: 'Drop',
};

const KEYBIND_LABELS: { key: keyof GameSettings['keybinds']; label: string }[] = [
  { key: 'forward', label: 'Walk Forward' },
  { key: 'backward', label: 'Walk Backwards' },
  { key: 'left', label: 'Strafe Left' },
  { key: 'right', label: 'Strafe Right' },
  { key: 'jump', label: 'Jump' },
  { key: 'sneak', label: 'Sneak / Bridge' },
  { key: 'sprint', label: 'Sprint' },
  { key: 'inventory', label: 'Open Inventory' },
  { key: 'drop', label: 'Drop Item' },
];

export function SettingsModal({
  settings,
  onChange,
  onClose,
  inMatch,
  onResume,
  onLeaveMatch,
}: {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  inMatch?: boolean;
  onResume?: () => void;
  onLeaveMatch?: () => void;
}) {
  const [tab, setTab] = useState<'video' | 'controls' | 'audio' | 'mobile_editor'>('video');
  const [rebinding, setRebinding] = useState<keyof GameSettings['keybinds'] | null>(null);
  const [selectedMobileBtn, setSelectedMobileBtn] = useState<MobileBtnKey>('jump');

  useEffect(() => {
    if (!rebinding) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        onChange({
          ...settings,
          keybinds: { ...settings.keybinds, [rebinding]: e.code },
        });
      }
      setRebinding(null);
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [rebinding, settings, onChange]);

  const handleEditorPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
    onChange({
      ...settings,
      mobileLayout: {
        ...settings.mobileLayout,
        [selectedMobileBtn]: {
          ...settings.mobileLayout[selectedMobileBtn],
          x: Math.round(xPct),
          y: Math.round(yPct),
        },
      },
    });
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-4 font-pixel select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.78)' }}
      role="dialog"
      aria-label="Game Settings"
    >
      <div className="mc-panel w-full max-w-3xl p-5 text-white flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#555555]">
          <h2 className="text-base text-[#FFFF55] pixel-shadow">
            {inMatch ? 'Game Menu (Paused)' : 'Options...'}
          </h2>
          <div className="flex items-center gap-2">
            {inMatch && onResume && (
              <button
                type="button"
                onClick={onResume}
                className="mc-btn px-3.5 py-1.5 text-xs text-[#55FF55] whitespace-nowrap"
              >
                Back to Game
              </button>
            )}
            {inMatch && onLeaveMatch && (
              <button
                type="button"
                onClick={onLeaveMatch}
                className="mc-btn px-3.5 py-1.5 text-xs text-[#FF5555] whitespace-nowrap"
              >
                Quit to Menu
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings"
              className="mc-btn px-2.5 py-1.5 text-xs"
            >
              X
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 py-2.5 border-b border-[#444444] overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('video')}
            className={`mc-btn px-3 py-1.5 text-xs whitespace-nowrap ${
              tab === 'video' ? 'mc-btn-active' : ''
            }`}
          >
            Video &amp; Packs
          </button>
          <button
            type="button"
            onClick={() => setTab('controls')}
            className={`mc-btn px-3 py-1.5 text-xs whitespace-nowrap ${
              tab === 'controls' ? 'mc-btn-active' : ''
            }`}
          >
            Controls &amp; HUD
          </button>
          <button
            type="button"
            onClick={() => setTab('mobile_editor')}
            className={`mc-btn px-3 py-1.5 text-xs whitespace-nowrap ${
              tab === 'mobile_editor' ? 'mc-btn-active' : ''
            }`}
          >
            Mobile HUD Editor
          </button>
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`mc-btn px-3 py-1.5 text-xs whitespace-nowrap ${
              tab === 'audio' ? 'mc-btn-active' : ''
            }`}
          >
            Audio
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto pt-4 space-y-4 pr-1">
          {tab === 'video' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block bg-black/75 p-3 border-2 border-[#555555]">
                  <div className="flex justify-between text-xs mb-2">
                    <span>FOV</span>
                    <span className="text-[#FFFF55]">
                      {settings.fov === 110 ? 'Quake Pro (110)' : settings.fov}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={110}
                    value={settings.fov}
                    onChange={(e) => onChange({ ...settings, fov: Number(e.target.value) })}
                    className="w-full accent-[#FFFF55]"
                  />
                </label>

                <label className="block bg-black/75 p-3 border-2 border-[#555555]">
                  <div className="flex justify-between text-xs mb-2">
                    <span>Render Distance</span>
                    <span className="text-[#FFFF55]">{settings.renderDistance}m</span>
                  </div>
                  <input
                    type="range"
                    min={48}
                    max={160}
                    step={8}
                    value={settings.renderDistance}
                    onChange={(e) =>
                      onChange({ ...settings, renderDistance: Number(e.target.value) })
                    }
                    className="w-full accent-[#FFFF55]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['dynamicFov', 'Dynamic FOV'],
                    ['smoothLighting', 'Smooth Lighting'],
                    ['fpsCounter', 'Show FPS'],
                    ['showCps', 'CPS HUD'],
                  ] as const
                ).map(([field, title]) => (
                  <button
                    key={field}
                    type="button"
                    data-testid={field === 'showCps' ? 'setting-toggle-cps-video' : undefined}
                    onClick={() => onChange({ ...settings, [field]: !settings[field] })}
                    className="mc-btn p-2.5 text-xs flex items-center justify-between"
                  >
                    <span>{title}:</span>
                    <span className={settings[field] ? 'text-[#55FF55]' : 'text-[#FF5555]'}>
                      {settings[field] ? 'ON' : 'OFF'}
                    </span>
                  </button>
                ))}
              </div>

              {/* Motion Blur Toggle & Strength Slider */}
              <div className="bg-black/75 p-3 border-2 border-[#555555] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#FFFF55]">PvP Motion Blur</div>
                    <div className="text-[9px] text-[#AAAAAA]">
                      Smooth camera-turn blur (like Lunar / Badlion 1.8.9 clients)
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="setting-toggle-motion-blur"
                    onClick={() =>
                      onChange({ ...settings, motionBlur: !settings.motionBlur })
                    }
                    className="mc-btn px-3 py-1.5 text-xs flex items-center gap-2"
                  >
                    <span>Motion Blur:</span>
                    <span
                      className={
                        settings.motionBlur ? 'text-[#55FF55]' : 'text-[#FF5555]'
                      }
                    >
                      {settings.motionBlur ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>

                <label className="block">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-[#CCCCCC]">Blur Strength</span>
                    <span className="text-[#FFFF55]">
                      {Math.round(settings.motionBlurStrength ?? 55)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    data-testid="setting-motion-blur-strength"
                    disabled={!settings.motionBlur}
                    value={settings.motionBlurStrength ?? 55}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        motionBlurStrength: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#FFFF55] disabled:opacity-45"
                  />
                </label>
              </div>

              <div className="bg-black/75 p-3 border-2 border-[#555555] space-y-2">
                <div className="text-xs text-[#FFFF55]">Resource Packs (16x16)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      ['default', 'Default 1.8.9', 'Authentic 16x Minecraft blocks & swords'],
                      ['pvp_short', 'PvP Short-Swords', 'Low-profile blades for clear PvP aim'],
                      ['clean_pastel', 'Clean Pack 16x', 'High-visibility competitive pack'],
                    ] as [TexturePackId, string, string][]
                  ).map(([id, name, desc]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChange({ ...settings, texturePack: id })}
                      className={`mc-btn p-2.5 text-left ${
                        settings.texturePack === id ? 'mc-btn-active' : ''
                      }`}
                    >
                      <div className="text-xs">{name}</div>
                      <div className="text-[9px] text-[#CCCCCC] mt-1">{desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block bg-black/75 p-3 border-2 border-[#555555]">
                  <div className="flex justify-between text-xs mb-2">
                    <span>Sensitivity</span>
                    <span className="text-[#FFFF55]">
                      {Math.round(settings.sensitivity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.05}
                    value={settings.sensitivity}
                    onChange={(e) =>
                      onChange({ ...settings, sensitivity: Number(e.target.value) })
                    }
                    className="w-full accent-[#FFFF55]"
                  />
                </label>

                <div className="bg-black/75 p-3 border-2 border-[#555555] flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span>Crosshair</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Crosshair Color"
                        value={settings.crosshairColor}
                        onChange={(e) =>
                          onChange({ ...settings, crosshairColor: e.target.value })
                        }
                        className="w-7 h-6 bg-transparent border border-[#555555] cursor-pointer"
                      />
                      <span className="text-[#FFFF55]">{settings.crosshairSize}px</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={24}
                    value={settings.crosshairSize}
                    onChange={(e) =>
                      onChange({ ...settings, crosshairSize: Number(e.target.value) })
                    }
                    className="w-full accent-[#FFFF55]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, autoSprint: !settings.autoSprint })}
                  className="mc-btn p-2.5 text-xs flex justify-between"
                >
                  <span>Auto-Sprint:</span>
                  <span className={settings.autoSprint ? 'text-[#55FF55]' : 'text-[#FF5555]'}>
                    {settings.autoSprint ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="setting-toggle-cps"
                  onClick={() =>
                    onChange({ ...settings, showCps: !settings.showCps })
                  }
                  className="mc-btn p-2.5 text-xs flex justify-between"
                >
                  <span>CPS HUD:</span>
                  <span
                    className={
                      settings.showCps ? 'text-[#55FF55]' : 'text-[#FF5555]'
                    }
                  >
                    {settings.showCps ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...settings, showKeystrokes: !settings.showKeystrokes })
                  }
                  className="mc-btn p-2.5 text-xs flex justify-between"
                >
                  <span>Keystrokes:</span>
                  <span
                    className={
                      settings.showKeystrokes ? 'text-[#55FF55]' : 'text-[#FF5555]'
                    }
                  >
                    {settings.showKeystrokes ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const order: ('auto' | 'on' | 'off')[] = ['auto', 'on', 'off'];
                    const next =
                      order[(order.indexOf(settings.mobileControls) + 1) % order.length];
                    onChange({ ...settings, mobileControls: next });
                  }}
                  className="mc-btn p-2.5 text-xs flex justify-between"
                >
                  <span>Touch HUD:</span>
                  <span className="uppercase text-[#FFFF55]">
                    {settings.mobileControls}
                  </span>
                </button>
              </div>

              {/* Clean HUD Customization */}
              <div className="bg-black/75 p-3 border-2 border-[#555555] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#FFFF55]">HUD Customization</span>
                  <span className="text-[9px] text-[#AAAAAA]">
                    Hide or resize any HUD overlay
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['showScoreboard', 'Scoreboard'],
                      ['showKillFeed', 'Kill Feed'],
                      ['showChat', 'Team Chat'],
                      ['showBotRoles', 'Bot Roles'],
                    ] as const
                  ).map(([field, label]) => {
                    const enabled = Boolean(settings.hud?.[field]);
                    return (
                      <button
                        key={field}
                        type="button"
                        data-testid={`setting-hud-${field}`}
                        onClick={() =>
                          onChange({
                            ...settings,
                            hud: {
                              ...DEFAULT_SETTINGS.hud,
                              ...settings.hud,
                              [field]: !enabled,
                            },
                          })
                        }
                        className="mc-btn p-2 text-[11px] flex items-center justify-between"
                      >
                        <span>{label}:</span>
                        <span className={enabled ? 'text-[#55FF55]' : 'text-[#FF5555]'}>
                          {enabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <label className="block pt-1">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-[#CCCCCC]">HUD Scale</span>
                    <span className="text-[#FFFF55]">
                      {Math.round((settings.hud?.hudScale ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.2}
                    step={0.05}
                    data-testid="setting-hud-scale"
                    value={settings.hud?.hudScale ?? 1}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        hud: {
                          ...DEFAULT_SETTINGS.hud,
                          ...settings.hud,
                          hudScale: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-[#FFFF55]"
                  />
                </label>
              </div>

              {/* Keybind Remapping */}
              <div className="bg-black/75 p-3 border-2 border-[#555555] space-y-2">
                <div className="text-xs text-[#FFFF55] mb-1">
                  Controls (Click button, then press key)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {KEYBIND_LABELS.map(({ key, label }) => (
                    <div
                      key={key}
                      className="flex items-center justify-between bg-[#141414] px-2.5 py-1.5 border border-[#444444]"
                    >
                      <span className="text-[11px] text-[#CCCCCC]">{label}</span>
                      <button
                        type="button"
                        onClick={() => setRebinding(key)}
                        className={`mc-btn px-2.5 py-1 text-[11px] ${
                          rebinding === key ? 'mc-btn-active' : ''
                        }`}
                      >
                        {rebinding === key ? '> ??? <' : settings.keybinds[key]}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'mobile_editor' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(Object.keys(MOBILE_BTN_LABELS) as MobileBtnKey[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSelectedMobileBtn(k)}
                      className={`mc-btn px-2.5 py-1 text-xs ${
                        selectedMobileBtn === k ? 'mc-btn-active' : ''
                      }`}
                    >
                      {MOBILE_BTN_LABELS[k]}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-xs">
                  <span>Size:</span>
                  <input
                    type="range"
                    min={40}
                    max={92}
                    value={settings.mobileLayout[selectedMobileBtn].size}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        mobileLayout: {
                          ...settings.mobileLayout,
                          [selectedMobileBtn]: {
                            ...settings.mobileLayout[selectedMobileBtn],
                            size: Number(e.target.value),
                          },
                        },
                      })
                    }
                    className="w-24 accent-[#FFFF55]"
                  />
                  <span className="text-[#FFFF55]">
                    {settings.mobileLayout[selectedMobileBtn].size}px
                  </span>
                </label>
              </div>

              <div
                onPointerMove={handleEditorPointerMove}
                onPointerDown={handleEditorPointerMove}
                className="relative w-full h-64 bg-black border-2 border-[#555555] overflow-hidden touch-none cursor-crosshair"
              >
                <div className="absolute inset-0 flex items-center justify-center text-[11px] text-[#777777] pointer-events-none">
                  Select a button above, then drag here to reposition
                </div>
                {(Object.keys(settings.mobileLayout) as MobileBtnKey[]).map((k) => {
                  const cfg = settings.mobileLayout[k];
                  const active = selectedMobileBtn === k;
                  return (
                    <div
                      key={k}
                      style={{
                        left: `${cfg.x}%`,
                        top: `${cfg.y}%`,
                        width: `${cfg.size * 0.7}px`,
                        height: `${cfg.size * 0.7}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute flex items-center justify-center text-[10px] pointer-events-none mc-btn ${
                        active ? 'mc-btn-active' : ''
                      }`}
                    >
                      {MOBILE_BTN_LABELS[k]}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-3">
              {/* Announcer Voice Controls */}
              <div className="bg-black/75 p-3 border-2 border-[#555555] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#FFFF55]">Game Announcer Voice</div>
                    <div className="text-[9px] text-[#AAAAAA]">
                      Speaks Bed Destroyed, Final Kills, Victory &amp; Match Start
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="setting-toggle-voice"
                      onClick={() =>
                        onChange({
                          ...settings,
                          audio: {
                            ...settings.audio,
                            voiceEnabled: !(settings.audio.voiceEnabled ?? true),
                          },
                        })
                      }
                      className="mc-btn px-3 py-1.5 text-xs flex items-center gap-2"
                    >
                      <span>Voice:</span>
                      <span
                        className={
                          (settings.audio.voiceEnabled ?? true)
                            ? 'text-[#55FF55]'
                            : 'text-[#FF5555]'
                        }
                      >
                        {(settings.audio.voiceEnabled ?? true) ? 'ON' : 'OFF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="setting-test-voice"
                      onClick={() => {
                        soundEngine.unlock();
                        soundEngine.setVolumes({
                          ...settings.audio,
                          voiceEnabled: true,
                        });
                        soundEngine.speakVoice('Bed Wars announcer voice ready!', {
                          priority: true,
                        });
                      }}
                      className="mc-btn px-3 py-1.5 text-xs text-[#55FFFF]"
                    >
                      Test Voice
                    </button>
                  </div>
                </div>

                <label className="block">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-[#CCCCCC]">Announcer Voice Volume</span>
                    <span className="text-[#FFFF55]">
                      {Math.round((settings.audio.voice ?? 0.95) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={!(settings.audio.voiceEnabled ?? true)}
                    value={settings.audio.voice ?? 0.95}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        audio: {
                          ...settings.audio,
                          voice: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-[#FFFF55] disabled:opacity-45"
                  />
                </label>
              </div>

              {(
                [
                  ['master', 'Master Volume'],
                  ['sfx', 'Blocks & Explosions (3D Spatial)'],
                  ['hits', 'PvP Hit & Bow Ding'],
                  ['bedBreak', 'Ender Dragon Bed-Break'],
                ] as ['master' | 'sfx' | 'hits' | 'bedBreak', string][]
              ).map(([channel, label]) => (
                <label
                  key={channel}
                  className="block bg-black/75 p-3 border-2 border-[#555555]"
                >
                  <div className="flex justify-between text-xs mb-2">
                    <span>{label}</span>
                    <span className="text-[#FFFF55]">
                      {Math.round(settings.audio[channel] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.audio[channel]}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        audio: {
                          ...settings.audio,
                          [channel]: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-[#FFFF55]"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-[#555555] flex justify-between items-center">
          <button
            type="button"
            onClick={() => onChange(structuredClone(DEFAULT_SETTINGS))}
            className="mc-btn px-3 py-1.5 text-xs"
          >
            Reset Keys
          </button>
          <button
            type="button"
            onClick={onClose}
            className="mc-btn px-6 py-1.5 text-xs text-[#FFFF55]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
