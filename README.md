# 가족캘린더

가족이 가입을 신청하고, 관리자 승인을 받은 뒤 **같은 가족끼리만** 일정을 보는 모바일 웹 앱입니다.

프론트는 React + Vite, 백엔드는 Node.js + Express, 데이터는 SQLite 파일입니다. Java/JDK는 쓰지 않습니다.

자세한 구조와 유지보수 방법은 [docs/HANDBOOK.md](docs/HANDBOOK.md)를 봅니다. 워드 문서는 `docs/프로그램사양서.docx`, `docs/웹설명.docx`입니다.

## 실행

```bash
cd C:\family-calendar
npm install
npm run dev
```

또는 따로:

```bash
cd C:\family-calendar\backend
npm run dev

cd C:\family-calendar\frontend
npm run dev
```

- 화면: http://localhost:5173
- API: http://localhost:4000
- 같은 와이파이 핸드폰에서는 PC 주소로 접속합니다. 예: `http://192.168.0.10:5173`

백엔드 `.env`가 없으면 `backend/.env.example`을 복사해 만듭니다.

## 계정

서버를 처음 켜면 관리자가 만들어집니다.

| 구분 | 값 |
|---|---|
| 아이디 | `admin` |
| 비밀번호 | `123456` (소문자, 1~6자) |

일반 회원은 아이디(영문/숫자/`_`, 2~20자)로 가입합니다. 이메일이 아닙니다.  
가입하면 `PENDING`이고, 관리자가 가족을 정해 승인한 뒤에야 캘린더에 들어갑니다.

## 역할

- **최종 관리자** (`admin`): 모든 가입 승인, 가족 만들기, 구성원을 가족에 넣고 그룹장 권한 부여
- **가족 그룹장**: 자기 가족 가입 승인, 가족 사진 등록
- **구성원**: 자기 가족 일정 조회/작성, 게임

가족은 여러 개일 수 있습니다. A 가족은 A 일정만, B 가족은 B 일정만 봅니다.

## 지금 되는 기능

### 캘린더

- 월간만 봅니다. 상단 화살표와 좌우 슬라이드로 달을 바꿉니다.
- 설날, 추석, 연휴, 대체공휴일이 들어 있습니다. (음력은 2024~2032)
- 일정은 시작일~종료일, 기본 시간 09:00~18:00
- 날짜·시간은 앱 안의 달력/시계 창에서 고릅니다.
- 작성자와 관리자(최종/그룹장)만 수정·삭제합니다.
- 참석자에 나를 넣으면 웹 푸시가 옵니다. 알림을 누르면 그 날짜 일정이 보입니다. 알림 목록은 없습니다.

### 가족 사진

- 캘린더 배경으로 쓰지 않습니다.
- 그룹장이 **관리 → 배경**에서 올립니다. 핸드폰 **세로 사진**이 잘 맞습니다.
- 로그인할 때 그 사진이 한 번 크게 보입니다. 화면을 누르면 캘린더로 갑니다.
- 새 사진을 올리면 예전 파일은 서버에서 지웁니다. 가족당 한 장만 남습니다.

### 게시판

- 하단 **게시판**은 자유게시판입니다. No · 제목 · 글쓴이 · 작성시간 · 조회수
- 처음엔 비어 있고, **글쓰기**로 제목과 내용을 남기면 목록에 올라갑니다
- 승인된 사람은 누구나 글을 쓰고 댓글을 달 수 있습니다
- 글 수정/삭제는 작성자와 최종 관리자만 됩니다. 댓글은 그 댓글 작성자 또는 최종 관리자

### 게임

- 하단 메뉴에는 없습니다. 주소 `/game` 으로 들어가면 그대로 됩니다
- **오목**: 15줄 기본 오목. 컴퓨터와 두거나, 1·2·3번 방에서 온 가족이 같이 둡니다

### 가족정보

- 하단 **가족정보**에서 소가족별 주소와 차량번호를 봅니다
- 우리 집 정보는 그 식구만 고칩니다. 최종 관리자는 모든 집 정보를 고칩니다
- 주소·차량번호를 누르면 복사됩니다

