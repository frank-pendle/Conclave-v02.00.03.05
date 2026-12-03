import React from 'react';
import { CornerDownRight, ExternalLink, MonitorUp } from 'lucide-react';
import { Message, Agent } from '../types';
import { stripTtsAnnotationsForDisplay } from '../utils/speech';
import { getUniqueAvatarForAgent, getAgentMonogramProfile } from '../utils/avatars';

export interface SequenceInfo {
  sequenceId: string;
  isDebateFlow: boolean;
  isFirstInSequence: boolean;
  isLastInSequence: boolean;
  sequenceIndex: number;
  totalInSequence: number;
  respondingTo?: string;
  previousAgentColor?: string;
  currentAgentColor: {
    hex: string;
    border: string;
    glow: string;
    gradient: string;
    text: string;
    bg: string;
  };
}

interface DebateMessageItemProps {
  message: Message;
  agent?: Agent;
  roster?: Agent[];
  sequenceInfo: SequenceInfo;
  isCurrentlySpeaking: boolean;
  isCurrentlyThinking: boolean;
  isHoveredSequence: boolean;
  onHoverSequence: (sequenceId: string | null) => void;
  onOpenAttachedAsset?: (assetId: string) => void;
}

export const DebateMessageItem: React.FC<DebateMessageItemProps> = ({
  message,
  agent,
  roster,
  sequenceInfo,
  isCurrentlySpeaking,
  isHoveredSequence,
  onHoverSequence,
  onOpenAttachedAsset,
}) => {
  const isUser = message.agentId === 'user';
  const isSystem = message.agentId === 'system';
  const displayText = stripTtsAnnotationsForDisplay(message.text);

  if (isSystem) {
    return (
      <div className="my-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[11px] text-[#9AA0A6] leading-relaxed">
        {displayText}
      </div>
    );
  }

  const {
    isDebateFlow,
    isFirstInSequence,
    isLastInSequence,
    respondingTo,
    currentAgentColor,
    sequenceId,
  } = sequenceInfo;

  const avatarUrl = agent ? getUniqueAvatarForAgent(agent, roster) : undefined;
  const monogram = getAgentMonogramProfile({
    id: String(message.agentId),
    name: message.agentName,
  });

  return (
    <div
      className="relative group"
      onMouseEnter={() => isDebateFlow && onHoverSequence(sequenceId)}
      onMouseLeave={() => isDebateFlow && onHoverSequence(null)}
    >
      <div className={`flex gap-2.5 text-xs leading-relaxed relative ${isUser ? 'flex-row-reverse' : ''}`}>
        {/* Avatar & Subtle Thread Spine */}
        {!isUser ? (
          <div className="relative flex flex-col items-center shrink-0 w-7">
            {isDebateFlow && !isFirstInSequence && (
              <div
                className="absolute top-0 -mt-2.5 w-[1.5px] h-4 opacity-55"
                style={{
                  background: `linear-gradient(to bottom, ${sequenceInfo.previousAgentColor || '#8AB4F8'}, ${currentAgentColor.hex})`,
                }}
              />
            )}
            {isDebateFlow && !isLastInSequence && (
              <div
                className="absolute top-7 bottom-0 -mb-2.5 w-[1.5px] opacity-45"
                style={{ backgroundColor: currentAgentColor.hex }}
              />
            )}

            <div
              className={`relative z-10 w-7 h-7 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-semibold text-white border ${
                isCurrentlySpeaking
                  ? 'ring-2 ring-[#8AB4F8] border-[#8AB4F8]'
                  : 'border-white/15'
              }`}
              style={!avatarUrl ? { backgroundColor: `${monogram.accentHex}30` } : undefined}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={message.agentName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-[center_20%]"
                />
              ) : (
                <span>{monogram.initials}</span>
              )}
            </div>
          </div>
        ) : (
          <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[#131314] font-semibold text-[10px] bg-[#8AB4F8]">
            You
          </div>
        )}

        {/* Message Content */}
        <div className={`flex flex-col flex-1 min-w-0 ${isUser ? 'items-end' : 'items-start'}`}>
          <div className="flex items-baseline gap-1.5 mb-1 max-w-full">
            <span
              className="font-medium text-[#E8EAED] truncate max-w-[235px]"
              title={
                isUser
                  ? `${message.agentName} - Host`
                  : agent?.role
                  ? `${message.agentName} - ${agent.role}`
                  : message.agentName
              }
            >
              {message.agentName}
              {isUser ? (
                <span className="text-[#9AA0A6] font-normal">{' - Host'}</span>
              ) : agent?.role ? (
                <span className="text-[#9AA0A6] font-normal">
                  {' - '}
                  {agent.role}
                </span>
              ) : null}
            </span>
            <span className="text-[10px] font-mono tabular-nums text-[#9AA0A6] shrink-0">
              {new Date(message.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </span>
          </div>

          {isDebateFlow && !isUser && respondingTo && (
            <div className="flex items-center gap-1 text-[11px] text-[#9AA0A6] mb-1">
              <CornerDownRight className="w-3 h-3 text-[#8AB4F8]/80 shrink-0" />
              <span className="truncate max-w-[210px]">
                Replying to {respondingTo.replace(/\s*\(.*?\)/, '')}
              </span>
            </div>
          )}

          <div
            className={`px-3.5 py-2.5 rounded-2xl relative transition-colors duration-150 ${
              isUser
                ? 'bg-[#8AB4F8] text-[#131314] font-medium rounded-tr-sm'
                : 'bg-[#282A2C] text-[#F1F3F4] rounded-tl-sm border border-white/[0.08]'
            } ${isHoveredSequence && !isUser ? 'border-[#8AB4F8]/45' : ''} ${
              isCurrentlySpeaking && !isUser ? 'ring-1 ring-[#8AB4F8]/60 border-[#8AB4F8]/50' : ''
            }`}
          >
            <div className="leading-relaxed break-words whitespace-pre-wrap">
              {displayText}
              {message.isStreaming && (
                <span className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-[#8AB4F8] animate-pulse" />
              )}
            </div>

            {message.attachedAssetId && message.attachedAssetTitle && onOpenAttachedAsset && (
              <div className="mt-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => onOpenAttachedAsset(message.attachedAssetId!)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8AB4F8] hover:underline cursor-pointer"
                >
                  <MonitorUp className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[220px]">
                    Open on stage: {message.attachedAssetTitle}
                  </span>
                </button>
              </div>
            )}

            {message.groundingUrls && message.groundingUrls.length > 0 && (
              <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                {message.groundingUrls.map((u, i) => (
                  <a
                    key={i}
                    href={u.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-[11px] text-[#8AB4F8] hover:underline truncate max-w-[220px]"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{u.title || u.uri}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
