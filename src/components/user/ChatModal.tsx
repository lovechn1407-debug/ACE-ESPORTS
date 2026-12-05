import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { ref, push, query, limitToLast, onChildAdded, onValue, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';

interface ChatModalProps {
  tournamentId: string;
  tournamentName: string;
  onClose: () => void;
}

interface ReplyContext {
  originalMessageId?: string;
  originalSenderUid?: string;
  originalSenderName: string;
  originalMessage: string;
}

interface ChatMessage {
  id: string;
  uid: string;
  displayName: string;
  photoURL?: string;
  message: string;
  timestamp: number;
  replyTo?: ReplyContext;
}

interface TournamentInfo {
  name?: string;
  mode?: string;
  map?: string;
  entryFee?: number;
  prizePool?: number;
  maxPlayers?: number;
  startTime?: number;
  status?: string;
  bannerUrl?: string;
  registeredPlayers?: Record<string, {
    username?: string;
    gameUid?: string;
    joinedAt?: number;
  }>;
}

const DARK_SENDER_COLORS = [
  '#53BDEB',
  '#E542A3',
  '#FFBC38',
  '#00E5B0',
  '#FF8A80',
  '#B39DDB',
  '#81C784',
  '#4DD0E1'
];

const LIGHT_SENDER_COLORS = [
  '#0284C7',
  '#C026D3',
  '#B45309',
  '#047857',
  '#BE123C',
  '#6D28D9',
  '#15803D',
  '#0E7490'
];

const QUICK_EMOJIS = [
  '🔥', '😂', '❤️', '👍', '🎮', '🏆', '💀', '⚡',
  '👏', '😎', '😭', '🙏', '💯', '🎯', '🤝', '👑'
];

const QUICK_CALLOUTS = [
  'Ready! 🎮',
  'ID Pass out? 🔑',
  'Wait 2 mins ⏳',
  'GGWP! 🏆',
  'All the best! 🔥',
  'Which slot? 🎯'
];

const getSenderColor = (uid: string, isLight: boolean): string => {
  const palette = isLight ? LIGHT_SENDER_COLORS : DARK_SENDER_COLORS;
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = uid.charCodeAt(i) + ((hash << 5) - hash);
  }
  return palette[Math.abs(hash) % palette.length];
};

const getInitials = (name: string): string => {
  const cleaned = (name || 'P').trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
};

const isSameDay = (tsA: number, tsB: number): boolean => {
  const a = new Date(tsA);
  const b = new Date(tsB);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
};

const formatDateChip = (ts: number): string => {
  const target = new Date(ts);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (isSameDay(ts, now.getTime())) return 'Today';
  if (isSameDay(ts, yesterday.getTime())) return 'Yesterday';
  return target.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
};

