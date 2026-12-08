// ⚠️ 프로토타입용 예시 데이터입니다. 실제 한남대학교 운영 시간·행사·프로그램이 아닙니다.
// 건물 이름과 위치는 OpenStreetMap 데이터(geo.js)를 따릅니다.
//
// hours: 요일별 정상 개방 시간 [시작, 종료] (24시간제, 0.5 = 30분). null = 닫힘
//   wk = 평일(월~금), sat = 토요일, sun = 일요일
// idAccess: 정상 개방 시간 외에 학생증으로 출입 가능한 시간. null = 불가
// study: 공부할 수 있는 공간 설명. null = 공부 공간 없음
// type: academic(강의·연구) | library | student | dorm | admin | sports | etc

const WK_DEFAULT = [8, 22];

window.CAMPUS_META = {
  "학술정보관":       { short: "도서관", type: "library",  hours: { wk: [7, 23], sat: [9, 21], sun: [9, 21] }, idAccess: { wk: [6, 24], sat: [6, 24], sun: [6, 24] }, study: "1~4층 열람실 · 그룹스터디룸 12실", floors: 5 },
  "공과대학":         { type: "academic", hours: { wk: WK_DEFAULT, sat: [9, 18], sun: null }, idAccess: { wk: [6, 24], sat: [6, 24], sun: [9, 22] }, study: "3층 라운지 · 1층 학생 휴게실", floors: 6 },
  "이과대학":         { type: "academic", hours: { wk: WK_DEFAULT, sat: [9, 18], sun: null }, idAccess: { wk: [6, 24], sat: [9, 22], sun: [9, 22] }, study: "2층 학습 라운지", floors: 5 },
  "문과대학":         { type: "academic", hours: { wk: WK_DEFAULT, sat: null, sun: null }, idAccess: { wk: [6, 23], sat: [9, 18], sun: null }, study: "1층 열린 학습 공간", floors: 5 },
  "사범대학":         { type: "academic", hours: { wk: WK_DEFAULT, sat: null, sun: null }, idAccess: null, study: "2층 세미나실(빈 시간 개방)", floors: 4 },
  "경상대학":         { type: "academic", hours: { wk: WK_DEFAULT, sat: [9, 17], sun: null }, idAccess: { wk: [6, 24], sat: [9, 22], sun: [9, 22] }, study: "4층 스터디 카페형 라운지", floors: 6 },
  "미술대학":         { type: "academic", hours: { wk: [8, 23], sat: [9, 21], sun: [9, 21] }, idAccess: { wk: [6, 24], sat: [6, 24], sun: [6, 24] }, study: "실기실(전공생 우선)", floors: 4 },
  "미술교육관":       { type: "academic", hours: { wk: WK_DEFAULT, sat: null, sun: null }, idAccess: null, study: null, floors: 3 },
  "인사례교양동":     { type: "academic", hours: { wk: [8, 21], sat: null, sun: null }, idAccess: { wk: [6, 23], sat: null, sun: null }, study: "빈 강의실 자율 학습", floors: 5 },
  "탈메이지관":       { type: "academic", hours: { wk: WK_DEFAULT, sat: null, sun: null }, idAccess: null, study: "1층 로비 테이블", floors: 4 },
  "성지관":           { type: "academic", hours: { wk: WK_DEFAULT, sat: null, sun: null }, idAccess: { wk: [6, 23], sat: null, sun: null }, study: null, floors: 4 },
  "56주년 기념관":    { type: "academic", hours: { wk: WK_DEFAULT, sat: [9, 18], sun: null }, idAccess: { wk: [6, 24], sat: [9, 22], sun: null }, study: "지하 1층 학습 라운지", floors: 7 },
  "린튼 글로벌 칼리지": { type: "academic", hours: { wk: WK_DEFAULT, sat: null, sun: null }, idAccess: { wk: [6, 23], sat: [9, 18], sun: null }, study: "2층 글로벌 라운지", floors: 4 },
  "외국어 교육원":    { type: "academic", hours: { wk: [9, 21], sat: null, sun: null }, idAccess: null, study: null, floors: 3 },
  "김기수 기념관":    { type: "academic", hours: { wk: [9, 18], sat: null, sun: null }, idAccess: null, study: null, floors: 3 },
  "정성균 선교관":    { type: "academic", hours: { wk: [9, 18], sat: null, sun: null }, idAccess: null, study: null, floors: 3 },
  "시빌리 기념관":    { type: "academic", hours: { wk: [9, 18], sat: null, sun: null }, idAccess: null, study: null, floors: 3 },
  "국가시험 지원센터": { type: "academic", hours: { wk: [8, 23], sat: [9, 22], sun: [9, 22] }, idAccess: { wk: [6, 24], sat: [6, 24], sun: [6, 24] }, study: "고시반 열람실(등록생 전용)", floors: 3 },
  "학생회관":         { type: "student",  hours: { wk: [8, 22], sat: [10, 18], sun: null }, idAccess: { wk: [6, 24], sat: [9, 22], sun: [9, 22] }, study: "2층 휴게 라운지", floors: 4 },
  "본관":             { type: "admin",    hours: { wk: [9, 18], sat: null, sun: null }, idAccess: null, study: null, floors: 5 },
  "창업센터":         { type: "etc",      hours: { wk: [9, 21], sat: null, sun: null }, idAccess: { wk: [6, 24], sat: [9, 22], sun: [9, 22] }, study: "1층 코워킹 스페이스", floors: 4 },
  "창업보육센터":     { type: "etc",      hours: { wk: [9, 18], sat: null, sun: null }, idAccess: null, study: null, floors: 3 },
  "체육관":           { type: "sports",   hours: { wk: [7, 22], sat: [9, 18], sun: [9, 18] }, idAccess: null, study: null, floors: 2 },
  "학군단":           { type: "etc",      hours: { wk: [9, 18], sat: null, sun: null }, idAccess: null, study: null, floors: 2 },
  "병무상담소":       { type: "admin",    hours: { wk: [9, 17], sat: null, sun: null }, idAccess: null, study: null, floors: 1 },
  "실습실":           { type: "academic", hours: { wk: [9, 18], sat: null, sun: null }, idAccess: null, study: null, floors: 2 },
  "잉글리시 카페":    { type: "student",  hours: { wk: [10, 18], sat: null, sun: null }, idAccess: null, study: "카페 좌석(영어 대화 공간)", floors: 1 },
  "생활관 구관":      { type: "dorm" },
  "생활관 신관":      { type: "dorm" },
  "글로벌하우스":     { type: "dorm" },
  "한국어학당 기숙사": { type: "dorm" },
  "게스트하우스":     { type: "dorm" },
  "초빙교원 사택":    { type: "dorm" },
};

