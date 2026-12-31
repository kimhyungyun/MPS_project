'use client';

import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import FontFamily from '@tiptap/extension-font-family';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import YouTube from '@tiptap/extension-youtube';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import FontSize from '../../components/extensions/fontSize';
import { boardError, boardService } from '../_lib/mpsDataroomService';
import { MAX_FILE_BYTES } from './boardUtils';
import styles from './BoardEditor.module.css';

// 한 가지 image 확장만 사용. 이미지 너비는 편집/상세에서 동일한 속성으로 읽음.
const BoardImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (element) => {
          const width = element.getAttribute('data-width') || element.style.width;
          return /^(25|50|75|100)%$/.test(width) ? width : null;
        },
        renderHTML: (attributes) => /^(25|50|75|100)%$/.test(attributes.width)
          ? { 'data-width': attributes.width, style: 'width: ' + attributes.width }
          : {},
      },
    };
  },
});

const extensions = () => [
  StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] } }),
  TextStyle, FontFamily, FontSize, Color,
  Underline, Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
  BoardImage.configure({ inline: false, allowBase64: false }),
  YouTube.configure({ controls: true, nocookie: true }),
  Table.configure({ resizable: true }), TableRow, TableHeader, TableCell,
];

interface EditorProps {
  initialContent: string;
  onChange?: (html: string, empty: boolean) => void;
  onInlineUpload?: (imageKey: string) => void;
  onBusy?: (busy: boolean) => void;
  readOnly?: boolean;
  disabled?: boolean;
}

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif']);