const formatTime = (ts: number): string => {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const ChatModal: React.FC<ChatModalProps> = ({ tournamentId, tournamentName, onClose }) => {
  const { currentUser, userProfile, isAdmin } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tournamentInfo, setTournamentInfo] = useState<TournamentInfo | null>(null);
  const [inputVal, setInputVal] = useState('');
  const [sending, setSending] = useState(false);

  // Reply & selection state
  const [replyTo, setReplyTo] = useState<ReplyContext | null>(null);
  const [activeBubbleMenuId, setActiveBubbleMenuId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Header & drawers state
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [showGroupInfo, setShowGroupInfo] = useState(false);

  // Composer trays
  const [activeTray, setActiveTray] = useState<'none' | 'emoji' | 'callouts'>('none');

  // Theme state (WhatsApp Dark by default, toggleable to Classic Light)
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() => {
    try {
      return localStorage.getItem('wa_lobby_theme') === 'light';
    } catch {
      return false;
    }
  });

  // Scroll & unread tracking
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [unreadWhileAway, setUnreadWhileAway] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Swipe-to-reply state
  const [swipeState, setSwipeState] = useState<{ id: string; offset: number } | null>(null);
  const touchStartRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const shouldForceScrollRef = useRef(true);

  const showToast = useCallback((text: string) => {
    setToastMsg(text);
    setTimeout(() => {
      setToastMsg(prev => (prev === text ? null : prev));
    }, 2200);
  }, []);

  const toggleTheme = () => {
    setIsLightTheme(prev => {
      const next = !prev;
      try {
        localStorage.setItem('wa_lobby_theme', next ? 'light' : 'dark');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setShowHeaderMenu(false);
  };

  // Subscribe to real-time chat updates
  useEffect(() => {
    setMessages([]);
    setReplyTo(null);
    setUnreadWhileAway(0);
    shouldForceScrollRef.current = true;

    const chatRef = query(ref(db, `chats/${tournamentId}`), limitToLast(80));
    const unsubscribe = onChildAdded(chatRef, (snapshot) => {
      const val = snapshot.val();
      if (!val) return;

      const msg: ChatMessage = {
        id: snapshot.key as string,
        uid: val.uid,
        displayName: val.displayName || 'Player',
        photoURL: val.photoURL || '',
        message: val.message || '',
        timestamp: typeof val.timestamp === 'number' ? val.timestamp : Date.now(),
        replyTo: val.replyTo
      };

      setMessages(prev => {
        if (prev.some(x => x.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    return () => {
      unsubscribe();
    };
  }, [tournamentId]);

  // Subscribe to tournament metadata & registered players for WhatsApp group header/info
  useEffect(() => {
    const tourneyRef = ref(db, `tournaments/${tournamentId}`);
    const unsubscribe = onValue(tourneyRef, (snapshot) => {
      if (snapshot.exists()) {
        setTournamentInfo(snapshot.val() as TournamentInfo);
      }
    });
    return () => unsubscribe();
  }, [tournamentId]);

  // Auto-scroll when near bottom or on initial load / own send
  useEffect(() => {
    if (messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    const sentByMe = lastMsg?.uid === currentUser?.uid;

    if (shouldForceScrollRef.current || isNearBottom || sentByMe) {
      messagesEndRef.current?.scrollIntoView({ behavior: shouldForceScrollRef.current ? 'auto' : 'smooth' });
      shouldForceScrollRef.current = false;
      setUnreadWhileAway(0);
    } else {
      setUnreadWhileAway(prev => prev + 1);
    }
  }, [messages, currentUser?.uid, isNearBottom]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [inputVal]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeBubbleMenuId) setActiveBubbleMenuId(null);
        else if (showHeaderMenu) setShowHeaderMenu(false);
        else if (showGroupInfo) setShowGroupInfo(false);
        else if (showSearch) {
          setShowSearch(false);
          setSearchQuery('');
        } else if (activeTray !== 'none') setActiveTray('none');
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBubbleMenuId, showHeaderMenu, showGroupInfo, showSearch, activeTray, onClose]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < 90;
    setIsNearBottom(near);
    if (near && unreadWhileAway > 0) {
      setUnreadWhileAway(0);
    }
    if (activeBubbleMenuId) setActiveBubbleMenuId(null);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    setUnreadWhileAway(0);
  };

  const scrollToMessage = useCallback((msgId?: string) => {
    if (!msgId) return;
    const el = msgRefs.current[msgId];
    if (!el) {
      showToast('Original message is outside loaded history');
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(msgId);
    setTimeout(() => {
      setHighlightedMsgId(prev => (prev === msgId ? null : prev));
    }, 1500);
  }, [showToast]);

  const sendMessageText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !currentUser || !userProfile || sending) return;

    if (!userProfile.joinedTournaments?.[tournamentId] && !isAdmin) {
      showToast('Only joined players can send messages in this lobby');
      return;
    }

    const messageData: Record<string, any> = {
      uid: currentUser.uid,
      displayName: userProfile.displayName || 'Player',
      message: trimmed,
      timestamp: serverTimestamp()
    };

    if (userProfile.photoURL) {
      messageData.photoURL = userProfile.photoURL;
    }

    if (replyTo) {
      messageData.replyTo = replyTo;
    }

    setSending(true);
    try {
      shouldForceScrollRef.current = true;
      await push(ref(db, `chats/${tournamentId}`), messageData);
      setInputVal('');
      setReplyTo(null);
      setActiveTray('none');
    } catch (err: any) {
      console.error('Error sending message:', err);
      showToast('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessageText(inputVal);
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessageText(inputVal);
    }
  };

  const triggerReply = (msg: ChatMessage) => {
    const snippet = msg.message.length > 90 ? `${msg.message.substring(0, 90)}...` : msg.message;
    setReplyTo({
      originalMessageId: msg.id,
      originalSenderUid: msg.uid,
      originalSenderName: msg.uid === currentUser?.uid ? 'You' : msg.displayName,
      originalMessage: snippet
    });
    setActiveBubbleMenuId(null);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleCopyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Message copied');
    } catch {
      showToast('Could not copy message');
    }
    setActiveBubbleMenuId(null);
  };

  // Touch swipe-to-reply handlers
  const handleTouchStart = (id: string, e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { id, x: touch.clientX, y: touch.clientY };
  };

  const handleTouchMove = (id: string, e: React.TouchEvent) => {
    const start = touchStartRef.current;
    if (!start || start.id !== id) return;
    const touch = e.touches[0];
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (dx > 8 && dx > dy) {
      const clamped = Math.min(dx * 0.6, 54);
      setSwipeState({ id, offset: clamped });
    }
  };

  const handleTouchEnd = (msg: ChatMessage) => {
    if (swipeState && swipeState.id === msg.id && swipeState.offset >= 36) {
      triggerReply(msg);
    }
    touchStartRef.current = null;
    setSwipeState(null);
  };

  // Search matches
  const searchMatchIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter(m => m.message.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q))
      .map(m => m.id);
  }, [messages, searchQuery]);

  useEffect(() => {
    if (searchMatchIds.length > 0) {
      const lastIdx = searchMatchIds.length - 1;
      setActiveMatchIndex(lastIdx);
      scrollToMessage(searchMatchIds[lastIdx]);
    } else {
      setActiveMatchIndex(0);
    }
  }, [searchMatchIds, scrollToMessage]);

  const jumpToSearchMatch = (direction: 'prev' | 'next') => {
    if (searchMatchIds.length === 0) return;
    const nextIdx =
      direction === 'prev'
        ? (activeMatchIndex - 1 + searchMatchIds.length) % searchMatchIds.length
        : (activeMatchIndex + 1) % searchMatchIds.length;
    setActiveMatchIndex(nextIdx);
    scrollToMessage(searchMatchIds[nextIdx]);
  };

  // Build participants list & WhatsApp subtitle
  const participantsList = useMemo(() => {
    const regs = tournamentInfo?.registeredPlayers || {};
    return Object.entries(regs).map(([uid, info]) => ({
      uid,
      username: info?.username || 'Player',
      gameUid: info?.gameUid || '',
      joinedAt: info?.joinedAt || 0
    }));
  }, [tournamentInfo]);

  const headerSubtitle = useMemo(() => {
    if (participantsList.length === 0) {
      return 'Match Lobby · Tap here for group info';
    }
    const names = participantsList
      .slice()
      .sort((a, b) => (a.uid === currentUser?.uid ? -1 : b.uid === currentUser?.uid ? 1 : 0))
      .slice(0, 3)
      .map(p => (p.uid === currentUser?.uid ? 'You' : p.username));
    const remaining = participantsList.length - names.length;
    const preview = remaining > 0 ? `${names.join(', ')}, +${remaining} more` : names.join(', ');
    return preview;
  }, [participantsList, currentUser?.uid]);

  const renderMessageText = (text: string) => {
    const q = searchQuery.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="wa-search-mark">{part}</mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  return (
    <div
      className="wa-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`wa-chat-shell ${isLightTheme ? 'wa-theme-light' : ''}`}
        onClick={() => {
          if (showHeaderMenu) setShowHeaderMenu(false);
          if (activeBubbleMenuId) setActiveBubbleMenuId(null);
        }}
      >
        {/* WhatsApp Top AppBar */}
        <header className="wa-header">
          <div className="wa-header-left">
            <button
              type="button"
              className="wa-icon-btn"
              onClick={onClose}
              aria-label="Back"
              title="Close chat"
            >
              <i className="bi bi-arrow-left"></i>
            </button>

            <button
              type="button"
              className="wa-group-trigger"
              onClick={() => setShowGroupInfo(true)}
              title="Tap for lobby info"
            >
              <div className="wa-group-avatar">
                {tournamentInfo?.bannerUrl ? (
                  <img src={tournamentInfo.bannerUrl} alt={tournamentName} />
                ) : (
                  <i className="bi bi-people-fill"></i>
                )}
              </div>
              <div className="wa-header-meta">
                <div className="wa-header-title">{tournamentName}</div>
                <div className="wa-header-subtitle">{headerSubtitle}</div>
              </div>
            </button>
          </div>

          <div className="wa-header-actions" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="wa-icon-btn"
              onClick={() => {
                setShowSearch(prev => !prev);
                setSearchQuery('');
              }}
              aria-label="Search messages"
              title="Search messages"
            >
              <i className="bi bi-search" style={{ fontSize: '0.98rem' }}></i>
            </button>

            <button
              type="button"
              className="wa-icon-btn"
              onClick={() => setShowHeaderMenu(prev => !prev)}
              aria-label="More options"
              title="Menu"
            >
              <i className="bi bi-three-dots-vertical"></i>
            </button>
          </div>

          {showHeaderMenu && (
            <div className="wa-dropdown-menu" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="wa-dropdown-item"
                onClick={() => {
                  setShowHeaderMenu(false);
                  setShowGroupInfo(true);
                }}
              >
                <i className="bi bi-info-circle"></i>
                <span>Lobby info</span>
              </button>
              <button
                type="button"
                className="wa-dropdown-item"
                onClick={() => {
                  setShowHeaderMenu(false);
                  setShowSearch(true);
                }}
              >
                <i className="bi bi-search"></i>
                <span>Search</span>
              </button>
              <button
                type="button"
                className="wa-dropdown-item"
                onClick={toggleTheme}
              >
                <i className={`bi ${isLightTheme ? 'bi-moon-stars' : 'bi-sun'}`}></i>
                <span>{isLightTheme ? 'WhatsApp Dark' : 'WhatsApp Light'}</span>
              </button>
              <button
                type="button"
                className="wa-dropdown-item"
                onClick={() => {
                  setShowHeaderMenu(false);
                  scrollToBottom();
                }}
              >
                <i className="bi bi-arrow-down-circle"></i>
                <span>Jump to latest</span>
              </button>
            </div>
          )}
        </header>

        {/* Inline WhatsApp Search Bar */}
        {showSearch && (
          <div className="wa-search-bar">
            <div className="wa-search-input-wrap">
              <i className="bi bi-search" style={{ color: 'var(--wa-text-secondary)', fontSize: '0.85rem' }}></i>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages or players..."
                autoFocus
              />
              {searchQuery && (
                <span className="wa-search-count">
                  {searchMatchIds.length > 0
                    ? `${activeMatchIndex + 1} of ${searchMatchIds.length}`
                    : '0 results'}
                </span>
              )}
            </div>
            <button
              type="button"
              className="wa-icon-btn"
              style={{ width: 30, height: 30, fontSize: '0.95rem' }}
              disabled={searchMatchIds.length === 0}
              onClick={() => jumpToSearchMatch('prev')}
              title="Previous match"
            >
              <i className="bi bi-chevron-up"></i>
            </button>
            <button
              type="button"
              className="wa-icon-btn"
              style={{ width: 30, height: 30, fontSize: '0.95rem' }}
              disabled={searchMatchIds.length === 0}
              onClick={() => jumpToSearchMatch('next')}
              title="Next match"
            >
              <i className="bi bi-chevron-down"></i>
            </button>
            <button
              type="button"
              className="wa-icon-btn"
              style={{ width: 30, height: 30, fontSize: '0.95rem' }}
              onClick={() => {
                setShowSearch(false);
                setSearchQuery('');
              }}
              title="Close search"
            >
              <i className="bi bi-x-lg"></i>
            </button>
          </div>
        )}

        {/* Chat Wallpaper + Messages + Bottom Composer */}
        <div className="wa-wallpaper-layer">
          <div
            ref={scrollContainerRef}
            className="wa-messages-scroll"
            onScroll={handleScroll}
          >
            {/* Iconic WhatsApp Encrypted / Lobby Notice Banner */}
            <div className="wa-notice-pill">
              <i className="bi bi-lock-fill me-1" style={{ fontSize: '0.68rem' }}></i>
              Messages in this match lobby are visible only to joined players. Tap or swipe any message to reply.
            </div>

            {messages.length > 0 ? (
              messages.map((msg, idx) => {
                const isMine = msg.uid === currentUser?.uid;
                const prevMsg = idx > 0 ? messages[idx - 1] : null;
                const showDateChip = !prevMsg || !isSameDay(prevMsg.timestamp, msg.timestamp);
                const isFirstInGroup = !prevMsg || prevMsg.uid !== msg.uid || showDateChip;
                const senderColor = getSenderColor(msg.uid, isLightTheme);
                const regInfo = tournamentInfo?.registeredPlayers?.[msg.uid];
                const avatarUrl = isMine ? (userProfile?.photoURL || msg.photoURL) : msg.photoURL;
                const isSwiping = swipeState?.id === msg.id;

                return (
                  <React.Fragment key={msg.id}>
                    {showDateChip && (
                      <div className="wa-date-chip">{formatDateChip(msg.timestamp)}</div>
                    )}

                    <div
                      ref={(el) => { msgRefs.current[msg.id] = el; }}
                      className={`wa-msg-row ${isMine ? 'wa-row-mine' : 'wa-row-other'} ${
                        isFirstInGroup ? 'wa-row-spaced' : 'wa-row-grouped'
                      } ${highlightedMsgId === msg.id ? 'wa-msg-highlight' : ''}`}
                    >
                      {/* Group participant avatar on incoming first-of-burst messages */}
                      {!isMine && (
                        <div className="wa-sender-avatar-col">
                          {isFirstInGroup && (
                            <div
                              className="wa-sender-avatar"
                              style={{ backgroundColor: senderColor }}
                            >
                              {avatarUrl ? (
                                <img src={avatarUrl} alt={msg.displayName} />
                              ) : (
                                getInitials(msg.displayName)
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* WhatsApp Message Bubble */}
                      <div
                        className={`wa-bubble ${isMine ? 'wa-bubble-out' : 'wa-bubble-in'} ${
                          isFirstInGroup ? 'wa-has-tail' : ''
                        }`}
                        style={
                          isSwiping
                            ? { transform: `translateX(${swipeState.offset}px)` }
                            : undefined
                        }
                        onClick={() => triggerReply(msg)}
                        onTouchStart={(e) => handleTouchStart(msg.id, e)}
                        onTouchMove={(e) => handleTouchMove(msg.id, e)}
                        onTouchEnd={() => handleTouchEnd(msg)}
                      >
                        {/* Authentic SVG Bubble Tail */}
                        {isFirstInGroup && !isMine && (
                          <svg viewBox="0 0 8 13" width="8" height="13" className="wa-tail wa-tail-in">
                            <path opacity="0.13" d="M1.533,3.568L8,12.193V1H2.812 C1.042,1,0.474,2.156,1.533,3.568z" fill="#000" />
                            <path d="M1.533,2.568L8,11.193V0L2.812,0C1.042,0,0.474,1.156,1.533,2.568z" fill="currentColor" />
                          </svg>
                        )}
                        {isFirstInGroup && isMine && (
                          <svg viewBox="0 0 8 13" width="8" height="13" className="wa-tail wa-tail-out">
                            <path opacity="0.13" d="M5.188,1H0v11.193l6.467-8.625 C7.526,2.156,6.958,1,5.188,1z" fill="#000" />
                            <path d="M5.188,0H0v11.193l6.467-8.625C7.526,1.156,6.958,0,5.188,0z" fill="currentColor" />
                          </svg>
                        )}

                        {/* Hover chevron action button */}
                        <button
                          type="button"
                          className="wa-bubble-chevron"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveBubbleMenuId(prev => (prev === msg.id ? null : msg.id));
                          }}
                          aria-label="Message options"
                        >
                          <i className="bi bi-chevron-down"></i>
                        </button>

                        {activeBubbleMenuId === msg.id && (
                          <div className="wa-bubble-menu" onClick={(e) => e.stopPropagation()}>
                            <button type="button" onClick={() => triggerReply(msg)}>
                              <i className="bi bi-reply-fill"></i>
                              <span>Reply</span>
                            </button>
                            <button type="button" onClick={() => handleCopyMessage(msg.message)}>
                              <i className="bi bi-copy"></i>
                              <span>Copy</span>
                            </button>
                          </div>
                        )}

                        {/* Sender Name on first incoming message of burst */}
                        {!isMine && isFirstInGroup && (
                          <div className="wa-sender-name-row">
                            <span className="wa-sender-name" style={{ color: senderColor }}>
                              {msg.displayName}
                            </span>
                            {regInfo?.username && regInfo.username !== msg.displayName && (
                              <span className="wa-sender-tag">~ {regInfo.username}</span>
                            )}
                          </div>
                        )}

                        {/* Quoted Reply Block */}
                        {msg.replyTo && (
                          <div
                            className="wa-quote-box"
                            style={{
                              borderLeftColor: msg.replyTo.originalSenderUid
                                ? getSenderColor(msg.replyTo.originalSenderUid, isLightTheme)
                                : 'var(--wa-accent)'
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (msg.replyTo?.originalMessageId) {
                                scrollToMessage(msg.replyTo.originalMessageId);
                              }
                            }}
                          >
                            <div
                              className="wa-quote-sender"
                              style={{
                                color: msg.replyTo.originalSenderUid
                                  ? getSenderColor(msg.replyTo.originalSenderUid, isLightTheme)
                                  : 'var(--wa-accent)'
                              }}
                            >
                              {msg.replyTo.originalSenderName}
                            </div>
                            <div className="wa-quote-text">{msg.replyTo.originalMessage}</div>
                          </div>
                        )}

                        {/* Message Body + Inline Timestamp & Double Blue Ticks */}
                        <div className="wa-msg-body">
                          <span>{renderMessageText(msg.message)}</span>
                          <span className="wa-msg-meta-spacer" aria-hidden="true" />
                          <span className="wa-msg-meta">
                            <span className="wa-msg-time">{formatTime(msg.timestamp)}</span>
                            {isMine && (
                              <svg
                                viewBox="0 0 16 11"
                                width="16"
                                height="11"
                                style={{ color: 'var(--wa-tick-read)', flexShrink: 0 }}
                                aria-label="Delivered"
                              >
                                <path
                                  d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273zm3.625 0a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-1.2-1.134-.664.819 1.622 1.622a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273z"
                                  fill="currentColor"
                                />
                              </svg>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })
            ) : (
              <div className="wa-empty-state">
                <div className="wa-empty-icon">
                  <i className="bi bi-chat-dots-fill"></i>
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--wa-text-primary)', marginBottom: 4 }}>
                  No messages yet
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--wa-text-secondary)' }}>
                  Say hi to your lobby squad! Ask for room updates or coordinate before drop.
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Scroll-to-Bottom Floating Action Button */}
          {!isNearBottom && (
            <button
              type="button"
              className="wa-scroll-fab"
              onClick={scrollToBottom}
              aria-label="Scroll to bottom"
            >
              <i className="bi bi-chevron-double-down"></i>
              {unreadWhileAway > 0 && (
                <span className="wa-scroll-fab-badge">{unreadWhileAway}</span>
              )}
            </button>
          )}

          {/* Toast Feedback */}
          {toastMsg && <div className="wa-toast">{toastMsg}</div>}

          {/* WhatsApp Reply Preview Bar */}
          {replyTo && (
            <div className="wa-reply-bar">
              <div
                className="wa-reply-preview-card"
                style={{
                  borderLeftColor: replyTo.originalSenderUid
                    ? getSenderColor(replyTo.originalSenderUid, isLightTheme)
                    : 'var(--wa-accent)'
                }}
              >
                <div
                  className="wa-reply-preview-sender"
                  style={{
                    color: replyTo.originalSenderUid
                      ? getSenderColor(replyTo.originalSenderUid, isLightTheme)
                      : 'var(--wa-accent)'
                  }}
                >
                  {replyTo.originalSenderName}
                </div>
                <div className="wa-reply-preview-text">{replyTo.originalMessage}</div>
              </div>
              <button
                type="button"
                className="wa-icon-btn"
                style={{ width: 32, height: 32, color: 'var(--wa-text-secondary)' }}
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
              >
                <i className="bi bi-x-lg" style={{ fontSize: '0.95rem' }}></i>
              </button>
            </div>
          )}

          {/* Quick Emoji / Esports Callouts Tray */}
          {activeTray === 'emoji' && (
            <div className="wa-tray-drawer">
              <div className="wa-emoji-grid">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="wa-emoji-btn"
                    onClick={() => {
                      setInputVal(prev => prev + emoji);
                      textareaRef.current?.focus();
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTray === 'callouts' && (
            <div className="wa-tray-drawer">
              <div className="wa-quick-callouts">
                {QUICK_CALLOUTS.map((callout) => (
                  <button
                    key={callout}
                    type="button"
                    className="wa-callout-chip"
                    onClick={() => sendMessageText(callout)}
                  >
                    {callout}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Authentic WhatsApp Floating Pill Composer */}
          <form onSubmit={handleFormSubmit} className="wa-composer">
            <div className="wa-input-pill">
              <button
                type="button"
                className={`wa-pill-icon-btn ${activeTray === 'emoji' ? 'active' : ''}`}
                onClick={() => setActiveTray(prev => (prev === 'emoji' ? 'none' : 'emoji'))}
                aria-label="Emojis"
                title="Emojis"
              >
                <i className="bi bi-emoji-smile"></i>
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                className="wa-textarea"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Message"
                autoComplete="off"
              />

              <button
                type="button"
                className={`wa-pill-icon-btn ${activeTray === 'callouts' ? 'active' : ''}`}
                onClick={() => setActiveTray(prev => (prev === 'callouts' ? 'none' : 'callouts'))}
                aria-label="Quick lobby callouts"
                title="Quick lobby callouts"
              >
                <i className="bi bi-lightning-charge-fill" style={{ fontSize: '1.05rem' }}></i>
              </button>
            </div>

            <button
              type="submit"
              className="wa-send-fab"
              disabled={!inputVal.trim() || sending}
              aria-label="Send message"
              title="Send"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </form>
        </div>

        {/* WhatsApp Group Info Drawer */}
        {showGroupInfo && (
          <div className="wa-info-overlay">
            <header className="wa-header">
              <div className="wa-header-left">
                <button
                  type="button"
                  className="wa-icon-btn"
                  onClick={() => setShowGroupInfo(false)}
                  aria-label="Back to chat"
                >
                  <i className="bi bi-arrow-left"></i>
                </button>
                <div className="wa-header-title ms-1">Lobby info</div>
              </div>
            </header>

            <div className="wa-info-body">
              <div className="wa-info-card text-center">
                <div className="wa-info-avatar-lg">
                  {tournamentInfo?.bannerUrl ? (
                    <img src={tournamentInfo.bannerUrl} alt={tournamentName} />
                  ) : (
                    <i className="bi bi-people-fill"></i>
                  )}
                </div>
                <div style={{ fontSize: '1.12rem', fontWeight: 700, color: 'var(--wa-text-primary)' }}>
                  {tournamentName}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--wa-text-secondary)', marginTop: 3 }}>
                  Group · {participantsList.length}{' '}
                  {participantsList.length === 1 ? 'participant' : 'participants'}
                  {tournamentInfo?.maxPlayers ? ` / ${tournamentInfo.maxPlayers} slots` : ''}
                </div>
              </div>

              {(tournamentInfo?.mode || tournamentInfo?.map || tournamentInfo?.prizePool !== undefined) && (
                <div className="wa-info-card">
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      color: 'var(--wa-accent)',
                      marginBottom: 8
                    }}
                  >
                    Match Details
                  </div>
                  <div className="d-flex flex-wrap gap-2" style={{ fontSize: '0.82rem', color: 'var(--wa-text-primary)' }}>
                    {tournamentInfo?.mode && (
                      <span className="wa-callout-chip" style={{ cursor: 'default' }}>
                        Mode: {tournamentInfo.mode}
                      </span>
                    )}
                    {tournamentInfo?.map && (
                      <span className="wa-callout-chip" style={{ cursor: 'default' }}>
                        Map: {tournamentInfo.map}
                      </span>
                    )}
                    {typeof tournamentInfo?.prizePool === 'number' && (
                      <span className="wa-callout-chip" style={{ cursor: 'default' }}>
                        Prize Pool: ₹{tournamentInfo.prizePool}
                      </span>
                    )}
                    {typeof tournamentInfo?.entryFee === 'number' && (
                      <span className="wa-callout-chip" style={{ cursor: 'default' }}>
                        Entry: {tournamentInfo.entryFee > 0 ? `₹${tournamentInfo.entryFee}` : 'Free'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="wa-info-card p-0">
                <div
                  style={{
                    padding: '12px 16px 6px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    color: 'var(--wa-text-secondary)'
                  }}
                >
                  {participantsList.length} {participantsList.length === 1 ? 'Participant' : 'Participants'}
                </div>

                {participantsList.length > 0 ? (
                  participantsList.map((p) => {
                    const isSelf = p.uid === currentUser?.uid;
                    const color = getSenderColor(p.uid, isLightTheme);
                    return (
                      <div key={p.uid} className="wa-participant-row">
                        <div
                          className="wa-sender-avatar"
                          style={{ width: 38, height: 38, fontSize: '0.82rem', backgroundColor: color }}
                        >
                          {isSelf && userProfile?.photoURL ? (
                            <img src={userProfile.photoURL} alt={p.username} />
                          ) : (
                            getInitials(p.username)
                          )}
                        </div>
                        <div className="flex-grow-1 min-w-0">
                          <div
                            style={{
                              fontSize: '0.9rem',
                              fontWeight: 600,
                              color: 'var(--wa-text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {isSelf ? 'You' : p.username}
                          </div>
                          {p.gameUid && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--wa-text-secondary)' }}>
                              UID: {p.gameUid}
                            </div>
                          )}
                        </div>
                        {isSelf && (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              color: 'var(--wa-accent)',
                              border: '1px solid var(--wa-accent)',
                              borderRadius: 4,
                              padding: '1px 6px'
                            }}
                          >
                            Joined
                          </span>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div
                    style={{
                      padding: '14px 16px 18px',
                      fontSize: '0.82rem',
                      color: 'var(--wa-text-secondary)'
                    }}
                  >
                    Participant list will appear here once players join this lobby.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatModal;
