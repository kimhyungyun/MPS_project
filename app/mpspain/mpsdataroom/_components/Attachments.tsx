'use client';

import { useRef, useState } from 'react';
import { type BoardAttachment, boardError, boardService } from '../_lib/mpsDataroomService';
import { formatBytes, MAX_ATTACHMENTS, MAX_FILE_BYTES } from './boardUtils';

interface Props {
  files: File[];
  existing: BoardAttachment[];
  onChange: (files: File[]) => void;
  onRemoveExisting: (id: number) => void;
  disabled?: boolean;
}

export function AttachmentUploader({ files, existing, onChange, onRemoveExisting, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  function addFiles(incoming: File[]) {
    if (disabled) return;
    const next = [...files];
    const rejected: string[] = [];
    for (const file of incoming) {
      if (next.some((f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) continue;
      if (file.size > MAX_FILE_BYTES) { rejected.push(file.name + ': 100MB 초과'); continue; }
      if (existing.length + next.length >= MAX_ATTACHMENTS) { rejected.push(file.name + ': 첨부 개수 초과'); continue; }
      next.push(file);
    }
    onChange(next);
    setError(rejected.join('\n'));
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-gray-900">첨부파일 <span className="text-blue-600">{files.length + existing.length}</span></h2>
        <span className="text-xs text-gray-500">모든 확장자 · 개당 최대 100MB · 최대 20개</span>
      </div>
      <div
        className={'rounded-xl border-2 border-dashed p-6 text-center transition-colors ' + (dragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50')}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)); }}
      >
        <p className="mb-3 text-sm text-gray-600">파일을 이곳으로 끌어오거나 선택하세요.</p>
        <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50 hover:bg-gray-100">파일 추가</button>
        <input ref={input} type="file" multiple className="hidden" disabled={disabled} onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </div>
      {error && <p role="alert" className="whitespace-pre-wrap text-sm text-red-600">{error}</p>}
      {(existing.length > 0 || files.length > 0) && (
        <ul className="divide-y rounded-xl border border-gray-200">
          {existing.map((file) => (
            <li key={'existing-' + file.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1"><p className="break-all text-sm">{file.fileName}</p><p className="text-xs text-gray-500">{formatBytes(file.fileSize)} · 기존 파일</p></div>
              <button type="button" disabled={disabled} onClick={() => onRemoveExisting(file.id)} className="shrink-0 text-sm text-red-600 disabled:opacity-50">삭제</button>
            </li>
          ))}
          {files.map((file, index) => (
            <li key={file.name + '-' + file.lastModified + '-' + index} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1"><p className="break-all text-sm">{file.name}</p><p className="text-xs text-gray-500">{formatBytes(file.size)} · 새 파일</p></div>
              <button type="button" disabled={disabled} onClick={() => onChange(files.filter((_, i) => i !== index))} className="shrink-0 text-sm text-red-600 disabled:opacity-50">삭제</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AttachmentDownloads({ postId, files }: { postId: number; files: BoardAttachment[] }) {
  const [pending, setPending] = useState<number | null>(null);
  const [error, setError] = useState('');
  async function download(file: BoardAttachment) {
    setPending(file.id);
    setError('');
    try { await boardService.download(postId, file.id, file.fileName); }
    catch (err) { setError(boardError(err)); }
    finally { setPending(null); }
  }

  return (
    <section className="border-t border-gray-200 pt-6">
      <h2 className="mb-3 font-semibold text-gray-900">첨부파일 <span className="text-blue-600">{files.length}</span></h2>
      {files.length === 0 ? <p className="text-sm text-gray-500">등록된 첨부파일이 없습니다.</p> : (
        <ul className="divide-y overflow-hidden rounded-xl border border-gray-200">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 px-3 py-4 sm:px-5">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-[10px] font-bold uppercase text-gray-600">{file.fileName.includes('.') ? file.fileName.split('.').pop()?.slice(0, 5) : 'FILE'}</span>
              <div className="min-w-0 flex-1"><p className="break-all text-sm font-medium">{file.fileName}</p><p className="text-xs text-gray-500">{formatBytes(file.fileSize)}</p></div>
              <button type="button" disabled={pending !== null} onClick={() => download(file)} className="shrink-0 rounded-md border border-blue-200 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50">{pending === file.id ? '요청 중' : '다운로드'}</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
