import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ANNOUNCEMENT_POSTER_LENGTH,
  MAX_ANNOUNCEMENT_FILE_SIZE_BYTES,
  MAX_QRIS_IMAGE_LENGTH,
  MAX_PAYMENT_PROOF_LENGTH,
  computeRemainingAnnouncementPosterBudget,
  isSupportedPosterImageFile,
  isValidAnnouncementImageUrl,
  isValidQrisImageUrl,
  isValidPaymentProofUrl,
  sanitizeAnnouncementsForSync,
} from './image';

test('isValidAnnouncementImageUrl accepts safe image data URLs and http(s) URLs only', () => {
  assert.equal(isValidAnnouncementImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isValidAnnouncementImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidAnnouncementImageUrl('data:image/webp;base64,UklGRh4='), true);
  assert.equal(isValidAnnouncementImageUrl('https://example.com/poster.jpg'), true);

  assert.equal(isValidAnnouncementImageUrl(''), false);
  assert.equal(isValidAnnouncementImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidAnnouncementImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(
    isValidAnnouncementImageUrl('data:image/jpeg;base64,' + 'A'.repeat(MAX_ANNOUNCEMENT_POSTER_LENGTH)),
    false
  );
});

test('isSupportedPosterImageFile validates MIME type and size bounds', () => {
  assert.equal(isSupportedPosterImageFile({ type: 'image/png', size: 120000 }).ok, true);
  assert.equal(isSupportedPosterImageFile({ type: 'image/jpeg', size: 250000 }).ok, true);
  assert.equal(isSupportedPosterImageFile({ type: 'application/pdf', size: 50000 }).ok, false);
  assert.equal(isSupportedPosterImageFile({ type: 'image/png', size: 0 }).ok, false);
  assert.equal(
    isSupportedPosterImageFile({ type: 'image/png', size: MAX_ANNOUNCEMENT_FILE_SIZE_BYTES + 1 }).ok,
    false
  );
});

test('computeRemainingAnnouncementPosterBudget caps per-poster size and excludes currently edited item', () => {
  const posterA = 'data:image/jpeg;base64,' + 'A'.repeat(120000);
  const fullBudget = computeRemainingAnnouncementPosterBudget({
    customLogoUrl: '',
    announcements: [],
  });
  assert.equal(fullBudget, MAX_ANNOUNCEMENT_POSTER_LENGTH);

  const settingsWithLargeTone = {
    customLogoUrl: 'x'.repeat(150000),
    customNotificationTone: {
      fileName: 'tone.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 450000,
      dataUrl: 'y'.repeat(450000),
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    announcements: [
      {
        id: 'ann-1',
        title: 'Promo Akhir Tahun',
        message: 'Diskon spesial untuk semua jajanan.',
        category: 'Promo & Jadwal' as const,
        imageUrl: posterA,
        enabled: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'ann-2',
        title: 'Info Kedua',
        message: 'Buka setiap hari.',
        category: 'Informasi' as const,
        imageUrl: posterA,
        enabled: true,
        createdAt: '2026-12-02T00:00:00.000Z',
      },
    ],
  };

  const budgetForNew = computeRemainingAnnouncementPosterBudget(settingsWithLargeTone);
  const budgetForEditingAnn1 = computeRemainingAnnouncementPosterBudget(
    settingsWithLargeTone,
    'ann-1'
  );
  assert.ok(budgetForEditingAnn1 > budgetForNew);
  assert.ok(budgetForEditingAnn1 <= MAX_ANNOUNCEMENT_POSTER_LENGTH);
});

test('sanitizeAnnouncementsForSync strips invalid imageUrl while keeping valid posters', () => {
  const cleaned = sanitizeAnnouncementsForSync([
    {
      id: 'ann-ok',
      title: 'Valid',
      message: 'Poster aman.',
      category: 'Informasi',
      imageUrl: 'data:image/jpeg;base64,/9j/4AAQ=',
      enabled: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'ann-bad',
      title: 'Invalid',
      message: 'Poster tidak valid.',
      category: 'Penting',
      imageUrl: 'javascript:alert(1)',
      enabled: true,
      createdAt: '2026-12-02T00:00:00.000Z',
    },
  ]);

  assert.equal(cleaned[0].imageUrl, 'data:image/jpeg;base64,/9j/4AAQ=');
  assert.equal(cleaned[1].imageUrl, undefined);
});

test('isValidQrisImageUrl and isValidPaymentProofUrl enforce safe formats and length limits', () => {
  assert.equal(isValidQrisImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isValidQrisImageUrl('https://example.com/qris.png'), true);
  assert.equal(isValidQrisImageUrl(''), false);
  assert.equal(isValidQrisImageUrl('javascript:alert(1)'), false);
  assert.equal(
    isValidQrisImageUrl('data:image/png;base64,' + 'A'.repeat(MAX_QRIS_IMAGE_LENGTH)),
    false
  );

  assert.equal(isValidPaymentProofUrl('data:image/webp;base64,UklGRh4='), true);
  assert.equal(isValidPaymentProofUrl('https://example.com/proof.jpg'), true);
  assert.equal(isValidPaymentProofUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(
    isValidPaymentProofUrl('data:image/jpeg;base64,' + 'A'.repeat(MAX_PAYMENT_PROOF_LENGTH)),
    false
  );
});

test('computeRemainingAnnouncementPosterBudget accounts for qrisImageUrl size', () => {
  const baseBudget = computeRemainingAnnouncementPosterBudget({
    customLogoUrl: 'x'.repeat(150000),
    qrisImageUrl: '',
    customNotificationTone: {
      fileName: 'tone.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 500000,
      dataUrl: 'y'.repeat(550000),
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    announcements: [],
  });
  const budgetWithQris = computeRemainingAnnouncementPosterBudget({
    customLogoUrl: 'x'.repeat(150000),
    qrisImageUrl: 'data:image/jpeg;base64,' + 'Q'.repeat(100000),
    customNotificationTone: {
      fileName: 'tone.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 500000,
      dataUrl: 'y'.repeat(550000),
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    announcements: [],
  });
  assert.ok(budgetWithQris < baseBudget);
});
