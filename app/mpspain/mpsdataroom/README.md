# MPS 자료실 프론트엔드 (실제 API 연동 방식)

## 적용

ZIP의 `app/mpspain/mpsdataroom` 폴더 전체를 기존 Next.js 프로젝트의 같은 경로에 복사합니다. 기존 `mpschamp`, 기존 `dataroom`, 기존 noticeService 파일은 수정하지 않습니다.

브라우저 접속 주소: `/mpspain/mpsdataroom`

기존 Next.js App Router, Tailwind, axios, Tiptap v2, 기존 공통 FontSize 확장(`app/mpspain/components/extensions/fontSize`)을 재사용합니다. 기존 패키지가 설치되어 있다는 전제입니다. 헤더/메뉴에 새 경로의 링크는 별도로 추가하세요.

`NEXT_PUBLIC_API_URL=https://api.mpspain.co.kr` 및 기존 localStorage의 user, token으로 인증 헤더를 연결합니다.

**임시 mock, IndexedDB, 가짜 데이터, localStorage 게시글 저장 기능은 없습니다.** 게시글과 첨부파일 관련 모든 기능은 실제 NestJS API를 요청합니다. 아직 API를 구현하지 않았으므로, 기존 운영 서버에서는 라우트가 연결되기 전까지 데이터 조회와 저장이 정상 동작하지 않습니다.

## 폴더

```
app/mpspain/mpsdataroom/
├── page.tsx                         # 목록/검색/페이지네이션
├── create/page.tsx                  # 글쓰기
├── [id]/
│   ├── page.tsx                     # 본문, 하단 다운로드, 수정/삭제
│   └── edit/page.tsx                # 글 수정
├── _components/
│   ├── BoardForm.tsx                # 공통 작성/수정 폼
│   ├── BoardEditor.tsx              # Tiptap 작성/읽기 공통 에디터
│   ├── BoardEditor.module.css       # 에디터/본문 CSS
│   ├── Attachments.tsx              # 파일 선택, 추가, 삭제, 다운로드 UI
│   └── boardUtils.ts                # 경로/권한 확인 및 파일 제한
└── _lib/
    └── mpsDataroomService.ts        # 실제 axios API 호출
```

## 기존 공지사항과 동일한 실제 업로드/저장 흐름

1. 파일 선택 또는 드래그 앤 드롭. 첨부파일 input에는 accept 속성을 두지 않습니다.
2. 저장 버튼 클릭.
3. 파일마다 multipart/form-data로 NestJS upload API 요청(JWT 포함).
4. NestJS에서 S3 업로드 후 원본 파일명, key, 용량, MIME type을 응답.
5. 받은 key를 fileUrl로 매핑하고, 글 제목·HTML 본문과 attachments 배열을 JSON으로 전송.
6. DB 저장 후 상세 페이지로 이동. 상세 API는 첨부파일 관계까지 조회.
7. 상세 하단에서 다운로드 시 서버가 첨부파일 접근 권한을 확인하고 S3 Presigned GET URL 반환.

본문 이미지는 에디터 내부에서 파일 선택/붙여넣기/드롭 시 upload-image API에 업로드하고 서버가 제공하는 HTTPS 이미지 URL을 Tiptap 본문에 삽입합니다. 일반 첨부파일과 별개입니다.

프론트에서는 최대 파일 20개, 파일당 100MiB(화면 100MB), 제목 200자를 기본값으로 설정했습니다. 계측 파일, Excel, HWP, 압축, 동영상 등 확장자 자체 제한은 없습니다. 본문 직접 삽입은 PNG/JPEG/GIF/WebP/AVIF 이미지 및 YouTube 링크로 제한하며 기타 파일은 하단 첨부 영역을 사용합니다. 로그인 회원 열람 및 mb_level >= 8 관리자 작성/수정/삭제를 기본 정책으로 제안합니다. 최종 권한은 서버 응답 및 백엔드 검증으로 결정해야 합니다.

## 다음 단계: 구현할 NestJS API 규격

신규 prefix: `/api/mpsdataroom`. 기존 `/api/notices` 및 `/api/dataroom`과 분리합니다.

모든 API에 Authorization: Bearer JWT 전달. 아래 응답은 data 래퍼 없이 직접 JSON을 반환하는 계약입니다. 서버의 공통 response interceptor가 별도 포맷을 사용한다면 서비스 파일을 그 규격에 맞춰 수정해야 합니다.

### GET /posts?page=1&search=검색어
목록 응답:

```json
{
  "items": [
    {
      "id": 1,
      "title": "MPS 강의 자료",
      "createdAt": "2026-12-31T09:00:00.000Z",
      "isImportant": true,
      "authorName": "MPS 연구소",
      "attachmentCount": 1
    }
  ],
  "total": 1,
  "totalPages": 1,
  "canCreate": true
}
```
서버 정렬: 중요 우선, 작성일 내림차순. 전체 검색 결과 정렬 후 페이지당 10개.

### GET /posts/:id
상세 응답:

