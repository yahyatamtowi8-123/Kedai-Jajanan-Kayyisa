import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_VOICE_NOTE_DURATION_SEC,
  blobToAudioDataUrl,
  getSupportedVoiceNoteMimeType,
  isValidVoiceNoteDataUrl,
  normalizeVoiceNoteDuration,
  type VoiceNoteDraft,
} from '../utils/voiceNote';

export function useVoiceNoteRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceDraft, setVoiceDraft] = useState<VoiceNoteDraft | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number>(0);
  const mimeTypeRef = useRef<string>('audio/webm');
  const cancelNextOnStopRef = useRef(false);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Abaikan
        }
      }
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cancelNextOnStopRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Abaikan
      }
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      setIsRecording(false);
      cleanupMedia();
      return;
    }
    setIsRecording(false);
    setIsProcessing(true);
    try {
      recorder.stop();
    } catch {
      setIsProcessing(false);
      cleanupMedia();
      setVoiceError('Gagal menghentikan rekaman suara.');
    }
  }, [cleanupMedia]);

  const startRecording = useCallback(async () => {
    setVoiceError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError(
        'Browser atau perangkat ini belum mendukung perekaman suara langsung.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const selectedMime = getSupportedVoiceNoteMimeType();
      mimeTypeRef.current = selectedMime;
      chunksRef.current = [];
      cancelNextOnStopRef.current = false;

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: selectedMime,
          audioBitsPerSecond: 24000,
        });
      } catch {
        recorder = new MediaRecorder(stream);
        mimeTypeRef.current = recorder.mimeType || selectedMime || 'audio/webm';
      }

      streamRef.current = stream;
      mediaRecorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setVoiceDraft(null);
      setRecordingSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setIsRecording(false);
        setIsProcessing(false);
        cleanupMedia();
        setVoiceError('Terjadi kendala saat merekam audio. Coba tekan mikrofon lagi.');
      };

      recorder.onstop = async () => {
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - startedAtRef.current) / 1000)
        );
        const finalMime = recorder.mimeType || mimeTypeRef.current || 'audio/webm';
        const recordedChunks = [...chunksRef.current];
        chunksRef.current = [];
        cleanupMedia();

        if (cancelNextOnStopRef.current) {
          cancelNextOnStopRef.current = false;
          setIsProcessing(false);
          return;
        }

        if (recordedChunks.length === 0) {
          setIsProcessing(false);
          setVoiceError('Rekaman suara terlalu singkat atau kosong. Silakan rekam ulang.');
          return;
        }

        try {
          const blob = new Blob(recordedChunks, { type: finalMime });
          const dataUrl = await blobToAudioDataUrl(blob);
          if (!isValidVoiceNoteDataUrl(dataUrl)) {
            setVoiceError(
              'Durasi atau ukuran voice note melebihi batas (maks. 60 detik). Coba rekam lebih singkat.'
            );
            setIsProcessing(false);
            return;
          }
          setVoiceDraft({
            dataUrl,
            mimeType: finalMime,
            durationSec: normalizeVoiceNoteDuration(elapsedSec),
          });
        } catch {
          setVoiceError('Gagal menyiapkan pratinjau rekaman suara.');
        } finally {
          setIsProcessing(false);
        }
      };

      recorder.start(250);

      if (timerRef.current !== null) {
        clearInterval(timerRef.current);
      }
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_VOICE_NOTE_DURATION_SEC) {
          stopRecording();
        }
      }, 250);
    } catch {
      cleanupMedia();
      setIsRecording(false);
      setVoiceError(
        'Izin mikrofon ditolak atau mikrofon tidak ditemukan. Izinkan mikrofon pada perangkat Anda.'
      );
    }
  }, [cleanupMedia, stopRecording]);

  const toggleRecording = useCallback(() => {
    if (isProcessing) return;
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  }, [isProcessing, isRecording, startRecording, stopRecording]);

  const discardVoiceDraft = useCallback(() => {
    setVoiceDraft(null);
    setVoiceError(null);
    setRecordingSeconds(0);
  }, []);

  const resetVoiceRecorder = useCallback(() => {
    cancelNextOnStopRef.current = true;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Abaikan
    }
    cleanupMedia();
    setIsRecording(false);
    setIsProcessing(false);
    setRecordingSeconds(0);
    setVoiceDraft(null);
    setVoiceError(null);
  }, [cleanupMedia]);

  return {
    isRecording,
    isProcessing,
    recordingSeconds,
    voiceDraft,
    voiceError,
    setVoiceError,
    toggleRecording,
    discardVoiceDraft,
    resetVoiceRecorder,
  };
}
