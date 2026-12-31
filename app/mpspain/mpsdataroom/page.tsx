'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { type BoardPage, boardError, boardService } from './_lib/mpsDataroomService';
import { BOARD_PATH, formatDate, useBoardUser } from './_components/boardUtils';

export default function BoardPageComponent() {
  const { user, checking } = useBoardUser();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BoardPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    boardService.list(page, search, controller.signal)
      .then((response) => { if (!controller.signal.aborted) setData(response); })
      .catch((err) => { if (!controller.signal.aborted) { setData(null); setError(boardError(err)); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user, page, search, reload]);

  if (checking) return <p className="p-10 text-center">로그인 확인 중...</p>;
  if (!user) return null;

  return (
    <section className="mx-auto min-h-screen max-w-7xl px-4 pb-12 pt-24 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">MPS 자료실</h1><p className="mt-2 text-sm text-gray-500">전체 {data?.total ?? 0}개의 게시글</p></div>
        {data?.canCreate && <Link href={BOARD_PATH + '/create'} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">글쓰기</Link>}
      </div>
      <form className="mb-5 flex gap-2" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(draft.trim()); }}>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="게시글 검색" placeholder="제목 또는 본문 검색" className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm sm:max-w-sm" />
        <button type="submit" className="rounded-lg bg-gray-800 px-4 py-2 text-sm text-white">검색</button>
        {search && <button type="button" onClick={() => { setDraft(''); setSearch(''); setPage(1); }} className="rounded-lg border px-3 py-2 text-sm">초기화</button>}
      </form>
      {error ? <div role="alert" className="rounded-xl border p-6 text-sm"><p className="text-red-600">{error}</p><button onClick={() => setReload((prev) => prev + 1)} className="mt-3 rounded-lg border px-3 py-2">다시 시도</button></div> : loading ? <p className="p-10 text-center text-sm text-gray-500">게시글 불러오는 중...</p> : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="hidden grid-cols-[64px_minmax(0,1fr)_120px_120px] gap-3 border-b bg-gray-50 px-4 py-3 text-center text-sm font-medium text-gray-500 sm:grid"><span>번호</span><span className="text-left">제목</span><span>작성자</span><span>작성일</span></div>
          {data?.items.length ? <ul className="divide-y">
            {data.items.map((post) => (
              <li key={post.id}>
                <Link href={BOARD_PATH + '/' + post.id} className="grid gap-2 px-4 py-4 hover:bg-gray-50 sm:grid-cols-[64px_minmax(0,1fr)_120px_120px] sm:items-center sm:gap-3">
                  <span className="hidden text-center text-sm text-gray-400 sm:block">{post.id}</span>
                  <div className="flex min-w-0 items-start gap-2"><span className="sr-only">제목</span>{post.isImportant && <span className="shrink-0 rounded bg-red-50 px-2 py-1 text-xs font-medium text-red-600">중요</span>}<span className="min-w-0 flex-1 break-words font-medium text-gray-900">{post.title}</span>{post.attachmentCount > 0 && <span className="shrink-0 text-xs text-blue-600" aria-label={'첨부파일 ' + post.attachmentCount + '개'}>📎 {post.attachmentCount}</span>}</div>
                  <span className="text-xs text-gray-500 sm:text-center sm:text-sm">{post.authorName}</span>
                  <span className="text-xs text-gray-500 sm:text-center sm:text-sm">{formatDate(post.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul> : <p className="p-12 text-center text-sm text-gray-500">등록된 게시글이 없습니다.</p>}
        </div>
      )}
      {!loading && data && data.totalPages > 1 && <nav aria-label="페이지" className="mt-6 flex items-center justify-center gap-4 text-sm"><button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-4 py-2 disabled:opacity-40">이전</button><span>{page} / {data.totalPages}</span><button type="button" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border px-4 py-2 disabled:opacity-40">다음</button></nav>}
    </section>
  );
}
