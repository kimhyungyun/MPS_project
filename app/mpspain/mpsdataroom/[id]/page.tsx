'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { type BoardPost, boardError, boardService } from '../_lib/mpsDataroomService';
import { AttachmentDownloads } from '../_components/Attachments';
import BoardEditor from '../_components/BoardEditor';
import { BOARD_PATH, formatDate, useBoardUser } from '../_components/boardUtils';

export default function BoardDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  const router = useRouter();
  const { user, checking } = useBoardUser();
  const [post, setPost] = useState<BoardPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    if (!Number.isSafeInteger(id) || id <= 0) { setError('잘못된 게시글 번호입니다.'); setLoading(false); return; }
    const controller = new AbortController();
    setPost(null); setLoading(true); setError('');
    boardService.get(id, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setPost(data); })
      .catch((err) => { if (!controller.signal.aborted) setError(boardError(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, user]);

  async function remove() {
    if (!post?.canDelete || deleting || !window.confirm('게시글을 삭제하시겠습니까?')) return;
    setDeleting(true); setError('');
    try { await boardService.remove(id); router.replace(BOARD_PATH); }
    catch (err) { setError(boardError(err)); }
    finally { setDeleting(false); }
  }

  if (checking) return <p className="p-10 text-center">로그인 확인 중...</p>;
  if (!user) return null;
  if (loading) return <p className="p-10 text-center">게시글 불러오는 중...</p>;
  if (!post) return <div className="mx-auto max-w-5xl p-6 pt-24"><p>{error || '게시글이 없습니다.'}</p><Link href={BOARD_PATH} className="mt-3 inline-block text-blue-600">목록으로</Link></div>;

  return (
    <section className="mx-auto max-w-5xl px-4 pb-12 pt-24 sm:px-8">
      <Link href={BOARD_PATH} className="mb-5 inline-block text-sm text-gray-600 hover:text-blue-700">← 자료실 목록</Link>
      <article className="rounded-xl border border-gray-200 bg-white p-5 sm:p-8">
        <header className="border-b pb-5">
          {post.isImportant && <span className="mb-3 inline-block rounded bg-red-50 px-2 py-1 text-xs text-red-600">중요</span>}
          <h1 className="break-words text-2xl font-bold text-gray-900 sm:text-3xl">{post.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-500"><span>{post.authorName}</span><span>{formatDate(post.createdAt)}</span><span>첨부 {post.attachments.length}개</span></div>
        </header>
        <div className="min-h-[160px] py-6"><BoardEditor key={post.id} initialContent={post.content} readOnly /></div>
        <AttachmentDownloads postId={post.id} files={post.attachments} />
      </article>
      {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-between gap-2">
        <Link href={BOARD_PATH} className="rounded-lg border bg-white px-4 py-2.5 text-sm">목록</Link>
        <div className="flex gap-2">{post.canEdit && <Link href={BOARD_PATH + '/' + post.id + '/edit'} className="rounded-lg border border-blue-200 bg-white px-4 py-2.5 text-sm font-medium text-blue-700">수정</Link>}{post.canDelete && <button type="button" disabled={deleting} onClick={remove} className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-600 disabled:opacity-50">{deleting ? '삭제 중...' : '삭제'}</button>}</div>
      </div>
    </section>
  );
}
