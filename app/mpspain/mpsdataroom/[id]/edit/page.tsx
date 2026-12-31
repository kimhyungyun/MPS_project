'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { type BoardPost, boardError, boardService } from '../../_lib/mpsDataroomService';
import BoardForm from '../../_components/BoardForm';
import { BOARD_PATH, useBoardUser } from '../../_components/boardUtils';

export default function EditBoardPage() {
  const { user, checking } = useBoardUser();
  const id = Number(useParams().id);
  const [post, setPost] = useState<BoardPost | null>(null);
  const [loading, setLoading] = useState(true);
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
  if (checking) return <p className="p-10 text-center">로그인 확인 중...</p>;
  if (!user) return null;
  if (loading) return <p className="p-10 text-center">게시글 불러오는 중...</p>;
  if (!post?.canEdit) return <div className="p-10 pt-24 text-center"><p>{error || '게시글 수정 권한이 없습니다.'}</p><Link href={BOARD_PATH} className="mt-4 inline-block text-blue-600">목록으로</Link></div>;
  // 서버 응답을 받은 뒤에만 에디터를 마운트해 기존 본문을 정확히 초기화.
  return <BoardForm key={post.id} post={post} canMarkImportant={user.mb_level >= 8} />;
}