export default function BoardEditor({ initialContent, onChange, onInlineUpload, onBusy, readOnly = false, disabled = false }: EditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const callbacks = useRef({ onChange, onInlineUpload, onBusy });
  const uploadImagesRef = useRef<(files: File[]) => void>(() => {});
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { callbacks.current = { onChange, onInlineUpload, onBusy }; }, [onChange, onInlineUpload, onBusy]);

  const editor = useEditor({
    extensions: extensions(),
    content: initialContent,
    editable: !readOnly && !disabled,
    immediatelyRender: false,
    onUpdate: ({ editor }) => callbacks.current.onChange?.(editor.getHTML(), editor.isEmpty),
    editorProps: {
      attributes: { class: 'focus:outline-none' },
      handlePaste: (_view, event) => {
        if (readOnly) return false;
        const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
        if (!files.length) return false;
        uploadImagesRef.current(files);
        return true;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (readOnly || moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return false;
        const images = files.filter((file) => file.type.startsWith('image/'));
        if (images.length) uploadImagesRef.current(images);
        if (images.length !== files.length) setError('문서, 영상 등의 파일은 하단 첨부파일 영역에 추가해주세요.');
        return true;
      },
      handleClick: (_view, _pos, event) => {
        if (!readOnly) return false;
        const link = (event.target as HTMLElement | null)?.closest('a[href]');
        if (!link) return false;
        const href = link.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
        event.preventDefault();
        return true;
      },
    },
  });

  useEffect(() => {
    editor?.setEditable(!readOnly && !disabled && !busy);
  }, [editor, readOnly, disabled, busy]);

  useEffect(() => {
    uploadImagesRef.current = async (files) => {
      if (!editor || disabled || readOnly || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError('');
      callbacks.current.onBusy?.(true);
      const failures: string[] = [];
      try {
        for (const file of files) {
          if (!imageTypes.has(file.type) || file.size > MAX_FILE_BYTES) {
            failures.push(file.name + ': 본문 이미지 형식 또는 용량 제한');
            continue;
          }
          try {
            const result = await boardService.upload(file, 'inline');
            if (!result.imageUrl || !/^https:\/\//i.test(result.imageUrl)) throw new Error('Missing HTTPS image URL');
            callbacks.current.onInlineUpload?.(result.key);
            // 편집 중 업로드가 끝날 때까지 저장을 잠금. 현재 선택 위치에 삽입.
            if (!editor.isDestroyed) editor.chain().focus().setImage({ src: result.imageUrl, alt: file.name }).run();
          } catch (err) { failures.push(file.name + ': ' + boardError(err)); }
        }
      } finally {
        setError(failures.join('\n'));
        busyRef.current = false;
        setBusy(false);
        callbacks.current.onBusy?.(false);
      }
    };
  }, [editor, readOnly, disabled]);

  if (!editor) return <div className="p-4 text-sm text-gray-500">본문 불러오는 중...</div>;

  function tool(label: string, action: () => unknown, active = false) {
    return <button type="button" key={label} disabled={disabled || busy} aria-pressed={active} onMouseDown={(event) => event.preventDefault()} onClick={() => action()} className={'rounded px-2.5 py-1.5 text-sm disabled:opacity-50 ' + (active ? 'bg-blue-100 font-semibold text-blue-700' : 'hover:bg-gray-200 text-gray-700')}>{label}</button>;
  }

  const setLink = () => {
    const url = window.prompt('링크 주소 (http 또는 https)', editor.getAttributes('link').href || 'https://');
    if (url === null) return;
    if (!url) editor.chain().focus().unsetLink().run();
    else if (/^https?:\/\//i.test(url)) editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    else setError('http 또는 https 링크를 입력해주세요.');
  };

  return (
    <div className={readOnly ? '' : 'overflow-hidden rounded-xl border border-gray-300 bg-white'}>
      {!readOnly && (
        <div className="space-y-2 border-b border-gray-200 bg-gray-50 p-2 sm:p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="문단 형식" disabled={disabled || busy} className="rounded border bg-white p-1.5 text-sm" value={[1, 2, 3].find((level) => editor.isActive('heading', { level })) || 0} onChange={(e) => {
              const level = Number(e.target.value);
              if (level === 1 || level === 2 || level === 3) editor.chain().focus().setHeading({ level }).run();
              else editor.chain().focus().setParagraph().run();
            }}>
              <option value="0">본문</option><option value="1">제목 1</option><option value="2">제목 2</option><option value="3">제목 3</option>
            </select>
            <select aria-label="글꼴" disabled={disabled || busy} className="rounded border bg-white p-1.5 text-sm" value={editor.getAttributes('textStyle').fontFamily || ''} onChange={(e) => e.target.value ? editor.chain().focus().setFontFamily(e.target.value).run() : editor.chain().focus().unsetFontFamily().run()}>
              <option value="">기본 글꼴</option><option value="Malgun Gothic, sans-serif">맑은 고딕</option><option value="Dotum, sans-serif">돋움</option><option value="Batang, serif">바탕</option><option value="Gulim, sans-serif">굴림</option><option value="monospace">고정폭</option>
            </select>
            <select aria-label="글자 크기" disabled={disabled || busy} className="rounded border bg-white p-1.5 text-sm" value={editor.getAttributes('textStyle').fontSize || ''} onChange={(e) => e.target.value ? editor.chain().focus().setFontSize(e.target.value).run() : editor.chain().focus().unsetFontSize().run()}>
              <option value="">기본 크기</option>{[10,12,14,16,18,20,24,28,32,40,48,56,64].map((px) => <option key={px} value={px + 'px'}>{px}px</option>)}
            </select>
            <label className="flex items-center gap-1 text-xs">글자색<input aria-label="글자색" disabled={disabled || busy} type="color" onChange={(e) => editor.chain().focus().setColor(e.target.value).run()} /></label>
            <label className="flex items-center gap-1 text-xs">형광펜<input aria-label="형광펜" disabled={disabled || busy} type="color" defaultValue="#fff59d" onChange={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()} /></label>
            {tool('색 해제', () => editor.chain().focus().unsetColor().unsetHighlight().run())}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {tool('굵게', () => editor.chain().focus().toggleBold().run(), editor.isActive('bold'))}
            {tool('기울임', () => editor.chain().focus().toggleItalic().run(), editor.isActive('italic'))}
            {tool('밑줄', () => editor.chain().focus().toggleUnderline().run(), editor.isActive('underline'))}
            {tool('취소선', () => editor.chain().focus().toggleStrike().run(), editor.isActive('strike'))}
            {tool('왼쪽', () => editor.chain().focus().setTextAlign('left').run(), editor.isActive({ textAlign: 'left' }))}
            {tool('가운데', () => editor.chain().focus().setTextAlign('center').run(), editor.isActive({ textAlign: 'center' }))}
            {tool('오른쪽', () => editor.chain().focus().setTextAlign('right').run(), editor.isActive({ textAlign: 'right' }))}
            {tool('양쪽', () => editor.chain().focus().setTextAlign('justify').run(), editor.isActive({ textAlign: 'justify' }))}
            {tool('글머리', () => editor.chain().focus().toggleBulletList().run(), editor.isActive('bulletList'))}
            {tool('번호', () => editor.chain().focus().toggleOrderedList().run(), editor.isActive('orderedList'))}
            {tool('인용', () => editor.chain().focus().toggleBlockquote().run(), editor.isActive('blockquote'))}
            {tool('코드', () => editor.chain().focus().toggleCodeBlock().run(), editor.isActive('codeBlock'))}
            {tool('구분선', () => editor.chain().focus().setHorizontalRule().run())}
            {tool('링크', setLink, editor.isActive('link'))}
            {tool('YouTube', () => {
              const url = window.prompt('YouTube 주소');
              if (url) editor.chain().focus().setYoutubeVideo({ src: url, width: 640, height: 360 }).run();
            })}
            {tool('이미지', () => input.current?.click())}
            {tool('표 삽입', () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
            {tool('실행 취소', () => editor.chain().focus().undo().run())}
            {tool('다시 실행', () => editor.chain().focus().redo().run())}
            {tool('서식 지우기', () => editor.chain().focus().unsetAllMarks().clearNodes().run())}
          </div>
          {editor.isActive('table') && <div className="flex flex-wrap gap-1 border-t pt-2">
            {tool('행 추가', () => editor.chain().focus().addRowAfter().run())}
            {tool('열 추가', () => editor.chain().focus().addColumnAfter().run())}
            {tool('행 삭제', () => editor.chain().focus().deleteRow().run())}
            {tool('열 삭제', () => editor.chain().focus().deleteColumn().run())}
            {tool('셀 병합', () => editor.chain().focus().mergeCells().run())}
            {tool('셀 분할', () => editor.chain().focus().splitCell().run())}
            {tool('표 삭제', () => editor.chain().focus().deleteTable().run())}
          </div>}
          {editor.isActive('image') && <div className="flex flex-wrap items-center gap-1 border-t pt-2 text-sm"><span>이미지 너비</span>{[25, 50, 75, 100].map((size) => tool(size + '%', () => editor.chain().focus().updateAttributes('image', { width: size + '%' }).run()))}</div>}
          <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp,image/avif" className="hidden" onChange={(e) => { uploadImagesRef.current(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
          {busy && <p role="status" className="text-sm text-blue-700">본문 이미지 업로드 중...</p>}
          {error && <p role="alert" className="whitespace-pre-wrap text-sm text-red-600">{error}</p>}
        </div>
      )}
      <EditorContent editor={editor} className={styles.content + (readOnly ? '' : ' ' + styles.editor)} />
    </div>
  );
}