### 화면

- 연한 크림/분홍, 과하게 예쁘장하지 않게
- 모바일 우선, 반응형
- 맨 위에서 아래로 당기면 새로고침
- 삭제 확인 등은 브라우저 기본 창이 아니라 앱 카드입니다.
- 브라우저로 열었을 때 바탕화면/홈 화면 바로가기가 없으면 설치 안내가 뜹니다. 이미 바로가기로 연 상태에서는 뜨지 않습니다.

## 화면 경로

| 경로 | 설명 |
|---|---|
| `/login`, `/register` | 로그인, 가입 |
| `/pending` | 승인 대기 |
| `/calendar` | 월간 캘린더 |
| `/game` | 게임 목록 |
| `/game/omok` | 오목 (`?mode=cpu` 또는 `?mode=pvp`). 하단 메뉴 없음 |
| `/board` | 자유게시판 목록 |
| `/board/new` | 글쓰기 |
| `/board/:postId` | 글 보기 |
| `/family-info` | 소가족 주소·차량번호 |
| `/admin` | 가입 승인, 가족, 배경, 구성원 |

아래 메뉴: 캘린더, 게시판, 가족정보, (관리자만) 관리, 일정 추가

## 주요 API

로그인 필요 API는 `Authorization: Bearer <token>`을 붙입니다.

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/admin/pending-users`, `PATCH /api/admin/users/:id/status`
- `GET /api/admin/families`, `POST /api/admin/families`
- `POST /api/admin/families/:id/background`
- `PATCH /api/admin/users/:id/family`
- `GET /api/events?from=&to=`, `POST /api/events`, `PATCH /api/events/:id`, `DELETE /api/events/:id`
- `GET /api/omok`, `POST /api/omok/cpu/start`, `POST /api/omok/cpu/act`
- `POST /api/omok/join` `{ roomId }`, `POST /api/omok/leave|start|act`
- `GET /api/family-info`, `PATCH /api/family-info/:id`
- `GET /api/board`, `POST /api/board`, `GET /api/board/:id`, `PATCH /api/board/:id`, `DELETE /api/board/:id`
- `POST /api/board/:id/comments`, `PATCH /api/board/comments/:id`, `DELETE /api/board/comments/:id`
- `GET /api/push/vapid`, `POST /api/push/subscribe`, `POST /api/push/unsubscribe`
- `GET /api/covers/:file` 가족 사진 파일
- `GET /api/health`

일정 본문: `{ title, description, eventDate, endDate, startTime, endTime, color, isFamilyEvent, hasAttendees, attendeeIds }`  
`isFamilyEvent`가 참이면 중요일정으로 강조된다. `hasAttendees`가 참이면 `attendeeIds`가 참석자다. 올린 집은 서버가 등록자 소가족으로 정한다.  
날짜 `YYYY-MM-DD`, 시간 `HH:MM`

## 폴더

```
C:\family-calendar
├── README.md
├── AGENTS.md
├── docs/HANDBOOK.md
├── docs/DEPLOY.md       Oracle + Cloudflare 배포
├── deploy/              서버에 올리는 스크립트
├── backend/src          API, SQLite, 오목 방
├── backend/data         DB, 가족 사진, VAPID
└── frontend/src         화면, 스타일
```

데이터 파일은 `backend/data/family-calendar.db`입니다. 운영 중인 사이트의 DB와 관리 방법은 [docs/OPERATIONS.md](docs/OPERATIONS.md)에 있습니다. 초기화하려면 서버를 끄고 이 파일을 지운 뒤 다시 켭니다. 관리자만 다시 생깁니다.

## 인터넷에 올리기

Oracle 무료 VM과 Cloudflare 도메인으로 올리는 순서는 [docs/DEPLOY.md](docs/DEPLOY.md)에 있습니다. PC에서 `deploy/publish.ps1`을 실행하면 화면 빌드와 서버 설치까지 진행됩니다.

## 아직 없는 것

- 기록/일기
- 반복 일정
- 자동 테스트
