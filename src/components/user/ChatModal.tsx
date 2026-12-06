import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { ref, push, query, limitToLast, onValue, get, set, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useBackModal } from '../../hooks/useBackNav';
import { popBackStep, pushBackStep } from '../../utils/navigationHistory';

const IMGBB_API_KEY = '17524c13e2cca244c03f6ad0db42e5e0';
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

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
  originalImageUrl?: string;
}

interface ChatMessage {
  id: string;
  uid: string;
  displayName: string;
  photoURL?: string;
  message: string;
  imageUrl?: string;
  timestamp: number;
  replyTo?: ReplyContext;
  reactions?: Record<string, string>;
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

interface CachedUserMeta {
  photoURL?: string;
  displayName?: string;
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

const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥'];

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

const uploadImageToImgbb = async (file: File): Promise<string> => {
  const formData = new FormData();
  formData.append('image', file);
  const resp = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
    method: 'POST',
    body: formData
  });
  const data = await resp.json();
  if (!data?.success || !data?.data?.url) {
    throw new Error(data?.error?.message || 'Image upload failed');
  }
  return data.data.url as string;
};

const ChatModal: React.FC<ChatModalProps> = ({ tournamentId, tournamentName, onClose }) => {
  const { currentUser, userProfile, isAdmin } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tournamentInfo, setTournamentInfo] = useState<TournamentInfo | null>(null);
  const [inputVal, setInputVal] = useState('');
  const [sending, setSending] = useState(false);

  // User avatar cache & failed image tracking
  const [userProfilesMap, setUserProfilesMap] = useState<Record<string, CachedUserMeta>>({});
  const [failedImgUrls, setFailedImgUrls] = useState<Record<string, boolean>>({});
  const fetchedUidsRef = useRef<Set<string>>(new Set());

  // Image upload & lightbox states
  const [pendingImage, setPendingImage] = useState<{ file: File; previewUrl: string } | null>(null);
  const [imageCaption, setImageCaption] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; sender: string; time: number; caption?: string } | null>(null);

  // Reply & selection state
  const [replyTo, setReplyTo] = useState<ReplyContext | null>(null);
  const [activeBubbleMenuId, setActiveBubbleMenuId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Header & drawers state
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const groupInfoModal = useBackModal(false);
  const showGroupInfo = groupInfoModal.isOpen;
  const setShowGroupInfo = (v: boolean) => (v ? groupInfoModal.open() : groupInfoModal.close());
  const chatMountedRef = useRef(true);
  const lightboxStepIdRef = useRef<number | null>(null);
  const lightboxOpenRef = useRef(false);
  lightboxOpenRef.current = Boolean(lightboxImage);
  useEffect(() => {
    chatMountedRef.current = true;
    return () => { chatMountedRef.current = false; };
  }, []);

  const openLightbox = (img: { url: string; sender: string; time: number; caption?: string }) => {
    lightboxStepIdRef.current = pushBackStep(
      () => {
        setLightboxImage(null);
        lightboxStepIdRef.current = null;
      },
      () => chatMountedRef.current && lightboxOpenRef.current
    );
    setLightboxImage(img);
  };

  const closeLightbox = () => {
    popBackStep(lightboxStepIdRef.current, () => {
      setLightboxImage(null);
      lightboxStepIdRef.current = null;
    });
  };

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
  const imageInputRef = useRef<HTMLInputElement>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Refs for accurate scroll behavior (prevents snapping back when scrolling up)
  const isNearBottomRef = useRef(true);
  const initialScrollDoneRef = useRef(false);
  const prevLastMsgIdRef = useRef<string | null>(null);

  const showToast = useCallback((text: string) => {
    setToastMsg(text);
    setTimeout(() => {
      setToastMsg(prev => (prev === text ? null : prev));
    }, 2200);
  }, []);

  const markImgFailed = useCallback((url: string) => {
    if (!url) return;
    setFailedImgUrls(prev => (prev[url] ? prev : { ...prev, [url]: true }));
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

  // Subscribe to real-time chat updates using onValue (handles new messages + live emoji reactions cleanly)
  useEffect(() => {
    setMessages([]);
    setReplyTo(null);
    setUnreadWhileAway(0);
    setIsNearBottom(true);
    isNearBottomRef.current = true;
    initialScrollDoneRef.current = false;
    prevLastMsgIdRef.current = null;

    const chatRef = query(ref(db, `chats/${tournamentId}`), limitToLast(80));
    const unsubscribe = onValue(chatRef, (snapshot) => {
      const list: ChatMessage[] = [];
      snapshot.forEach((child) => {
        const val = child.val();
        if (val) {
          list.push({
            id: child.key as string,
            uid: val.uid,
            displayName: val.displayName || 'Player',
            photoURL: val.photoURL || '',
            message: val.message || '',
            imageUrl: val.imageUrl || '',
            timestamp: typeof val.timestamp === 'number' ? val.timestamp : Date.now(),
            replyTo: val.replyTo,
            reactions: val.reactions || undefined
          });
        }
      });
      setMessages(list);
    });

    return () => {
      unsubscribe();
    };
  }, [tournamentId]);

  // Subscribe to tournament metadata & registered players
  useEffect(() => {
    const tourneyRef = ref(db, `tournaments/${tournamentId}`);
    const unsubscribe = onValue(tourneyRef, (snapshot) => {
      if (snapshot.exists()) {
        setTournamentInfo(snapshot.val() as TournamentInfo);
      }
    });
    return () => unsubscribe();
  }, [tournamentId]);

  // Fetch player profile photos & names for all UIDs in messages and registeredPlayers
  useEffect(() => {
    const uidsToFetch = new Set<string>();
    messages.forEach(m => {
      if (m.uid && !fetchedUidsRef.current.has(m.uid)) uidsToFetch.add(m.uid);
    });
    if (tournamentInfo?.registeredPlayers) {
      Object.keys(tournamentInfo.registeredPlayers).forEach(uid => {
        if (uid && !fetchedUidsRef.current.has(uid)) uidsToFetch.add(uid);
      });
    }

    if (uidsToFetch.size === 0) return;

    uidsToFetch.forEach(uid => fetchedUidsRef.current.add(uid));

    Promise.all(
      Array.from(uidsToFetch).map(async (uid) => {
        try {
          const snap = await get(ref(db, `users/${uid}`));
          if (snap.exists()) {
            const val = snap.val();
            return {
              uid,
              meta: {
                photoURL: val.photoURL || '',
                displayName: val.displayName || ''
              } as CachedUserMeta
            };
          }
        } catch {
          // Ignore permission/read errors on restricted user profiles
        }
        return null;
      })
    ).then((results) => {
      const additions: Record<string, CachedUserMeta> = {};
      results.forEach(res => {
        if (res) additions[res.uid] = res.meta;
      });
      if (Object.keys(additions).length > 0) {
        setUserProfilesMap(prev => ({ ...prev, ...additions }));
      }
    });
  }, [messages, tournamentInfo?.registeredPlayers]);

  // Smart auto-scroll: ONLY reacts when a genuinely new last message arrives (never when scrolling up or reacting)
  useEffect(() => {
    if (messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    const isNewLastMessage = lastMsg.id !== prevLastMsgIdRef.current;

    if (!isNewLastMessage) return;
    prevLastMsgIdRef.current = lastMsg.id;

    const sentByMe = lastMsg.uid === currentUser?.uid;

    if (!initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      });
      setUnreadWhileAway(0);
      return;
    }

    if (isNearBottomRef.current || sentByMe) {
      requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      });
      setUnreadWhileAway(0);
    } else {
      setUnreadWhileAway(prev => prev + 1);
    }
  }, [messages, currentUser?.uid]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [inputVal]);

  // Clean up pending image object URL on unmount/change
  useEffect(() => {
    return () => {
      if (pendingImage?.previewUrl) {
        URL.revokeObjectURL(pendingImage.previewUrl);
      }
    };
  }, [pendingImage]);

  // Close popovers on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxImage) closeLightbox();
        else if (pendingImage) {
          setPendingImage(null);
          setImageCaption('');
        } else if (activeBubbleMenuId) setActiveBubbleMenuId(null);
        else if (showHeaderMenu) setShowHeaderMenu(false);
        else if (showGroupInfo) groupInfoModal.close();
        else if (showSearch) {
          setShowSearch(false);
          setSearchQuery('');
        } else if (activeTray !== 'none') setActiveTray('none');
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxImage, pendingImage, activeBubbleMenuId, showHeaderMenu, showGroupInfo, showSearch, activeTray, onClose]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < 85;
    isNearBottomRef.current = near;
    setIsNearBottom(near);
    if (near && unreadWhileAway > 0) {
      setUnreadWhileAway(0);
    }
    if (activeBubbleMenuId) setActiveBubbleMenuId(null);
  };

  const scrollToBottom = () => {
    isNearBottomRef.current = true;
    setIsNearBottom(true);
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

  const canSendInLobby = (): boolean => {
    if (!currentUser || !userProfile) return false;
    if (!userProfile.joinedTournaments?.[tournamentId] && !isAdmin) {
      showToast('Only joined players can send messages in this lobby');
      return false;
    }
    return true;
  };

  const sendMessagePayload = async (text: string, imageUrl?: string) => {
    if (!currentUser || !userProfile || sending) return;
    if (!canSendInLobby()) return;

    const trimmed = text.trim();
    if (!trimmed && !imageUrl) return;

    const messageData: Record<string, any> = {
      uid: currentUser.uid,
      displayName: userProfile.displayName || 'Player',
      message: trimmed,
      timestamp: serverTimestamp()
    };

    if (userProfile.photoURL) {
      messageData.photoURL = userProfile.photoURL;
    }
    if (imageUrl) {
      messageData.imageUrl = imageUrl;
    }
    if (replyTo) {
      messageData.replyTo = replyTo;
    }

    setSending(true);
    try {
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
    sendMessagePayload(inputVal);
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessagePayload(inputVal);
    }
  };

  // Image file selection & paste handlers
  const handleSelectImageFile = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      showToast('Image must be smaller than 10 MB');
      return;
    }
    if (!canSendInLobby()) return;

    const previewUrl = URL.createObjectURL(file);
    setPendingImage({ file, previewUrl });
    setImageCaption(inputVal);
    setActiveTray('none');
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleSelectImageFile(file);
          break;
        }
      }
    }
  };

  const handleSendPendingImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingImage || uploadingImage || !canSendInLobby()) return;

    setUploadingImage(true);
    try {
      const uploadedUrl = await uploadImageToImgbb(pendingImage.file);
      await sendMessagePayload(imageCaption, uploadedUrl);
      setPendingImage(null);
      setImageCaption('');
      setInputVal('');
    } catch (err: any) {
      console.error('Image upload failed:', err);
      showToast(err?.message || 'Failed to upload image');
    } finally {
      setUploadingImage(false);
    }
  };

  // Emoji reaction handler
  const handleToggleReaction = async (msg: ChatMessage, emoji: string) => {
    if (!currentUser || !userProfile) return;
    if (!canSendInLobby()) return;

    const currentReaction = msg.reactions?.[currentUser.uid];
    const nextReaction = currentReaction === emoji ? null : emoji;
    setActiveBubbleMenuId(null);

    try {
      await set(ref(db, `chats/${tournamentId}/${msg.id}/reactions/${currentUser.uid}`), nextReaction);
    } catch (err: any) {
      console.error('Failed to update reaction:', err);
      showToast('Could not add reaction');
    }
  };

  const triggerReply = (msg: ChatMessage) => {
    const baseText = msg.message
      ? msg.message
      : msg.imageUrl
        ? '📷 Photo'
        : '';
    const snippet = baseText.length > 90 ? `${baseText.substring(0, 90)}...` : baseText;
    const replyPayload: ReplyContext = {
      originalMessageId: msg.id,
      originalSenderUid: msg.uid,
      originalSenderName: msg.uid === currentUser?.uid ? 'You' : msg.displayName,
      originalMessage: snippet
    };
    if (msg.imageUrl) {
      replyPayload.originalImageUrl = msg.imageUrl;
    }
    setReplyTo(replyPayload);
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
      username: info?.username || userProfilesMap[uid]?.displayName || 'Player',
      gameUid: info?.gameUid || '',
      joinedAt: info?.joinedAt || 0
    }));
  }, [tournamentInfo, userProfilesMap]);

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
    return remaining > 0 ? `${names.join(', ')}, +${remaining} more` : names.join(', ');
  }, [participantsList, currentUser?.uid]);

  const resolveAvatarUrl = (uid: string, fallbackUrl?: string): string => {
    if (uid === currentUser?.uid && userProfile?.photoURL) {
      return userProfile.photoURL;
    }
    if (userProfilesMap[uid]?.photoURL) {
      return userProfilesMap[uid].photoURL as string;
    }
    return fallbackUrl || '';
  };

  const renderAvatar = (uid: string, name: string, fallbackUrl?: string, size = 28) => {
    const url = resolveAvatarUrl(uid, fallbackUrl);
    const color = getSenderColor(uid, isLightTheme);
    const showImage = Boolean(url) && !failedImgUrls[url];

    return (
      <div
        className="wa-sender-avatar"
        style={{
          width: size,
          height: size,
          borderRadius: 0,
          fontSize: size >= 36 ? '0.82rem' : '0.72rem',
          backgroundColor: color
        }}
      >
        {showImage ? (
          <img
            src={url}
            alt={name}
            onError={() => markImgFailed(url)}
          />
        ) : (
          getInitials(name)
        )}
      </div>
    );
  };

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

  const renderDoubleTicks = (isLightOverlay = false) => (
    <svg
      viewBox="0 0 16 11"
      width="16"
      height="11"
      style={{ color: isLightOverlay ? '#53BDEB' : 'var(--wa-tick-read)', flexShrink: 0 }}
      aria-label="Delivered"
    >
      <path
        d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273zm3.625 0a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-1.2-1.134-.664.819 1.622 1.622a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273z"
        fill="currentColor"
      />
    </svg>
  );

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
        {/* Hidden File Input for Image Uploads */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            handleSelectImageFile(file);
          }}
        />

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
                {tournamentInfo?.bannerUrl && !failedImgUrls[tournamentInfo.bannerUrl] ? (
                  <img
                    src={tournamentInfo.bannerUrl}
                    alt={tournamentName}
                    onError={() => markImgFailed(tournamentInfo.bannerUrl || '')}
                  />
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
              Messages in this match lobby are visible only to joined players. Tap or swipe to reply, or tap <i className="bi bi-chevron-down"></i> to react.
            </div>

            {messages.length > 0 ? (
              messages.map((msg, idx) => {
                const isMine = msg.uid === currentUser?.uid;
                const prevMsg = idx > 0 ? messages[idx - 1] : null;
                const showDateChip = !prevMsg || !isSameDay(prevMsg.timestamp, msg.timestamp);
                const isFirstInGroup = !prevMsg || prevMsg.uid !== msg.uid || showDateChip;
                const senderColor = getSenderColor(msg.uid, isLightTheme);
                const regInfo = tournamentInfo?.registeredPlayers?.[msg.uid];
                const isSwiping = swipeState?.id === msg.id;

                // Aggregate reactions by emoji
                const reactionEntries = aggregateReactions(msg.reactions);
                const myReaction = currentUser?.uid ? msg.reactions?.[currentUser.uid] : undefined;

                return (
                  <React.Fragment key={msg.id}>
                    {showDateChip && (
                      <div className="wa-date-chip">{formatDateChip(msg.timestamp)}</div>
                    )}

                    <div
                      ref={(el) => { msgRefs.current[msg.id] = el; }}
                      className={`wa-msg-row ${isMine ? 'wa-row-mine' : 'wa-row-other'} ${isFirstInGroup ? 'wa-row-spaced' : 'wa-row-grouped'
                        } ${highlightedMsgId === msg.id ? 'wa-msg-highlight' : ''}`}
                    >
                      {/* Group participant avatar on incoming first-of-burst messages */}
                      {!isMine && (
                        <div className="wa-sender-avatar-col">
                          {isFirstInGroup && renderAvatar(msg.uid, msg.displayName, msg.photoURL, 28)}
                        </div>
                      )}

                      <div className="wa-bubble-wrap">
                        {/* WhatsApp Message Bubble */}
                        <div
                          className={`wa-bubble ${isMine ? 'wa-bubble-out' : 'wa-bubble-in'} ${isFirstInGroup ? 'wa-has-tail' : ''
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

                          {/* Bubble Action Chevron (Reactions + Reply + Copy) */}
                          <button
                            type="button"
                            className="wa-bubble-chevron"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveBubbleMenuId(prev => (prev === msg.id ? null : msg.id));
                            }}
                            aria-label="Message options and reactions"
                            title="React / Options"
                          >
                            <i className="bi bi-chevron-down"></i>
                          </button>

                          {activeBubbleMenuId === msg.id && (
                            <div
                              className={`wa-bubble-menu ${isMine ? 'wa-bubble-menu-mine' : 'wa-bubble-menu-other'}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="wa-reaction-strip">
                                {REACTION_EMOJIS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    className={`wa-reaction-strip-btn ${myReaction === emoji ? 'active' : ''}`}
                                    onClick={() => handleToggleReaction(msg, emoji)}
                                    aria-label={`React with ${emoji}`}
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                              <button type="button" onClick={() => triggerReply(msg)}>
                                <i className="bi bi-reply-fill"></i>
                                <span>Reply</span>
                              </button>
                              {msg.message && (
                                <button type="button" onClick={() => handleCopyMessage(msg.message)}>
                                  <i className="bi bi-copy"></i>
                                  <span>Copy</span>
                                </button>
                              )}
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
                              className="wa-quote-box wa-quote-box-flex"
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
                              <div style={{ minWidth: 0, flex: 1 }}>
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
                              {msg.replyTo.originalImageUrl && (
                                <img
                                  src={msg.replyTo.originalImageUrl}
                                  alt="Quoted attachment"
                                  className="wa-quote-thumb"
                                />
                              )}
                            </div>
                          )}

                          {/* Optional Image Attachment */}
                          {msg.imageUrl && (
                            <div
                              className="wa-bubble-image-wrap"
                              onClick={(e) => {
                                e.stopPropagation();
                                openLightbox({
                                  url: msg.imageUrl as string,
                                  sender: isMine ? 'You' : msg.displayName,
                                  time: msg.timestamp,
                                  caption: msg.message
                                });
                              }}
                            >
                              <img
                                src={msg.imageUrl}
                                alt={msg.message || 'Lobby photo'}
                                className="wa-bubble-image"
                                loading="lazy"
                              />
                              {!msg.message && (
                                <span className="wa-img-meta-overlay">
                                  <span className="wa-msg-time">{formatTime(msg.timestamp)}</span>
                                  {isMine && renderDoubleTicks(true)}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Message Body + Inline Timestamp & Double Blue Ticks */}
                          {(msg.message || !msg.imageUrl) && (
                            <div className="wa-msg-body" style={msg.imageUrl ? { marginTop: 4 } : undefined}>
                              <span>{renderMessageText(msg.message)}</span>
                              <span className="wa-msg-meta-spacer" aria-hidden="true" />
                              <span className="wa-msg-meta">
                                <span className="wa-msg-time">{formatTime(msg.timestamp)}</span>
                                {isMine && renderDoubleTicks(false)}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Message Emoji Reactions Row */}
                        {reactionEntries.length > 0 && (
                          <div className="wa-reactions-row">
                            {reactionEntries.map(([emoji, count]) => (
                              <button
                                key={emoji}
                                type="button"
                                className={`wa-reaction-chip ${myReaction === emoji ? 'active' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleReaction(msg, emoji);
                                }}
                                title={myReaction === emoji ? 'Tap to remove your reaction' : `React with ${emoji}`}
                              >
                                <span>{emoji}</span>
                                {count > 1 && <span className="wa-reaction-count">{count}</span>}
                              </button>
                            ))}
                          </div>
                        )}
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
                  Say hi to your lobby squad! Ask for room updates or share screenshots before drop.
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
                className="wa-reply-preview-card wa-quote-box-flex"
                style={{
                  borderLeftColor: replyTo.originalSenderUid
                    ? getSenderColor(replyTo.originalSenderUid, isLightTheme)
                    : 'var(--wa-accent)'
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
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
                {replyTo.originalImageUrl && (
                  <img
                    src={replyTo.originalImageUrl}
                    alt="Reply thumbnail"
                    className="wa-quote-thumb"
                  />
                )}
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
                    onClick={() => sendMessagePayload(callout)}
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
                onPaste={handlePaste}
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
                <i className="bi bi-lightning-charge-fill" style={{ fontSize: '1.02rem' }}></i>
              </button>

              <button
                type="button"
                className="wa-pill-icon-btn"
                onClick={() => imageInputRef.current?.click()}
                aria-label="Upload image"
                title="Send image"
              >
                <i className="bi bi-camera-fill" style={{ fontSize: '1.08rem' }}></i>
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

        {/* WhatsApp Image Preview & Caption Overlay */}
        {pendingImage && (
          <div className="wa-image-preview-overlay">
            <header className="wa-header" style={{ backgroundColor: '#111b21', borderBottomColor: 'rgba(255,255,255,0.08)' }}>
              <div className="wa-header-left">
                <button
                  type="button"
                  className="wa-icon-btn"
                  style={{ color: '#e9edef' }}
                  disabled={uploadingImage}
                  onClick={() => {
                    setPendingImage(null);
                    setImageCaption('');
                  }}
                  aria-label="Discard image"
                >
                  <i className="bi bi-x-lg"></i>
                </button>
                <div className="wa-header-title ms-1" style={{ color: '#e9edef' }}>Send photo</div>
              </div>
            </header>

            <div className="wa-image-preview-stage">
              <img src={pendingImage.previewUrl} alt="Preview" />
            </div>

            <form onSubmit={handleSendPendingImage} className="wa-composer" style={{ paddingBottom: 12 }}>
              <div className="wa-input-pill" style={{ backgroundColor: '#2a3942' }}>
                <input
                  type="text"
                  className="wa-textarea"
                  style={{ color: '#e9edef', paddingLeft: 12 }}
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  placeholder="Add a caption..."
                  disabled={uploadingImage}
                  autoFocus
                />
              </div>

              <button
                type="submit"
                className="wa-send-fab"
                disabled={uploadingImage}
                aria-label="Send photo"
              >
                {uploadingImage ? (
                  <span className="spinner-border spinner-border-sm text-white" role="status" aria-hidden="true"></span>
                ) : (
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                  </svg>
                )}
              </button>
            </form>
          </div>
        )}

        {/* Fullscreen Image Lightbox */}
        {lightboxImage && (
          <div className="wa-lightbox-overlay" onClick={closeLightbox}>
            <div className="wa-lightbox-header" onClick={(e) => e.stopPropagation()}>
              <div className="wa-header-left">
                <button
                  type="button"
                  className="wa-icon-btn"
                  style={{ color: '#e9edef' }}
                  onClick={closeLightbox}
                  aria-label="Close viewer"
                >
                  <i className="bi bi-arrow-left"></i>
                </button>
                <div className="ms-2">
                  <div style={{ fontSize: '0.94rem', fontWeight: 600 }}>{lightboxImage.sender}</div>
                  <div style={{ fontSize: '0.72rem', color: '#8696a0' }}>{formatTime(lightboxImage.time)}</div>
                </div>
              </div>
              <a
                href={lightboxImage.url}
                target="_blank"
                rel="noopener noreferrer"
                className="wa-icon-btn"
                style={{ color: '#e9edef' }}
                title="Open original"
              >
                <i className="bi bi-box-arrow-up-right" style={{ fontSize: '0.98rem' }}></i>
              </a>
            </div>
            <div className="wa-lightbox-body" onClick={(e) => e.stopPropagation()}>
              <img src={lightboxImage.url} alt={lightboxImage.caption || 'Lobby photo'} />
              {lightboxImage.caption && (
                <div style={{ marginTop: 12, color: '#e9edef', fontSize: '0.88rem', textAlign: 'center' }}>
                  {lightboxImage.caption}
                </div>
              )}
            </div>
          </div>
        )}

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
                  {tournamentInfo?.bannerUrl && !failedImgUrls[tournamentInfo.bannerUrl] ? (
                    <img
                      src={tournamentInfo.bannerUrl}
                      alt={tournamentName}
                      onError={() => markImgFailed(tournamentInfo.bannerUrl || '')}
                    />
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
                    return (
                      <div key={p.uid} className="wa-participant-row">
                        {renderAvatar(p.uid, p.username, undefined, 38)}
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

function aggregateReactions(reactions?: Record<string, string>): Array<[string, number]> {
  if (!reactions) return [];
  const counts: Record<string, number> = {};
  Object.values(reactions).forEach((emoji) => {
    if (typeof emoji === 'string' && emoji.trim()) {
      counts[emoji] = (counts[emoji] || 0) + 1;
    }
  });
  return Object.entries(counts);
}

export default ChatModal;
