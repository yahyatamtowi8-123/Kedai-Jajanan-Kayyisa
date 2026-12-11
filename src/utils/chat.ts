import type { ChatMessage, ChatSenderRole, ChatThread, CustomerAccount } from '../types';

export const CHAT_MESSAGE_MAX_LENGTH = 1000;
export const GUEST_CHAT_THREAD_STORAGE_KEY = 'kayyisa_guest_chat_thread_id_v1';

export function sanitizeChatId(raw: string): string {
  const clean = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '-');
  return (clean.length >= 2 ? clean : `chat-${clean || Date.now()}`).slice(0, 128);
}

export function resolveCustomerChatThreadId(
  customer: Pick<CustomerAccount, 'id'> | null,
  guestThreadId?: string
): string {
  if (customer?.id) {
    return sanitizeChatId(`cust-${customer.id}`);
  }
  const cleanGuest = String(guestThreadId || '').trim();
  if (cleanGuest.length >= 4) {
    return sanitizeChatId(cleanGuest);
  }
  return `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadOrCreateGuestChatThreadId(): string {
  if (typeof window === 'undefined') {
    return resolveCustomerChatThreadId(null);
  }
  try {
    const existing = window.localStorage.getItem(GUEST_CHAT_THREAD_STORAGE_KEY);
    if (existing && existing.trim().length >= 4) {
      return sanitizeChatId(existing);
    }
    const created = resolveCustomerChatThreadId(null);
    window.localStorage.setItem(GUEST_CHAT_THREAD_STORAGE_KEY, created);
    return created;
  } catch {
    return resolveCustomerChatThreadId(null);
  }
}

export function validateChatMessageText(
  rawText: string
): { ok: true; text: string } | { ok: false; error: string } {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Pesan tidak boleh kosong.' };
  }
  if (trimmed.length > CHAT_MESSAGE_MAX_LENGTH) {
    return {
      ok: false,
      error: `Pesan maksimal ${CHAT_MESSAGE_MAX_LENGTH} karakter.`,
    };
  }
  return { ok: true, text: trimmed };
}

export const LONG_PRESS_SELECT_MS = 450;

export function isVoiceNoteMessage(
  message: Pick<ChatMessage, 'messageType' | 'audioDataUrl'>
): boolean {
  return message.messageType === 'voice' || Boolean(message.audioDataUrl);
}

export function canEditChatMessage(
  message: Pick<ChatMessage, 'senderRole' | 'messageType' | 'audioDataUrl'>,
  actorRole: ChatSenderRole
): boolean {
  if (isVoiceNoteMessage(message)) return false;
  return message.senderRole === actorRole;
}

export function canDeleteChatMessage(
  message: Pick<ChatMessage, 'senderRole'>,
  actorRole: ChatSenderRole
): boolean {
  return message.senderRole === actorRole || actorRole === 'admin';
}

export function toggleThreadSelection(selectedIds: string[], threadId: string): string[] {
  if (!threadId) return selectedIds;
  return selectedIds.includes(threadId)
    ? selectedIds.filter((id) => id !== threadId)
    : [...selectedIds, threadId];
}

export function selectUniqueThreadIds(threads: Pick<ChatThread, 'id'>[]): string[] {
  return Array.from(new Set(threads.map((t) => t.id).filter(Boolean)));
}

export function sortChatMessagesChronologically(messages: ChatMessage[]): ChatMessage[] {
  return [...messages].sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt < b.createdAt ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function sortChatThreadsLatestFirst(threads: ChatThread[]): ChatThread[] {
  return [...threads].sort((a, b) => {
    const aTime = a.lastMessageAt || a.updatedAt || a.createdAt;
    const bTime = b.lastMessageAt || b.updatedAt || b.createdAt;
    if (aTime !== bTime) {
      return bTime > aTime ? 1 : -1;
    }
    return a.id < b.id ? -1 : 1;
  });
}

export function summarizeThreadAfterMessageMutation(
  remainingMessages: ChatMessage[],
  fallbackTime: string = new Date().toISOString()
): {
  lastMessageText: string;
  lastMessageSender?: ChatSenderRole;
  lastMessageAt: string;
} {
  const sorted = sortChatMessagesChronologically(remainingMessages);
  const last = sorted[sorted.length - 1];
  if (!last) {
    return {
      lastMessageText: 'Belum ada pesan',
      lastMessageSender: undefined,
      lastMessageAt: fallbackTime,
    };
  }
  const preview = isVoiceNoteMessage(last)
    ? last.text || 'Pesan suara'
    : last.text;
  return {
    lastMessageText: preview.slice(0, 160),
    lastMessageSender: last.senderRole,
    lastMessageAt: last.createdAt,
  };
}

export function countTotalUnreadForAdmin(threads: ChatThread[]): number {
  return threads.reduce((sum, t) => sum + Math.max(0, Number(t.unreadForAdmin) || 0), 0);
}

export function countUnreadForCustomer(thread: ChatThread | null | undefined): number {
  if (!thread) return 0;
  return Math.max(0, Number(thread.unreadForCustomer) || 0);
}

export function detectNewIncomingChatMessages(
  previousKnownIds: Set<string>,
  messages: ChatMessage[],
  incomingFromRole: ChatSenderRole
): {
  newIncoming: ChatMessage[];
  nextKnownIds: Set<string>;
} {
  const nextKnownIds = new Set(messages.map((m) => m.id));
  const newIncoming = messages.filter(
    (m) => !previousKnownIds.has(m.id) && m.senderRole === incomingFromRole
  );
  return { newIncoming, nextKnownIds };
}
