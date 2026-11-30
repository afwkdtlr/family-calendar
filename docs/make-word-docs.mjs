import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const outDir = path.dirname(fileURLToPath(import.meta.url));

function crc32(buffer) {
  let crc = ~0;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (~crc) >>> 0;
}

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const data = Buffer.from(file.data);
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0808, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const localFull = Buffer.concat([local, name, compressed]);
    locals.push(localFull);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0808, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += localFull.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDir, end]);
}

function esc(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function run(text) {
  return `<w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function para(text, style = "Body") {
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${run(text)}</w:p>`;
}

function heading(level, text) {
  return para(text, `Heading${level}`);
}

function bullets(items) {
  return items.map((item) => para(`• ${item}`)).join("");
}

function cell(text, header = false) {
  const fill = header ? "<w:shd w:val=\"clear\" w:fill=\"F4E6DF\"/>" : "";
  const style = header ? "TableHeader" : "TableCell";
  return `<w:tc><w:tcPr><w:tcW w:w="2200" w:type="dxa"/>${fill}</w:tcPr>${para(text, style)}</w:tc>`;
}

function table(headers, rows) {
  const head = `<w:tr>${headers.map((h) => cell(h, true)).join("")}</w:tr>`;
  const body = rows.map((row) => `<w:tr>${row.map((c) => cell(c)).join("")}</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>
<w:top w:val="single" w:sz="4" w:color="E3D4CC"/>
<w:left w:val="single" w:sz="4" w:color="E3D4CC"/>
<w:bottom w:val="single" w:sz="4" w:color="E3D4CC"/>
<w:right w:val="single" w:sz="4" w:color="E3D4CC"/>
<w:insideH w:val="single" w:sz="4" w:color="E3D4CC"/>
<w:insideV w:val="single" w:sz="4" w:color="E3D4CC"/>
</w:tblBorders></w:tblPr>${head}${body}</w:tbl><w:p/>`;
}

function documentXml(body) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body>
</w:document>`;
}

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:default="1" w:styleId="Normal">
  <w:name w:val="Normal"/>
  <w:rPr><w:rFonts w:ascii="Malgun Gothic" w:hAnsi="Malgun Gothic" w:eastAsia="Malgun Gothic"/><w:sz w:val="21"/></w:rPr>
</w:style>
<w:style w:type="paragraph" w:styleId="Title">
  <w:name w:val="Title"/>
  <w:basedOn w:val="Normal"/>
  <w:pPr><w:spacing w:after="160"/><w:jc w:val="center"/></w:pPr>
  <w:rPr><w:b/><w:sz w:val="40"/><w:color w:val="7A4A3A"/></w:rPr>
</w:style>
<w:style w:type="paragraph" w:styleId="Subtitle">
  <w:name w:val="Subtitle"/>
  <w:basedOn w:val="Normal"/>
  <w:pPr><w:spacing w:after="360"/><w:jc w:val="center"/></w:pPr>
  <w:rPr><w:sz w:val="22"/><w:color w:val="8A6A5A"/></w:rPr>
</w:style>
<w:style w:type="paragraph" w:styleId="Heading1">
  <w:name w:val="heading 1"/>
  <w:basedOn w:val="Normal"/>
  <w:pPr><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>
  <w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="7A4A3A"/></w:rPr>
</w:style>
<w:style w:type="paragraph" w:styleId="Heading2">
  <w:name w:val="heading 2"/>
  <w:basedOn w:val="Normal"/>
  <w:pPr><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr>
  <w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="9A5A4A"/></w:rPr>
</w:style>
<w:style w:type="paragraph" w:styleId="Body">
  <w:name w:val="Body"/>
  <w:basedOn w:val="Normal"/>
  <w:pPr><w:spacing w:after="80" w:line="276" w:lineRule="auto"/></w:pPr>
</w:style>
<w:style w:type="paragraph" w:styleId="TableHeader">
  <w:basedOn w:val="Normal"/>
  <w:rPr><w:b/><w:sz w:val="18"/></w:rPr>
</w:style>
<w:style w:type="paragraph" w:styleId="TableCell">
  <w:basedOn w:val="Normal"/>
  <w:rPr><w:sz w:val="18"/></w:rPr>
</w:style>
</w:styles>`;

const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
<Application>가족캘린더</Application>
</Properties>`;

function coreXml(title) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${esc(title)}</dc:title>
<dc:creator>가족캘린더</dc:creator>
<cp:lastModifiedBy>가족캘린더</cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">2026-11-30T00:00:00Z</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">2026-11-30T00:00:00Z</dcterms:modified>
</cp:coreProperties>`;
}

function writeDocx(filename, title, body) {
  const buf = zip([
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rels },
    { name: "word/_rels/document.xml.rels", data: docRels },
    { name: "word/document.xml", data: documentXml(body) },
    { name: "word/styles.xml", data: styles },
    { name: "docProps/core.xml", data: coreXml(title) },
    { name: "docProps/app.xml", data: appXml },
  ]);
  fs.writeFileSync(path.join(outDir, filename), buf);
}

