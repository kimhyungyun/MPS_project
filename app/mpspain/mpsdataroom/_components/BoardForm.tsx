'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { type BoardPost, type AttachmentDto, boardError, boardService } from '../_lib/mpsDataroomService';
import { AttachmentUploader } from './Attachments';
import BoardEditor from './BoardEditor';
import { BOARD_PATH } from './boardUtils';

export default function BoardForm({ post, canMarkImportant }: { post?: BoardPost; canMarkImportant: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState(post?.title ?? '');
  const [content, setContent] = useState(post?.content ?? '');
  const [important, setImportant] = useState(post?.isImportant ?? false);
  const [files, setFiles] = useState<File[]>([]);
  const [existing, setExisting] = useState(post?.attachments ?? []);
  const [deleted, setDeleted] = useState<number[]>([]);
  const [inlineKeys, setInlineKeys] = useState<string[]>([]);
  const [inlineBusy, setInlineBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const inlineBusyRef = useRef(false);
  const uploaded = useRef(new Map<File, AttachmentDto>());
  const cancelPath = post ? BOARD_PATH + '/' + post.id : BOARD_PATH;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || inlineBusyRef.current) return;
    setError('');
    if (!title.trim()) { setError('제목을 입력해주세요.'); return; }
    // 첨부파일만 있는 게시글도 허용. HTML 본문 실질 검증은 서버에서도 수행.
    const doc = new DOMParser().parseFromString(content, 'text/html');
    const hasBody = Boolean(doc.body.textContent?.trim() || doc.querySelector('img, iframe, table, hr'));
    if (!hasBody && !files.length && !existing.length) { setError('본문 또는 첨부파일을 추가해주세요.'); return; }
    submitting.current = true;
    setSaving(true);
    try {
      // 기존 수정 코드처럼 남겨둔 첨부파일은 id를 포함해 유지.
      const attachments: AttachmentDto[] = existing.map((file) => ({
        id: file.id,
        fileName: file.fileName,
        fileUrl: file.fileUrl,
        fileSize: file.fileSize,
        mimeType: file.mimeType,
      }));
      // 새 파일은 NestJS upload API로 먼저 전송하고 S3 key를 게시글 DTO에 추가.
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        let attachment = uploaded.current.get(file);
        if (!attachment) {
          setProgress('첨부파일 업로드 ' + (index + 1) + '/' + files.length + ' · ' + file.name);
          const result = await boardService.upload(file, 'attachment', (percent) => {
            setProgress('첨부파일 ' + (index + 1) + '/' + files.length + ' · ' + percent + '%');
          });
          attachment = {
            fileName: result.fileName,
            fileUrl: result.key,
            fileSize: result.fileSize,
            mimeType: result.mimeType,
          };
          uploaded.current.set(file, attachment);
        }
        attachments.push(attachment);
      }

      setProgress('게시글 저장 중...');
      const body = {
        title: title.trim(),
        content,
        is_important: important,
        attachments,
        deleteAttachmentIds: deleted,
        inlineImageKeys: inlineKeys,
      };
      if (post) {
        await boardService.update(post.id, body);
        router.replace(BOARD_PATH + '/' + post.id);
      } else {
        const created = await boardService.create(body);
        router.replace(BOARD_PATH + '/' + created.id);
      }
    } catch (err) {
      setError(boardError(err));
      setSaving(false);
      setProgress('');
      submitting.current = false;
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 pb-12 pt-24 sm:px-8">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">{post ? '게시글 수정' : '게시글 작성'}</h1>
      <form onSubmit={submit} className="space-y-6 rounded-xl border border-gray-200 bg-white p-4 sm:p-7">
        <div><label htmlFor="board-title" className="mb-2 block font-semibold">제목</label><input id="board-title" required maxLength={200} value={title} disabled={saving} onChange={(e) => setTitle(e.target.value)} placeholder="제목을 입력하세요" className="w-full rounded-lg border border-gray-300 p-3 focus:border-blue-500 focus:outline-none" /></div>
        <div><h2 className="mb-2 font-semibold">본문</h2><BoardEditor initialContent={post?.content ?? ''} disabled={saving} onChange={(html) => setContent(html)} onInlineUpload={(imageKey) => setInlineKeys((prev) => [...prev, imageKey])} onBusy={(value) => { inlineBusyRef.current = value; setInlineBusy(value); }} /></div>
        <AttachmentUploader files={files} existing={existing} onChange={setFiles} disabled={saving} onRemoveExisting={(id) => { setExisting((prev) => prev.filter((file) => file.id !== id)); setDeleted((prev) => [...prev, id]); }} />
        {canMarkImportant && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={important} disabled={saving} onChange={(e) => setImportant(e.target.checked)} />중요 게시글로 고정</label>}
        {error && <p role="alert" className="whitespace-pre-wrap rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {saving && <p role="status" className="text-sm text-blue-700">{progress}</p>}
        <div className="flex justify-end gap-3 border-t pt-5">
          {saving || inlineBusy ? <span className="rounded-lg border px-5 py-2.5 text-sm text-gray-400">취소</span> : <Link href={cancelPath} className="rounded-lg border px-5 py-2.5 text-sm">취소</Link>}
          <button type="submit" disabled={saving || inlineBusy} className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{saving ? '저장 중...' : inlineBusy ? '이미지 업로드 중...' : '저장'}</button>
        </div>
      </form>
    </section>
  );
}
