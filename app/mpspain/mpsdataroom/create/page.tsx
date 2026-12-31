'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { boardError, boardService } from '../_lib/mpsDataroomService';
import BoardForm from '../_components/BoardForm';
import { BOARD_PATH, useBoardUser } from '../_components/boardUtils';

export default function CreateBoardPage() {
  const { user, checking } = useBoardUser();
  const [canCreate, setCanCreate] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    boardService.list(1, '', controller.signal)
      .then((data) => { if (!controller.signal.aborted) setCanCreate(data.canCreate); })
      .catch((err) => { if (!controller.signal.aborted) { setError(boardError(err)); setCanCreate(false); } });
    return () => controller.abort();
  }, [user]);
  if (checking) return <p className="p-10 text-center">로그인 확인 중...</p>;
  if (!user) return null;
  if (canCreate === null) return <p className="p-10 text-center">작성 권한 확인 중...</p>;
  if (!canCreate) return <div className="p-10 pt-24 text-center"><p>{error || '게시글 작성 권한이 없습니다.'}</p><Link href={BOARD_PATH} className="mt-4 inline-block text-blue-600">목록으로</Link></div>;
  return <BoardForm canMarkImportant={user.mb_level >= 8} />;
}
