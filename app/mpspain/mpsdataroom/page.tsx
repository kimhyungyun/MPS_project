'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './board.module.css';
import { type BoardPage, boardError, boardService } from './_lib/mpsDataroomService';
import { BOARD_PATH, formatDate, useBoardUser } from './_components/boardUtils';

type IconName = 'search' | 'plus' | 'attachment' | 'previous' | 'next';

function BoardIcon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round">
      {name === 'search' && <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m16 16 4 4" /></>}
      {name === 'plus' && <path d="M12 5v14M5 12h14" />}
      {name === 'attachment' && <path d="m9 13 5.8-5.8a2.3 2.3 0 0 1 3.3 3.3l-7.3 7.3a4 4 0 0 1-5.7-5.7l8-8a5.5 5.5 0 0 1 7.8 7.8l-8 8" />}
      {name === 'previous' && <path d="m14 6-6 6 6 6" />}
      {name === 'next' && <path d="m10 6 6 6-6 6" />}
    </svg>
  );
}

function getPageNumbers(current: number, total: number): number[] {
  const start = Math.max(1, Math.min(current - 2, total - 4));
  return Array.from({ length: Math.min(total, 5) }, (_, i) => start + i);
}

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
      .then((response) => {
        if (!controller.signal.aborted) setData(response);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(boardError(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [user, page, search, reload]);

  if (checking) {
    return (
      <section className={styles.board}>
        <div className={styles.status} role="status">
          <span className={styles.spinner} />
          로그인 확인 중...
        </div>
      </section>
    );
  }

  if (!user) return null;

  const clearSearch = () => {
    setDraft('');
    setSearch('');
    setPage(1);
  };

  return (
    <section className={styles.board} aria-labelledby="mps-board-title">
      <header className={styles.header}>
        <h1 id="mps-board-title">MPS 자료실</h1>
        {data?.canCreate && (
          <Link href={BOARD_PATH + '/create'} className={styles.writeButton}>
            <BoardIcon name="plus" />
            글쓰기
          </Link>
        )}
      </header>

      <div className={styles.toolbar}>
        <p className={styles.count} aria-live="polite">
          {data ? (
            <>
              {search ? '검색 결과' : '전체 게시글'} <strong>{data.total.toLocaleString('ko-KR')}</strong>개
            </>
          ) : (
            '게시글'
          )}
        </p>

        <form
          className={styles.search}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const term = draft.trim();
            if (page === 1 && term === search) setReload((prev) => prev + 1);
            setPage(1);
            setSearch(term);
          }}
        >
          <div className={styles.searchField}>
            <BoardIcon name="search" />
            <input
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="제목 또는 본문 검색"
              aria-label="게시글 검색"
              autoComplete="off"
            />
          </div>
          <button type="submit" className={styles.searchButton}>검색</button>
          {search && (
            <button type="button" className={styles.resetButton} onClick={clearSearch}>
              초기화
            </button>
          )}
        </form>
      </div>

      <div className={styles.list} aria-busy={loading}>
        <div className={styles.columns} aria-hidden="true">
          <span className={styles.center}>번호</span>
          <span>제목</span>
          <span className={styles.center}>작성자</span>
          <span className={styles.center}>작성일</span>
        </div>

        {error ? (
          <div className={styles.status} role="alert">
            <strong>게시글을 불러오지 못했습니다.</strong>
            <p>{error}</p>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setReload((prev) => prev + 1)}
            >
              다시 시도
            </button>
          </div>
        ) : loading ? (
          <div className={styles.status} role="status">
            <span className={styles.spinner} aria-hidden="true" />
            게시글 불러오는 중...
          </div>
        ) : data?.items.length ? (
          <ul className={styles.items}>
            {data.items.map((post) => (
              <li key={post.id}>
                <Link
                  href={BOARD_PATH + '/' + post.id}
                  className={styles.row + (post.isImportant ? ' ' + styles.rowImportant : '')}
                >
                  <span className={styles.number}>{post.id}</span>
                  <div className={styles.subject}>
                    {post.isImportant && <span className={styles.important}>중요</span>}
                    <span className={styles.subjectText}>{post.title}</span>
                    {post.attachmentCount > 0 && (
                      <span className={styles.attachment} aria-label={'첨부파일 ' + post.attachmentCount + '개'}>
                        <BoardIcon name="attachment" />
                        {post.attachmentCount}
                      </span>
                    )}
                  </div>
                  <span className={styles.author}>
                    <span className={styles.srOnly}>작성자: </span>{post.authorName}
                  </span>
                  <time className={styles.date} dateTime={post.createdAt}>
                    <span className={styles.srOnly}>작성일: </span>{formatDate(post.createdAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.status}>
            <strong>{search ? '검색 결과가 없습니다.' : '등록된 게시글이 없습니다.'}</strong>
            {search && (
              <button type="button" className={styles.secondaryButton} onClick={clearSearch}>
                검색 초기화
              </button>
            )}
          </div>
        )}
      </div>

      {!loading && !error && data && data.totalPages > 1 && (
        <nav className={styles.pagination} aria-label="게시글 페이지">
          <button type="button" className={styles.pageArrow} aria-label="이전 페이지"
            disabled={page <= 1} onClick={() => setPage((prev) => prev - 1)}>
            <BoardIcon name="previous" />
          </button>
          {getPageNumbers(page, data.totalPages).map((number) => (
            <button
              type="button"
              key={number}
              className={styles.page + (number === page ? ' ' + styles.pageActive : '')}
              aria-current={number === page ? 'page' : undefined}
              aria-label={number + ' 페이지'}
              onClick={() => setPage(number)}
            >
              {number}
            </button>
          ))}
          <button type="button" className={styles.pageArrow} aria-label="다음 페이지"
            disabled={page >= data.totalPages} onClick={() => setPage((prev) => prev + 1)}>
            <BoardIcon name="next" />
          </button>
        </nav>
      )}
    </section>
  );
}
