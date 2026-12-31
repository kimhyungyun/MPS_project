'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export const BOARD_PATH = '/mpspain/mpsdataroom';
export const MAX_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_ATTACHMENTS = 20;

export interface BoardUser {
  mb_id: string;
  mb_level: number;
}

export function useBoardUser() {
  const router = useRouter();
  const [user, setUser] = useState<BoardUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('user');
      const token = localStorage.getItem('token');
      if (!raw || !token) throw new Error('Missing login');
      const data = JSON.parse(raw);
      if (typeof data.mb_id !== 'string' || !data.mb_id || !Number.isFinite(Number(data.mb_level))) {
        throw new Error('Invalid user');
      }
      setUser({ mb_id: data.mb_id, mb_level: Number(data.mb_level) });
    } catch {
      router.replace('/form/login');
    } finally {
      setChecking(false);
    }
  }, [router]);

  return { user, checking };
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(1) + ' MB';
  return (bytes / 1024 ** 3).toFixed(1) + ' GB';
}

export function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul',
  }).format(date);
}
