# 🗺️ 공간데이터(SHP/ZIP) 미리보기 확장 프로그램
**Gongmiri**는 다운로드한 Shapefile ZIP을 서버에 올리지 않고 브라우저 안에서 빠르게 검사하는 Chrome Extension입니다. 확장 아이콘으로 팝업 뷰어를 연 뒤 ZIP을 드래그하거나 직접 선택합니다.

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Extension-GongMiri-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/apllbcgmjgicgmgfpnkeddjammiellca?utm_source=item-share-cb)
[![Notion Project](https://img.shields.io/badge/Notion_Project-Open-000000?logo=notion&logoColor=white)](https://www.notion.so/GongMiri-Project-2a7eb97891c680b88428e78c322776fc?source=copy_link)

개선 계획과 단계별 완료 조건은 [ROADMAP.md](ROADMAP.md)에서 확인할 수 있습니다.
현재 파서 측정값과 한계는 [성능 기준선](docs/performance-baseline.md)에 기록합니다.
의존성 점검 결과는 [보안 기준선](docs/security-baseline.md)에 기록합니다.

## 왜 만들었나요?

공간데이터 분석을 진행할 때 우리는 주로 SHP(Shapefile) 파일을 다운로드해 활용합니다.

하지만 이 파일 안에 실제로 어떤 데이터가 들어 있는지 확인하는 과정은 생각보다 번거롭습니다.

물론 컬럼 정의서를 통해 각 필드의 의미는 알 수 있습니다.

그러나 **해당 컬럼이 실제 얼마나 채워져 있는지, 유효한 값이 포함되어 있는지**는 또 다른 문제입니다.

예를 들어, 컬럼 구조만 보고 "분석이 가능하겠구나"라고 기대했지만,

막상 QGIS 같은 툴에서 열어보면 값이 대부분 `NULL`이거나, 기대했던 속성이 전혀 없는 경우가 흔합니다.

결국 실제 데이터를 확인하기 위해 매번 아래와 같은 과정을 반복해야 했습니다.

```
ZIP 다운로드 → 압축 해제 → QGIS 실행 → 레이어 추가 → 속성 테이블 확인 → 지도 분포 확인
```

한두 번이라면 괜찮지만, 다양한 데이터를 탐색해야 할 때에는

단순 검증 작업만으로도 많은 시간과 노력이 들고, 워크플로우 또한 비효율적이라는 생각이 들었습니다.

그래서 이러한 불편함을 해결하고자,

**다운로드한 Shapefile을 별도 GIS 프로그램 없이 브라우저에서 열어 속성과 공간 분포를 빠르게 파악할 수 있는 크롬 확장 프로그램**을 만들고자 합니다.

## 설치 및 실행
- 요구사항: Node.js 22+ / npm, Chrome(확장 프로그램 로드용)
- 의존성 설치: `npm ci`
- React UI 개발 서버: `npm run dev:react` 후 표시되는 로컬 주소의 `extension/react-viewer.html`에서 확인
- 확장 번들 빌드: `npm run build` (React·빌드 설정 타입 검사와 산출물 스모크 검사 포함, 결과물은 `dist/`)
- 테스트: `npm test`
- 크롬 확장 로드: `chrome://extensions` → 개발자 모드 ON → "압축해제된 확장 프로그램을 로드" → `dist/` 폴더 선택. 빌드 후 변경 시 확장 페이지에서 "새로고침"을 눌러 반영.

Chrome for Testing의 실행 파일 경로를 환경 변수 `CHROME_BIN`에 지정하면 아래 검사를 실행할 수 있습니다.

브라우저 검사는 임시 프로필에서 실행하며, 검사에 성공하거나 실패하면 브라우저를 종료하고 임시 폴더를 삭제합니다. `scripts/browser/chrome.mjs`는 macOS에서만 `--use-mock-keychain`을 추가해 사용자 키체인 인증 요청을 방지합니다. 임시 검증 스크립트에서도 `scripts/browser/viewer.mjs`의 `runBrowserCheck`를 재사용하세요. Chrome을 직접 실행해야 하는 경우 macOS에서만 같은 옵션을 추가하세요.

| 명령 | 검사 내용 |
| --- | --- |
| `npm run verify:reopen` | 재분석 시 열 배치·정렬 유지, 파일 교체와 선택 취소 |
| `npm run verify:export` | Full CSV와 Quick GeoJSON의 파일명·데이터, 검색 후 열 선택, Esc·배경 클릭과 포커스 복귀 |
| `npm run verify:popup-scroll` | 긴 표와 짧은 표의 정렬, 선택, 스크롤 |
| `npm run verify:invalid-zip-dialog` | 필수 파일 누락 안내와 파일 다시 선택 |
| `npm run verify:download-permission` | 이미 권한이 있는 환경의 토글과 배지 초기화 |

## 주요 기능
- ZIP Drag & Drop / 파일 선택
- SHP / DBF / SHX / PRJ 로딩 및 검증
- MultiPointZ는 점이 하나인 경우와 측정값(M)이 없는 경우에도 각 점의 높이(Z)를 유지합니다.
- DBF 문자 인코딩 자동 판별 및 수동 지정
- 한 DBF 안에서 같은 이름이 반복되면 첫 열의 이름은 유지하고 이후 열에 `_2`, `_3` 등을 붙입니다. 원본에 있는 이름은 건너뜁니다. 예를 들어 `ID, ID, ID_2`는 표와 내보내기에서 `ID, ID_3, ID_2`로 표시됩니다.
- DBF 숫자 열에 안전한 정수 범위를 넘는 값이나 숫자로 변환하면 자릿수가 달라지는 고정밀 소수가 있으면 해당 레이어의 열 전체를 문자열로 보존합니다. 공백 숫자는 빈 값으로 처리하고 날짜는 `YYYY-MM-DD`로 저장합니다.
- PRJ 기반 SRID 자동 추정 (4326/5179/5186/3857 등)
- 웹 워커 기반 비동기 파싱과 SHX 선행 샘플링(대용량 데이터 대응)
- 포인트/라인/폴리곤 자동 스타일링
- 범주·연속 색상, 포인트 크기, 클러스터 시각화
- 한국어/영어 UI와 확장 메타데이터
- Quick/Full 표시 모드
- 가상 스크롤 속성 테이블의 정렬·컬럼 표시·고정·순서 변경과 지도 동기화
- 전체 결과와 선택한 필드를 Worker 기반 GeoJSON/UTF-8 CSV로 저장
- 선택형 다운로드 ZIP 감지와 시스템 다크 모드

## 기능별 화면 가이드



### 1) ZIP 업로드 · 파일 검사
- Shapefile ZIP Drag & Drop / 파일 선택
- 좌표계 선택 중이거나 분석을 마친 뒤에는 헤더의 **다른 ZIP 열기**로 파일을 바꿀 수 있습니다. 선택을 취소하면 기존 화면이 유지됩니다.
- 같은 폴더에서 이름이 같은 `.shp`, `.dbf`, `.shx`를 하나의 레이어로 묶습니다. 다른 폴더의 동명 레이어는 따로 처리합니다.
- DBF에서 삭제 표시된 행은 표본과 분석, 내보내기에서 제외합니다. 남은 행은 원래 피처 ID를 유지하며 도형이 없는 활성 행도 포함합니다.
- macOS ZIP의 `__MACOSX` 폴더와 AppleDouble 부가 파일은 건너뜁니다. 일반 폴더에서 이름이 `._`로 시작하는 파일은 내용도 확인해 실제 레이어를 유지합니다.
- 완전한 레이어만 열고, 필수 파일이 빠진 레이어의 이름을 표시합니다.
- 자동 모드는 레이어별 CPG를 사용하며, 인식할 수 없는 경우 UTF-8로 읽습니다. 인코딩을 직접 선택하면 모든 레이어에 선택값을 적용합니다.
- PRJ가 없거나 해석할 수 없는 레이어는 이름을 표시하고 해당 레이어에 적용할 원본 좌표계를 요청합니다. 모든 레이어의 PRJ를 읽을 수 있으면 파일 설정을 사용하거나 직접 지정해 일괄 적용할 수 있습니다.

<table width="100%">
  <tr>
    <th width="50%">ZIP 업로드</th>
    <th width="50%">데이터 구성 요약</th>
  </tr>
  <tr>
    <td width="50%"><img src="images/v0.2.0/upload.png" alt="공미리 ZIP 업로드 팝업" /></td>
    <td width="50%"><img src="images/v0.2.0/overview.png" alt="공미리 데이터 구성 요약" /></td>
  </tr>
</table>

### 2) 지도 렌더링 · 공간 시각화
- PRJ 기반 EPSG 자동 추정
- 4326 / 5179 / 5186 / 3857 등 사용자 지정 선택
- MapLibre 기반 베이스맵
- 포인트/라인/폴리곤 자동 스타일링과 피처 하이라이트
- 범주·연속 색상, 포인트 크기, 클러스터 보기 모드
- 숫자 열의 빈 값은 색상 구간 계산에서 제외합니다. 연속 색상에서는 회색, 포인트 크기에서는 기본 반지름 4px로 표시하며 실제 숫자 0은 계산에 포함합니다.

<img src="images/v0.2.0/map.png" alt="공미리 지도 미리보기와 보기 모드" width="100%" />

### 3) 속성 테이블 · 컬럼 품질 분석
- 대용량 대응 가상 스크롤 테이블
- 컬럼 채움률·빈 값·고유값 요약
- 정렬, 컬럼 표시·고정·순서 변경과 지도 동기 하이라이트
- 같은 ZIP의 모드·인코딩·좌표계를 바꾸면 이름이 같은 컬럼의 숨김·고정·순서와 정렬을 유지합니다. 파일을 새로 열면 초기화합니다.

<table width="100%">
  <tr>
    <th width="50%">컬럼 품질</th>
    <th width="50%">속성 테이블</th>
  </tr>
  <tr>
    <td width="50%"><img src="images/v0.2.0/quality.png" alt="공미리 컬럼 품질 미리보기" /></td>
    <td width="50%"><img src="images/v0.2.0/table.png" alt="공미리 속성 테이블" /></td>
  </tr>
</table>

### 4) GeoJSON · CSV 내보내기
- 내보내기는 현재 표에 보이는 컬럼을 순서대로 선택합니다. 모든 컬럼을 숨긴 경우 저장할 컬럼을 하나 이상 직접 선택하세요.
- UTF-8 BOM CSV와 GeoJSON 저장
- 원본 좌표계가 여러 개면 GeoJSON은 공통 WGS84로 저장합니다. 단일 좌표계는 원본 좌표로도 저장할 수 있습니다.
- WGS84로 읽을 때와 원본 좌표계로 내보낼 때 기존 경계 상자(`bbox`)의 가로·세로 범위를 변환된 도형의 모든 꼭짓점으로 다시 계산합니다.
- 원본 속성 `id`와 `OBJECTID`는 그대로 유지합니다. GeoJSON 피처 ID와 CSV의 `feature_id`는 ZIP 내부의 원본 레코드 순서로 부여합니다. 원본에 `feature_id`가 있으면 CSV 내부 키는 `gongmiri_feature_id`로 표시합니다.

<img src="images/v0.2.0/export.png" alt="공미리 데이터 내보내기" width="100%" />

### 5) 대용량 처리
- 100MiB·10만 피처·50만 좌표 중 한 기준 이상이면 Quick을 기본값으로 선택
- Quick / Full 표시 모드 제공(Quick은 최대 25,000피처를 전체 범위에서 균등 샘플링)
- Web Worker 기반 파싱과 다국어 진행률 표시

## 지원/제한 사항
- 입력: `.shp/.dbf/.shx` 필수, `.prj/.cpg` 권장(좌표계·인코딩 자동 감지)
- 좌표계: EPSG 4326/3857/2098/5174/5175/5176/5179/5181/5183/5186 자동 추정·선택 지원
- 용량 가이드: 100MiB 이상, 10만 피처 이상, 50만 좌표 이상 중 하나에 해당하면 Quick 모드가 기본이며 필요하면 Full로 전환할 수 있음
- Quick은 ZIP을 풀고 SHX로 규모를 확인합니다. 25,000피처를 초과하면 SHP와 DBF에서 같은 행 번호를 선택합니다. 숫자 열의 원문 보존 여부는 표본 밖의 값까지 포함한 활성 행 전체를 기준으로 결정합니다. 표와 통계, 내보내기는 표시 데이터 기준입니다.
- Quick에서도 선택된 도형의 좌표 정밀도를 유지합니다. SHX와 SHP의 레코드 위치, 번호 또는 길이가 일치하지 않으면 해당 레이어를 알리고 분석을 중단합니다.
- Quick 저장 파일에는 `-sample`, Full에는 `-all`을 붙입니다. 전체 행을 저장하려면 Full로 전환하세요.
- 지도 렌더: Full은 geojson-vt 타일 기반 전체 데이터, Quick은 최대 25,000피처, 클러스터는 최대 25,000포인트 사용
- 다운로드 ZIP 감지는 선택 권한으로 알림 배지만 제공하며, 보안 제약상 파일을 자동으로 읽거나 분석하지 않음
- 내보내기는 메모리에서 생성하므로 매우 큰 Full 결과는 브라우저 메모리 한계의 영향을 받을 수 있음

## 앞으로 추가할 계획
- 다운로드 연결: Windows Chrome 실사용 유형별 감지 성공률과 실패 원인 검증
- 내보내기: 큰 결과셋 스트리밍/분할 저장과 메모리 오류 안내 보강
- 좌표계 확장: 국내외 주요 EPSG 추가 및 PRJ 파싱 보완
- 시각화 보강: 범례 커스터마이즈, 추가 스타일 프리셋, 대용량 클러스터 최적화
