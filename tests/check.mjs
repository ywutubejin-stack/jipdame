// 집담 배포 전 점검: JS 문법, 대출 계산, 주요 회귀 방지
// 실행: node tests/check.mjs
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'))

// 1) 인라인 JS 문법 검사 (외부 스크립트 제외)
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1])
assert(scripts.length > 0, '인라인 스크립트를 찾지 못함')
const dir = mkdtempSync(join(tmpdir(), 'jipdame-check-'))
scripts.forEach((code, i) => {
  const file = join(dir, `inline-${i}.js`)
  writeFileSync(file, code)
  execFileSync(process.execPath, ['--check', file])
})
console.log('✓ 인라인 JS 문법')

// 2) 대출 계산 단위 테스트 (index.html에서 함수 구간만 추출)
const start = html.indexOf('function monthlyFactor')
const end = html.indexOf('/* ── 구매력 계산')
assert(start >= 0 && end > start, '대출 함수 구간을 찾지 못함')
const loanCode = html.slice(start, end)
const state = { houseCount: 0, firstTime: false, asset: 30000, income: 6000, rate: 3.6 }
const { loanInfo, maxAffordablePrice } = new Function('state', `${loanCode}; return { loanInfo, maxAffordablePrice }`)(state)

// 서울(규제지역) 무주택, 자산 3억·소득 6천만·금리 3.6%: 10억 집은 DSR 제한으로 구매 불가
let info = loanInfo(1000000000, 'regulated')
assert.strictEqual(info.canBuy, false, '10억 집은 구매 불가여야 함')
assert(info.loan > 250000000 && info.loan < 400000000, `대출액 범위 이상: ${info.loan}`)

// 수도권 1주택은 추가 구입 대출 불가(blocked)
state.houseCount = 1
info = loanInfo(1000000000, 'capital')
assert.strictEqual(info.loan, 0, '수도권 1주택 대출은 0이어야 함')
assert.strictEqual(info.blocked, true, 'blocked 표시가 있어야 함')
state.houseCount = 0

// 소득 0이면 대출 0
state.income = 0
assert.strictEqual(loanInfo(500000000, 'local').loan, 0, '소득 0이면 대출 0')
state.income = 6000

// 구매 가능 최대가는 자산 이상, 그 가격에서는 실제 구매 가능
const maxPrice = maxAffordablePrice('regulated')
assert(maxPrice >= state.asset * 10000, '최대 구매가는 자산 이상')
assert.strictEqual(loanInfo(maxPrice, 'regulated').canBuy, true, '최대가에서는 구매 가능해야 함')
console.log('✓ 대출 계산')

// 3) 회귀 방지: 상세 분석 power 정의, 목적 복원, 연도 하드코딩, PWA 경로
assert(html.includes('const power = state.asset*10000 + budgetInfo.loan'), 'runAiAnalysis의 power 정의가 없음')
assert(html.includes("['live','invest'].includes(saved.purpose)"), '목적(purpose) 복원이 없음')
assert(!html.includes('2025 - built'), '건축 연차 연도 하드코딩이 남아 있음')
assert.strictEqual(manifest.start_url, './', 'manifest start_url은 하위 경로 배포용 ./ 여야 함')
assert(html.includes('function favKey(apt)'), '관심 단지 복합 키가 없음')
assert(html.includes('async function refreshFavPrices()'), '관심 단지 최신 가격 재조회가 없음')
assert(!html.includes('실시간 연동'), '실시간 연동 오표기가 남아 있음')
assert(html.includes('국토교통부 실거래가 신고 자료'), '데이터 출처 표기가 없음')
console.log('✓ 회귀 방지 항목')

// 4) UI/UX 정돈 회귀 방지 (2026-12-31)
assert(!html.includes('.home-page'), '무효인 .home-page 미디어쿼리가 남아 있음')
assert(!html.includes('font-size:9px'), '9px 초소형 텍스트가 남아 있음')
assert(html.includes('class="group-head"'), '홈 그룹 제목이 없음')
assert(html.includes('id="filterMoreToggle"') && html.includes('function resetRecFilters()'), '필터 접기/초기화가 없음')
assert(html.includes('function initA11y()') && html.includes("setAttribute('role','radio')"), '선택 카드 접근성 초기화가 없음')
assert(html.includes('참고 신호 요약'), '타이밍 중립 라벨이 없음')
assert(html.includes('기존 대출과 취득세·중개보수 등 부대비용은 반영되지 않았어요'), '구매력 미반영 안내가 없음')
assert(html.includes('.sl-input{'), '슬라이더 숫자 입력칸 스타일이 없음')
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8')
assert(sw.includes("jipdame-v8"), '서비스 워커 캐시 버전이 올라가지 않음')
assert(!html.includes("$('sClear')"), '검색 지우기 버튼 id 참조가 어긋남')
assert(html.includes('function updateFilterMoreLabel()'), '접힌 필터 적용 개수 표시가 없음')
assert(!html.includes('AI가 골라'), 'AI가 골라준다는 과장 문구가 남아 있음')
assert(html.includes('CHAT_QUESTIONS'), '챗봇식 인트로가 없음')
assert(html.includes('챗봇으로 조건 설정하기'), '인트로 다시 보기 버튼이 없음')
assert(html.includes('id="condSummary"'), '첫 화면 조건 요약 칩이 없음')
assert(html.includes('id="condDetails"'), '조건 폼 접기가 없음')
assert(html.includes('id="mktSummary"'), '시장 한줄 요약이 없음')
assert(html.includes('id="timingSummary"'), '타이밍 한줄 요약이 없음')
console.log('✓ UI/UX 정돈 항목')

console.log('모든 점검 통과')
