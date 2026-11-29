import React, { useEffect, useRef, useState } from 'react';
import {
  filterVisibleChatMessages,
  QUICK_TEAM_CALLOUTS,
  TEAM_META,
} from '../game/bedwars';
import { ChatChannel, TeamChatMessage, TeamColor } from '../game/types';

export function TeamChatHud({
  messages,
  playerTeam,
  playerName,
  onSendMessage,
  onFocusChat,
}: {
  messages: TeamChatMessage[];
  playerTeam: TeamColor;
  playerName: string;
  onSendMessage: (text: string, channel: ChatChannel) => void;
  onFocusChat?: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [channel, setChannel] = useState<ChatChannel>('team');
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = filterVisibleChatMessages(messages, playerTeam);
  const recentMessages = visibleMessages.slice(-6);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [recentMessages.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape' && document.activeElement === inputRef.current) {
          e.preventDefault();
          inputRef.current?.blur();
          setIsFocused(false);
        }
        return;
      }
      if (e.code === 'KeyT' || e.key === '/') {
        e.preventDefault();
        onFocusChat?.();
        if (e.key === '/') {
          setDraft('/shout ');
        }
        setIsFocused(true);
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onFocusChat]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed, channel);
    setDraft('');
  };

  const handleQuickCallout = (calloutText: string) => {
    onSendMessage(calloutText, 'team');
  };

  const teamMeta = TEAM_META[playerTeam];

  return (
    <div
      data-testid="hud-team-chat"
      className="absolute bottom-14 sm:bottom-2.5 left-2 z-30 w-64 sm:w-72 flex flex-col gap-1 font-pixel pointer-events-auto"
    >
      {/* Message History Box */}
      <div className="mc-scoreboard px-2 py-1.5 flex flex-col gap-1 border border-[#333333]">
        <div className="flex items-center justify-between border-b border-[#444444] pb-0.5 text-[9px]">
          <span className="flex items-center gap-1">
            <span style={{ color: teamMeta.hex }} className="font-bold">
              [{teamMeta.code}]
            </span>
            <span className="text-[#55FFFF] font-bold">TEAM CHAT</span>
          </span>
          <span className="text-[#AAAAAA] text-[8px]">[T] TO CHAT</span>
        </div>

        <div
          ref={listRef}
          data-testid="team-chat-messages"
          className="max-h-24 overflow-y-auto space-y-0.5 text-[9.5px] leading-snug pr-0.5"
        >
          {recentMessages.length === 0 ? (
            <div className="text-[#888888] text-[8.5px] py-0.5">
              [{teamMeta.name} Team] Use team chat or quick callouts to coordinate with teammates.
            </div>
          ) : (
            recentMessages.map((msg) => {
              const senderTeam = TEAM_META[msg.team] ?? teamMeta;
              const isShout = msg.channel === 'shout';
              return (
                <div
                  key={msg.id}
                  data-testid="team-chat-item"
                  className="break-words"
                >
                  <span
                    className="font-bold mr-1"
                    style={{ color: isShout ? '#FFAA00' : '#55FFFF' }}
                  >
                    {isShout ? '[SHOUT]' : '[TEAM]'}
                  </span>
                  <span
                    className="font-bold mr-1"
                    style={{ color: senderTeam.hex }}
                  >
                    [{senderTeam.code}] {msg.sender}:
                  </span>
                  <span className="text-white">{msg.text}</span>
                </div>
              );
            })
          )}
        </div>

        {/* Quick Tactical Callout Buttons */}
        <div className="grid grid-cols-4 gap-1 pt-0.5 border-t border-[#333333]">
          {QUICK_TEAM_CALLOUTS.map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`team-chat-callout-${c.id}`}
              aria-label={`Team callout: ${c.label}`}
              onClick={() => handleQuickCallout(c.text)}
              className="mc-btn py-0.5 px-1 text-[8px] text-[#FFFF55] truncate"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real-Time Chat Input Form */}
      <form
        onSubmit={handleSubmit}
        className={`mc-scoreboard p-1 flex items-center gap-1 border ${
          isFocused ? 'border-[#55FFFF]' : 'border-[#444444]'
        }`}
      >
        <button
          type="button"
          data-testid="team-chat-channel-toggle"
          aria-label="Switch chat channel"
          onClick={() => setChannel((prev) => (prev === 'team' ? 'shout' : 'team'))}
          className="mc-btn px-1.5 py-1 text-[8.5px] shrink-0"
          style={{ color: channel === 'shout' ? '#FFAA00' : '#55FFFF' }}
        >
          {channel === 'shout' ? 'SHOUT' : 'TEAM'}
        </button>
        <input
          ref={inputRef}
          type="text"
          value={draft}
          aria-label="Team chat message"
          data-testid="team-chat-input"
          maxLength={140}
          placeholder={`Message ${playerName} (${teamMeta.name})...`}
          onFocus={() => {
            setIsFocused(true);
            onFocusChat?.();
          }}
          onBlur={() => setIsFocused(false)}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full bg-black/70 border border-[#555555] px-1.5 py-1 text-[9.5px] text-white placeholder-[#777777] focus:outline-none focus:border-[#55FFFF]"
        />
        <button
          type="submit"
          aria-label="Send team chat"
          data-testid="team-chat-send"
          className="mc-btn px-2 py-1 text-[8.5px] text-[#55FF55] shrink-0"
        >
          Send
        </button>
      </form>
    </div>
  );
}