```json
{
  "id": 1,
  "title": "MPS 강의 자료",
  "content": "<p>본문입니다.</p>",
  "createdAt": "2026-12-31T09:00:00.000Z",
  "isImportant": true,
  "authorName": "MPS 연구소",
  "attachmentCount": 1,
  "attachments": [
    {
      "id": 10,
      "fileName": "교육자료.hwp",
      "fileUrl": "mpsdataroom/attachments/uuid.hwp",
      "fileSize": 102400,
      "mimeType": "application/octet-stream"
    }
  ],
  "canEdit": true,
  "canDelete": true
}
```
attachments는 파일이 없을 때 []로 반환합니다. 원본 파일명은 표시용이고 fileUrl은 S3 key입니다.

### POST /upload
Content-Type: multipart/form-data, 필드명 file, 파일 하나. 여러 파일은 프론트에서 반복 요청합니다. 기존 자료실 코드와 같이 multipart 파일명을 encodeURIComponent(file.name)으로 전송하므로 서버에서 정확히 한 번 decodeURIComponent 처리 후 안전한 원본 파일명으로 저장합니다.

응답:
```json
{
  "key": "mpsdataroom/attachments/uuid.hwp",
  "fileName": "교육자료.hwp",
  "fileSize": 102400,
  "mimeType": "application/octet-stream"
}
```

### POST /upload-image
동일한 multipart 방식. 서버에서 이미지 유형/실제 내용을 검증하고 이미지 GET을 위한 안정적인 HTTPS URL도 반환.

응답:
```json
{
  "key": "mpsdataroom/images/uuid.png",
  "fileName": "본문.png",
  "fileSize": 100000,
  "mimeType": "image/png",
  "imageUrl": "https://example.com/path/uuid.png"
}
```
imageUrl은 예시이며 실제 정적 URL 또는 접근 권한이 설정된 안정적인 이미지 전달 주소를 구현합니다. 만료되는 업로드 서명 URL을 본문에 저장하지 않습니다.

### POST /posts
새 게시글 요청(기존 notice 코드의 is_important, attachments 형식과 유사):

```json
{
  "title": "자료 공유",
  "content": "<p>본문입니다.</p>",
  "is_important": false,
  "attachments": [
    {
      "fileName": "교육자료.hwp",
      "fileUrl": "mpsdataroom/attachments/uuid.hwp",
      "fileSize": 102400,
      "mimeType": "application/octet-stream"
    }
  ],
  "deleteAttachmentIds": [],
  "inlineImageKeys": []
}
```
응답 `{"id":1}`.

### PUT /posts/:id
위와 동일한 DTO. 유지할 기존 첨부에는 id가 포함되고, 새 첨부에는 id가 없습니다. 삭제한 기존 첨부 ID는 deleteAttachmentIds에 포함됩니다. 서버가 DB에 있는 실제 게시글 소유 관계와 업로드 키 소유권 검증 후 첨부 데이터를 갱신합니다. inlineImageKeys는 새로 업로드된 본문 이미지의 key 목록이며 기존 본문 이미지의 참조는 유지하고 제거된 이미지는 나중에 정리합니다. 응답 2xx.

### DELETE /posts/:id
삭제 성공 2xx.

### GET /posts/:id/attachments/:attachmentId/download
응답 `{"url":"https://실제-s3-presigned-get-url..."}`.
서버는 접근 권한, post-attachment 관계를 검증하고 원본 파일명으로 Content-Disposition: attachment를 지정한 GET URL을 발급합니다. 크로스 오리진 파일 다운로드는 브라우저 download 속성만으로 보장되지 않으므로 서버 응답 헤더 필수.

## 백엔드 구현 시 연결할 사항

- Board/Post 및 Attachment DB 관계, 기존 g5_member FK, 중요·날짜·작성자·첨부 개수.
- JWT로 사용자 확인 및 관리자 권한 검증. 프론트의 localStorage 권한 값은 접근 UI 표시용일 뿐 서버 권한의 근거가 아님.
- 기존 S3 서비스 재사용 가능. 신규 자료실 저장 key prefix를 분리하고, 비공개 첨부파일은 권한 확인 후 다운로드 URL을 발급.
- 서버는 확장자만으로 허용 여부를 결정하지 않고, 용량/개수 제한, 안전한 key, 악성 파일 검사 및 MIME 검증, 다른 사용자/게시판의 key 참조 차단, 불필요한 업로드 정리.
- 실제 NestJS를 통한 multipart 업로드이므로 Nginx client_max_body_size 및 Multer 크기 제한, 요청 시간 제한, 메모리/스트리밍 처리를 서버에서 맞춤. 100MiB보다 큰 요청은 운영 정책에 맞게 별도 검토.
- DB 저장 실패 후 S3 파일이 남을 수 있으므로 추후 staging/미사용 파일 정리 정책 적용.
- 본문 HTML은 서버에서 허용 태그/속성/스타일만 정제. 위험한 링크·스크립트·이벤트 및 임의 iframe 차단. Tiptap 글꼴, 색상, 크기, 표, 이미지 width 스타일과 허용된 YouTube embed만 유지.
- 서버 API가 준비되면 기존 프로젝트에서 npm run build, 실제 로그인, 작성, 수정, 다중 첨부, 다운로드, 삭제 및 모바일 레이아웃 테스트.

## 검증 범위
TS/TSX 문법 파싱 확인. 전체 Next.js 프로젝트 및 실제 NestJS API가 제공되지 않아 npm build/typecheck와 실서버 연동 테스트는 수행하지 않았습니다. API 연결 및 백엔드 구현은 다음 단계입니다.