// 행사·프로그램 (예시). day: 0=일 1=월 … 6=토, 여러 요일이면 배열
// noise: high(시끄러움) | mid(약간 소란) | low(조용) — 같은 건물 공부 환경에 주는 영향
// walkIn: true면 사전 신청 없이 바로 참여 가능
window.CAMPUS_EVENTS = [
  { id: "e1",  b: "공과대학",      day: [1, 3],    start: 13,   end: 17,   title: "공과대학 학생회 겨울 축제 부스", room: "1층 로비", noise: "high", walkIn: true,  host: "공과대학 학생회", desc: "보드게임·간식 부스 운영. 1층 로비가 붐빕니다." },
  { id: "e2",  b: "경상대학",      day: [2, 4],    start: 15,   end: 17,   title: "취업 선배 멘토링 토크", room: "B101 대강의실", noise: "mid", walkIn: true,  host: "경상대학", desc: "현직 선배 3인과 질의응답. 신청 없이 입장 가능." },
  { id: "e3",  b: "학생회관",      day: [1, 2, 3, 4, 5], start: 12, end: 13.5, title: "점심 버스킹 공연", room: "1층 광장 쪽 출입구", noise: "high", walkIn: true, host: "중앙동아리연합회", desc: "밴드·어쿠스틱 공연. 학생회관 1~2층까지 소리가 들립니다." },
  { id: "e4",  b: "학술정보관",    day: [2, 4],    start: 18,   end: 19.5, title: "AI 도구 활용 미니 특강", room: "1층 세미나실", noise: "low", walkIn: true,  host: "학술정보관", desc: "논문 검색과 생성형 AI 활용법. 선착순 40명 현장 입장." },
  { id: "e5",  b: "문과대학",      day: [3],       start: 10,   end: 16,   title: "학과 졸업작품 전시", room: "1층 전시 공간", noise: "mid", walkIn: true,  host: "문과대학", desc: "관람객 이동으로 1층이 다소 소란스럽습니다." },
  { id: "e6",  b: "56주년 기념관", day: [1, 2, 3, 4, 5], start: 9, end: 18, title: "진로·심리 상담 바로가기", room: "2층 상담실", noise: "low", walkIn: true, host: "학생상담센터", desc: "예약 없이 15분 바로 상담 가능(대기 순)." },
  { id: "e7",  b: "체육관",        day: [2, 5],    start: 18,   end: 21,   title: "교내 농구 리그 경기", room: "주경기장", noise: "high", walkIn: true,  host: "총학생회 체육국", desc: "누구나 관람 가능." },
  { id: "e8",  b: "사범대학",      day: [2],       start: 13,   end: 18,   title: "모의 수업 시연회", room: "3층 마이크로티칭실", noise: "mid", walkIn: false, host: "사범대학", desc: "사전 신청자만 참여. 3층 복도가 붐빕니다." },
  { id: "e9",  b: "린튼 글로벌 칼리지", day: [1, 3], start: 16, end: 18, title: "Global Coffee Chat", room: "2층 글로벌 라운지", noise: "mid", walkIn: true, host: "국제교류팀", desc: "유학생과 자유 대화. 커피 제공." },
  { id: "e10", b: "창업센터",      day: [4],       start: 14,   end: 17,   title: "창업 아이디어 데모데이", room: "1층 코워킹 스페이스", noise: "high", walkIn: true, host: "창업지원단", desc: "팀 발표와 네트워킹. 코워킹 좌석 이용 불가." },
  { id: "e11", b: "미술대학",      day: [5, 6],    start: 11,   end: 18,   title: "겨울 오픈 스튜디오", room: "전층", noise: "mid", walkIn: true, host: "미술대학", desc: "작업실 공개 관람." },
  { id: "e12", b: "이과대학",      day: [2],       start: 10,   end: 12,   title: "실험실 안전교육(필수)", room: "B102", noise: "low", walkIn: false, host: "연구안전팀", desc: "사전 등록자 대상." },
  { id: "e13", b: "학술정보관",    day: [6, 0],    start: 13,   end: 15,   title: "주말 영어 회화 스터디 모임", room: "2층 그룹스터디룸", noise: "low", walkIn: true, host: "학습공동체", desc: "참여 자유, 그룹스터디룸 2실 사용." },
  { id: "e14", b: "학생회관",      day: [6],       start: 13,   end: 17,   title: "동아리 신입 홍보 박람회", room: "1층 로비·대강당", noise: "high", walkIn: true, host: "중앙동아리연합회", desc: "주말 학생회관 전체가 붐빕니다." },
  { id: "e15", b: "인사례교양동",  day: [1, 2, 3, 4, 5], start: 19, end: 21, title: "기말고사 대비 튜터링", room: "201호", noise: "low", walkIn: true, host: "교수학습개발센터", desc: "교양 수학·영어 튜터 상주. 바로 질문 가능." },
];