const spec = [
  para("행복한 창녕조씨 가족캘린더", "Title"),
  para("프로그램 사양서", "Subtitle"),
  para("문서 버전 1.0  |  작성일 2026-11-30  |  서비스 주소 https://pjs94dev.com"),
  heading(1, "1. 문서 목적"),
  para("이 문서는 가족캘린더 웹 애플리케이션의 목적, 구성, 기능, 화면, 인터페이스, 데이터, 보안 규칙을 정리한 프로그램 사양서이다. 개발·유지보수·인수인계의 기준으로 쓴다."),
  heading(1, "2. 개요"),
  para("가족이 아이디로 가입을 신청하고, 관리자가 소가족을 정해 승인한 뒤에 우리가족 일정과 소가족 일정을 함께 보는 모바일 웹 앱이다. 화면 이름은 행복한 창녕조씨이다."),
  bullets([
    "승인된 구성원은 우리가족 일정을 모두 보고, 일정에는 올린 사람의 소가족 이름이 붙는다.",
    "게시판, 가족정보, 오목, 웹 푸시, 홈 화면/바탕화면 바로가기 설치를 제공한다.",
    "운영 주소는 https://pjs94dev.com 이다.",
  ]),
  heading(1, "3. 시스템 환경"),
  table(
    ["구분", "내용"],
    [
      ["클라이언트", "웹 브라우저 (Chrome, Edge, Safari, 모바일 브라우저)"],
      ["프론트엔드", "React 19, Vite, 한국어 UI"],
      ["백엔드", "Node.js, Express 5 (ESM)"],
      ["데이터베이스", "SQLite (family-calendar.db)"],
      ["인증", "JWT, 로컬 저장소 토큰"],
      ["푸시", "Web Push (VAPID), 서비스 워커 /sw.js"],
      ["설치", "PWA (manifest, 아이콘, 설치 안내)"],
      ["로컬 실행", "프론트 http://localhost:5173, API http://localhost:4000"],
      ["운영", "Vultr Ubuntu, Caddy HTTPS, Express가 화면과 API를 같이 제공"],
      ["개발 금지", "Java/JDK/JAVA_HOME 변경 없음. Lombok/JPA 사용 없음"],
    ]
  ),
  heading(1, "4. 시스템 구성"),
  para("브라우저는 React 화면만 그리고, 데이터는 /api JSON으로 Express에 맡긴다. SQL은 models에만 둔다. 컨트롤러에 쿼리를 넣지 않는다."),
  bullets([
    "backend/src/routes: URL 매핑",
    "backend/src/controllers: 검증·권한·응답",
    "backend/src/models: SQL",
    "backend/src/middleware: JWT, 관리자",
    "backend/src/game: 오목 규칙·방",
    "frontend/src/pages: 화면",
    "frontend/src/components: 재사용 UI",
    "frontend/src/api/client.js: apiRequest로 API 호출",
  ]),
  heading(1, "5. 사용자와 권한"),
  para("가입 기본값은 MEMBER + PENDING이다. 승인 전에는 캘린더·게시판·가족정보 API를 쓰지 못한다. 우리가족 소가족은 삭제하지 않는다."),
  table(
    ["역할", "조건", "주요 권한"],
    [
      ["손님", "비로그인", "가입, 로그인"],
      ["대기", "PENDING/REJECTED", "대기 안내. JWT 없음"],
      ["구성원", "승인된 MEMBER", "일정 조회/작성, 게시판, 가족정보 조회, 자기 집 정보 수정, 오목"],
      ["가족 그룹장", "IS_FAMILY_ADMIN", "자기 소가족 가입 승인, 가족 사진, 자기 소가족 일정 수정/삭제"],
      ["최종 관리자", "ROLE=ADMIN", "전체 승인·가족 배정, 모든 일정/글 관리, 가족정보 전체 수정"],
    ]
  ),
  heading(2, "5.1 일정 수정·삭제"),
  para("작성자, 최종 관리자, 또는 그 일정이 속한 소가족의 그룹장만 고친다. 우리가족 일정은 그룹장이 고치지 못한다."),
  heading(2, "5.2 게시판 수정·삭제"),
  para("글은 작성자와 최종 관리자만 고친다. 댓글은 그 댓글 작성자 또는 최종 관리자만 고친다. 가족 그룹장은 남의 글을 지울 수 없다."),
  heading(1, "6. 기능 사양"),
  heading(2, "6.1 가입·로그인"),
  bullets([
    "아이디는 이메일이 아니다. [a-z0-9_] 2~20자.",
    "비밀번호는 영문/숫자 1~6자. 개발 초기 관리자 아이디는 admin이다.",
    "승인되면 JWT를 주고, 가족 사진이 있으면 로그인 직후 환영 화면을 보여 준다.",
  ]),
  heading(2, "6.2 캘린더"),
  bullets([
    "월간만 제공한다. 화살표와 좌우 슬라이드로 달을 바꾼다. TODAY로 오늘로 돌아간다.",
    "설날·추석·연휴·대체공휴일(음력 2024~2032)을 표시한다.",
    "일정은 시작일~종료일, 기본 시간 09:00~18:00. 앱 안 달력/시계에서 고른다.",
    "승인된 사람은 우리가족 일정을 모두 본다. 올린 집 이름이 일정에 붙는다.",
    "중요일정(isFamilyEvent)은 강조한다. 참석자를 넣으면 그 사람에게만 웹 푸시가 간다.",
    "할 일, 주간 캘린더, 개인 캘린더 격리는 제공하지 않는다.",
  ]),
  heading(2, "6.3 게시판"),
  bullets([
    "공유 자유게시판이다. 목록 항목은 번호, 제목, 글쓴이, 작성시간, 조회수.",
    "승인된 사람은 누구나 글과 댓글을 남긴다.",
    "글 상세에서 본문과 댓글을 본다. 글을 수정하는 동안 댓글은 숨긴다.",
  ]),
  heading(2, "6.4 가족정보"),
  bullets([
    "소가족별 주소와 차량번호(집마다 최대 3대)를 본다.",
    "자기 집만 고친다. 최종 관리자는 모든 집을 고친다. 우리가족 행은 없다.",
  ]),
  heading(2, "6.5 가족 사진"),
  bullets([
    "로그인 환영 화면용이다. 캘린더 배경으로 쓰지 않는다.",
    "그룹장이 관리 화면에서 올린다. 교체·가족 삭제 시 예전 파일을 서버에서 지운다.",
  ]),
  heading(2, "6.6 오목"),
  bullets([
    "하단 메뉴에는 없고 /game, /game/omok 주소로 들어간다.",
    "컴퓨터와 두거나 1·2·3번 방에서 가족이 같이 둔다. 15줄, 흑 선, 다섯 알.",
    "방 상태는 메모리라 서버를 다시 켜면 판이 비어 있다.",
  ]),
  heading(2, "6.7 알림·바로가기"),
  bullets([
    "웹 푸시는 일정 참석자에 넣었을 때만 울린다. 알림 이력 화면은 없다.",
    "브라우저로 열면 바탕화면/홈 화면 바로가기 설치를 권한다. 이미 앱으로 연 상태에서는 띄우지 않는다.",
    "Chrome/Edge/Android는 설치 창을 연다. iOS는 공유 → 홈 화면에 추가를 안내한다.",
  ]),
  heading(1, "7. 화면"),
  table(
    ["경로", "화면", "접근"],
    [
      ["/login, /register", "로그인, 가입", "손님"],
      ["/pending", "승인 대기", "대기자"],
      ["/calendar", "월간 캘린더", "승인"],
      ["/board", "자유게시판 목록", "승인"],
      ["/board/new", "글쓰기", "승인"],
      ["/board/:postId", "글 보기·댓글", "승인"],
      ["/family-info", "주소·차량번호", "승인"],
      ["/admin", "승인, 가족, 배경, 구성원", "그룹장 또는 최종 관리자"],
      ["/game, /game/omok", "오목", "승인. 하단 메뉴 없음"],
    ]
  ),
  para("하단 메뉴: 캘린더, 게시판, 가족정보, (관리자만) 관리, 일정 추가. UI는 연한 크림/분홍, 반응형. 브라우저 기본 alert/confirm 대신 앱 확인 카드를 쓴다."),
  heading(1, "8. 외부 인터페이스 (API)"),
  para("인증이 필요한 요청은 Authorization: Bearer <token> 을 붙인다. 실패 본문은 { message: 한국어 } 이다. 날짜는 YYYY-MM-DD, 시간은 HH:MM 이다."),
  table(
    ["구분", "주요 엔드포인트"],
    [
      ["인증", "POST /api/auth/register, POST /api/auth/login, GET /api/auth/me"],
      ["관리", "pending-users, users/:id/status, families, families/:id/background, users/:id/family"],
      ["일정", "GET/POST /api/events, PATCH/DELETE /api/events/:id, GET /api/events/people"],
      ["게시판", "GET/POST /api/board, GET/PATCH/DELETE /api/board/:id, 댓글 API"],
      ["가족정보", "GET /api/family-info, PATCH /api/family-info/:id"],
      ["오목", "GET /api/omok, cpu/start, cpu/act, join, leave, start, act"],
      ["푸시", "GET /api/push/vapid, POST subscribe, POST unsubscribe"],
      ["기타", "GET /api/covers/:file, GET /api/health"],
    ]
  ),
  heading(1, "9. 데이터"),
  para("테이블/컬럼은 대문자 스네이크, 프로그램 필드는 camelCase 이다."),
  table(
    ["테이블", "설명"],
    [
      ["USERS", "아이디, 비밀번호 해시, 이름, 역할, 상태, 소가족, 그룹장 여부"],
      ["FAMILIES", "소가족 이름, 색, 사진 파일명, 우리가족 여부, 주소"],
      ["FAMILY_VEHICLES", "소가족 차량번호"],
      ["EVENTS", "제목, 기간, 시간, 색, 작성자, 소가족, 중요일정, 참석 여부"],
      ["EVENT_ATTENDEES", "일정 참석자"],
      ["BOARD_POSTS", "제목, 본문, 조회수, 작성자"],
      ["BOARD_COMMENTS", "댓글 본문, 작성자"],
      ["PUSH_SUBSCRIPTIONS", "웹 푸시 구독"],
    ]
  ),
  para("가족 사진은 backend/data/family-covers 에 가족당 한 장으로 둔다. 운영 DB는 서버 파일 SQLite이며, 배포 스크립트는 기존 data와 .env를 덮어쓰지 않는다."),
  heading(1, "10. 보안"),
  bullets([
    "비밀번호는 bcryptjs로 저장한다.",
    "승인되지 않은 계정에는 JWT를 주지 않는다.",
    "캘린더·게시판·가족정보 API는 승인된 사용자만 호출한다.",
    "SQL은 모델의 바인딩 쿼리로만 실행한다.",
    "운영 관리자 비밀번호와 서버 .env는 문서·저장소에 적지 않는다.",
  ]),
  heading(1, "11. 비기능 요구"),
  bullets([
    "모바일 우선, PC에서도 동작하는 반응형.",
    "한국어 UI.",
    "맨 위에서 아래로 당기면 해당 화면 데이터를 다시 불러온다.",
    "기능 추가 순서: database.js → models → controllers → routes → index.js → 화면 → App.jsx.",
  ]),
  heading(1, "12. 범위 밖"),
  bullets([
    "기록/일기, 반복 일정, 자동 테스트, 알림 이력 화면, 네이티브 앱 푸시.",
    "할 일, 주간 캘린더, 아이들 그룹, 윷놀이 등 제거된 기능의 복원.",
  ]),
].join("");

