<div align="center">

# 열렸남?

**한남대 건물, 지금 어떤지 한눈에** — 한남대학교 건물별 실시간 상태 지도

### 🏆 앨런 AI 슬라이드 대학생 공모전 대상

<img src="caps/01_cover_overview.png" width="860" alt="3D 캠퍼스 지도 위에 건물별 개방 상태와 진행 중인 행사를 표시한 열렸남? 메인 화면">

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![MapLibre GL JS](https://img.shields.io/badge/MapLibre_GL_JS-396CB2?style=flat-square&logo=maplibre&logoColor=white)
![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-7EBC6F?style=flat-square&logo=openstreetmap&logoColor=white)

</div>

## 프로젝트 개요

| 항목 | 내용 |
| --- | --- |
| 공모전 | 앨런 AI 슬라이드 대학생 공모전 |
| 수상 | **대상** |
| 결과물 | 아이디어 발표 슬라이드 + 체험용 웹 프로토타입 |
| 참여 형태 | 개인 참가 (1인) |
| 작업 기간 | 2026.12 |
| 담당 역할 | **전 과정 단독 수행** — 문제 정의, 서비스 기획, 발표 슬라이드, 프로토타입 디자인·개발 |

이름은 충청도 사투리 "~남?"(= ~나?)에 한남대의 '남'을 담았습니다. "지금 공대 열렸남?"처럼 서비스가 답하는 질문이 곧 이름입니다.

## 해결하려는 문제

| 문제 | 학생이 겪는 상황 | 열렸남?의 답 |
| --- | --- | --- |
| 행사 안내 부족 | 공부하러 간 건물에서 행사가 열려 시끄럽다 | 진행 중인 행사와 **예상 소음 정도** 표시 |
| 개방 정보 분산 | 주말·야간에 건물이 열렸는지, 학생증으로 들어갈 수 있는지 모른다 | **열림 / 학생증 출입 / 닫힘**을 색으로 구분 |
| 프로그램 정보 부족 | 신청 없이 참여할 수 있는 교내 프로그램과 위치를 모른다 | **신청 없이 참여** 프로그램 모아 보기 |

## 주요 기능

| 조용한 공부 공간 추천 | 주말·야간 출입 미리 보기 | 신청 없이 참여 프로그램 |
| :---: | :---: | :---: |
| <img src="caps/06_quiet_recommend.png" width="270" alt="지금 열려 있고 행사가 없는 건물 13곳을 추천한 화면"> | <img src="caps/03_access_sat_night.png" width="270" alt="토요일 밤 기준 학생증 출입 가능 건물 표시"> | <img src="caps/05_walkin_programs.png" width="270" alt="사전 신청 없이 갈 수 있는 프로그램 목록"> |
| 지금 열려 있고 소란스러운 행사가 없는 건물만 골라 추천 | 요일·시각을 바꿔 주말·야간 상태 확인 | 위치와 시간이 함께 보이는 프로그램 카드 |

| 행사·소음 표시 | 건물 상세 | 학생 제보 |
| :---: | :---: | :---: |
| <img src="caps/04_event_noise.png" width="270" alt="진행 중인 행사와 소음 정도 표시"> | <img src="caps/02_building_panel.png" width="270" alt="건물을 눌렀을 때 나오는 개방 시간과 공부 공간 정보"> | <img src="caps/08_report_panel.png" width="270" alt="지금 시끄러워요, 문이 잠겨 있어요 제보 화면"> |
| 행사 위치에 소음 아이콘, 시간표 티켓 모양 카드 | 개방 시간·학생증 출입 시간·공부 공간 안내 | "지금 시끄러워요", "문이 잠겨 있어요" 제보 |

## 구현 내용

- **3D 캠퍼스 모형** · OpenStreetMap 건물 외곽선을 층수만큼 세운 3D 지도를 MapLibre GL JS `fill-extrusion` 레이어로 그렸습니다.
- **시간에 따라 바뀌는 지도** · 선택한 시각에 맞춰 하늘색·조명 방향·건물 색이 낮 → 노을 → 밤으로 바뀝니다(`setLight`, `setSky`).
- **상태 판정** · 건물별 요일 개방 시간, 학생증 출입 시간, 진행 중인 행사를 조합해 지금 상태와 공부하기 좋은지를 계산합니다(`data.js`).
- **처음 쓰는 사람을 위한 안내** · 첫 방문 때만 보기 모드와 요일·시각 조작을 말풍선으로 소개하고, 모바일 화면도 따로 맞췄습니다.

<details>
<summary><strong>로컬에서 실행하기</strong></summary>

빌드 과정이 없는 정적 웹사이트입니다.

```bash
python -m http.server 5173
```

브라우저에서 http://localhost:5173 을 엽니다.

</details>

## 데이터 안내

- 캠퍼스 경계·건물 위치와 이름: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL) — `geo.js`
- **개방 시간·행사·프로그램은 예시 데이터입니다.** 실제 한남대학교 정보가 아닙니다. — `data.js`
