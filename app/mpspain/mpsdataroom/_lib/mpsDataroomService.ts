'use client';

import axios from 'axios';

export interface AttachmentDto {
  id?: number;
  fileName: string;
  fileUrl: string; // S3 object key
  fileSize?: number;
  mimeType?: string | null;
}

export interface BoardAttachment {
  id: number;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string | null;
}

export interface BoardPostSummary {
  id: number;
  title: string;
  isImportant: boolean;
  createdAt: string;
  authorName: string;
  attachmentCount: number;
}

export interface BoardPost extends BoardPostSummary {
  content: string;
  attachments: BoardAttachment[];
  canEdit: boolean;
  canDelete: boolean;
}

export interface BoardPage {
  items: BoardPostSummary[];
  total: number;
  totalPages: number;
  canCreate: boolean;
}

export interface UploadResult {
  key: string;
  fileName: string;
  fileSize: number;
  mimeType: string | null;
  imageUrl?: string; // 본문 이미지 업로드에서만 반환하는 안정적인 HTTPS URL
}

export interface BoardMutation {
  title: string;
  content: string;
  is_important: boolean;
  attachments: AttachmentDto[];
  deleteAttachmentIds: number[];
  inlineImageKeys: string[];
}

// 기존 NEXT_PUBLIC_API_URL과 JWT 인증을 재사용한다.
// 기존 /api/notices, /api/dataroom과 충돌하지 않는 신규 API prefix.
const baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'https://api.mpspain.co.kr')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

const api = axios.create({
  baseURL: baseUrl + '/api/mpsdataroom',
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});

export function boardError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 401) return '로그인이 만료되었습니다. 다시 로그인해주세요.';
    if (error.response?.status === 403) return '접근 권한이 없습니다.';
    if (error.response?.status === 404) return '게시글 또는 파일을 찾을 수 없습니다.';
    if (error.response?.status === 413) return '파일 크기 제한을 초과했습니다.';
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join('\n');
  }
  if (error instanceof Error && !axios.isAxiosError(error)) return error.message;
  return '요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.';
}

export const boardService = {
  async list(page: number, search: string, signal?: AbortSignal) {
    const { data } = await api.get<BoardPage>('/posts', { params: { page, search }, signal });
    return data;
  },
  async get(id: number, signal?: AbortSignal) {
    const { data } = await api.get<BoardPost>('/posts/' + id, { signal });
    return data;
  },
  async create(body: BoardMutation) {
    const { data } = await api.post<{ id: number }>('/posts', body);
    return data;
  },
  async update(id: number, body: BoardMutation) {
    // 기존 공지사항 수정 방식과 동일하게 전체 수정 DTO 전송
    await api.put('/posts/' + id, body);
  },
  async remove(id: number) {
    await api.delete('/posts/' + id);
  },
  async upload(file: File, kind: 'attachment' | 'inline', onProgress?: (percent: number) => void) {
    // 기존 자료실 코드와 같은 multipart/form-data 업로드.
    // 한글 파일명은 percent-encoding해서 보내고, 서버에서 정확히 한 번 decode.
    const formData = new FormData();
    formData.append('file', file, encodeURIComponent(file.name));

    const { data } = await api.post<UploadResult>(
      kind === 'inline' ? '/upload-image' : '/upload',
      formData,
      {
        // Content-Type과 boundary는 브라우저/axios에 맡김.
        timeout: 0,
        onUploadProgress: (event) => {
          if (event.total) onProgress?.(Math.round(event.loaded / event.total * 100));
        },
      },
    );

    if (!data.key || typeof data.fileName !== 'string') {
      throw new Error('업로드 응답에 S3 key 또는 파일명이 없습니다.');
    }

    return data;
  },
  async download(postId: number, attachmentId: number, fileName: string) {
    const { data } = await api.get<{ url: string }>(
      '/posts/' + postId + '/attachments/' + attachmentId + '/download',
    );

    if (!data.url) throw new Error('다운로드 URL이 없습니다.');
    // 실제 다운로드는 서버가 반환한 S3 Presigned GET URL로 요청.
    // 서버에서 Content-Disposition: attachment와 원본 파일명을 서명해야 함.
    const link = document.createElement('a');
    link.href = data.url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  },
};