const web = [
  para("행복한 창녕조씨", "Title"),
  para("웹 서비스 설명서", "Subtitle"),
  para("주소 https://pjs94dev.com  |  작성일 2026-11-30"),
  heading(1, "이 사이트는 무엇인가요"),
  para("가족과 일정을 나눠 보는 공간입니다. 가입을 신청하고 관리자 승인을 받은 뒤에, 우리가족 일정과 우리 집 일정을 한 달력에서 볼 수 있습니다. 게시판에 글을 남기고, 집 주소와 차량번호를 모아 두며, 원하면 오목도 둘 수 있습니다."),
  heading(1, "누가 쓰나요"),
  bullets([
    "가족 구성원: 일정, 게시판, 가족정보를 씁니다.",
    "가족 그룹장: 자기 집 사람을 승인하고 가족 사진을 올립니다.",
    "최종 관리자: 모든 가입을 승인하고 소가족을 정합니다.",
  ]),
  heading(1, "어떻게 들어가나요"),
  para("브라우저에서 https://pjs94dev.com 으로 접속합니다. 아이디와 비밀번호로 로그인합니다. 아이디는 이메일이 아니라 간단한 글자입니다."),
  para("처음 들어오면 바탕화면이나 핸드폰 홈 화면에 바로가기를 만들라는 안내가 뜰 수 있습니다. 설치하면 다음에 앱처럼 바로 열립니다. 아이폰은 공유 버튼을 누른 다음 ‘홈 화면에 추가’를 고르면 됩니다."),
  heading(1, "가입과 승인"),
  bullets([
    "회원가입에서 아이디, 비밀번호, 이름을 넣습니다.",
    "가입하면 바로 캘린더에 들어가지 않습니다. 관리자가 소가족을 정해 승인한 뒤에 씁니다.",
    "승인 전에는 대기 안내 화면만 보입니다.",
  ]),
  heading(1, "화면 안내"),
  heading(2, "로그인"),
  para("아이디와 비밀번호를 넣고 들어갑니다. 기억하기를 켜 두면 다음에도 편합니다. 가족 사진이 있으면 로그인 직후 사진이 한 번 크게 보입니다. 화면을 누르면 달력으로 갑니다."),
  heading(2, "캘린더"),
  para("한 달 달력입니다. 화살표나 손가락으로 밀어 달을 바꿉니다. TODAY를 누르면 오늘로 돌아갑니다. 빨간 날은 공휴일입니다."),
  para("날짜를 눌러 일정을 봅니다. 아래 + 버튼으로 새 일정을 남깁니다. 제목, 기간, 시간, 색, 중요일정, 참석자를 고를 수 있습니다. 참석자에 넣은 사람에게만 알림이 갑니다."),
  para("일정을 고치거나 지우는 것은 글을 올린 사람, 최종 관리자, 또는 그 집의 그룹장만 됩니다."),
  heading(2, "게시판"),
  para("아래 메뉴의 게시판은 자유게시판입니다. 번호, 제목, 글쓴이, 작성시간, 조회수가 한 줄로 올라갑니다. 글쓰기로 제목과 내용을 남기고, 글을 눌러 본문과 댓글을 봅니다. 누구나 글을 쓰고 댓글을 달 수 있습니다. 고치거나 지우는 것은 본인과 최종 관리자만 됩니다."),
  heading(2, "가족정보"),
  para("소가족별 주소와 차량번호를 모은 화면입니다. 우리 집 정보는 그 식구만 고칩니다. 주소나 번호를 누르면 복사됩니다."),
  heading(2, "관리"),
  para("그룹장과 최종 관리자에게만 아래 메뉴에 관리가 보입니다. 가입 대기자를 승인하고, 소가족을 만들고, 가족 사진을 올리고, 구성원을 집에 넣습니다."),
  heading(2, "오목"),
  para("아래 메뉴에는 없습니다. 주소 끝에 /game 을 붙이면 오목을 둘 수 있습니다. 컴퓨터와 두거나, 1·2·3번 방에서 가족이 같이 둡니다."),
  heading(1, "알림"),
  para("일정에 나를 참석자로 넣으면 브라우저 알림이 올 수 있습니다. 알림을 누르면 그 날짜 일정이 보입니다. 따로 알림 목록 화면은 없습니다."),
  heading(1, "화면 느낌"),
  para("연한 크림과 분홍 톤입니다. 핸드폰에 맞추었고 컴퓨터 화면도 됩니다. 확인이나 삭제는 브라우저 기본 창이 아니라 사이트 안의 카드로 묻습니다. 화면 맨 위에서 아래로 당기면 새로고침됩니다."),
  heading(1, "자주 묻는 말"),
  table(
    ["질문", "답"],
    [
      ["가입했는데 달력이 안 보여요", "관리자 승인을 기다려 주세요."],
      ["다른 집 일정이 보여요", "우리가족 일정은 승인된 사람이 모두 봅니다. 올린 집 이름이 붙어 있습니다."],
      ["바로가기가 안 생겨요", "Chrome이나 Edge에서 설치를 누르거나, 아이폰은 공유 → 홈 화면에 추가를 하세요."],
      ["알림이 안 와요", "일정 참석자에 내가 들어 있어야 하고, 브라우저에서 알림을 허용해야 합니다."],
      ["글이 안 지워져요", "게시글은 작성자와 최종 관리자만 지울 수 있습니다."],
    ]
  ),
  heading(1, "운영 안내"),
  para("사이트는 인터넷에서 항상 열려 있도록 서버에 올려 둔 웹 앱입니다. 별도의 설치 프로그램은 없고, 브라우저만 있으면 됩니다."),
].join("");

writeDocx("프로그램사양서.docx", "행복한 창녕조씨 프로그램 사양서", spec);
writeDocx("웹설명.docx", "행복한 창녕조씨 웹 서비스 설명서", web);
console.log("wrote word docs");
