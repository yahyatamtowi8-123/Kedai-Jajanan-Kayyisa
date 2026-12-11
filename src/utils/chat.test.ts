import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  canDeleteChatMessage,
  canEditChatMessage,
  countTotalUnreadForAdmin,
  countUnreadForCustomer,
  detectNewIncomingChatMessages,
  isVoiceNoteMessage,
  resolveCustomerChatThreadId,
  selectUniqueThreadIds,
  sortChatMessagesChronologically,
  sortChatThreadsLatestFirst,
  summarizeThreadAfterMessageMutation,
  toggleThreadSelection,
  validateChatMessageText,
} from './chat';
import type { ChatMessage, ChatThread } from '../types';

test('resolveCustomerChatThreadId derives deterministic customer thread IDs and guest IDs', () => {
  assert.equal(resolveCustomerChatThreadId({ id: 'cust-123' }), 'cust-cust-123');
  const guestA = resolveCustomerChatThreadId(null, 'guest-abc-1');
  assert.equal(guestA, 'guest-abc-1');
  const guestAuto = resolveCustomerChatThreadId(null);
  assert.ok(guestAuto.startsWith('guest-'));
});

test('validateChatMessageText rejects empty and oversized messages', () => {
  assert.equal(validateChatMessageText('   ').ok, false);
  assert.equal(validateChatMessageText('A'.repeat(CHAT_MESSAGE_MAX_LENGTH + 1)).ok, false);
  assert.deepEqual(validateChatMessageText('  Halo kak, apakah cireng ready?  '), {
    ok: true,
    text: 'Halo kak, apakah cireng ready?',
  });
});

test('canEditChatMessage and canDeleteChatMessage enforce sender permissions and voice note edit lock', () => {
  assert.equal(canEditChatMessage({ senderRole: 'customer' }, 'customer'), true);
  assert.equal(canEditChatMessage({ senderRole: 'admin' }, 'customer'), false);
  assert.equal(canEditChatMessage({ senderRole: 'customer' }, 'admin'), false);
  assert.equal(canEditChatMessage({ senderRole: 'admin' }, 'admin'), true);
  assert.equal(
    canEditChatMessage(
      {
        senderRole: 'customer',
        messageType: 'voice',
        audioDataUrl: 'data:audio/webm;base64,AAAAABBBBBCCCCCDDDDDEEEEE',
      },
      'customer'
    ),
    false
  );
  assert.equal(isVoiceNoteMessage({ messageType: 'voice' }), true);

  assert.equal(canDeleteChatMessage({ senderRole: 'customer' }, 'customer'), true);
  assert.equal(canDeleteChatMessage({ senderRole: 'admin' }, 'customer'), false);
  assert.equal(canDeleteChatMessage({ senderRole: 'customer' }, 'admin'), true);
  assert.equal(canDeleteChatMessage({ senderRole: 'admin' }, 'admin'), true);
});

test('toggleThreadSelection and selectUniqueThreadIds manage bulk thread selection accurately', () => {
  let selected = toggleThreadSelection([], 't-1');
  assert.deepEqual(selected, ['t-1']);
  selected = toggleThreadSelection(selected, 't-2');
  assert.deepEqual(selected, ['t-1', 't-2']);
  selected = toggleThreadSelection(selected, 't-1');
  assert.deepEqual(selected, ['t-2']);

  assert.deepEqual(
    selectUniqueThreadIds([{ id: 't-1' }, { id: 't-2' }, { id: 't-1' }]),
    ['t-1', 't-2']
  );
});

test('sortChatMessagesChronologically and summarizeThreadAfterMessageMutation track edits and deletes', () => {
  const m1: ChatMessage = {
    id: 'msg-1',
    threadId: 'thread-1',
    senderRole: 'customer',
    senderName: 'Budi',
    text: 'Halo Admin',
    createdAt: '2026-04-10T10:00:00.000Z',
  };
  const m2: ChatMessage = {
    id: 'msg-2',
    threadId: 'thread-1',
    senderRole: 'admin',
    senderName: 'Admin Kayyisa',
    text: 'Halo Kak Budi, silakan pesan',
    createdAt: '2026-04-10T10:01:00.000Z',
    isEdited: true,
    editedAt: '2026-04-10T10:02:00.000Z',
  };

  const sorted = sortChatMessagesChronologically([m2, m1]);
  assert.deepEqual(
    sorted.map((m) => m.id),
    ['msg-1', 'msg-2']
  );

  const afterEdit = summarizeThreadAfterMessageMutation(sorted);
  assert.equal(afterEdit.lastMessageText, 'Halo Kak Budi, silakan pesan');
  assert.equal(afterEdit.lastMessageSender, 'admin');

  const afterDeleteLatest = summarizeThreadAfterMessageMutation([m1]);
  assert.equal(afterDeleteLatest.lastMessageText, 'Halo Admin');
  assert.equal(afterDeleteLatest.lastMessageSender, 'customer');

  const afterDeleteAll = summarizeThreadAfterMessageMutation([], '2026-04-10T10:05:00.000Z');
  assert.equal(afterDeleteAll.lastMessageText, 'Belum ada pesan');
  assert.equal(afterDeleteAll.lastMessageAt, '2026-04-10T10:05:00.000Z');
});

test('sortChatThreadsLatestFirst, unread counts, and incoming message detection work accurately', () => {
  const threads: ChatThread[] = [
    {
      id: 't-old',
      participantType: 'customer',
      customerName: 'Siti',
      lastMessageText: 'Makasih',
      lastMessageAt: '2026-04-10T09:00:00.000Z',
      unreadForAdmin: 0,
      unreadForCustomer: 2,
      createdAt: '2026-04-10T08:00:00.000Z',
      updatedAt: '2026-04-10T09:00:00.000Z',
    },
    {
      id: 't-new',
      participantType: 'guest',
      customerName: 'Tamu',
      lastMessageText: 'Ada es teh?',
      lastMessageAt: '2026-04-10T11:00:00.000Z',
      unreadForAdmin: 3,
      unreadForCustomer: 0,
      createdAt: '2026-04-10T11:00:00.000Z',
      updatedAt: '2026-04-10T11:00:00.000Z',
    },
  ];

  const sorted = sortChatThreadsLatestFirst(threads);
  assert.equal(sorted[0].id, 't-new');
  assert.equal(countTotalUnreadForAdmin(threads), 3);
  assert.equal(countUnreadForCustomer(threads[0]), 2);

  const known = new Set(['m-1']);
  const detected = detectNewIncomingChatMessages(
    known,
    [
      {
        id: 'm-1',
        threadId: 't-new',
        senderRole: 'customer',
        senderName: 'Tamu',
        text: 'Halo',
        createdAt: '2026-04-10T11:00:00.000Z',
      },
      {
        id: 'm-2',
        threadId: 't-new',
        senderRole: 'admin',
        senderName: 'Admin',
        text: 'Ada kak',
        createdAt: '2026-04-10T11:01:00.000Z',
      },
      {
        id: 'm-3',
        threadId: 't-new',
        senderRole: 'customer',
        senderName: 'Tamu',
        text: 'Pesan 2 ya',
        createdAt: '2026-04-10T11:02:00.000Z',
      },
    ],
    'customer'
  );
  assert.deepEqual(
    detected.newIncoming.map((m) => m.id),
    ['m-3']
  );
  assert.equal(detected.nextKnownIds.size, 3);
});
