// main.js - V11.30 Balanced Tiered Scoring & Modern Minimal Edition
let scoreModalTimeout = null;
let hideScoreModalTimeout = null;
let graphCountdownInterval = null;
let genseiCountdownInterval = null; 
let defenseModalTimeout = null; 
let infoModalCountdownInterval = null; 
let scoreCountdownInterval = null; 
let dashInfoCountdownInterval = null; 
let globalToastTimeout = null; 
let audioCtx = null; // V9.50 Web Audio API Context
let replayInterval = null; // [V9.62 신규] 오늘의 복기 애니메이션 타이머
let awardsCountdownInterval = null; // [V9.74 신규] 월간 종합 하이라이트 10초 자동 종료 타이머
let gameStartModalTimeout = null; // [V10.00 신규] 게임 방식 시작 3초 안내 팝업 타이머
let gameStartCountdownInterval = null; // [V10.00 신규] 게임 방식 시작 팝업 카운트다운 인터벌

function triggerHaptic(pattern) {
    if (navigator.vibrate) {
        navigator.vibrate(pattern);
    }
}

// [V9.50] 효과음 합성 함수 (Web Audio API)
function playSystemSound(type) {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        if (type === 'success') {
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
            oscillator.frequency.exponentialRampToValueAtTime(1046.50, audioCtx.currentTime + 0.3); // C6
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.4);
        } else if (type === 'pop') {
            oscillator.type = 'square';
            oscillator.frequency.setValueAtTime(150, audioCtx.currentTime);
            gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
            gainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.1);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.1);
        }
    } catch (e) { console.log("Audio play failed", e); }
}

// [V9.50] 화면 플래시 효과
function triggerSuccessFlash() {
    const flash = document.getElementById('success-flash');
    if (flash) {
        flash.style.opacity = '0.5';
        setTimeout(() => { flash.style.opacity = '0'; }, 150);
    }
}

const GAS_URL = "https://script.google.com/macros/s/AKfycbwUNoKWNmos1-kmkBoL1WDhSuJv80JDe0hINOpDM9KkEgLug6WK8vUpsk_pottrTj7dOA/exec";
const API_SECRET_KEY = "7942"; // [V10.00 보안] Code.gs의 API_SECRET_KEY와 동일하게 맞출 것 
const players = ["경배", "원석", "정석", "진웅", "창한", "경석"];
let gameLogs = [];
let currentViewDate = new Date();
let selectedDateStr = new Date().toLocaleDateString('sv-SE');
let editMode = false;
let editRound = null;
let isPercentMode = false;

let selectedPlayersForLottery = [];
let searchFlatpickr; 
let awardsFlatpickr; // [V9.74 신규] 월간 시상식 전용 달력 인스턴스
let animationStep = 0;
let lastDrawnPlayers = []; 
let currentStartOrder = []; 
let currentDrawMode = 'random'; // [V9.95 신규] 초구 추첨 모드 ('random' | 'loserFirst' | 'aiBalance')
let lastAppliedDrawModeLabel = ''; // [V9.95 신규] 마지막 추첨에 실제 적용된 모드 안내 라벨

// [V10.00 신규] 게임 방식(3구/4구) 정규화 및 필터 헬퍼 독립 함수
// 2026년 3월~11월 기존 집계 데이터는 모두 '4구'로 자동 분류, 2026년 12월부터는 저장된 게임 방식(3구/4구)으로 구분
function normalizeGameType(game) {
    if (!game) return "4구";
    const dStr = game.dateStr || (game.date ? formatDate(game.date) : "");
    if (dStr && dStr.slice(0, 7) <= "2026-11") return "4구";
    const raw = (game.gameType || "").toString().trim();
    if (raw === "3구" || raw === "3ball" || raw === "3") return "3구";
    return "4구";
}

function getSelectedGameType() {
    const checked = document.querySelector('input[name="gameType"]:checked');
    return checked ? checked.value : "4구";
}

function setSelectedGameType(type) {
    const targetVal = (type === "3구") ? "3구" : "4구";
    const radio = document.querySelector(`input[name="gameType"][value="${targetVal}"]`);
    if (radio) radio.checked = true;
}

function onGameTypeInputChange() {
    triggerHaptic(10);
}

function getFilterGameType() {
    return document.getElementById('statsFilterGameType')?.value || "all";
}

function getFilterGameTypeLabel(val) {
    const v = (val !== undefined && val !== null) ? val : getFilterGameType();
    return v === "all" ? "전체" : v;
}

function matchesGameTypeFilter(game, filterVal) {
    const target = (filterVal !== undefined && filterVal !== null) ? filterVal : getFilterGameType();
    if (target === "all") return true;
    return normalizeGameType(game) === target;
}

function getGameTypeBadgeHTML(gameType) {
    const gt = (gameType === "3구") ? "3구" : "4구";
    const cls = gt === "3구" ? "badge-3ball" : "badge-4ball";
    return `<span class="game-type-badge ${cls}">${gt}</span>`;
}

function onGameTypeFilterChange() {
    const topVal = getFilterGameType();
    const rivalSel = document.getElementById('rivalGameType');
    if (rivalSel) rivalSel.value = topVal;
    onFilterChange();
}

const playerThemes = {
    "경배": { emoji: "👑", color: "#1A237E" },
    "원석": { emoji: "🎯", color: "#50C878" },
    "정석": { emoji: "🎱", color: "#9B59B6" },
    "진웅": { emoji: "🔥", color: "#F39C12" },
    "창한": { emoji: "💎", color: "#E74C3C" },
    "경석": { emoji: "🍀", color: "#1ABC9c" } 
};

function getEarnedScore(idx, pCount) {
    if (idx === pCount - 1 && pCount > 1) return 0;
    if (pCount === 2 && idx === 0) return 4;
    if (pCount === 3) return idx === 0 ? 5 : (idx === 1 ? 2 : 0);
    if (pCount === 4) return idx === 0 ? 6 : (idx === 1 ? 3 : (idx === 2 ? 1 : 0));
    if (pCount === 5) return idx === 0 ? 7 : (idx === 1 ? 4 : (idx === 2 ? 2 : (idx === 3 ? 1 : 0)));
    return 0;
}

function generateNamesHTML(names) {
    return names.map((name, i) => {
        const color = i === 0 ? 'var(--rank1)' : (i === names.length - 1 ? 'var(--rankL)' : 'var(--text-color)');
        return `<span style="color:${color};display:inline;">${name}</span>`;
    }).join('<span style="display:inline;">→</span>');
}

// [V11.00 패치] 캡처용 복제 DOM의 폼 요소(select/input) 정리 독립 헬퍼 함수
function replaceFormElementForCapture(origEl, clonedEl) {
    if (!origEl || !clonedEl || !clonedEl.parentNode) return;

    const filterWrap = clonedEl.closest('.stats-filter-box-wrap');
    if (filterWrap) {
        const displayEl = filterWrap.querySelector('.stats-filter-display');
        if (origEl.tagName === 'SELECT' && displayEl) {
            const selectedText = (origEl.options && origEl.selectedIndex >= 0 && origEl.options[origEl.selectedIndex])
                ? origEl.options[origEl.selectedIndex].text
                : '';
            displayEl.textContent = selectedText;
            displayEl.style.padding = '0 18px';
            clonedEl.remove();
            return;
        }
        if (origEl.tagName === 'INPUT') {
            const span = document.createElement('span');
            span.className = 'stats-filter-display';
            span.textContent = origEl.value || origEl.placeholder || '';
            span.style.padding = '0 18px';
            clonedEl.parentNode.replaceChild(span, clonedEl);
            return;
        }
    }

    const div = document.createElement('div');
    div.innerText = origEl.tagName === 'SELECT'
        ? (origEl.options && origEl.selectedIndex >= 0 && origEl.options[origEl.selectedIndex] ? origEl.options[origEl.selectedIndex].text : '')
        : (origEl.value || origEl.placeholder || '');
    div.style.cssText = window.getComputedStyle(origEl).cssText;
    div.style.display = 'flex';
    div.style.alignItems = 'center';
    div.style.justifyContent = 'center';
    div.style.padding = '12px';
    div.style.background = 'rgba(236, 238, 241, 0.4)';
    div.style.borderRadius = '8px';
    div.style.width = '100%';
    div.style.boxSizing = 'border-box';
    div.style.fontWeight = '900';
    div.style.fontSize = '15px';
    div.style.color = 'var(--text-color)';
    clonedEl.parentNode.replaceChild(div, clonedEl);
}

async function captureAndShare(targetId, btnId, fileName, shareTitle, shareText) {
    const target = document.getElementById(targetId);
    if (!target) return;
    const shareBtn = document.getElementById(btnId);
    if (shareBtn) shareBtn.style.display = 'none';

    const wasZoomActive = document.body.classList.contains('zoom-active');
    if (wasZoomActive) {
        document.body.style.zoom = '1';
        document.body.classList.remove('zoom-active');
    }

    const ghostWrapper = document.createElement('div');
    ghostWrapper.style.position = 'absolute';
    ghostWrapper.style.top = '-9999px';
    ghostWrapper.style.left = '0';
    ghostWrapper.style.width = '360px'; 
    
    // [V9.75 패치] 월간 종합 하이라이트 캡처 시 실제 모달 배경색(다크 네이비) 강제 유지하여 색상 오류 방어
    if (targetId === 'awards-content') {
        ghostWrapper.style.background = '#0f1423';
    } else {
        ghostWrapper.style.background = getCaptureBgColor();
    }
    
    ghostWrapper.style.padding = '20px';
    ghostWrapper.style.borderRadius = '15px';
    ghostWrapper.style.zIndex = '-9999';
    ghostWrapper.style.letterSpacing = 'normal';
    ghostWrapper.style.wordBreak = 'keep-all';
    
    const clone = target.cloneNode(true);
    clone.style.width = '100%';
    clone.style.margin = '0 auto';
    clone.style.transform = 'none';
    clone.style.animation = 'none';
    clone.style.boxSizing = 'border-box';
    
    // [V9.76 패치] ::before, ::after 가상 요소가 일으키는 색상 혼합(Blending) 오류를 막기 위해 클래스 임시 제거
    if (targetId === 'awards-content') {
        clone.classList.remove('last-game-content');
    }
    
    const originalForms = target.querySelectorAll('select, input');
    const clonedForms = clone.querySelectorAll('select, input');
    originalForms.forEach((el, i) => {
        replaceFormElementForCapture(el, clonedForms[i]);
    });

    ghostWrapper.appendChild(clone);
    document.body.appendChild(ghostWrapper);

    try {
        await new Promise(r => setTimeout(r, 300));
        const canvas = await html2canvas(ghostWrapper, { backgroundColor: (targetId === 'awards-content' ? '#0f1423' : getCaptureBgColor()), scale: 2, logging: false, useCORS: true });
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        const file = new File([blob], fileName, { type: 'image/png' });
        
        if (navigator.share) {
            try { await navigator.share({ files: [file], title: shareTitle, text: shareText }); } catch (e) { console.log('Share canceled', e); }
        } else {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            link.click();
        }
    } catch (err) {
        alert("캡처 중 오류가 발생했습니다.");
    } finally {
        document.body.removeChild(ghostWrapper);
        if (shareBtn) shareBtn.style.display = 'block';
        if (wasZoomActive) {
            document.body.style.zoom = '1.2';
            document.body.classList.add('zoom-active');
        }
    }
}

// [V11.00 신규] 다크 계열 및 신규 프리미엄 테마 판별 독립 헬퍼 함수
function isDarkAppTheme(theme) {
    return theme === 'dark' || theme === 'navy' || theme === 'lounge-gold' || theme === 'navy-glass';
}

function isV11DarkTheme(theme) {
    return theme === 'lounge-gold' || theme === 'navy-glass';
}

// [V11.00 신규] 누적 전적 필터 중앙 정렬 표시 라벨 동기화 독립 함수
function syncStatsFilterLabels() {
    const countEl = document.getElementById('statsFilterCount');
    const countDisp = document.getElementById('statsFilterCountDisplay');
    if (countEl && countDisp && countEl.selectedIndex >= 0) {
        countDisp.textContent = countEl.options[countEl.selectedIndex].text;
    }
    const typeEl = document.getElementById('statsFilterGameType');
    const typeDisp = document.getElementById('statsFilterGameTypeDisplay');
    if (typeEl && typeDisp && typeEl.selectedIndex >= 0) {
        typeDisp.textContent = typeEl.options[typeEl.selectedIndex].text;
    }
}

// [V11.00 신규] 대시보드 팝업(최다 초구자/최다 말구자/최근 7게임 레코드) 전용 캡처 공유 독립 함수
let currentDashInfoShareType = null;
let isDashInfoSharing = false;

function setInfoModalShareTarget(type) {
    const shareBtn = document.getElementById('info-modal-share-btn');
    const labelMap = {
        firstBreak: '📸 최다 초구자 스크린샷 공유',
        lastTurn: '📸 최다 말구자 스크린샷 공유',
        trend: '📸 최근 7게임 레코드 스크린샷 공유'
    };
    if (shareBtn && labelMap[type]) {
        currentDashInfoShareType = type;
        shareBtn.textContent = labelMap[type];
        shareBtn.style.display = 'block';
    } else {
        currentDashInfoShareType = null;
        if (shareBtn) shareBtn.style.display = 'none';
    }
}

async function shareDashInfoPopup() {
    if (!currentDashInfoShareType || isDashInfoSharing) return;
    isDashInfoSharing = true;
    if (dashInfoCountdownInterval) { clearInterval(dashInfoCountdownInterval); dashInfoCountdownInterval = null; }
    const timerEl = document.getElementById('dash-info-timer');
    if (timerEl) timerEl.innerText = '캡처 이미지 생성 중...';

    const metaMap = {
        firstBreak: { file: 'most_first_breaks.png', title: '최다 초구자 순위', text: '최다 초구자 (MOST FIRST BREAKS) 결과입니다!' },
        lastTurn:   { file: 'most_last_turns.png',   title: '최다 말구자 순위', text: '최다 말구자 (MOST LAST TURNS) 결과입니다!' },
        trend:      { file: 'recent_7games_record.png', title: '최근 7게임 레코드', text: '최근 7게임 레코드 결과입니다!' }
    };
    const meta = metaMap[currentDashInfoShareType];
    try {
        await captureAndShare('info-modal-capture-area', 'info-modal-share-btn', meta.file, meta.title, meta.text);
    } finally {
        isDashInfoSharing = false;
        if (timerEl) timerEl.innerText = '캡처 공유가 완료되었습니다.';
    }
}

function getPlayerColor(name) {
    const theme = document.documentElement.getAttribute('data-theme');
    if (name === "경배") {
        if (theme === "lounge-gold") return "#fde68a";
        if (theme === "navy-glass") return "#7dd3fc";
        if (theme === "navy" || theme === "dark") return "#64b5f6";
    }
    return playerThemes[name] ? playerThemes[name].color : 'var(--text-color)';
}

function getGraphColor(name) {
    const theme = document.documentElement.getAttribute('data-theme');
    const isDark = isDarkAppTheme(theme);
    if (name === '경배') return isDark ? (theme === 'lounge-gold' ? '#fde68a' : '#64b5f6') : '#1A237E';
    if (name === '원석') return isDark ? '#2ecc71' : '#50C878';
    if (name === '정석') return isDark ? '#ba68c8' : '#9B59B6';
    if (name === '진웅') return isDark ? '#ffb74d' : '#F39C12';
    if (name === '창한') return isDark ? '#ff8a80' : '#E74C3C';
    if (name === '경석') return isDark ? '#4dd0e1' : '#1ABC9c';
    return '#95a5a6';
}

function getTier(score) {
    if (score >= 60) return { name: "챌린저", icon: "👑", color: "#e67e22" };
    if (score >= 50) return { name: "플래티넘", icon: "💎", color: "#1abc9c" };
    if (score >= 40) return { name: "골드", icon: "🥇", color: "#f1c40f" };
    if (score >= 30) return { name: "실버", icon: "🥈", color: "#95a5a6" };
    return { name: "브론즈", icon: "🥉", color: "#cd7f32" };
}

function showDashInfo(type) {
    triggerHaptic(10); 
    let title = "";
    let desc = "";
    let icon = "";

    const wrapStart = "<div style='white-space: normal; word-break: keep-all; overflow-wrap: break-word; line-height: 1.5; text-align: left;'>";
    const wrapEnd = "</div>";

    if (type === 'totalGames') {
        icon = "🎱"; title = "총 게임 수";
        desc = wrapStart + "현재 선택된 기간과 인원 조건에 부합하여 실제로 진행된 <b>총 게임 횟수</b>를 의미함." + wrapEnd;
    } else if (type === 'totalDays') {
        icon = "📅"; title = "총 게임 일수";
        desc = wrapStart + "단순 게임 횟수가 아닌, 실제로 당구 클럽에 모여서 <b>게임을 즐긴 날짜의 총합</b>을 의미." + wrapEnd;
    } else if (type === 'lucky') {
        icon = "🍀"; title = "최고의 럭키 가이 기준";
        desc = wrapStart + "<b>평균 승점</b>과 <b>평균 순위</b>를 기반으로 산출. 게임 참여 대비 승점을 효율적으로 쌓은 '최고 가성비 선수'를 의미." + wrapEnd;
    } else if (type === 'timeline') { 
        icon = "⏱️"; title = "실시간 타임라인 분석 기준";
        desc = wrapStart + 
               "최근 <b>최대 10게임</b>의 흐름을 다음 기준으로 자동 분석.<br><br>" +
               "🔥 <b>압도적 선공승</b>: 3인 이상 게임에서 <b>초구(1번)</b>가 1위 (주도권 완승)<br><br>" +
               "⚡ <b>짜릿한 역전승</b>: 3인 이상 게임에서 <b>말구(마지막)</b>가 1위 (불리함 극복)<br><br>" +
               "⚔️ <b>치열한 승부</b>: 그 외 중간 순서가 1위이거나 2인 게임 (예측불허 접전)" + 
               wrapEnd;
    } else if (type === 'mvp') {
        icon = "👑"; title = "월간 MVP 기준";
        desc = wrapStart + "<b>평균 승점</b>을 최우선으로 고려. 평균 승점이 같을 경우 승률(1위 횟수)을 비교하여 <b>해당 월에 가장 압도적인 기량을 보여준 선수</b>를 선정." + wrapEnd;
    } else if (type === 'villain') {
        icon = "💸"; title = "지갑 전사 기준";
        desc = wrapStart + "해당 월에 참여한 게임 수 대비 <b>꼴찌를 가장 높은 비율로 기록한 선수</b>. 게임비를 가장 많이 지출했을 것으로 추정되는 안타까운(?) 타이틀." + wrapEnd;
    } else if (type === 'firstBreak' || type === 'lastTurn') {
        const filterEl = document.getElementById('statsFilterCount');
        const filterVal = filterEl ? filterEl.value : "all";
        const monthEl = document.getElementById('statsFilterMonth');
        const monthVal = monthEl ? monthEl.value : "";
        const gameTypeVal = getFilterGameType();
        
        let filteredGames = gameLogs;
        if (monthVal) filteredGames = filteredGames.filter(g => g.dateStr.startsWith(monthVal));
        if (filterVal !== "all") {
            const count = parseInt(filterVal);
            filteredGames = filteredGames.filter(g => g.ranks.filter(n => n.trim() !== "").length === count);
        }
        filteredGames = filteredGames.filter(g => matchesGameTypeFilter(g, gameTypeVal));

        let startOrderStats = {};
        players.forEach(p => startOrderStats[p] = { count: 0, played: 0 });

        filteredGames.forEach(g => {
            const actual = g.ranks.filter(n => n.trim() !== "");
            actual.forEach(p => { if (startOrderStats[p]) startOrderStats[p].played++; });
            
            if (g.startOrder && g.startOrder.length > 0) {
                const targetP = type === 'firstBreak' ? g.startOrder[0] : g.startOrder[g.startOrder.length - 1];
                if (type === 'firstBreak') {
                    if (startOrderStats[targetP]) startOrderStats[targetP].count++;
                } else {
                    if (startOrderStats[targetP] && g.startOrder.length > 1) startOrderStats[targetP].count++;
                }
            }
        });

        let statList = players.filter(p => startOrderStats[p].played > 0).map(p => ({
            name: p, count: startOrderStats[p].count, played: startOrderStats[p].played
        }));
        statList.sort((a, b) => b.count - a.count || b.played - a.played);

        let listHtml = `<div style="margin-top: 15px; border-top: 1px dashed rgba(0,0,0,0.1); padding-top: 15px;">`;
        if (type === 'firstBreak') {
            icon = "🎱"; title = "최다 초구자 (MOST FIRST BREAKS)";
            desc = wrapStart + "순서 추첨에서 <b>1번(초구)</b>으로 가장 많이 뽑힌 선수.<br>시작부터 게임을 리드하는 행운의 사나이!" + wrapEnd;
            listHtml += `<div style="font-size:13px; color:var(--sub-text); font-weight:900; margin-bottom:12px; text-align:center;">[ 전체 선수 초구 횟수 ]</div>`;
        } else {
            icon = "💀"; title = "최다 말구자 (MOST LAST TURNS)";
            desc = wrapStart + "순서 추첨에서 <b>마지막 순서(말구)</b>로 가장 많이 뽑힌 선수.<br>가장 불리한 위치에서 시작해야 하는 인내의 아이콘." + wrapEnd;
            listHtml += `<div style="font-size:13px; color:var(--sub-text); font-weight:900; margin-bottom:12px; text-align:center;">[ 전체 선수 말구 횟수 ]</div>`;
        }
        
        statList.forEach((s, idx) => {
            let rankStr = `${idx + 1}위`;
            if (idx === 0 && s.count > 0) rankStr = (type === 'firstBreak') ? "1위🥇" : "1위💀";
            let valColor = (type === 'firstBreak') ? 'var(--rank1)' : 'var(--rankL)';
            
            let percentage = s.played > 0 ? Math.round((s.count / s.played) * 100) : 0;
            let countText = `${s.count}회(${percentage}%)`;

            listHtml += `<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.4); padding:10px 15px; border-radius:10px; margin-bottom:6px; border:1px solid rgba(0,0,0,0.05); box-shadow: inset 1px 1px 3px rgba(255,255,255,0.7);">
                            <div style="font-size:14px; font-weight:800; color:var(--sub-text); width:45px; text-align:left;">${rankStr}</div>
                            <div style="font-size:15px; font-weight:900; color:${getPlayerColor(s.name)}; flex:1; text-align:center;">${s.name}</div>
                            <div style="font-size:15px; font-weight:900; color:${valColor}; width:auto; white-space:nowrap; text-align:right;">${countText}</div>
                         </div>`;
        });
        
        listHtml += `</div>`;
        desc += listHtml; 
    } else if (type === 'trend') {
        icon = "📈"; title = "최근 7게임 레코드";
        
        let playerStats = [];
        const filterEl = document.getElementById('statsFilterCount');
        const filterVal = filterEl ? filterEl.value : "all";
        const monthEl = document.getElementById('statsFilterMonth');
        const monthVal = monthEl ? monthEl.value : "";
        const gameTypeVal = getFilterGameType();
        
        let filteredGames = gameLogs;
        if (monthVal) filteredGames = filteredGames.filter(g => g.dateStr.startsWith(monthVal));
        if (filterVal !== "all") {
            const count = parseInt(filterVal);
            filteredGames = filteredGames.filter(g => g.ranks.filter(n => n.trim() !== "").length === count);
        }
        filteredGames = filteredGames.filter(g => matchesGameTypeFilter(g, gameTypeVal));

        let sortedGamesAsc = [...filteredGames].sort((a, b) => {
            const dateA = new Date(a.dateStr); const dateB = new Date(b.dateStr);
            if (dateA - dateB !== 0) return dateA - dateB;
            return (parseInt(a.round) || 0) - (parseInt(a.round) || 0);
        });

        players.forEach(p => {
            const pGames = sortedGamesAsc.filter(g => g.ranks.filter(n => n.trim() !== "").includes(p));
            if (pGames.length === 0) return;
            const recent7 = pGames.slice(-7);
            let scoreSum = 0; let wins = 0; let ranksList = [];
            recent7.forEach(g => {
                const actual = g.ranks.filter(n => n.trim() !== "");
                const rIdx = actual.indexOf(p);
                scoreSum += getEarnedScore(rIdx, actual.length);
                if (rIdx === 0) wins++;
                let rankStr = rIdx === 0 ? "1" : (rIdx === actual.length - 1 && actual.length > 1 ? "꼴" : (rIdx + 1).toString());
                ranksList.push(rankStr);
            });
            playerStats.push({ name: p, avgScore: scoreSum / recent7.length, winRate: wins / recent7.length, wins: wins, ranksList: ranksList });
        });

        playerStats.sort((a, b) => (b.avgScore - a.avgScore) || (b.winRate - a.winRate) || (b.wins - a.wins));

        let trendHtml = `<div style="font-size:12px; color:#555; margin-bottom:15px; text-align:center; font-weight:800;">(가장 오른쪽 사각형이 최근 게임 결과)</div>`;
        trendHtml += `<table class="trend-table">
            <thead>
                <tr>
                    <th style="width: 22%; text-align: center; color: #666;">이름</th>
                    <th style="width: 28%; text-align: center; color: #666;">평균 승점</th>
                    <th style="width: 50%; text-align: center; color: #666;">7게임 순위표</th>
                </tr>
            </thead><tbody>`;
            
        playerStats.forEach(stat => {
            let rankHtml = `<div style="display: flex; align-items: center; justify-content: center;">`;
            stat.ranksList.forEach((r, idx) => {
                if (idx === stat.ranksList.length - 1) {
                    if (r === '꼴') {
                        rankHtml += `<span class="recent-rank-box" style="margin-left: 3px; border-color: #8e44ad; background: rgba(142, 68, 173, 0.12); color: #8e44ad;">${r}</span>`;
                    } else {
                        rankHtml += `<span class="recent-rank-box" style="margin-left: 3px; border-color: #ff4757; background: rgba(255, 71, 87, 0.15); color: #ff4757;">${r}</span>`;
                    }
                } else {
                    rankHtml += `<span class="trend-rank-text" style="display: inline-block; width: 18px; text-align: center; color: #444;">${r}</span><span style="opacity: 0.5; font-weight: 900; margin: 0 1px; color: #444;">-</span>`;
                }
            });
            rankHtml += `</div>`;
            
            trendHtml += `<tr>
                <td style="color:${getPlayerColor(stat.name)}; text-align: center; font-weight: 900; font-size:16px;">${stat.name}</td>
                <td style="color:#ff4757; text-align: center; font-weight: 900; font-size:16px;">${stat.avgScore.toFixed(2)}</td>
                <td style="text-align: center; white-space: nowrap;">${rankHtml}</td>
            </tr>`;
        });
        trendHtml += `</tbody></table>`;
        desc = trendHtml;
        
    } else if (type === 'defense') {
        icon = "🛡️"; title = "철벽 방어 기준";
        desc = wrapStart + "추첨된 순번 상 <b>내 바로 다음 순서인 선수의 멘탈을 붕괴시켜 평균 순위를 가장 낮게(숫자가 높게) 만든</b> 디펜스 최고의 지배자." + wrapEnd;
    }

    const descEl = document.getElementById('info-modal-desc');
    const titleEl = document.getElementById('info-modal-title');
    
    document.getElementById('info-modal-icon').innerHTML = icon;
    titleEl.innerHTML = title;
    descEl.innerHTML = desc;

    const currentAppTheme = document.documentElement.getAttribute('data-theme');
    if (currentAppTheme === 'dark' || currentAppTheme === 'navy') {
        titleEl.style.setProperty('color', '#2980b9', 'important');
    } else {
        titleEl.style.removeProperty('color');
        titleEl.style.color = 'var(--rank1)';
    }

    setInfoModalShareTarget((type === 'firstBreak' || type === 'lastTurn' || type === 'trend') ? type : null);
    document.getElementById('info-modal').style.display = 'flex';

    if (dashInfoCountdownInterval) clearInterval(dashInfoCountdownInterval);
    let timeLeft = 10;
    let timerEl = document.getElementById('dash-info-timer');
    if (!timerEl) {
        timerEl = document.createElement('div'); timerEl.id = 'dash-info-timer';
        timerEl.style.cssText = 'margin: 10px 0 4px 0; font-size:12px; color:var(--sub-text); font-weight:800; text-align:center;';
        const shareBtnEl = document.getElementById('info-modal-share-btn');
        if (shareBtnEl && shareBtnEl.parentNode) {
            shareBtnEl.parentNode.insertBefore(timerEl, shareBtnEl);
        } else {
            descEl.parentNode.insertBefore(timerEl, descEl.nextSibling);
        }
    }
    timerEl.innerText = `${timeLeft}초 후 자동으로 닫힙니다.`;
    dashInfoCountdownInterval = setInterval(() => {
        timeLeft--; timerEl.innerText = `${timeLeft}초 후 자동으로 닫힙니다.`;
        if (timeLeft <= 0) { clearInterval(dashInfoCountdownInterval); closeInfoModal(); }
    }, 1000);
}

function showRingCriteria(type) {
    let title = "", desc = "";
    if (type === 'win') {
        title = "승률 산출 기준";
        desc = "<b>(1위 횟수 / 참여 경기수) × 100</b><br><br><div style='white-space: normal; word-break: keep-all; overflow-wrap: break-word; line-height: 1.4;'>해당 월에 참여한 전체 경기 중 1위를 차지한 비율입니다. 공격적인 결정력을 보여주는 지표입니다.</div>";
    } else if (type === 'score') {
        title = "평균득점 산출 기준";
        desc = "<div style='white-space: normal; word-break: keep-all; overflow-wrap: break-word; line-height: 1.4;'>해당 선수의 월간 평균 승점입니다. 7점 기준.</div>";
    } else if (type === 'safety') {
        title = "생존율 산출 기준";
        desc = "<b>((경기수 - 꼴찌수) / 경기수) × 100</b><br><br><div style='white-space: normal; word-break: keep-all; overflow-wrap: break-word; line-height: 1.4;'>참여 경기 중 꼴찌를 하지 않고 살아남은 비율입니다. 무너지지 않는 수비적 안정감을 보여주는 지표입니다.</div>";
    }

    const timerEl = document.getElementById('info-modal-timer');
    if(timerEl) {
        timerEl.style.display = 'block';
        let timeLeft = 10;
        timerEl.innerText = `${timeLeft}초 후 자동으로 닫힙니다.`;

        if (infoModalCountdownInterval) clearInterval(infoModalCountdownInterval);
        infoModalCountdownInterval = setInterval(() => {
            timeLeft--;
            if (timerEl) timerEl.innerText = `${timeLeft}초 후 자동으로 닫힙니다.`;
            if (timeLeft <= 0) { clearInterval(infoModalCountdownInterval); closeInfoModal(); }
        }, 1000);
    }

    setInfoModalShareTarget(null);
    document.getElementById('info-modal-icon').innerHTML = "ℹ️";
    document.getElementById('info-modal-title').innerHTML = title;
    document.getElementById('info-modal-desc').innerHTML = desc;
    document.getElementById('info-modal').style.display = 'flex';
}

function showInfoModal(type) {
    let title = ""; 
    let desc = ""; 
    let icon = "";
    
    const wrapStart = "<div style='white-space: normal; word-break: keep-all; overflow-wrap: break-word; line-height: 1.5; text-align: left;'>";
    const wrapEnd = "</div>";

    if (type === 'score') {
        icon = "📊"; title = "인원별 차등 승점 기준";
        desc = "<div style='white-space: nowrap; line-height: 1.5; text-align: left;'>• <b>2인</b>: 1위(+4), 꼴찌(0)<br>• <b>3인</b>: 1위(+5), 2위(+2), 꼴찌(0)<br>• <b>4인</b>: 1위(+6), 2위(+3), 3위(+1), 꼴찌(0)<br>• <b>5인</b>: 1위(+7), 2위(+4), 3위(+2), 4위(+1), 꼴찌(0)</div>";
    } else if (type === 'tier') {
        icon = "🏅"; title = "랭킹 티어(계급) 기준";
        desc = wrapStart + "👑<b>챌린저</b>: 60+ &nbsp;💎<b>플래티넘</b>: 50+<br>🥇<b>골드</b>: 40+ &nbsp;&nbsp;🥈<b>실버</b>: 30+ &nbsp;🥉<b>브론즈</b>: 30미만" + wrapEnd;
    } else if (type === 'condition') {
        icon = "🌡️"; title = "최근 컨디션 분석 기준";
        desc = wrapStart + "• ☀️<b>최상</b>: 1위 비율 30%↑<br>• ⛅<b>보통</b>: 1위 비율 30% 미만. 안정적인 보통 순위<br>• ⚡<b>도깨비</b>: 1위 30%↑ & 꼴찌 30%↑<br>• 🌧️<b>비상</b>: 꼴찌 비율 30%↑" + wrapEnd;
    } else if (type === 'style') { 
        icon = "🎱"; title = "당구 성향 분석 기준";
        desc = wrapStart + "<b>[승률 35% & 생존율 80% 기준]</b><br><br>• 👑 <b>전략적 지배자</b>: 승률↑ & 생존율↑<br>• 🐅 <b>폭격형 호랑이</b>: 승률↑ & 생존율↓<br>• 🐢 <b>철벽 거북이</b>: 승률↓ & 생존율↑<br>• 🐣 <b>성장하는 꿈나무</b>: 승률↓ & 생존율↓" + wrapEnd;
    /* [수정 코드] */
    } else if (type === 'stamina') {
        icon = "⏱️"; title = "라운드별 구간 및 체력 기준";
        desc = wrapStart + "<b>[구간 분류 기준]</b><br>• 🌅 <b>첫판 (초반)</b>: 당일 1번째 경기 (1G)<br>• ☀️ <b>중반 (예열)</b>: 2G ~ 마지막 경기 전 (3G 이하인 날 기준)<br>• 🌙 <b>막판 & 장기전</b>: 당일 마지막 경기(클러치) 또는 4G 이상 장기전<br><br><b>[체력 유형 진단]</b><br>• 🤖 <b>무결점 강철체력</b>: 첫판·막판 모두 고득점 & 고승률 유지<br>• 🔥 <b>슬로우 스타터</b>: 첫판보다 막판/장기전 성적이 급상승<br>• 🔋 <b>후반 체력 방전형</b>: 첫판 대비 막판 성적 급락 & 꼴찌율 35%↑<br>• ⚡ <b>첫판 제왕</b>: 1G 초반 기선제압 집중력 최강<br>• ☀️ <b>중반 지배자</b>: 몸이 풀린 중간 라운드에서 최고 효율<br>• ⚖️ <b>기복 없는 밸런스형</b>: 첫판부터 막판까지 편차 없이 일정한 경기력 유지" + wrapEnd;
    } else if (type === 'aiPredict') {
        icon = "🔮"; title = "AI 승부 예측 산출 기준";
        desc = wrapStart + "추첨된 순번과 누적 빅데이터를 기반으로 아래 <b>4가지 실전 지표</b>를 가중 합산하여 예상 1위 확률(합계 100%)과 꼴찌 위험도를 산출합니다.<br><br>• 🎯 <b>앞주자 상성 성적 (30%)</b>: 내 바로 앞 순서 선수 뒤에서 쳤을 때의 실제 성적<br>• 🎲 <b>배정 순번 실전 승률 (25%)</b>: 이번 판에 뽑힌 순번(초구~말구)에서의 역대 승률<br>• 📈 <b>최근 7G 컨디션 (25%)</b>: 최근 7경기 평균 승점 및 연승/연꼴 흐름<br>• ⏱️ <b>당일 라운드 체력 (20%)</b>: 현재 라운드(첫판·중반·장기전) 구간별 강점" + wrapEnd;
    }
    
    const descEl = document.getElementById('info-modal-desc');
    const timerEl = document.getElementById('info-modal-timer');
    if(timerEl) timerEl.style.display = 'none'; 

    if (infoModalCountdownInterval) { clearInterval(infoModalCountdownInterval); infoModalCountdownInterval = null; }

    const currentTheme = document.documentElement.getAttribute('data-theme');
    if (currentTheme === 'navy') { descEl.style.color = '#5D4037'; } else { descEl.style.color = ''; }

    const popupBox = document.getElementById('info-modal-title').closest('.modal-content');
    if (popupBox) { if (document.body.classList.contains('zoom-active')) { popupBox.style.zoom = '0.85'; } else { popupBox.style.zoom = '1'; } }
    
    setInfoModalShareTarget(null);
    document.getElementById('info-modal-icon').innerHTML = icon;
    document.getElementById('info-modal-title').innerHTML = title;
    descEl.innerHTML = desc;
    document.getElementById('info-modal').style.display = 'flex';
}

function closeInfoModal() { 
    document.getElementById('info-modal').style.display = 'none'; 
    setInfoModalShareTarget(null);
    if (infoModalCountdownInterval) { clearInterval(infoModalCountdownInterval); infoModalCountdownInterval = null; }
    if (dashInfoCountdownInterval) { clearInterval(dashInfoCountdownInterval); dashInfoCountdownInterval = null; }
    const timerEl = document.getElementById('dash-info-timer');
    if (timerEl) timerEl.remove();
}

function showLastGameResult() {
    if (!gameLogs || gameLogs.length === 0) { 
        if (document.getElementById('loading').style.display === 'none') return;
        setTimeout(showLastGameResult, 500); return; 
    }
    const latestDate = gameLogs.reduce((max, game) => (game.dateStr > max ? game.dateStr : max), gameLogs[0].dateStr);
    const gamesOnLatestDate = gameLogs.filter(g => g.dateStr === latestDate);
    const lastGame = gamesOnLatestDate[gamesOnLatestDate.length - 1];
    const actualRanks = lastGame.ranks.filter(n => n && n.trim() !== "");
    const lastGameType = normalizeGameType(lastGame);
    
    let html = `<div style="font-size:40px; margin-bottom:10px; display:block; text-align:center;">🏆</div>
    <div style="font-size:18px; font-weight:900; color:var(--text-color); margin-bottom:5px; display:block; text-align:center;">LAST GAME RECORD</div>
    <div style="font-size:15px; font-weight:800; color:var(--sub-text); margin-bottom: 20px; display:block; text-align:center;">[ ${getGameTypeBadgeHTML(lastGameType)} · ${lastGame.dateStr} ]</div>
    <div style="display:block; font-weight:900;">`;
    
    actualRanks.forEach((name, i) => {
        const rankLabel = (i === 0) ? "1위🥇" : (i === actualRanks.length - 1 ? "꼴찌💀" : `${i + 1}위`);
        const rankColor = (i === 0) ? 'var(--rank1)' : (i === actualRanks.length - 1 ? 'var(--rankL)' : 'var(--text-color)');
        html += `<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.4); padding:12px 20px; border-radius:15px; border:1px solid rgba(0,0,0,0.05); box-shadow: inset 1px 1px 3px rgba(255,255,255,0.7); margin-bottom:8px;">
                    <div style="color:${rankColor}; font-size:${i === 0 ? '16px' : '14px'}; font-weight:${i === 0 ? '900' : '800'};">${rankLabel}</div>
                    <div style="color:${rankColor}; font-size:${i === 0 ? '22px' : '16px'}; font-weight:${i === 0 ? '900' : '800'};">${name}</div>
                 </div>`;
    });
    
    html += `</div>`;
    
    const modal = document.getElementById('last-game-modal'); 
    const content = document.getElementById('last-game-content');
    
    if(!modal || !content) return;
    
    content.innerHTML = html; modal.style.display = 'flex'; 
    content.style.animation = 'scaleUpPopup 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards';
    
    setTimeout(() => { 
        if(modal.style.display !== 'none') { 
            content.style.animation = 'scaleDownPopup 0.4s ease-in forwards'; 
            setTimeout(() => { modal.style.display = 'none'; }, 400); 
        } 
    }, 3000);
}

function focusOnDrawCard() { setTimeout(() => { const el = document.getElementById('drawCardArea'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 150); }

function togglePlayerSelection(el, name) {
    triggerHaptic(15); 
    if (selectedPlayersForLottery.includes(name)) { 
        selectedPlayersForLottery = selectedPlayersForLottery.filter(p => p !== name); 
        el.classList.remove('active'); 
    } else {
        const limit = parseInt(document.getElementById('playerCount').value);
        if (selectedPlayersForLottery.length >= limit) { alert(`게임 가능 인원 ${limit}명. 초과 불가`); return; }
        selectedPlayersForLottery.push(name); el.classList.add('active');
    }
    if(!editMode) updateInputFields();
}

function resetPlayerSelection() { 
    currentStartOrder = []; 
    lastDrawnPlayers = []; 
    if(!editMode) updateInputFields(); 
    const saveBtn = document.getElementById('mainBtn');
    if (saveBtn) saveBtn.classList.remove('flash-save-active');
    clearAiPredictionBanner();
}
// [V10.00 신규] 3구/4구 게임 시작 3초 안내 팝업 독립 함수
function showGameStartPopup(gameType, onComplete) {
    const modal = document.getElementById('game-start-modal');
    const content = document.getElementById('game-start-content');
    if (!modal || !content) {
        if (typeof onComplete === 'function') onComplete();
        return;
    }

    if (gameStartModalTimeout) { clearTimeout(gameStartModalTimeout); gameStartModalTimeout = null; }
    if (gameStartCountdownInterval) { clearInterval(gameStartCountdownInterval); gameStartCountdownInterval = null; }

    const gt = (gameType === "3구") ? "3구" : "4구";
    const accentColor = gt === "3구" ? "#e74c3c" : "#8e44ad";
    let remainSec = 1;

    content.innerHTML = `
        <div style="font-size: 46px; margin-bottom: 12px;">🎱</div>
        <div style="font-size: 21px; font-weight: 900; color: ${accentColor}; line-height: 1.45; margin-bottom: 14px; word-break: keep-all;">${gt} 게임을 시작합니다.</div>
        <div id="game-start-countdown" style="font-size: 13px; font-weight: 800; color: var(--sub-text);">${remainSec}초 후 초구 추첨을 진행합니다.</div>
    `;
    modal.style.display = 'flex';
    playSystemSound('pop');

    gameStartCountdownInterval = setInterval(() => {
        remainSec--;
        const cdEl = document.getElementById('game-start-countdown');
        if (cdEl && remainSec > 0) {
            cdEl.innerText = `${remainSec}초 후 초구 추첨을 진행합니다.`;
        }
    }, 1000);

    gameStartModalTimeout = setTimeout(() => {
        if (gameStartCountdownInterval) { clearInterval(gameStartCountdownInterval); gameStartCountdownInterval = null; }
        modal.style.display = 'none';
        gameStartModalTimeout = null;
        if (typeof onComplete === 'function') onComplete();
    }, 1000);
}

function pickRandomOrder() {
    triggerHaptic([20, 30, 20]); 
    const realTodayStr = formatDate(new Date()); 
    if (selectedDateStr > realTodayStr) return alert("미래에서 온거야? 날짜를 잘 확인혀!"); 
    const limit = parseInt(document.getElementById('playerCount').value);
    if (selectedPlayersForLottery.length !== limit) return alert(`게임 참여 ${limit}명을 선택해!(현재 ${selectedPlayersForLottery.length}명)`);
    showGameStartPopup(getSelectedGameType(), () => {
        executeRandomOrderDraw();
    });
}

function executeRandomOrderDraw() {
    const limit = parseInt(document.getElementById('playerCount').value);
    
    const todayGames = gameLogs.filter(g => g.dateStr === selectedDateStr && g.startOrder && g.startOrder.length > 0);
    
    // [V9.77 신규 추가 로직] 직전 게임의 초구자 확인
    let lastFirstPlayer = null;
    if (todayGames.length > 0) {
        const sortedTodayGames = [...todayGames].sort((a, b) => parseInt(a.round) - parseInt(b.round));
        const lastGame = sortedTodayGames[sortedTodayGames.length - 1];
        lastFirstPlayer = lastGame.startOrder[0];
    }

    let bestOrder = [];
    let minPenalty = Infinity;
    const MAX_ATTEMPTS = 100;

    if (currentDrawMode === 'loserFirst') {
        // [V9.95 신규] 모드 2: 직전 꼴찌 우선 배정 (패자 우대 모드)
        const todayAllGames = gameLogs.filter(g => g.dateStr === selectedDateStr);
        let lastLoserPlayer = null;
        if (todayAllGames.length > 0) {
            const sortedAllToday = [...todayAllGames].sort((a, b) => parseInt(a.round) - parseInt(b.round));
            const latestGame = sortedAllToday[sortedAllToday.length - 1];
            const actualRanks = latestGame.ranks.filter(n => n && n.trim() !== "");
            if (actualRanks.length > 1) {
                lastLoserPlayer = actualRanks[actualRanks.length - 1];
            }
        }

        if (lastLoserPlayer && selectedPlayersForLottery.includes(lastLoserPlayer)) {
            const otherPlayers = selectedPlayersForLottery.filter(p => p !== lastLoserPlayer);
            for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
                let shuffledOthers = [...otherPlayers];
                for (let i = shuffledOthers.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [shuffledOthers[i], shuffledOthers[j]] = [shuffledOthers[j], shuffledOthers[i]];
                }
                const candidate = [lastLoserPlayer, ...shuffledOthers];
                let penalty = 0;
                for (let g of todayGames) {
                    const prevOrder = g.startOrder;
                    for (let i = 0; i < candidate.length; i++) {
                        const currentP = candidate[i];
                        const nextP = candidate[(i + 1) % candidate.length];
                        for (let j = 0; j < prevOrder.length; j++) {
                            if (prevOrder[j] === currentP && prevOrder[(j + 1) % prevOrder.length] === nextP) {
                                penalty++;
                            }
                        }
                    }
                }
                if (penalty < minPenalty) {
                    minPenalty = penalty;
                    bestOrder = [...candidate];
                }
                if (penalty === 0) break;
            }
            lastAppliedDrawModeLabel = `💀 직전 꼴찌 우선 (${lastLoserPlayer} 초구 배정)`;
        } else {
            // 직전 경기 기록이 없거나 직전 꼴찌가 불참한 경우 기본 랜덤 추첨으로 자동 전환
            for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
                let candidate = [...selectedPlayersForLottery];
                for (let i = candidate.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
                }
                let penalty = 0;
                if (lastFirstPlayer && candidate[0] === lastFirstPlayer) {
                    penalty += 1000;
                }
                for (let g of todayGames) {
                    const prevOrder = g.startOrder;
                    for (let i = 0; i < candidate.length; i++) {
                        const currentP = candidate[i];
                        const nextP = candidate[(i + 1) % candidate.length];
                        for (let j = 0; j < prevOrder.length; j++) {
                            if (prevOrder[j] === currentP && prevOrder[(j + 1) % prevOrder.length] === nextP) {
                                penalty++;
                            }
                        }
                    }
                }
                if (penalty < minPenalty) {
                    minPenalty = penalty;
                    bestOrder = [...candidate];
                }
                if (penalty === 0) break;
            }
            lastAppliedDrawModeLabel = '🎲 기본 랜덤 (직전 꼴찌 미참여/첫판 전환)';
        }
    } else if (currentDrawMode === 'aiBalance') {
        // [V9.95 신규] 모드 3: AI 밸런스 매칭 (황금 밸런스 모드)
        let bestBalanceScore = Infinity;
        const AI_ATTEMPTS = 150;
        for (let attempt = 0; attempt < AI_ATTEMPTS; attempt++) {
            let candidate = [...selectedPlayersForLottery];
            for (let i = candidate.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
            }

            let repeatPenalty = 0;
            if (lastFirstPlayer && candidate[0] === lastFirstPlayer) {
                repeatPenalty += 1000;
            }
            for (let g of todayGames) {
                const prevOrder = g.startOrder;
                for (let i = 0; i < candidate.length; i++) {
                    const currentP = candidate[i];
                    const nextP = candidate[(i + 1) % candidate.length];
                    for (let j = 0; j < prevOrder.length; j++) {
                        if (prevOrder[j] === currentP && prevOrder[(j + 1) % prevOrder.length] === nextP) {
                            repeatPenalty += 2;
                        }
                    }
                }
            }

            const evalResult = evaluateLineupBalance(candidate);
            const totalScore = evalResult.spread + repeatPenalty;
            if (totalScore < bestBalanceScore) {
                bestBalanceScore = totalScore;
                bestOrder = [...candidate];
            }
        }
        lastAppliedDrawModeLabel = '⚖️ AI 밸런스 매칭 (황금 라인업)';
    } else {
        // 기존 v9.91 기본 랜덤 추첨 로직 100% 보존
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            let candidate = [...selectedPlayersForLottery];
            for (let i = candidate.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
            }

            let penalty = 0;
            
            // [V9.77 신규 추가 로직] 직전 게임 초구자가 또 1번(초구)로 배치되면 극단적 페널티 부여하여 강제 배제
            if (lastFirstPlayer && candidate[0] === lastFirstPlayer) {
                penalty += 1000;
            }

            for (let g of todayGames) {
                const prevOrder = g.startOrder;
                for (let i = 0; i < candidate.length; i++) {
                    const currentP = candidate[i];
                    const nextP = candidate[(i + 1) % candidate.length]; 

                    for (let j = 0; j < prevOrder.length; j++) {
                        if (prevOrder[j] === currentP && prevOrder[(j + 1) % prevOrder.length] === nextP) {
                            penalty++; 
                        }
                    }
                }
            }

            if (penalty < minPenalty) {
                minPenalty = penalty;
                bestOrder = [...candidate];
            }

            if (penalty === 0) break;
        }
        lastAppliedDrawModeLabel = '🎲 기본 랜덤 추첨';
    }
    
    lastDrawnPlayers = [...bestOrder]; 
    currentStartOrder = [...lastDrawnPlayers];
    
    const firstPlayer = bestOrder[0];
    const remaining = bestOrder.slice(1);
    
    /* [수정 코드] */
    const resultArea = document.getElementById('order-result'); 
    const confirmBtn = document.querySelector('#order-modal button');
    const p1Color = getPlayerColor(firstPlayer);
    const alertBadgesHtml = generateOrderAlertBadgesHTML(bestOrder);
    
    const selectedGameTypeForDraw = getSelectedGameType();
    const finalHtml = `<div style="font-size: 11.5px; font-weight: 900; color: var(--sub-text); margin-bottom: 10px; background: rgba(128, 128, 128, 0.12); padding: 5px 10px; border-radius: 8px; display: inline-block;">${getGameTypeBadgeHTML(selectedGameTypeForDraw)} ${lastAppliedDrawModeLabel}</div>
                       <div style="background: rgba(128, 128, 128, 0.1); border-radius: 15px; padding: 15px; margin-bottom: 15px; border: 2.5px dashed ${p1Color}; display:block;">
                           <div style="font-size: 14px; color: ${p1Color}; margin-bottom:5px;">🎯 이 게임의 초구는 바로 너!</div>
                           <div style="font-size: 26px; color: ${p1Color}; font-weight: 900;">1번 : ${firstPlayer}</div>
                       </div>
                       <div style="font-size: 17px; opacity: 0.9; line-height: 2.0; font-weight: 800; display:block;">
                           ${remaining.map((p, idx) => `<div style="color: ${getPlayerColor(p)}; display:block;">${idx + 2}번 : ${p}</div>`).join('')}
                       </div>
                       ${alertBadgesHtml}`;
                       
    if (confirmBtn) confirmBtn.style.display = 'none';
    document.getElementById('order-modal').style.display = 'flex';
    
    function finishAnimation() {
        resultArea.innerHTML = finalHtml; 
        if (confirmBtn) confirmBtn.style.display = 'block';
        lastDrawnPlayers.forEach((name, idx) => { 
            const selectEl = document.getElementById('rank' + (idx + 1)); 
            if (selectEl) selectEl.value = name; 
        });
        checkDuplicates();
        renderAiPredictionBanner(lastDrawnPlayers);
    }
    
    if (animationStep === 0) {
        resultArea.innerHTML = `<div style="padding: 30px 0;"><div style="font-size: 14px; color: var(--sub-text); margin-bottom: 10px;">초구의 영광은 누구에게?</div><div id="slotName" style="font-size: 32px; font-weight: 900; color: var(--rank1); letter-spacing: 2px;">🎰</div></div>`;
        let start = Date.now(); 
        let slotName = document.getElementById('slotName'); 
        let counter = 0;
        function runSlot() {
            let elapsed = Date.now() - start;
            if (elapsed < 3000) { 
                const p = selectedPlayersForLottery[counter % selectedPlayersForLottery.length]; 
                slotName.innerText = p; slotName.style.color = getPlayerColor(p); counter++; 
                setTimeout(runSlot, 50 + Math.pow(elapsed / 3000, 3) * 400); 
            } else { finishAnimation(); }
        }
        runSlot();
    } else if (animationStep === 1) {
        resultArea.innerHTML = `<div style="padding: 30px 0; text-align: left;">
                                    <div style="font-size: 14px; font-weight: 800; color: var(--sub-text); margin-bottom: 12px; text-align: center; animation: flash 0.5s infinite alternate;">나도 초구 한번 쳐보자! 🎱</div>
                                    <div style="width: 100%; height: 10px; background: rgba(0,0,0,0.1); border-radius: 10px; position: relative;">
                                        <div id="billiardGauge" style="width: 0%; height: 100%; background: linear-gradient(90deg, var(--rank1), var(--accent)); border-radius: 10px; transition: width 3s cubic-bezier(0.2, 0.8, 0.2, 1);"></div>
                                        <div id="billiardBall" style="font-size: 26px; position: absolute; top: -14px; left: 0%; transition: left 3s cubic-bezier(0.2, 0.8, 0.2, 1), transform 3s cubic-bezier(0.2, 0.8, 0.2, 1); transform: translateX(-50%) rotate(0deg);">🎱</div>
                                    </div>
                                </div>`;
        setTimeout(() => { 
            const gauge = document.getElementById('billiardGauge'); const ball = document.getElementById('billiardBall'); 
            if(gauge && ball) { gauge.style.width = '100%'; ball.style.left = '100%'; ball.style.transform = 'translateX(-50%) rotate(1080deg)'; } 
        }, 50);
        setTimeout(finishAnimation, 3000);
    } else {
        resultArea.innerHTML = `<div style="padding: 30px 0; display: flex; flex-direction: column; align-items: center;">
                                    <div style="font-size: 55px; animation: heartbeat 0.3s infinite alternate;">🎱</div>
                                    <div style="margin-top: 20px; font-size: 15px; font-weight: 900; color: var(--accent); animation: flash 0.5s infinite alternate;">두근두근... 초구는 누구?</div>
                                </div>`;
        setTimeout(finishAnimation, 3000);
    }
    animationStep = (animationStep + 1) % 3;
}

function closeOrderModal() { 
    document.getElementById('order-modal').style.display = 'none'; 
    if (lastDrawnPlayers && lastDrawnPlayers.length > 0) { showPlayersGraph(lastDrawnPlayers); lastDrawnPlayers = []; } 
}

function showPlayersGraph(players) {
    const container = document.getElementById('graph-container'); const legendArea = document.getElementById('graph-legend');
    let legendHtml = ""; 
    let svg = `<svg width="100%" height="100%" viewBox="-15 -10 130 120" preserveAspectRatio="none" style="overflow: visible; font-family: inherit;"><defs>`;
    players.forEach((p, i) => {
        const c = getGraphColor(p);
        svg += `<linearGradient id="grad-${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${c}" stop-opacity="0.4"/><stop offset="100%" stop-color="${c}" stop-opacity="0.0"/></linearGradient>`;
    });
    svg += `</defs>`;
    const yLabels = ["1위", "2위", "3위", "4위", "꼴찌"];
    for(let i=0; i<=4; i++) { 
        let y = i * 25; 
        svg += `<line x1="0" y1="${y}" x2="100" y2="${y}" stroke="rgba(150,150,150,0.25)" stroke-width="1" stroke-dasharray="3,3" /><text x="-4" y="${y + 3}" font-size="7" font-weight="900" fill="var(--sub-text)" text-anchor="end">${yLabels[i]}</text>`; 
    }
    players.forEach((playerName, playerIndex) => {
        const pColor = getGraphColor(playerName); 
        legendHtml += `<div style="display:flex; align-items:center; gap:4px;"><span style="display:inline-block; width:10px; height:3px; background-color:${pColor}; border-radius:2px;"></span><span style="color:var(--text-color);">${playerName}</span></div>`;
        const allPersonalGames = gameLogs.filter(g => g.ranks.includes(playerName)).sort((a, b) => (new Date(b.dateStr) - new Date(a.dateStr)) || ((parseInt(b.round) || 0) - (parseInt(a.round) || 0)));
        if (allPersonalGames.length === 0) return; 
        const recent10Games = allPersonalGames.slice(0, 10).reverse();
        let points = []; let stepX = recent10Games.length > 1 ? 100 / (recent10Games.length - 1) : 50;
        recent10Games.forEach((g, i) => { 
            const actual = g.ranks.filter(n => n.trim() !== ""); const rIdx = actual.indexOf(playerName); 
            let isLast = (rIdx === actual.length - 1 && actual.length > 1); let yRank = isLast ? 5 : (rIdx + 1); 
            points.push({x: recent10Games.length === 1 ? 50 : i * stepX, y: (yRank - 1) * 25}); 
        });
        if (points.length > 0) {
            let pathD = `M ${points[0].x} ${points[0].y}`; 
            for(let i=0; i<points.length - 1; i++) { pathD += ` C ${points[i].x + (points[i+1].x - points[i].x) / 2} ${points[i].y}, ${points[i].x + (points[i+1].x - points[i].x) / 2} ${points[i+1].y}, ${points[i+1].x} ${points[i+1].y}`; }
            let fillPathD = pathD + ` L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`;
            svg += `<path d="${fillPathD}" fill="url(#grad-${playerIndex})" />`;
            svg += `<path d="${pathD}" fill="none" stroke="${pColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.85" />`;
            points.forEach((p) => { svg += `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="${pColor}" stroke="var(--card-bg)" stroke-width="1.5" />`; });
        }
    });
    container.innerHTML = svg + `</svg>`; legendArea.innerHTML = legendHtml; 
    document.getElementById('graph-modal').style.display = 'flex';
    let timeLeft = 10;
    const countdownEl = document.getElementById('graph-countdown-text');
    if (countdownEl) countdownEl.innerText = `${timeLeft}초 후 자동으로 닫힙니다.`;
    if (graphCountdownInterval) clearInterval(graphCountdownInterval);
    graphCountdownInterval = setInterval(() => {
        timeLeft--;
        if (countdownEl) countdownEl.innerText = `${timeLeft}초 후 자동으로 닫힙니다.`;
        if (timeLeft <= 0) { clearInterval(graphCountdownInterval); closeGraphModal(); }
    }, 1000);
}

function closeGraphModal() { 
    document.getElementById('graph-modal').style.display = 'none'; 
    if (graphCountdownInterval) { clearInterval(graphCountdownInterval); graphCountdownInterval = null; } 
    const countdownEl = document.getElementById('graph-countdown-text');
    if (countdownEl) countdownEl.innerText = "10초 후 자동으로 닫힙니다.";
    const saveBtn = document.getElementById('mainBtn');
    if (saveBtn) { saveBtn.classList.add('flash-save-active'); }
}

function closePlayerScoreModal() {
    const modal = document.getElementById('player-score-modal'); 
    const content = document.getElementById('player-score-content');
    if (scoreModalTimeout) clearTimeout(scoreModalTimeout); 
    if (hideScoreModalTimeout) clearTimeout(hideScoreModalTimeout);
    if (scoreCountdownInterval) { clearInterval(scoreCountdownInterval); scoreCountdownInterval = null; } 
    if(!modal || !content) return; 
    content.style.animation = 'scaleDownPopup 0.3s ease-in forwards'; 
    hideScoreModalTimeout = setTimeout(() => { modal.style.display = 'none'; content.style.animation = 'none'; }, 300); 
}

function changeAppTheme() { 
    const theme = document.getElementById('themeSelect').value; 
    document.documentElement.setAttribute('data-theme', theme); 
    localStorage.setItem('appTheme', theme); 
    renderStats(); 
}

function formatDate(dateInput) { 
    const d = new Date(dateInput); 
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); 
}

async function fetchData() {
    showLoading(true, "Cloud 동기화 중");
    try {
        const response = await fetch(`${GAS_URL}?key=${encodeURIComponent(API_SECRET_KEY)}&t=${new Date().getTime()}`);
        const rawData = await response.json();
        if (!Array.isArray(rawData)) { console.error("API 인증 오류:", rawData); return; }
        gameLogs = rawData.map(g => {
            const dStr = formatDate(g.date);
            return { ...g, dateStr: dStr, gameType: normalizeGameType({ ...g, dateStr: dStr }) };
        });
        renderAll(); 
    } catch (e) { console.error("Fetch error", e); } finally { 
        showLoading(false); 
        document.getElementById('selectedDateTitle').innerText = `📅 ${selectedDateStr}`; 
    }
}

// [V9.80] renderLastPlaceRecord 함수를 최하단에서 호출하도록 로직 영향도 완벽 유지
function renderAll() { 
    renderDashboard(); renderCalendar(); renderStats(); renderScoreRank(); renderDefenseStats(); renderGameList(); analyzeStrategy(); analyzeOrderStats(); renderLastPlaceRecord(); renderStreakRecords(); analyzeStaminaStats();
}
function isHoliday(year, month, day) {
    const dStr = `${month + 1}-${day}`; 
    const fixed = ["1-1", "3-1", "5-1", "5-5", "6-6", "7-17", "8-15", "10-3", "10-9", "12-25"];
    const variable2026 = ["2-16", "2-17", "2-18", "2-19", "3-2", "5-24", "5-25", "6-3", "8-17", "9-24", "9-25", "9-26", "10-5"];
    const variable2027 = ["2-6", "2-7", "2-8", "2-9", "5-13", "8-16", "9-14", "9-15", "9-16", "10-4", "10-11"];
    return fixed.includes(dStr) || (year === 2026 && variable2026.includes(dStr)) || (year === 2027 && variable2027.includes(dStr));
}

function renderCalendar() {
    const grid = document.getElementById('calendarGrid'); grid.innerHTML = "";
    const year = currentViewDate.getFullYear(); const month = currentViewDate.getMonth();
    const realTodayStr = formatDate(new Date());
    document.getElementById('monthDisplay').innerText = `${year}.${String(month + 1).padStart(2, '0')}`;
    const daysLabel = ["일","월","화","수","목","금","토"];
    daysLabel.forEach((d, idx) => {
        let color = "var(--sub-text)"; if(idx === 0) color = "#ff7675"; if(idx === 6) color = "#74b9ff"; 
        grid.innerHTML += `<div class="weekday" style="color:${color}; font-size: 11px; font-weight: 700; opacity: 0.6; padding-bottom: 15px;">${d}</div>`;
    });
    const firstDay = new Date(year, month, 1).getDay(); const lastDate = new Date(year, month + 1, 0).getDate();
    for (let i = 0; i < firstDay; i++) { grid.innerHTML += `<div></div>`; }
    for (let d = 1; d <= lastDate; d++) {
        const dStr = formatDate(new Date(year, month, d)); const dayOfWeek = new Date(year, month, d).getDay();
        const hasRecord = gameLogs.some(g => g.dateStr === dStr);
        let dayClass = "day-new";
        if (dStr === selectedDateStr) dayClass += " selected-new";
        if (dStr === realTodayStr) dayClass += " today-new";
        if (dayOfWeek === 0 || isHoliday(year, month, d)) dayClass += " sun-new";
        if (dayOfWeek === 6) dayClass += " sat-new";
        const recordDot = hasRecord ? `<div class="record-dot"></div>` : "";
        grid.innerHTML += `<div class="${dayClass}" onclick="selectDate('${dStr}')"><span class="day-num">${d}</span>${recordDot}</div>`;
    }
    const timelineWrap = document.getElementById('monthRecordTimeline');
    if (timelineWrap) {
        timelineWrap.innerHTML = ""; const currentMonthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
        const monthGames = gameLogs.filter(g => g.dateStr.startsWith(currentMonthPrefix));
        const uniqueDates = [...new Set(monthGames.map(g => g.dateStr))].sort();
        if (uniqueDates.length > 0) {
            timelineWrap.style.display = 'flex'; let timelineHtml = '';
            uniqueDates.forEach(dStr => {
                const dayNum = parseInt(dStr.split('-')[2], 10); 
                const isActive = (dStr === selectedDateStr) ? ' active' : '';
                timelineHtml += `<div class="timeline-item${isActive}" onclick="selectDate('${dStr}')"><div class="timeline-date">${dayNum}</div><div class="timeline-dot"></div></div>`;
            });
            timelineWrap.innerHTML = timelineHtml;
        } else { timelineWrap.style.display = 'none'; }
    }
}

function selectDate(dateStr) {
    triggerHaptic(10); if(editMode) cancelEdit();
    clearAiPredictionBanner();
    selectedDateStr = dateStr; document.getElementById('selectedDateTitle').innerText = `📅 ${dateStr}`;
    renderCalendar(); renderGameList();
    const hasRecord = gameLogs.some(g => g.dateStr === dateStr);
    if (hasRecord) {
        setTimeout(() => {
            const recordTarget = document.getElementById('record-header-wrap');
            if (recordTarget) recordTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
    } else {
        showToastMsg("기록 없음");
    }
}

function checkDuplicates() { 
    const selects = Array.from(document.querySelectorAll('#inputArea select')); 
    const values = selects.map(s => s.value); 
    selects.forEach(s => s.classList.remove('duplicate-error')); 
    values.forEach((v, i) => { if(v && values.filter(x => x === v).length > 1) selects[i].classList.add('duplicate-error'); }); 
}

function updateInputFields(preFill = null) {
    if(preFill) document.getElementById('playerCount').value = preFill.length;
    const count = parseInt(document.getElementById('playerCount').value); 
    const inputArea = document.getElementById('inputArea'); inputArea.innerHTML = ""; 
    let targetPlayers = (preFill) ? preFill.filter(n => n.trim() !== "") : (selectedPlayersForLottery.length === count ? selectedPlayersForLottery : players);
    let html = ''; 
    for(let i=1; i<=count; i++) { 
        const label = i === count ? "꼴찌💀" : (i === 1 ? "1위🥇" : `${i}위`); 
        html += `<div class="input-row"><label>${label}</label><select id="rank${i}" onchange="checkDuplicates()"><option value="">선택</option>${targetPlayers.map(p => `<option value="${p}" ${preFill && preFill[i-1] === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>`; 
    }
    inputArea.innerHTML = html; 
    if(!preFill && !editMode && selectedPlayersForLottery.length === 0) { document.querySelectorAll('.player-chip').forEach(el => el.classList.remove('active')); }
}

function resetInputs() { 
    if(editMode) cancelEdit(); 
    else { resetPlayerSelection(); updateInputFields(); } 
    const saveBtn = document.getElementById('mainBtn');
    if (saveBtn) saveBtn.classList.remove('flash-save-active');
}
async function saveGame() {
    triggerHaptic(20); const saveBtn = document.getElementById('mainBtn');
    if (saveBtn) saveBtn.classList.remove('flash-save-active');
    const today = formatDate(new Date()); if (selectedDateStr > today) return alert("미래에서 온거야? 날짜를 잘 확인혀!"); 
    const count = parseInt(document.getElementById('playerCount').value); const ranks = [];
    for(let i=1; i<=count; i++) { 
        const val = document.getElementById('rank'+i).value; 
        if(!val) return alert("참여 친구의 순위를 모두 선택해줘!"); ranks.push(val); 
    }
    if(new Set(ranks).size !== ranks.length) return alert("누가 쌍둥인겨? 잘 선택혀!(중복)");
    
    triggerSuccessFlash();
    playSystemSound('success');

    showLoading(true, "저장 중");
    const selectedGameType = getSelectedGameType();
    const payload = { apiKey: API_SECRET_KEY, action: "SAVE", date: selectedDateStr, ranks: [ranks[0]||"", ranks[1]||"", ranks[2]||"", ranks[3]||"", ranks[4]||""], round: editRound, startOrder: currentStartOrder.length > 0 ? currentStartOrder : null, gameType: selectedGameType };
    if(editMode) payload.action = "UPDATE";
   try { 
        await fetch(GAS_URL, { method: 'POST', body: JSON.stringify(payload) }); 
        cancelEdit(); currentStartOrder = []; resetPlayerSelection(); updateInputFields(); await fetchData(); 
    } catch (e) { alert("오류 발생!"); showLoading(false); }
}
function calculateLuckyGuy(filteredGames) {
    if (filteredGames.length === 0) return "-";
    
    let stats = {};
    players.forEach(p => stats[p] = { played: 0, score: 0, rankSum: 0 });
    
    filteredGames.forEach(g => {
        const actual = g.ranks.filter(n => n.trim() !== "");
        actual.forEach((p, idx) => {
            if (stats[p]) {
                stats[p].played++;
                stats[p].score += getEarnedScore(idx, actual.length);
                stats[p].rankSum += (idx + 1);
            }
        });
    });
    
    let candidates = players.filter(p => stats[p].played > 0);
    if (candidates.length === 0) return "-";
    
    const luckyWinner = candidates.reduce((a, b) => {
        const luckA = (stats[a].score / stats[a].played) * (stats[a].rankSum / stats[a].played);
        const luckB = (stats[b].score / stats[b].played) * (stats[b].rankSum / stats[b].played);
        return luckA > luckB ? a : b;
    });
    
    return luckyWinner;
}

function renderLiveTimeline(filteredGames) {
    const container = document.getElementById('dashTimeline');
    if (!container) return;
    
    const recentGames = [...filteredGames].sort((a, b) => (new Date(b.dateStr) - new Date(a.dateStr)) || (parseInt(b.round) - parseInt(a.round))).slice(0, 10);
    
    if (recentGames.length === 0) {
        container.innerHTML = `<div style="font-size: 11px; color: #999; text-align: center; padding: 10px;">데이터가 없습니다.</div>`;
        return;
    }

    const currentTheme = document.documentElement.getAttribute('data-theme');
    const isDarkTheme = isDarkAppTheme(currentTheme);
    const subTextColor = isDarkTheme ? "var(--sub-text)" : "#888";
    const vsTextColor = isDarkTheme ? "var(--sub-text)" : "#999";
    const metaTextColor = isDarkTheme ? "var(--sub-text)" : "#555";
    
    let html = "";
    recentGames.forEach(g => {
        const actual = g.ranks.filter(n => n.trim() !== "");
        const winner = actual[0];
        const loser = actual[actual.length - 1];
        
        let tag = "⚔️ 치열한 승부";
        let color = "var(--sub-text)";
        
        if (actual.length >= 3) {
            if (g.startOrder && g.startOrder[0] === winner) {
                tag = "🔥 압도적 선공승"; color = "var(--rank1)";
            } else if (g.startOrder && g.startOrder[g.startOrder.length - 1] === winner) {
                tag = "⚡ 짜릿한 역전승"; color = "var(--accent)";
            }
        }

        const sameDateGames = gameLogs.filter(x => x.dateStr === g.dateStr);
        const gameNumber = sameDateGames.findIndex(x => x.round === g.round) + 1;
        
        let winnerOrderText = "";
        let loserOrderText = "";
        if (g.startOrder && g.startOrder.length > 0) {
            const wIdx = g.startOrder.indexOf(winner);
            const lIdx = g.startOrder.indexOf(loser);
            if (wIdx !== -1) winnerOrderText = `<span style="font-size:10px; font-weight:800; color:${subTextColor};">(${wIdx + 1}번째 순서)</span>`;
            if (lIdx !== -1) loserOrderText = `<span style="font-size:10px; font-weight:800; color:${subTextColor};">(${lIdx + 1}번째 순서)</span>`;
        }
        
        html += `<div class="dash-timeline-item" style="display: flex; flex-direction: column; background: rgba(255,255,255,0.5); padding: 10px 12px; border-radius: 10px; font-size: 13px; border-left: 4px solid ${color};">
                    <div class="dash-timeline-meta" style="font-weight: 800; color: ${metaTextColor}; text-align: left; margin-bottom: 6px;">
                        ${getGameTypeBadgeHTML(normalizeGameType(g))}${g.dateStr.slice(5)} <span style="color:var(--rank1); margin-left:4px;">${gameNumber}G</span> <span style="color:${color}; margin-left:4px;">[${tag}]</span>
                    </div>
                    <div style="font-weight: 900; color:var(--text-color); text-align: right;">
                        ${winner}🥇${winnerOrderText} <span style="font-size:11px; color:${vsTextColor}; font-weight:800; margin:0 5px;">vs</span> ${loser}💀${loserOrderText}
                    </div>
                 </div>`;
    });
    
    container.innerHTML = html;
    const countEl = document.getElementById('timeline-count');
    if (countEl) countEl.innerText = `(최근 ${recentGames.length}G 분석. 터치)`;
}
function renderDashboard() {
    const dCard = document.getElementById('dashboardCard'); if (!dCard) return;
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    let countText = filterVal === "all" ? "전체" : filterVal + "인";
    let monthText = monthVal || "전체";
    let gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const monthLabel = document.getElementById('dashMonthLabel'); if (monthLabel) monthLabel.innerText = `(${monthText}, ${countText}, ${gameTypeText})`;

    let filtered = gameLogs;
    if (monthVal) filtered = filtered.filter(g => g.dateStr.startsWith(monthVal));
    if (filterVal !== "all") {
        const count = parseInt(filterVal);
        filtered = filtered.filter(g => g.ranks.filter(n => n.trim() !== "").length === count);
    }
    filtered = filtered.filter(g => matchesGameTypeFilter(g, gameTypeVal));
    dCard.style.display = 'block';
    
    const luckyEl = document.getElementById('dashLuckyGuy');
    if (luckyEl) luckyEl.innerText = calculateLuckyGuy(filtered);
    renderLiveTimeline(filtered);

    if (filtered.length === 0) {
        ['dashTotalGames', 'dashTotalDays', 'dashMVP', 'dashVillain', 'dashFirstBreak', 'dashLastTurn', 'dashTrendPlayer', 'dashTrendScore', 'dashDefense'].forEach(id => {
            const el = document.getElementById(id); if (el) el.innerText = id.includes('Total') ? (id.includes('Games') ? '0G' : '0일') : '-';
        }); return;
    }
    let pStats = {}; players.forEach(p => pStats[p] = { played: 0, wins: 0, lasts: 0, score: 0, totalRank: 0 });
    let datesSet = new Set();
    filtered.forEach(g => {
        datesSet.add(g.dateStr); const actual = g.ranks.filter(n => n.trim() !== "");
        actual.forEach((p, idx) => {
            if (pStats[p]) {
                pStats[p].played++; pStats[p].score += getEarnedScore(idx, actual.length); pStats[p].totalRank += (idx + 1);
                if (idx === 0) pStats[p].wins++; if (idx === actual.length - 1 && actual.length > 1) pStats[p].lasts++;
            }
        });
    });
    document.getElementById('dashTotalGames').innerText = `${filtered.length}G`;
    document.getElementById('dashTotalDays').innerText = `${datesSet.size}일`;
    let activePlayers = players.filter(p => pStats[p].played > 0);
    if (activePlayers.length > 0) {
        const mvp = activePlayers.reduce((a, b) => {
            const avgA = pStats[a].score / pStats[a].played; const avgB = pStats[b].score / pStats[b].played;
            return avgA !== avgB ? (avgA > avgB ? a : b) : ((pStats[a].wins / pStats[a].played) > (pStats[b].wins / pStats[b].played) ? a : b);
        });
        const villain = activePlayers.reduce((a, b) => {
            const lrA = pStats[a].lasts / pStats[a].played; const lrB = pStats[b].lasts / pStats[b].played;
            return lrA !== lrB ? (lrA > lrB ? a : b) : (pStats[a].lasts > pStats[b].lasts ? a : b);
        });
        document.getElementById('dashMVP').innerText = mvp; document.getElementById('dashVillain').innerText = villain;
    }
    let trendPlayer = "-", trendScore = "-";
    if (activePlayers.length > 0) {
        let sortedGamesAsc = [...filtered].sort((a, b) => (new Date(a.dateStr) - new Date(b.dateStr)) || (parseInt(a.round) - parseInt(b.round)));
        let topP = "-", maxAvg = -Infinity;
        activePlayers.forEach(p => {
            const pGames = sortedGamesAsc.filter(g => g.ranks.includes(p)); if (pGames.length === 0) return;
            const recent7 = pGames.slice(-7); let sSum = 0;
            recent7.forEach(g => { const act = g.ranks.filter(n => n.trim() !== ""); sSum += getEarnedScore(act.indexOf(p), act.length); });
            const avg = sSum / recent7.length; if (avg > maxAvg) { maxAvg = avg; topP = p; }
        });
        if (topP !== "-") { trendPlayer = topP; trendScore = maxAvg.toFixed(2); }
    }
    document.getElementById('dashTrendPlayer').innerText = trendPlayer; document.getElementById('dashTrendScore').innerText = trendScore !== "-" ? trendScore + "점" : "-";
    let defStats = {}; players.forEach(p => defStats[p] = { count: 0, totalNextRank: 0 });
    filtered.forEach(g => {
        if (g.startOrder?.length > 0) {
            const actual = g.ranks.filter(n => n.trim() !== "");
            for (let i = 0; i < g.startOrder.length; i++) {
                const nextP = g.startOrder[(i + 1) % g.startOrder.length]; const nextIdx = actual.indexOf(nextP);
                if (nextIdx !== -1 && defStats[g.startOrder[i]]) { defStats[g.startOrder[i]].count++; defStats[g.startOrder[i]].totalNextRank += (nextIdx + 1); }
            }
        }
    });
    let defCandidate = "-", maxDefAvg = -1;
    activePlayers.forEach(p => {
        if (defStats[p]?.count > 0) {
            const avg = defStats[p].totalNextRank / defStats[p].count; if (avg > maxDefAvg) { maxDefAvg = avg; defCandidate = p; }
        }
    });
    document.getElementById('dashDefense').innerText = defCandidate !== "-" ? `${defCandidate} (${maxDefAvg.toFixed(1)}위)` : "-";
    let startOrderStats = {};
    players.forEach(p => startOrderStats[p] = { first: 0, last: 0, played: 0 });
    
    filtered.forEach(g => {
        const actual = g.ranks.filter(n => n.trim() !== "");
        actual.forEach(p => { if (startOrderStats[p]) startOrderStats[p].played++; });
        if (g.startOrder && g.startOrder.length > 0) {
            const firstP = g.startOrder[0];
            const lastP = g.startOrder[g.startOrder.length - 1];
            if (startOrderStats[firstP]) startOrderStats[firstP].first++;
            if (startOrderStats[lastP] && g.startOrder.length > 1) startOrderStats[lastP].last++;
        }
    });
    
    let maxFirst = 0, maxLast = 0;
    let bestFirst = "-", bestLast = "-";
    
    activePlayers.forEach(p => {
        if (startOrderStats[p].first > maxFirst) { maxFirst = startOrderStats[p].first; bestFirst = p; }
        else if (startOrderStats[p].first === maxFirst && maxFirst > 0) {
            if (startOrderStats[p].played > startOrderStats[bestFirst].played) bestFirst = p;
        }
        
        if (startOrderStats[p].last > maxLast) { maxLast = startOrderStats[p].last; bestLast = p; }
        else if (startOrderStats[p].last === maxLast && maxLast > 0) {
            if (startOrderStats[p].played > startOrderStats[bestFirst].played) bestLast = p;
        }
    });

    document.getElementById('dashFirstBreak').innerText = bestFirst !== "-" ? `${bestFirst} (${maxFirst}회)` : "-";
    document.getElementById('dashLastTurn').innerText = bestLast !== "-" ? `${bestLast} (${maxLast}회)` : "-";
}

function onFilterChange() { renderDashboard(); renderStats(); renderScoreRank(); renderDefenseStats(); closeMemberHistory(); renderLastPlaceRecord(); analyzeStrategy(); analyzeOrderStats(); renderStreakRecords(); analyzeStaminaStats(); analyzeRivalMatchup(); }
function toggleAllMode() { isPercentMode = !isPercentMode; renderStats(); }

function renderScoreRank() {
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const labelEl = document.getElementById('scoreRankFilterLabel');
    if (labelEl) labelEl.innerText = `(${monthVal || "전체"}, ${filterVal === "all" ? "전체" : filterVal + "인"}, ${gameTypeText})`;

    let stats = {}; players.forEach(p => stats[p] = { played: 0, score: 0, wins: 0 });
    gameLogs.forEach(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        const actual = g.ranks.filter(n => n.trim() !== "");
        if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
        actual.forEach((name, idx) => { if(stats[name]) { stats[name].played++; stats[name].score += getEarnedScore(idx, actual.length); if (idx === 0) stats[name].wins++; } });
    });
    const active = players.filter(p => stats[p].played > 0).sort((a, b) => (stats[b].score/stats[b].played) - (stats[a].score/stats[a].played) || stats[b].wins - stats[a].wins);
    const tbody = document.getElementById('scoreRankBody'); if (!tbody) return;
    if (active.length === 0) { tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:20px; color:var(--sub-text);">데이터 없음</td></tr>`; return; }
    const maxAvg = stats[active[0]].score / stats[active[0]].played;
    let html = '', cRank = 1;
    active.forEach((p, i) => {
        const avg = stats[p].score / stats[p].played;
        if (i > 0 && avg !== (stats[active[i-1]].score / stats[active[i-1]].played)) cRank = i + 1;
        let diff = avg - maxAvg;
        html += `<tr onclick="renderMemberHistory('${p}', '${cRank}')" style="cursor:pointer;"><td style="font-weight:900;">${cRank === 1 ? '1위🥇' : cRank + '위'}</td><td style="color:${getPlayerColor(p)}; font-weight:900; text-decoration:underline;">${p}</td><td>${stats[p].played}전</td><td style="color:var(--rank1);">${stats[p].score}점</td><td style="color:var(--accent);">${avg.toFixed(2)}점</td><td style="color:var(--rankL);">${diff === 0 ? "-" : diff.toFixed(2)}</td></tr>`;
    });
    tbody.innerHTML = html;
}

function renderStats() {
    const subtitleEl = document.querySelector('.stats-subtitle');
    if (subtitleEl) { subtitleEl.innerText = isPercentMode ? "(평균 승점 기준. 확률 %)" : "(평균 승점 기준. 횟수)"; }

    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const statsLabelEl = document.getElementById('statsFilterLabel');
    if (statsLabelEl) statsLabelEl.innerText = `(${monthVal || "전체"}, ${filterVal === "all" ? "전체" : filterVal + "인"}, ${gameTypeText})`;
    let stats = {}; players.forEach(p => stats[p] = { played: 0, ranks: [0,0,0,0,0], score: 0 });
    
    gameLogs.forEach(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        const act = g.ranks.filter(n => n.trim() !== "");
        if (filterVal !== "all" && act.length !== parseInt(filterVal)) return;
        act.forEach((name, idx) => { 
            if(stats[name]) { 
                stats[name].played++; stats[name].score += getEarnedScore(idx, act.length); 
                if (idx === act.length - 1 && act.length > 1) stats[name].ranks[4]++; 
                else if (idx < 4) stats[name].ranks[idx]++; 
            } 
        });
    });
    
    const sorted = [...players].sort((a,b) => (stats[b].score/stats[b].played || 0) - (stats[a].score/stats[a].played || 0));
    const maxC = { r0: 0, r4: 0 }; 
    players.forEach(p => { maxC.r0 = Math.max(maxC.r0, stats[p].ranks[0]); maxC.r4 = Math.max(maxC.r4, stats[p].ranks[4]); });
    
    let cRank = 1;
    document.getElementById('statsBody').innerHTML = sorted.map((p, i) => {
        if (i > 0 && (stats[p].score/stats[p].played !== stats[sorted[i-1]].score/stats[sorted[i-1]].played)) cRank = i + 1;
        const winRate = stats[p].played > 0 ? ((stats[p].ranks[0] / stats[p].played) * 100).toFixed(1) : "0.0";
        const getVal = (v, t) => isPercentMode ? (t === 0 ? '0' : ((v/t)*100).toFixed(0)) : v;
        
        return `<tr><td style="color:${getPlayerColor(p)}; font-weight:900; text-decoration:underline; cursor:pointer;" onclick="renderMemberHistory('${p}', '${cRank}')">${getTier(stats[p].score).icon} ${p}</td><td>${stats[p].played}</td><td style="color:var(--rank1);">${getVal(stats[p].ranks[0], stats[p].played)}</td><td style="color:var(--rank2);">${getVal(stats[p].ranks[1], stats[p].played)}</td><td style="color:var(--rank3);">${getVal(stats[p].ranks[2], stats[p].played)}</td><td style="color:var(--rank4);">${getVal(stats[p].ranks[3], stats[p].played)}</td><td style="color:var(--rankL);">${getVal(stats[p].ranks[4], stats[p].played)}</td><td><span class="win-rate-pill">${winRate}%</span></td></tr>`;
    }).join('');
    
    const rich = document.getElementById('richFriendArea'); 
    if(maxC.r4 > 0) { 
        const losers = players.filter(p => stats[p].ranks[4] === maxC.r4); 
        rich.style.display = 'block'; rich.innerHTML = `💸 야! 또 나냐? 다들 카드까봐!<br><span style="font-size:16px; color:var(--rankL); font-weight:900;">${losers.join(', ')}</span>`; 
    } else { rich.style.display = 'none'; }
}

function showDefenseDetail(playerName) {
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    let victimStats = {}; 

    gameLogs.forEach(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        if (g.startOrder && g.startOrder.includes(playerName)) {
            const actual = g.ranks.filter(n => n && n.trim() !== "");
            if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
            const order = g.startOrder;
            const pIdx = order.indexOf(playerName);
            const victimName = order[(pIdx + 1) % order.length]; 
            const vRankIdx = actual.indexOf(victimName);
            if (vRankIdx !== -1) {
                if (!victimStats[victimName]) victimStats[victimName] = { games: 0, totalRank: 0, wins: 0, lasts: 0 };
                victimStats[victimName].games++;
                victimStats[victimName].totalRank += (vRankIdx + 1);
                if (vRankIdx === 0) victimStats[victimName].wins++;
                if (vRankIdx === actual.length - 1 && actual.length > 1) victimStats[victimName].lasts++;
            }
        }
    });

    const victims = Object.keys(victimStats).sort((a, b) => (victimStats[b].totalRank / victimStats[b].games) - (victimStats[a].totalRank / victimStats[a].games));
    let filterText = filterVal === "all" ? "" : `<span style="color:var(--accent); font-size:11px;">(${filterVal}인 게임 기준)</span>`;
    let monthText = monthVal ? `<span style="color:var(--rank1); font-size:11px;">(${monthVal}월 기준)</span>` : "";

    let html = `<div id="defense-modal-capture-area" style="padding: 10px; border-radius: 15px; background: transparent; display: block;">
                <div style="font-size:40px; margin-bottom:10px; display:block; text-align:center;">🛡️</div>
                <div style="font-size:19px; font-weight:900; color:var(--text-color); margin-bottom:5px; line-height:1.4; display:block; text-align:center;">${playerName}의 방어 리포트</div>
                <div style="font-size:13px; font-weight:800; color:var(--sub-text); margin-bottom: 20px; line-height:1.4; display:block; text-align:center;">(내 바로 뒷주자 선수들의 성적 분석) ${filterText} ${monthText}</div>
                <div style="display:block;">`;

    if (victims.length === 0) {
        html += `<div style="padding:30px; color:var(--sub-text); font-weight:800; text-align:center; display:block;">해당 조건의 분석 가능한 데이터가 없습니다.</div>`;
    } else {
        victims.forEach(v => {
            const s = victimStats[v];
            const avg = (s.totalRank / s.games).toFixed(1);
            const winP = ((s.wins / s.games) * 100).toFixed(0);
            const lastP = ((s.lasts / s.games) * 100).toFixed(0);

            html += `<div style="background:rgba(255,255,255,0.4); padding:12px 15px; border-radius:15px; border:1px solid rgba(0,0,0,0.05); text-align:left; margin-bottom: 10px; display:block;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                            <div style="color:${getPlayerColor(v)}; font-size:17px; font-weight:900;">${playerThemes[v].emoji} ${v}</div>
                            <div style="font-size:13px; font-weight:800; color:var(--sub-text);">${s.games}전 / 평균 ${avg}위</div>
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:900;">
                            <div style="width:48%; background:var(--bg); padding:8px 6px; border-radius:8px; text-align:center; display:block;">
                                <div style="color:var(--sub-text); margin-bottom:4px;">1위 확률</div>
                                <div style="color:var(--rank1); font-size:14px;">${winP}%</div>
                            </div>
                            <div style="width:48%; background:var(--bg); padding:8px 6px; border-radius:8px; text-align:center; display:block;">
                                <div style="color:var(--sub-text); margin-bottom:4px;">꼴찌 확률</div>
                                <div style="color:var(--rankL); font-size:14px;">${lastP}%</div>
                            </div>
                        </div>
                     </div>`;
        });
    }

    html += `</div></div>
             <button id="defense-modal-share-btn" class="share-btn-common" style="margin-top: 20px; width:100%; height:48px; display:flex; align-items:center; justify-content:center;" onclick="shareDefenseDetail('${playerName}')">📸 디펜스 상세 기록 스크린샷 공유</button>
             <button class="save-btn" style="background:#bdc3c7; margin-top:12px; width:100%; height:48px; display:flex; align-items:center; justify-content:center; color:#444;" onclick="closeDefenseDetail()">닫기</button>`;

    const modal = document.getElementById('defense-detail-modal');
    const content = document.getElementById('defense-detail-content');
    if (!modal || !content) return;
    content.innerHTML = html;
    modal.style.display = 'flex';
    content.style.animation = 'scaleUpPopup 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards';
    if (defenseModalTimeout) clearTimeout(defenseModalTimeout);
    defenseModalTimeout = setTimeout(() => { closeDefenseDetail(); }, 15000); 
}

function closeDefenseDetail() {
    const modal = document.getElementById('defense-detail-modal');
    const content = document.getElementById('defense-detail-content');
    if (defenseModalTimeout) { clearTimeout(defenseModalTimeout); defenseModalTimeout = null; }
    if (!modal || !content) return;
    content.style.animation = 'scaleDownPopup 0.3s ease-in forwards';
    setTimeout(() => { modal.style.display = 'none'; content.style.animation = 'none'; }, 300);
}

function shareDefenseDetail(name) {
    captureAndShare('defense-modal-capture-area', 'defense-modal-share-btn', `${name}_defense_detail.png`, `${name}의 디펜스 리포트`, `${name} 선수가 방어한 다른 멤버들의 성적 분석 결과입니다!`);
}

function renderDefenseStats() {
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);

    const labelEl = document.getElementById('defenseFilterLabel');
    if (labelEl) {
        let countText = filterVal === "all" ? "전체" : filterVal + "인";
        let monthText = monthVal ? monthVal : "전체";
        labelEl.innerText = `(${monthText}, ${countText}, ${gameTypeText})`;
    }

    let defenseStats = {}; players.forEach(p => defenseStats[p] = { totalNextRank: 0, count: 0 });
    
    gameLogs.forEach(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        if (g.startOrder && g.startOrder.length > 0) {
            const actual = g.ranks.filter(n => n && n.trim() !== "");
            if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
            const order = g.startOrder;
            for (let i = 0; i < order.length; i++) {
                const preP = order[i];
                const nextP = order[(i + 1) % order.length];
                const nextPRankIdx = actual.indexOf(nextP);
                if (nextPRankIdx !== -1 && defenseStats[preP]) {
                    defenseStats[preP].totalNextRank += (nextPRankIdx + 1);
                    defenseStats[preP].count++;
                }
            }
        }
    });

    const activePlayers = players.filter(p => defenseStats[p].count > 0).sort((a, b) => (defenseStats[b].totalNextRank / defenseStats[b].count) - (defenseStats[a].totalNextRank / defenseStats[a].count));
    const tbody = document.getElementById('defenseBody');
    if (!tbody) return;
    if (activePlayers.length === 0) { tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; font-weight:800; color:var(--sub-text);">해당 조건의 데이터가 없습니다.</td></tr>`; return; }

    let currentRank = 1; let html = '';
    activePlayers.forEach((p, index) => {
        const avgRank = (defenseStats[p].totalNextRank / defenseStats[p].count).toFixed(2);
        if (index > 0) {
            const prevP = activePlayers[index - 1];
            if (avgRank !== (defenseStats[prevP].totalNextRank / defenseStats[prevP].count).toFixed(2)) currentRank = index + 1;
        }
        let rankLabel = currentRank + '위';
        let rankColor = currentRank === 1 ? 'var(--rank1)' : (currentRank === 2 ? 'var(--rank2)' : (currentRank === 3 ? 'var(--rank3)' : (currentRank === activePlayers.length && activePlayers.length > 3 ? 'var(--rankL)' : 'var(--text-color)')));
        if (currentRank === 1) rankLabel = '1위🥇';
        html += `<tr onclick="showDefenseDetail('${p}')" style="cursor:pointer;"><td style="color:${rankColor}; font-weight:900;">${rankLabel}</td><td style="color:${getPlayerColor(p)}; font-weight:900; text-decoration:underline;">${p}</td><td style="color:#5D4037;">${defenseStats[p].count}전</td><td style="color:var(--accent); font-weight:900;">${avgRank}위</td></tr>`;
    });
    tbody.innerHTML = html;
}

function closeMemberHistory() {
    const area = document.getElementById('memberHistoryArea');
    area.style.display = 'none';
    const statsCard = document.querySelector('.stats-card');
    if (statsCard) statsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderMemberHistory(name, rank = "") {
    const area = document.getElementById('memberHistoryArea');
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);

    const allPersonal = gameLogs.filter(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return false;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return false;
        const actual = g.ranks.filter(n => n.trim() !== "");
        if (!actual.includes(name)) return false; 
        if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return false; 
        return true;
    }).sort((a, b) => (new Date(b.dateStr) - new Date(a.dateStr)) || ((parseInt(b.round) || 0) - (parseInt(a.round) || 0)));
    
    if (allPersonal.length === 0) { 
        showToastMsg("해당 선수의 기록이 없습니다.");
        return; 
    }
    
    let totalScore = 0; 
    allPersonal.forEach(g => { const actual = g.ranks.filter(n => n.trim() !== ""); totalScore += getEarnedScore(actual.indexOf(name), actual.length); });
    const avg = allPersonal.length > 0 ? (totalScore / allPersonal.length).toFixed(2) : "0.00";
    
    const scoreModal = document.getElementById('player-score-modal'); 
    const scoreContent = document.getElementById('player-score-content');
    
    if (scoreModalTimeout) clearTimeout(scoreModalTimeout); 
    if (hideScoreModalTimeout) clearTimeout(hideScoreModalTimeout);
    if (scoreCountdownInterval) { clearInterval(scoreCountdownInterval); scoreCountdownInterval = null; } 
    
    if(scoreModal && scoreContent) { 
        scoreContent.innerHTML = `<div style="font-size:clamp(45px, 10vw, 55px); margin-bottom:5px; display:block; text-align:center;">${playerThemes[name].emoji}</div>
                                  <div style="display:flex; justify-content:center; align-items:center; font-size:clamp(28px, 8vw, 38px); font-weight:900; color:${getPlayerColor(name)}; margin-bottom: 15px;">${rank ? rank+'위 ' : ''}${name}</div>
                                  <div style="display:block; font-weight:900;">
                                      <div style="background:var(--bg); padding:12px; border-radius:12px; margin-bottom:8px; display:block;">
                                          <div style="font-size:13px; color:var(--sub-text); margin-bottom:4px;">총 승점</div><div style="font-size:22px; color:var(--rank1);">${totalScore}점</div>
                                      </div>
                                      <div style="background:var(--bg); padding:12px; border-radius:12px; margin-bottom:8px; display:block;">
                                          <div style="font-size:13px; color:var(--sub-text); margin-bottom:4px;">참여 경기</div><div style="font-size:22px; color:var(--rank2);">${allPersonal.length}game</div>
                                      </div>
                                      <div style="background:var(--bg); padding:12px; border-radius:12px; margin-bottom:8px; display:block;">
                                          <div style="font-size:13px; color:var(--sub-text); margin-bottom:4px;">평균 승점</div><div style="font-size:22px; color:var(--accent);">${avg}점</div>
                                      </div>
                                  </div>
                                  <div id="score-timer" style="margin-top:15px; font-size:12px; color:var(--sub-text); font-weight:800; text-align:center; display:block;">10초 후 자동으로 닫힙니다.</div>`; 
        scoreModal.style.display = 'flex'; 
        scoreContent.style.animation = 'scaleUpPopup 0.4s forwards'; 
        let sLeft = 10;
        scoreCountdownInterval = setInterval(() => {
            sLeft--; const timerEl = document.getElementById('score-timer');
            if (timerEl) timerEl.innerText = `${sLeft}초 후 자동으로 닫힙니다.`;
            if (sLeft <= 0) { clearInterval(scoreCountdownInterval); closePlayerScoreModal(); }
        }, 1000);
    }

    let filterText = filterVal === 'all' ? '전체' : filterVal + '인';
    let monthText = monthVal ? monthVal : '전체';

    let html = `<div style="font-size:15px; font-weight:900; color:${getPlayerColor(name)}; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; border-bottom:2px dashed ${getPlayerColor(name)}50; padding-bottom:10px;">
                    <div>${playerThemes[name].emoji} ${name} 프로필 <span style="font-size:11px; color:#999;">(${monthText}, ${filterText}, ${gameTypeText})</span></div>
                    <div style="font-size:13px; cursor:pointer;" onclick="closeMemberHistory()">닫기 ✕</div>
                </div>`;
                
    const recent = allPersonal.slice(0, 10); 
    let w10 = 0, l10 = 0; 
    recent.forEach(g => { 
        const actual = g.ranks.filter(n => n.trim() !== ""); 
        if(actual.indexOf(name) === 0) w10++; else if(actual.indexOf(name) === actual.length - 1) l10++; 
    });
    
    let cond = (w10 / recent.length >= 0.3 && l10 / recent.length >= 0.3) ? ["⚡", "도깨비", "var(--rank3)"] : (w10 / recent.length >= 0.3 ? ["☀️", "최상", "var(--rankL)"] : (l10 / recent.length >= 0.3 ? ["🌧️", "비상", "var(--rank1)"] : ["⛅", "보통", "var(--rank2)"]));
    
    html += `<div class="condition-box cond-responsive">
                <div style="flex:1; display:flex; flex-direction:column; cursor:pointer;" onclick="showInfoModal('score')">
                    <div style="font-size:12px; font-weight:900; color:var(--sub-text);">현재 랭킹 티어</div>
                    <div style="font-size:12px; font-weight:900; color:var(--sub-text); margin-top:3px;">(총 ${totalScore}점 / 평균 ${avg}점)</div>
                </div>
                <div style="font-size:14px; font-weight:900; color:${getTier(totalScore).color}; cursor:pointer;" onclick="showInfoModal('tier')">
                    ${getTier(totalScore).icon} ${getTier(totalScore).name}
                </div>
             </div>`;
    
    html += `<div class="condition-box cond-responsive" onclick="showInfoModal('condition')">
                <div style="font-size:12px; flex:1; font-weight:900; color:var(--sub-text);">최근 컨디션 (${recent.length}G)</div>
                <div style="font-size:14px; font-weight:900; color:${cond[2]};">${cond[0]} ${cond[1]}</div>
             </div>`;

    let h2h = {};
    players.forEach(p => { if (p !== name) h2h[p] = { match: 0, win: 0, loss: 0 }; });
    
    allPersonal.forEach(g => {
        const actual = g.ranks.filter(n => n.trim() !== "");
        const myIdx = actual.indexOf(name);
        actual.forEach((p, pIdx) => {
            if (p !== name && h2h[p]) {
                h2h[p].match++;
                if (myIdx < pIdx) h2h[p].win++; 
                else if (myIdx > pIdx) h2h[p].loss++; 
            }
        });
    });

    let validOpponents = Object.keys(h2h).filter(p => h2h[p].match >= 1);
    let nemesis = null; let punchingBag = null;

    if (validOpponents.length > 0) {
        let nemesisList = [...validOpponents].sort((a, b) => (h2h[b].loss / h2h[b].match) - (h2h[a].loss / h2h[a].match) || h2h[b].loss - h2h[a].loss);
        let bagList = [...validOpponents].sort((a, b) => (h2h[b].win / h2h[b].match) - (h2h[a].win / h2h[a].match) || h2h[b].win - h2h[a].win);

        if (nemesisList.length > 0 && h2h[nemesisList[0]].loss > h2h[nemesisList[0]].win) nemesis = nemesisList[0];
        if (bagList.length > 0 && h2h[bagList[0]].win > h2h[bagList[0]].loss) punchingBag = bagList[0];
    }

    let nemesisText = nemesis ? `<span style="color:var(--rankL); font-size:16px; font-weight:900;">${nemesis}</span><br><span style="font-size:11px; color:var(--sub-text); font-weight:800;">승률 ${Math.round((h2h[nemesis].win/h2h[nemesis].match)*100)}%</span>` : `<span style="color:var(--sub-text); font-weight:800; font-size:12px;">천적이 없어!</span>`;
    let bagText = punchingBag ? `<span style="color:var(--rank1); font-size:16px; font-weight:900;">${punchingBag}</span><br><span style="font-size:11px; color:var(--sub-text); font-weight:800;">승률 ${Math.round((h2h[punchingBag].win/h2h[punchingBag].match)*100)}%</span>` : `<span style="color:var(--sub-text); font-weight:800; font-size:12px;">샌드백이 없어!</span>`;

    const spotlightColors = [
        { bg: 'rgba(255, 173, 173, 0.25)', shadow: 'rgba(255, 173, 173, 0.5)', border: '#FFADAD' },
        { bg: 'rgba(255, 214, 165, 0.25)', shadow: 'rgba(255, 214, 165, 0.5)', border: '#FFD6A5' },
        { bg: 'rgba(253, 255, 182, 0.25)', shadow: 'rgba(253, 255, 182, 0.5)', border: '#FDFFB6' },
        { bg: 'rgba(202, 255, 191, 0.25)', shadow: 'rgba(202, 255, 191, 0.5)', border: '#CAFFBF' },
        { bg: 'rgba(155, 246, 255, 0.25)', shadow: 'rgba(155, 246, 255, 0.5)', border: '#9BF6FF' },
        { bg: 'rgba(160, 196, 255, 0.25)', shadow: 'rgba(160, 196, 255, 0.5)', border: '#A0C4FF' },
        { bg: 'rgba(189, 178, 255, 0.25)', shadow: 'rgba(189, 178, 255, 0.5)', border: '#BDB2FF' },
        { bg: 'rgba(255, 198, 255, 0.25)', shadow: 'rgba(255, 198, 255, 0.5)', border: '#FFC6FF' }
    ];
    
    const shuffledColors = [...spotlightColors].sort(() => 0.5 - Math.random());
    const nemColor = shuffledColors[0];
    const bagColor = shuffledColors[1];

    html += `<div style="display: flex; gap: 10px; margin-top: 10px; margin-bottom: 15px;">
                <div class="cond-responsive" onclick="showH2HDetailModal('${name}', 'nemesis')" style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; cursor:pointer; background: ${nemColor.bg}; padding: 15px 5px; border-radius: 14px; border: 2.5px solid ${nemColor.border}; box-shadow: 0 0 10px ${nemColor.border}, 0 0 20px ${nemColor.shadow}, inset 0 0 8px rgba(255,255,255,0.3); backdrop-filter: blur(5px); transition: all 0.4s ease; box-sizing: border-box;">
                    <div style="font-size:12px; font-weight:900; color:var(--sub-text); margin-bottom:8px; text-shadow: 0 0 5px rgba(255,255,255,0.5);">😈 나의 천적 <span style="font-size:9px; opacity:0.6;">(터치)</span></div>
                    <div style="text-align:center; text-shadow: 1px 1px 2px rgba(0,0,0,0.1), 0 0 8px ${nemColor.shadow};">${nemesisText}</div>
                </div>
                <div class="cond-responsive" onclick="showH2HDetailModal('${name}', 'bag')" style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; cursor:pointer; background: ${bagColor.bg}; padding: 15px 5px; border-radius: 14px; border: 2.5px solid ${bagColor.border}; box-shadow: 0 0 10px ${bagColor.border}, 0 0 20px ${bagColor.shadow}, inset 0 0 8px rgba(255,255,255,0.3); backdrop-filter: blur(5px); transition: all 0.4s ease; box-sizing: border-box;">
                    <div style="font-size:12px; font-weight:900; color:var(--sub-text); margin-bottom:8px; text-shadow: 0 0 5px rgba(255,255,255,0.5);">🥊 나의 샌드백 <span style="font-size:9px; opacity:0.6;">(터치)</span></div>
                    <div style="text-align:center; text-shadow: 1px 1px 2px rgba(0,0,0,0.1), 0 0 8px ${bagColor.shadow};">${bagText}</div>
                </div>
             </div>`;
             
    html += `<button id="member-share-btn" class="share-btn-common" style="margin:15px 0;" onclick="shareMemberResult('${name}')">📸 개인 전적 스크린샷 공유</button>`;
    
    recent.forEach(g => { 
        const actual = g.ranks.filter(n => n.trim() !== ""); 
        const rIdx = actual.indexOf(name); 
        const rColor = rIdx === 0 ? 'var(--rank1)' : (rIdx === actual.length - 1 ? 'var(--rankL)' : '#5D4037');
        const rLabel = rIdx === 0 ? '1위🥇' : (rIdx === actual.length - 1 ? '꼴찌💀' : (rIdx + 1) + '위');
        const sameDateGames = gameLogs.filter(x => x.dateStr === g.dateStr);
        const gameNumber = sameDateGames.findIndex(x => x.round === g.round) + 1;
        html += `<div class="history-item"><div style="font-size:14px; color:#5D4037;">${g.dateStr} <span style="font-size:12px; font-weight:900; color:var(--rank1); margin-left:6px;">${gameNumber}G</span></div><div style="font-size:15px; color:${rColor};">${rLabel}</div></div>`; 
    });
    
    area.innerHTML = html; area.style.display = 'block'; area.style.border = `2.5px solid ${getPlayerColor(name)}`; 
    setTimeout(() => { area.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
}
function getCaptureBgColor() { 
    const t = document.documentElement.getAttribute('data-theme') || 'minimal'; 
    if (t === 'minimal') return '#ffffff';
    if (t === 'lounge-gold') return '#11221e';
    if (t === 'navy-glass') return '#0c1631';
    if (t === 'dark' || t === 'navy') return t === 'dark' ? '#1a1d24' : '#0e2040'; 
    if (t === 'yellowgreen') return '#f8fff4'; 
    if (t === 'purple') return '#faf6ff'; 
    if (t === 'green') return '#f4fdf8'; 
    if (t === 'pink') return '#fff6f8'; 
    if (t === 'gray') return '#eef1f5'; 
    return '#fffdf2'; 
}

function shareStatsResult() { captureAndShare('stats-capture-area', 'stats-share-btn', `stats_record.png`, '멤버별 누적 전적', '멤버별 누적 전적 결과입니다!'); }
function shareMemberResult(name) { captureAndShare('memberHistory-capture-area', 'member-share-btn', `${name}_history.png`, `${name}의 전적`, `${name} 선수의 경기 결과입니다!`); }
// [V11.00 패치] 멤버별 승점 순위 / 디펜스 랭킹 스크린샷 공유 독립 함수
function shareScoreRankResult() { captureAndShare('scoreRank-capture-area', 'scoreRank-share-btn', 'score_rank_record.png', '멤버별 승점 순위', '멤버별 승점 순위 결과입니다!'); }
function shareDefenseResult() { captureAndShare('defense-capture-area', 'defense-share-btn', 'defense_rank_record.png', '디펜스 랭킹', '멤버별 디펜스(Defense) 순위 결과입니다!'); }

function changeZoom(v) { 
    document.body.style.zoom = v; 
    if(v === '1.2') document.body.classList.add('zoom-active'); else document.body.classList.remove('zoom-active'); 
}

function showGenseiModal(playerName) {
    const gamesToday = gameLogs.filter(g => g.dateStr === selectedDateStr);
    let victims = [];
    gamesToday.forEach(g => {
        if (g.startOrder && g.startOrder.length > 0) {
            const pIdx = g.startOrder.indexOf(playerName);
            if (pIdx !== -1) {
                const nextP = g.startOrder[(pIdx + 1) % g.startOrder.length];
                const actual = g.ranks.filter(n => n && n.trim() !== "");
                const nextPRankIdx = actual.indexOf(nextP);
                if (nextPRankIdx !== -1) victims.push({ round: g.round, victimName: nextP, victimRank: nextPRankIdx + 1, actual: actual });
            }
        }
    });

    if (victims.length === 0) return;
    let html = `<div style="font-size:40px; margin-bottom:10px; display:block; text-align:center;">😈</div>
                <div style="font-size:18px; font-weight:900; color:var(--text-color); margin-bottom:5px; display:block; text-align:center;">${playerName}의 겐세이 희생양들</div>
                <div style="font-size:14px; font-weight:800; color:var(--sub-text); margin-bottom: 20px; display:block; text-align:center;">[ ${selectedDateStr} ] 뒷주자 성적</div>
                <div style="display:block; font-weight:900;">`;

    victims.forEach((v) => {
        const rankColor = v.victimRank === 1 ? 'var(--rank1)' : (v.victimRank === v.actual.length ? 'var(--rankL)' : 'var(--text-color)');
        const rankLabel = v.victimRank === 1 ? '1위🥇' : (v.victimRank === v.actual.length ? '꼴찌💀' : `${v.victimRank}위`);
        const sameDateGames = gameLogs.filter(x => x.dateStr === selectedDateStr);
        const gameNumber = sameDateGames.findIndex(x => x.round === v.round) + 1;
        html += `<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.4); padding:12px 20px; border-radius:15px; border:1px solid rgba(0,0,0,0.05); box-shadow: inset 1px 1px 3px rgba(255,255,255,0.7); margin-bottom:8px;">
                    <div style="color:var(--sub-text); font-size:12px; font-weight:800; width: 30px; text-align: left;">${gameNumber}G</div>
                    <div style="color:${getPlayerColor(v.victimName)}; font-size:16px; font-weight:900; flex: 1; text-align: center;">${v.victimName}</div>
                    <div style="color:${rankColor}; font-size:16px; font-weight:900; width: 50px; text-align: right;">${rankLabel}</div>
                 </div>`;
    });

    html += `</div>
             <div style="margin-top:15px; font-size:12px; color:var(--sub-text); font-weight:800; display:block; text-align:center;">※ ${playerName} 선수의 바로 다음 순서<br>선수들의 결과입니다.</div>
             <div id="gensei-countdown-text" style="margin-top:15px; font-size:12px; color:#999; font-weight:800; text-align:center; display:block;">10초 후 자동으로 닫힙니다.</div>`;

    const modal = document.getElementById('gensei-modal'); const content = document.getElementById('gensei-modal-content');
    if(!modal || !content) return;
    content.innerHTML = html; modal.style.display = 'flex'; content.style.animation = 'scaleUpPopup 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards';
    if (genseiCountdownInterval) clearInterval(genseiCountdownInterval);
    let gLeft = 10;
    genseiCountdownInterval = setInterval(() => {
        gLeft--; const gCountEl = document.getElementById('gensei-countdown-text');
        if (gCountEl) gCountEl.innerText = `${gLeft}초 후 자동으로 닫힙니다.`;
        if (gLeft <= 0) { clearInterval(genseiCountdownInterval); closeGenseiModal(); }
    }, 1000);
}

function closeGenseiModal() {
    const modal = document.getElementById('gensei-modal'); const content = document.getElementById('gensei-modal-content');
    if (genseiCountdownInterval) { clearInterval(genseiCountdownInterval); genseiCountdownInterval = null; }
    if(!modal || !content) return;
    content.style.animation = 'scaleDownPopup 0.3s ease-in forwards';
    setTimeout(() => { modal.style.display = 'none'; content.style.animation = 'none'; }, 300);
}

function renderTodayMVP() {
    const gamesToday = gameLogs.filter(g => g.dateStr === selectedDateStr); 
    const area = document.getElementById('mvpArea');
    if (gamesToday.length < 1) { area.style.display = 'none'; return; }
    
    let stats = {}; let genseiStats = {};
    gamesToday.forEach(g => { 
        const actual = g.ranks.filter(n => n && n.trim() !== ""); 
        actual.forEach((name, idx) => { 
            if (!stats[name]) stats[name] = { wins: 0, played: 0, lasts: 0 }; 
            stats[name].played++; 
            if (idx === 0) stats[name].wins++; 
            if (idx === actual.length - 1 && actual.length > 1) stats[name].lasts++; 
        }); 
        if (g.startOrder && g.startOrder.length > 0) {
            for (let i = 0; i < g.startOrder.length; i++) {
                const preP = g.startOrder[i]; const nextP = g.startOrder[(i + 1) % g.startOrder.length]; const nextPRankIdx = actual.indexOf(nextP);
                if (nextPRankIdx !== -1) {
                    if (!genseiStats[preP]) genseiStats[preP] = { nextTotalRank: 0, count: 0, allLast: true };
                    genseiStats[preP].nextTotalRank += (nextPRankIdx + 1); genseiStats[preP].count++;
                    if (nextPRankIdx !== actual.length - 1 || actual.length <= 1) genseiStats[preP].allLast = false;
                }
            }
        }
    });
    
    const active = Object.keys(stats); 
    if (active.length === 0) { area.style.display = 'none'; return; }
    
    const winner = active.reduce((a, b) => (stats[a].wins > stats[b].wins ? a : (stats[a].wins === stats[b].wins && stats[a].played < stats[b].played ? a : b)));
    const worker = active.reduce((a, b) => (stats[a].played > stats[b].played ? a : b));
    const survivor = active.reduce((a, b) => { 
        const rA = stats[a].lasts / stats[a].played; const rB = stats[b].lasts / stats[b].played; 
        return rA < rB ? a : (rA === rB && stats[a].played > stats[b].played ? a : b); 
    });

    let genseiMVP = null; let maxAvgNextRank = -1; let genseiDesc = "";
    const genseiCandidates = Object.keys(genseiStats);
    if (genseiCandidates.length > 0) {
        genseiMVP = genseiCandidates.reduce((a, b) => (genseiStats[a].nextTotalRank / genseiStats[a].count) > (genseiStats[b].nextTotalRank / genseiStats[b].count) ? a : b);
        if (genseiStats[genseiMVP].allLast) { genseiDesc = `뒷주자<br>평균 꼴찌`; } else {
            maxAvgNextRank = (genseiStats[genseiMVP].nextTotalRank / genseiStats[genseiMVP].count).toFixed(1);
            genseiDesc = `뒷주자<br>평균 ${maxAvgNextRank}위`;
        }
    }
    
    let html = `<div style="text-align:center; font-weight:900; font-size:14px; color:var(--rank1); margin-bottom:5px;">🏆 오늘의 MVP 분석</div>
                <div class="mvp-badge"><span class="mvp-title">🔥 승부사</span><span class="mvp-player">${winner}</span><span class="mvp-value">${stats[winner].wins}승 / ${stats[winner].played}전</span></div>
                <div class="mvp-badge"><span class="mvp-title">🏃 열정왕</span><span class="mvp-player">${worker}</span><span class="mvp-value">${stats[worker].played}경기</span></div>
                <div class="mvp-badge"><span class="mvp-title">🛡️ 생존자</span><span class="mvp-player">${survivor}</span><span class="mvp-value">꼴찌 단 ${stats[survivor].lasts}회</span></div>`; 
    if (genseiMVP) {
        html += `<div class="mvp-badge" onclick="showGenseiModal('${genseiMVP}')" style="cursor: pointer; border: 1.5px dashed var(--edit);">
                    <span class="mvp-title">😈 겐세이</span><span class="mvp-player" style="color: var(--edit); text-decoration: underline;">${genseiMVP}</span><span class="mvp-value" style="color: var(--edit);">${genseiDesc}</span>
                </div>`;
    }
    area.innerHTML = html; area.style.display = 'flex';
}

/* [수정 코드] */
function renderGameList() {
    const games = gameLogs.filter(g => g.dateStr === selectedDateStr); 
    const area = document.getElementById('dayGameList');
    renderTodayMVP();
    
    if(games.length > 0) { 
        const liveCastHtml = generateDayLiveCastBannerHTML();
        let html = `${liveCastHtml}
                    <div id="record-header-wrap" style="text-align:center; margin:20px 0 10px 0;"><span style="font-size:12px; color:#999; font-weight:800;">DAY'S RECORD</span></div>                    <div style="display:flex; gap:10px; margin-bottom:15px;">
                        <button id="today-share-btn" class="share-btn-common" style="flex:1; margin:0;" onclick="shareTodayResult()">📸 전적 공유</button>
                        <button class="share-btn-common" style="flex:1; margin:0; background: linear-gradient(145deg, #f1c40f, #f39c12); border: 1.5px solid #d35400; color: #fff;" onclick="showTodayReplay()">▶️ 오늘의 복기</button>
                    </div>`; 
                    
        games.forEach((g, idx) => { 
            const names = g.ranks.filter(n => n && n.trim() !== ""); 
            const gType = normalizeGameType(g);
            html += `<div class="game-item" onclick="toggleActionOverlay(this)">
                         <div class="game-info"><span>${getGameTypeBadgeHTML(gType)}${idx+1}G</span><div style="display:inline-flex; align-items:center;">${generateNamesHTML(names)}</div></div>
                         <div class="action-overlay">
                             <div class="overlay-btn btn-detail-p" onclick="event.stopPropagation(); showQuickViewModal('${g.dateStr}', ${g.round})">순서</div>
                             <div class="overlay-btn btn-edit-p" onclick="event.stopPropagation(); enterEditMode(${g.round}, '${names.join(',')}')">수정</div>
                             <div class="overlay-btn btn-del-p" onclick="event.stopPropagation(); deleteGame(${g.round})">삭제</div>
                             <div class="overlay-btn btn-cancel-p" onclick="event.stopPropagation(); closeAllOverlays()">취소</div>
                         </div>
                     </div>`; 
        });
        area.innerHTML = html; 
    } else { area.innerHTML = ""; }
}

function shareTodayResult() { captureAndShare('capture-area', 'today-share-btn', `today_record_${selectedDateStr}.png`, '오늘의 전적', `${selectedDateStr} 경기 결과!`); }
function shareSearchResult() { captureAndShare('search-capture-area', 'search-share-btn', `search_record.png`, '월별 검색 결과', '당구 전적 검색 결과!'); }

function toggleActionOverlay(el) { 
    const overlay = el.querySelector('.action-overlay'); 
    if(!overlay.classList.contains('active')) { document.querySelectorAll('.action-overlay').forEach(o => o.classList.remove('active')); overlay.classList.add('active'); } 
    else { overlay.classList.remove('active'); }
}

function closeAllOverlays() { document.querySelectorAll('.action-overlay').forEach(o => o.classList.remove('active')); }
function enterEditMode(round, rankStr) { 
    editMode = true; editRound = round; 
    const targetGame = gameLogs.find(g => g.dateStr === selectedDateStr && g.round === round);
    currentStartOrder = (targetGame && targetGame.startOrder) ? [...targetGame.startOrder] : [];
    if (targetGame) setSelectedGameType(normalizeGameType(targetGame));
    updateInputFields(rankStr.split(',')); 
    document.getElementById('editBadge').style.display = 'block'; document.getElementById('inputCard').classList.add('edit-active'); 
    const btn = document.getElementById('mainBtn'); btn.innerText = "수정 완료"; btn.classList.add('edit-btn'); 
    document.getElementById('inputArea').scrollIntoView({ behavior: 'smooth', block: 'center' }); 
    closeAllOverlays(); 
}

function cancelEdit() { 
    editMode = false; editRound = null; currentStartOrder = []; 
    document.getElementById('editBadge').style.display = 'none'; document.getElementById('inputCard').classList.remove('edit-active'); 
    const btn = document.getElementById('mainBtn'); btn.innerText = "순위 저장"; btn.classList.remove('edit-btn'); 
    resetPlayerSelection(); updateInputFields(); 
    if (btn) btn.classList.remove('flash-save-active');
}

async function deleteGame(round) { 
    if(!confirm("정말 삭제할거야?")) return; 
    showLoading(true, "삭제 중"); 
    try { await fetch(GAS_URL, { method: 'POST', body: JSON.stringify({ apiKey: API_SECRET_KEY, action: "DELETE", round: round }) }); fetchData(); } 
    catch (e) { showLoading(false); } 
}

function showExitModal() { document.getElementById('exit-modal').style.display = 'flex'; }
function closeExitModal() { document.getElementById('exit-modal').style.display = 'none'; }
function closeAppWindow() { 
    window.close(); 
    setTimeout(() => { 
        document.body.innerHTML = `<div style="background:linear-gradient(135deg, #4a90e2, #9370db); height:100vh; display:flex; flex-direction:column; justify-content:center; align-items:center; color:white; text-align:center; font-family: 'Pretendard', sans-serif;">
                                       <div style="font-size:60px; margin-bottom:20px;">👋</div><div style="font-size:20px; font-weight:900; line-height:1.6;">앱 종료</div><div style="font-size:14px; margin-top:30px; opacity:0.8;">다음에 또 봐!</div>
                                   </div>`; 
        document.body.style.backgroundImage = 'none'; document.body.style.padding = '0'; 
    }, 300); 
}

function showLoading(v, t) { 
    document.getElementById('loadingText').innerText = t; 
    document.getElementById('loading').style.display = v ? 'flex' : 'none'; 
}

function changeMonth(v) { currentViewDate.setMonth(currentViewDate.getMonth() + v); renderCalendar(); }

// [V9.75 신규] 월간 종합 시상식 (Monthly Awards) 로직 - MVP 타이브레이커 추가
function showMonthlyAwards() {
    triggerHaptic(10);
    const monthVal = document.getElementById('awardsMonthBtn')?.value || ""; 
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);

    if (!monthVal) {
        showToastMsg('"월 선택" 버튼을 클릭하여 월을 선택하세요.');
        return;
    }

    let filtered = gameLogs.filter(g => g.dateStr.startsWith(monthVal));
    if (filterVal !== "all") {
        const count = parseInt(filterVal);
        filtered = filtered.filter(g => g.ranks.filter(n => n.trim() !== "").length === count);
    }
    filtered = filtered.filter(g => matchesGameTypeFilter(g, gameTypeVal));

    if (filtered.length === 0) {
        showToastMsg("해당 월의 데이터가 없습니다.");
        return;
    }

    let stats = {};
    players.forEach(p => stats[p] = { played: 0, wins: 0, lasts: 0, comebackWins: 0, defTotalNextRank: 0, defCount: 0, score: 0 });

    filtered.forEach(g => {
        const actual = g.ranks.filter(n => n.trim() !== "");
        actual.forEach((p, idx) => {
            if (stats[p]) {
                stats[p].played++;
                stats[p].score += getEarnedScore(idx, actual.length);
                if (idx === 0) stats[p].wins++;
                if (idx === actual.length - 1 && actual.length > 1) stats[p].lasts++;
            }
        });

        if (g.startOrder && g.startOrder.length > 0) {
            const winner = actual[0];
            const lastStarter = g.startOrder[g.startOrder.length - 1];
            if (actual.length > 1 && winner === lastStarter && stats[winner]) {
                stats[winner].comebackWins++;
            }

            for (let i = 0; i < g.startOrder.length; i++) {
                const preP = g.startOrder[i];
                const nextP = g.startOrder[(i + 1) % g.startOrder.length];
                const nextPRankIdx = actual.indexOf(nextP);
                if (nextPRankIdx !== -1 && stats[preP]) {
                    stats[preP].defTotalNextRank += (nextPRankIdx + 1);
                    stats[preP].defCount++;
                }
            }
        }
    });

    const activePlayers = players.filter(p => stats[p].played > 0);
    if (activePlayers.length === 0) return;

    let mvpKing = "-";
    let mvpAvg = 0;
    if (activePlayers.length > 0) {
        mvpKing = activePlayers.reduce((a, b) => {
            const avgA = stats[a].score / stats[a].played;
            const avgB = stats[b].score / stats[b].played;
            if (avgA !== avgB) return avgA > avgB ? a : b;
            const wrA = stats[a].wins / stats[a].played;
            const wrB = stats[b].wins / stats[b].played;
            if (wrA !== wrB) return wrA > wrB ? a : b;
            return stats[a].wins > stats[b].wins ? a : b;
        });
        mvpAvg = (stats[mvpKing].score / stats[mvpKing].played).toFixed(2);
    }

    let mostWins = 0; let winKing = "-";
    activePlayers.forEach(p => {
        if (stats[p].wins > mostWins) { mostWins = stats[p].wins; winKing = p; }
        else if (stats[p].wins === mostWins && mostWins > 0) {
            if (stats[p].played < stats[winKing]?.played) winKing = p; 
        }
    });

    let mostComebacks = 0; let comebackKing = "-";
    activePlayers.forEach(p => {
        if (stats[p].comebackWins > mostComebacks) { mostComebacks = stats[p].comebackWins; comebackKing = p; }
        else if (stats[p].comebackWins === mostComebacks && mostComebacks > 0) {
            if (stats[p].played < stats[comebackKing]?.played) comebackKing = p;
        }
    });

    let maxDefAvg = -1; let defKing = "-";
    activePlayers.forEach(p => {
        if (stats[p].defCount > 0) {
            const avg = stats[p].defTotalNextRank / stats[p].defCount;
            if (avg > maxDefAvg) { maxDefAvg = avg; defKing = p; }
        }
    });

    let mostLasts = 0; let lastKing = "-";
    activePlayers.forEach(p => {
        if (stats[p].lasts > mostLasts) { mostLasts = stats[p].lasts; lastKing = p; }
        else if (stats[p].lasts === mostLasts && mostLasts > 0) {
            if (stats[p].played > stats[lastKing]?.played) lastKing = p; 
        }
    });

    const modal = document.getElementById('awards-modal');
    const content = document.getElementById('awards-content');

    let countText = filterVal === "all" ? "전체" : filterVal + "인";
    
    content.innerHTML = `
        <div class="replay-card" style="cursor:pointer; position:relative; overflow:hidden;" onclick="closeAwardsModal()">
            <div style="position:absolute; top:-20px; left:-20px; font-size:100px; opacity:0.1; transform:rotate(-15deg);">🏆</div>
            <div class="replay-header" style="font-size:16px; color:#ffeb3b; text-shadow:0 0 10px rgba(255,235,59,0.5);">🏆 MONTHLY AWARDS</div>
            <div style="font-size:22px; font-weight:900; color:#fff; margin-bottom:5px;">[ ${monthVal} ]</div>
            <div style="font-size:12px; color:#b0bec5; font-weight:800; margin-bottom:20px;">(${monthVal}, ${countText}, ${gameTypeText})</div>
            
            <div class="replay-row" style="flex-direction:column; align-items:flex-start; text-align:left; background:rgba(155,89,182,0.1); border-color:rgba(155,89,182,0.3);">
                <div style="font-size:12px; color:#e040fb; font-weight:900; margin-bottom:5px;">👑 이달의 MVP (최고 승점)</div>
                <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                    <div style="font-size:20px; font-weight:900; color:#fff;">${mvpKing !== "-" ? mvpKing : "해당자 없음"}</div>
                    <div style="font-size:14px; font-weight:900; color:#e040fb;">${mvpAvg > 0 ? '평균 ' + mvpAvg + '점' : '-'}</div>
                </div>
            </div>

            <div class="replay-row" style="flex-direction:column; align-items:flex-start; text-align:left; background:rgba(255,215,0,0.1); border-color:rgba(255,215,0,0.3);">
                <div style="font-size:12px; color:#ffd600; font-weight:900; margin-bottom:5px;">🥇 무적의 1위왕 (최다 1위)</div>
                <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                    <div style="font-size:20px; font-weight:900; color:#fff;">${winKing !== "-" ? winKing : "해당자 없음"}</div>
                    <div style="font-size:14px; font-weight:900; color:#ffd600;">${mostWins > 0 ? mostWins + '회' : '-'}</div>
                </div>
            </div>

            <div class="replay-row" style="flex-direction:column; align-items:flex-start; text-align:left; background:rgba(0,229,255,0.1); border-color:rgba(0,229,255,0.3);">
                <div style="font-size:12px; color:#18ffff; font-weight:900; margin-bottom:5px;">⚡ 역전의 명수 (말구 출발 1위)</div>
                <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                    <div style="font-size:20px; font-weight:900; color:#fff;">${comebackKing !== "-" ? comebackKing : "해당자 없음"}</div>
                    <div style="font-size:14px; font-weight:900; color:#18ffff;">${mostComebacks > 0 ? mostComebacks + '회' : '-'}</div>
                </div>
            </div>

            <div class="replay-row" style="flex-direction:column; align-items:flex-start; text-align:left; background:rgba(129,199,132,0.1); border-color:rgba(129,199,132,0.3);">
                <div style="font-size:12px; color:#81c784; font-weight:900; margin-bottom:5px;">🛡️ 인간 방어벽 (디펜스 1위)</div>
                <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                    <div style="font-size:20px; font-weight:900; color:#fff;">${defKing !== "-" ? defKing : "해당자 없음"}</div>
                    <div style="font-size:14px; font-weight:900; color:#81c784;">${maxDefAvg > 0 ? '평균 ' + maxDefAvg.toFixed(1) + '위' : '-'}</div>
                </div>
            </div>

            <div class="replay-row" style="flex-direction:column; align-items:flex-start; text-align:left; background:rgba(255,138,128,0.1); border-color:rgba(255,138,128,0.3);">
                <div style="font-size:12px; color:#ff8a80; font-weight:900; margin-bottom:5px;">💸 당구장 물주 (최다 꼴찌)</div>
                <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                    <div style="font-size:20px; font-weight:900; color:#fff;">${lastKing !== "-" ? lastKing : "해당자 없음"}</div>
                    <div style="font-size:14px; font-weight:900; color:#ff8a80;">${mostLasts > 0 ? mostLasts + '회' : '-'}</div>
                </div>
            </div>
            
            <div id="awards-timer" style="margin-top:20px; font-size:11px; color:#90caf9; font-weight:800; opacity:0.8;">10초 후 자동으로 닫힙니다.</div>
            <button id="awards-share-btn" class="share-btn-common" style="margin-top:15px; background:linear-gradient(145deg, #f1c40f, #f39c12); color:#fff; border:1.5px solid #d35400; font-size:14px; padding:15px !important;" onclick="event.stopPropagation(); shareMonthlyAwards('${monthVal}')">📸 하이라이트 결과 공유</button>
        </div>
    `;
    modal.style.display = 'flex';
    
    if (awardsCountdownInterval) clearInterval(awardsCountdownInterval);
    let timeLeft = 10;
    awardsCountdownInterval = setInterval(() => {
        timeLeft--;
        const timerEl = document.getElementById('awards-timer');
        if (timerEl) timerEl.innerText = `${timeLeft}초 후 자동으로 닫힙니다.`;
        if (timeLeft <= 0) {
            clearInterval(awardsCountdownInterval);
            closeAwardsModal();
        }
    }, 1000);
}

function closeAwardsModal() {
    if (awardsCountdownInterval) { clearInterval(awardsCountdownInterval); awardsCountdownInterval = null; }
    const modal = document.getElementById('awards-modal');
    if (modal) modal.style.display = 'none';
}

function shareMonthlyAwards(monthVal) {
    captureAndShare('awards-content', 'awards-share-btn', `monthly_awards_${monthVal}.png`, '월간 종합 하이라이트', `${monthVal} 월간 종합 하이라이트 결과입니다!`);
}

function analyzeStrategy() {
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const stratLabelEl = document.getElementById('strategyFilterLabel');
    if (stratLabelEl) stratLabelEl.innerText = `(${monthVal || "전체"}, ${filterVal === "all" ? "전체" : filterVal + "인"}, ${gameTypeText})`;

    const player = document.getElementById('strategyPlayer').value;
    const area = document.getElementById('strategyResultArea'); const shareBtn = document.getElementById('strategy-share-btn');
    if (!player) { area.style.display = 'none'; if (shareBtn) shareBtn.style.display = 'none'; return; }

    let stats = {}; 

    gameLogs.forEach(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        if (g.startOrder && g.startOrder.includes(player)) {
            const actual = g.ranks.filter(n => n && n.trim() !== "");
            if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
            const order = g.startOrder; const myOrderIdx = order.indexOf(player);
            const prevP = order[(myOrderIdx - 1 + order.length) % order.length];
            const myRankIdx = actual.indexOf(player);
            if (myRankIdx !== -1) {
                if (!stats[prevP]) stats[prevP] = { games: 0, totalRank: 0, wins: 0, lasts: 0 };
                stats[prevP].games++; stats[prevP].totalRank += (myRankIdx + 1);
                if (myRankIdx === 0) stats[prevP].wins++;
                if (myRankIdx === actual.length - 1 && actual.length > 1) stats[prevP].lasts++;
            }
        }
    });

    const targets = Object.keys(stats).sort((a, b) => (stats[a].totalRank / stats[a].games) - (stats[b].totalRank / stats[b].games));
    if (targets.length === 0) {
        area.innerHTML = `<div style="text-align:center; padding:20px; color:var(--sub-text); font-weight:800;">분석 가능한 데이터가 없습니다.</div>`;
        area.style.display = 'block'; if (shareBtn) shareBtn.style.display = 'none'; return;
    }

    const strategyAvgValues = targets.map(t => parseFloat((stats[t].totalRank / stats[t].games).toFixed(1)));
    const bestStrategyAvg = Math.min(...strategyAvgValues);
    const worstStrategyAvg = Math.max(...strategyAvgValues);

    let html = `<div style="text-align:center; font-size:13px; color:var(--sub-text); font-weight:800; margin-bottom:15px;">[ ${player} ] 선수가 다음 선수들의 <b>뒤에서</b> 기록한 성적</div>`;
    targets.forEach(t => {
        const s = stats[t]; const avg = (s.totalRank / s.games).toFixed(1);
        const avgNum = parseFloat(avg);
        let avgColor = "var(--text-color)";
        if (bestStrategyAvg !== worstStrategyAvg) {
            if (avgNum === bestStrategyAvg) avgColor = "var(--rank1)";
            else if (avgNum === worstStrategyAvg) avgColor = "var(--rankL)";
        }
        const winP = Math.round((s.wins / s.games) * 100); const lastP = Math.round((s.lasts / s.games) * 100); const otherP = 100 - winP - lastP; 
        html += `<div style="background:var(--bg); border:1px solid rgba(0,0,0,0.05); padding:15px; border-radius:12px; margin-bottom:10px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <div style="font-size:15px; font-weight:800; color:var(--sub-text);">앞 순서: <span style="font-size:19px; font-weight:900; color:${getPlayerColor(t)};">${t}</span> <span style="font-size:14px; font-weight:900; color:var(--accent); margin-left:4px;">${s.games}G</span></div>
                        <div style="font-size:15px; font-weight:800; color:var(--text-color);">${player}의 성적: <span style="color:${avgColor}; font-weight:900;">평균 ${avg}위</span></div>
                    </div>
                    <div style="display:flex; gap:6px;">
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;"><div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">1위 확률</div><div style="font-size:15px; font-weight:900; color:var(--rank1);">${winP}%, <span style="font-size:12px; color:var(--sub-text);">${s.wins}회</span></div></div>
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;"><div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">기타 확률</div><div style="font-size:15px; font-weight:900; color:var(--rank2);">${otherP}%, <span style="font-size:12px; color:var(--sub-text);">${s.games - s.wins - s.lasts}회</span></div></div>
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;"><div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">꼴찌 확률</div><div style="font-size:15px; font-weight:900; color:var(--rankL);">${lastP}%, <span style="font-size:12px; color:var(--sub-text);">${s.lasts}회</span></div></div>
                    </div>
                 </div>`;
    });
    area.innerHTML = html; area.style.display = 'block'; if (shareBtn) shareBtn.style.display = 'block';
    setTimeout(() => { area.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
}

function shareStrategyResult() { const player = document.getElementById('strategyPlayer').value; captureAndShare('strategy-capture-area', 'strategy-share-btn', `strategy_${player}.png`, '상성 분석', `${player} 선수의 상성 분석 결과입니다!`); }

function analyzeOrderStats() {
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const orderLabelEl = document.getElementById('orderStatsFilterLabel');
    if (orderLabelEl) orderLabelEl.innerText = `(${monthVal || "전체"}, ${filterVal === "all" ? "전체" : filterVal + "인"}, ${gameTypeText})`;

    const player = document.getElementById('orderStatsPlayer').value;
    const area = document.getElementById('orderStatsResultArea'); 
    const shareBtn = document.getElementById('orderStats-share-btn');
    if (!player) { area.style.display = 'none'; if (shareBtn) shareBtn.style.display = 'none'; return; }
    
    let stats = {
        '초구(1번)': { games: 0, totalRank: 0, wins: 0, lasts: 0 },
        '2번': { games: 0, totalRank: 0, wins: 0, lasts: 0 },
        '3번': { games: 0, totalRank: 0, wins: 0, lasts: 0 },
        '4번': { games: 0, totalRank: 0, wins: 0, lasts: 0 },
        '말구': { games: 0, totalRank: 0, wins: 0, lasts: 0 }
    };
    let hasData = false;

    gameLogs.forEach(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        if (g.startOrder && g.startOrder.includes(player)) {
            const actual = g.ranks.filter(n => n && n.trim() !== "");
            if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
            
            const myOrderIdx = g.startOrder.indexOf(player);
            const totalPlayers = g.startOrder.length;
            
            let orderType = "";
            if (myOrderIdx === 0) orderType = '초구(1번)';
            else if (myOrderIdx === totalPlayers - 1 && totalPlayers > 1) orderType = '말구';
            else if (myOrderIdx === 1) orderType = '2번';
            else if (myOrderIdx === 2) orderType = '3번';
            else if (myOrderIdx === 3) orderType = '4번';
            
            if (!orderType || !stats[orderType]) return; 

            const myRankIdx = actual.indexOf(player);
            if (myRankIdx !== -1) {
                hasData = true;
                stats[orderType].games++;
                stats[orderType].totalRank += (myRankIdx + 1);
                if (myRankIdx === 0) stats[orderType].wins++;
                if (myRankIdx === actual.length - 1 && actual.length > 1) stats[orderType].lasts++;
            }
        }
    });

    if (!hasData) {
        area.innerHTML = `<div style="text-align:center; padding:20px; color:var(--sub-text); font-weight:800;">분석 가능한 데이터가 없습니다.</div>`;
        area.style.display = 'block'; if (shareBtn) shareBtn.style.display = 'none'; return;
    }

    const orderKeys = ['초구(1번)', '2번', '3번', '4번', '말구'];
    const validOrderAvgValues = orderKeys
        .filter(k => stats[k].games > 0)
        .map(k => parseFloat((stats[k].totalRank / stats[k].games).toFixed(1)));
    const bestOrderAvg = Math.min(...validOrderAvgValues);
    const worstOrderAvg = Math.max(...validOrderAvgValues);

    let html = `<div style="text-align:center; font-size:13px; color:var(--sub-text); font-weight:800; margin-bottom:15px;">[ ${player} ] 선수가 특정 <b>순번</b>일 때 기록한 성적</div>`;
    
    orderKeys.forEach(t => {
        const s = stats[t];
        if (s.games === 0) return; 
        
        const avg = (s.totalRank / s.games).toFixed(1);
        const avgNum = parseFloat(avg);
        let avgColor = "var(--text-color)";
        if (bestOrderAvg !== worstOrderAvg) {
            if (avgNum === bestOrderAvg) avgColor = "var(--rank1)";
            else if (avgNum === worstOrderAvg) avgColor = "var(--rankL)";
        }
        const winP = Math.round((s.wins / s.games) * 100); 
        const lastP = Math.round((s.lasts / s.games) * 100); 
        const otherP = 100 - winP - lastP; 
        
        let orderColor = "var(--text-color)";
        if (t === '초구(1번)') orderColor = "var(--rank1)";
        if (t === '말구') orderColor = "var(--rankL)";
        
        html += `<div style="background:var(--bg); border:1px solid rgba(0,0,0,0.05); padding:15px; border-radius:12px; margin-bottom:10px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <div style="font-size:15px; font-weight:800; color:var(--sub-text);">순서: <span style="font-size:19px; font-weight:900; color:${orderColor};">${t}</span> <span style="font-size:14px; font-weight:900; color:var(--accent); margin-left:4px;">${s.games}G</span></div>
                        <div style="font-size:15px; font-weight:900; color:${avgColor};">평균 ${avg}위</div>
                    </div>
                    <div style="display:flex; gap:6px;">
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;"><div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">1위 확률</div><div style="font-size:15px; font-weight:900; color:var(--rank1);">${winP}%, <span style="font-size:12px; color:var(--sub-text);">${s.wins}회</span></div></div>
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;"><div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">기타 확률</div><div style="font-size:15px; font-weight:900; color:var(--rank2);">${otherP}%, <span style="font-size:12px; color:var(--sub-text);">${s.games - s.wins - s.lasts}회</span></div></div>
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;"><div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">꼴찌 확률</div><div style="font-size:15px; font-weight:900; color:var(--rankL);">${lastP}%, <span style="font-size:12px; color:var(--sub-text);">${s.lasts}회</span></div></div>
                    </div>
                 </div>`;
    });
    area.innerHTML = html; area.style.display = 'block'; if (shareBtn) shareBtn.style.display = 'block';
    setTimeout(() => { area.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
}

function shareOrderStatsResult() { const player = document.getElementById('orderStatsPlayer').value; captureAndShare('orderStats-capture-area', 'orderStats-share-btn', `order_stats_${player}.png`, '순번별 성적 분석', `${player} 선수의 순번별 성적 분석 결과입니다!`); }

function showToastMsg(msg) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.innerText = msg;
    toast.style.display = 'block'; 
    toast.style.zIndex = '999999';
    void toast.offsetWidth; 
    toast.classList.add('show');
    
    if (globalToastTimeout) clearTimeout(globalToastTimeout);
    
    globalToastTimeout = setTimeout(() => {
        toast.classList.remove('show');
        toast.style.display = 'none';
    }, 3000);
}

function confirmReset(step) {
    const btnWrap = document.getElementById('resetSteps');
    if (!btnWrap) return;
    const cancelBtn = `<button class="save-btn" style="background:#bdc3c7; color:#444; margin-top:10px; width:100%; box-shadow: none;" onclick="cancelReset()">아니, 취소할게 (데이터 유지)</button>`;

    if (step === 1) {
        triggerHaptic(10);
        btnWrap.innerHTML = `<button class="reset-btn" style="background: linear-gradient(145deg, #f39c12, #e67e22);" onclick="confirmReset(2)">⚠️ 진짜 초기화 할거야? (1/3)</button>${cancelBtn}`;
    } else if (step === 2) {
        triggerHaptic(20);
        btnWrap.innerHTML = `<button class="reset-btn" style="background: linear-gradient(145deg, #e74c3c, #c0392b);" onclick="confirmReset(3)">🚨 진심이지? 절대 복구 안돼! (2/3)</button>${cancelBtn}`;
    } else if (step === 3) {
        triggerHaptic(30);
        btnWrap.innerHTML = `<button class="reset-btn" style="background: #000000; color:#fff;" onclick="confirmReset(4)">💀 마지막 경고: 데이터 영구 소각 (3/3)</button>${cancelBtn}`;
    } else if (step === 4) {
        triggerHaptic([20, 30, 20]);
        executeReset();
    }
}

function cancelReset() {
    const btnWrap = document.getElementById('resetSteps');
    if (btnWrap) btnWrap.innerHTML = `<button class="reset-btn" onclick="confirmReset(1)">⚠️ 모든 데이터 초기화 (복구 불가)</button>`;
}

async function executeReset() {
    showLoading(true, "모든 데이터 소각 중...");
    try {
        const response = await fetch(GAS_URL, { method: 'POST', body: JSON.stringify({ apiKey: API_SECRET_KEY, action: "RESET" }) });
        if (response.ok) {
            gameLogs = []; renderAll(); alert("모든 데이터가 영구적으로 초기화되었습니다.");
        } else { throw new Error("Reset Failed"); }
    } catch (e) {
        alert("서버 통신 오류로 초기화에 실패했습니다.");
    } finally {
        showLoading(false); cancelReset();
    }
}

window.onload = () => { 
    try {
        function applyHighlight(instance) {
            if (!instance || !instance.calendarContainer) return;
            const year = instance.currentYear;
            const monthEls = instance.calendarContainer.querySelectorAll('.flatpickr-monthSelect-month');
            monthEls.forEach((el, index) => {
                const monthStr = String(index + 1).padStart(2, '0');
                const targetPrefix = `${year}-${monthStr}`;
                const hasRecord = gameLogs.some(g => g.dateStr.startsWith(targetPrefix));
                if (hasRecord) {
                    if (!el.classList.contains('selected')) { el.style.backgroundColor = '#5D4037'; el.style.color = '#ffffff'; } 
                    else { el.style.backgroundColor = ''; el.style.color = ''; }
                } else { el.style.backgroundColor = ''; el.style.color = ''; }
            });
        }

        searchFlatpickr = flatpickr("#searchDateRange", { 
            plugins: [new monthSelectPlugin({shorthand: true, dateFormat: "Y-m", altFormat: "Y-m"})], 
            locale: "ko", disableMobile: true,
            onReady: function(selectedDates, dateStr, instance) {
                const clearBtnWrap = document.createElement("div"); clearBtnWrap.style.padding = "0 10px 10px 10px";
                clearBtnWrap.innerHTML = "<button type='button' style='width:100%; padding:10px; background:var(--edit); color:white; border:none; border-radius:8px; font-weight:900; font-size:13px; cursor:pointer; box-shadow:0 4px 6px rgba(0,0,0,0.1);'>전체 기간으로 리셋</button>";
                clearBtnWrap.onclick = function() { 
                    instance.clear(); 
                    instance.close(); 
                    document.getElementById('searchDateRange').value = "전체 기간";
                    const playerInput = document.getElementById('searchPlayer');
                    if (playerInput && playerInput.value) {
                        searchRecords();
                    }
                };
                instance.calendarContainer.appendChild(clearBtnWrap); applyHighlight(instance);
            },
            onOpen: function(selectedDates, dateStr, instance) { applyHighlight(instance); },
            onYearChange: function(selectedDates, dateStr, instance) { setTimeout(() => applyHighlight(instance), 50); },
            onChange: function(selectedDates, dateStr, instance) {
                applyHighlight(instance);
                if (dateStr) {
                    const hasRecord = gameLogs.some(g => g.dateStr.startsWith(dateStr));
                    if (!hasRecord) showToastMsg("게임 기록 없음");
                }
            }
        });

        flatpickr("#statsFilterMonth", { 
            plugins: [new monthSelectPlugin({shorthand: true, dateFormat: "Y-m", altFormat: "Y-m"})], 
            locale: "ko", disableMobile: true,
            onReady: function(selectedDates, dateStr, instance) {
                const clearBtnWrap = document.createElement("div"); clearBtnWrap.style.padding = "0 10px 10px 10px";
                clearBtnWrap.innerHTML = "<button type='button' style='width:100%; padding:10px; background:var(--edit); color:white; border:none; border-radius:8px; font-weight:900; font-size:13px; cursor:pointer; box-shadow:0 4px 6px rgba(0,0,0,0.1);'>전체 기간으로 리셋</button>";
                clearBtnWrap.onclick = function() { instance.clear(); instance.close(); onFilterChange(); };
                instance.calendarContainer.appendChild(clearBtnWrap); applyHighlight(instance); 
            },
            onOpen: function(selectedDates, dateStr, instance) { applyHighlight(instance); },
            onYearChange: function(selectedDates, dateStr, instance) { setTimeout(() => applyHighlight(instance), 50); },
            onChange: function(selectedDates, dateStr, instance) {
                applyHighlight(instance); onFilterChange(); 
                if (dateStr) {
                    const hasRecord = gameLogs.some(g => g.dateStr.startsWith(dateStr));
                    if (!hasRecord) showToastMsg("게임 기록 없음");
                }
            }
        });

        awardsFlatpickr = flatpickr("#awardsMonthBtn", { 
            plugins: [new monthSelectPlugin({shorthand: true, dateFormat: "Y-m", altFormat: "Y-m"})], 
            locale: "ko", disableMobile: true,
            onReady: function(selectedDates, dateStr, instance) {
                applyHighlight(instance);
            },
            onOpen: function(selectedDates, dateStr, instance) { applyHighlight(instance); },
            onYearChange: function(selectedDates, dateStr, instance) { setTimeout(() => applyHighlight(instance), 50); },
            onChange: function(selectedDates, dateStr, instance) {
                applyHighlight(instance);
            }
        });

    } catch(e) { console.error("Flatpickr initialization failed", e); }
    
    const themeSelectEl = document.getElementById('themeSelect');
    const storedTheme = localStorage.getItem('appTheme');
    const validThemes = themeSelectEl ? Array.from(themeSelectEl.options).map(o => o.value) : ['minimal'];
    const savedTheme = (storedTheme && validThemes.includes(storedTheme)) ? storedTheme : 'minimal';
    document.documentElement.setAttribute('data-theme', savedTheme); 
    if (themeSelectEl) themeSelectEl.value = savedTheme;
    syncStatsFilterLabels();
    
    setTimeout(() => { 
        const ws = document.getElementById('welcome-screen'); 
        if(ws) { ws.style.opacity = '0'; setTimeout(() => { ws.style.display = 'none'; }, 800); } 
        showLastGameResult(); 
    }, 3000);

    setTimeout(() => playSystemSound('pop'), 3500); 
    
    updateInputFields(); setDefaultSearchDates(); fetchData(); 
};
document.addEventListener('click', (e) => { if(!e.target.closest('.game-item')) closeAllOverlays(); });

function showH2HDetailModal(playerName, type) {
    triggerHaptic(10);
    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();

    const allPersonal = gameLogs.filter(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return false; 
        if (!matchesGameTypeFilter(g, gameTypeVal)) return false;
        const actual = g.ranks.filter(n => n.trim() !== "");
        if (!actual.includes(playerName)) return false; 
        if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return false; 
        return true;
    });
    
    let h2h = {};
    players.forEach(p => { if (p !== playerName) h2h[p] = { match: 0, win: 0, loss: 0 }; });
    
    allPersonal.forEach(g => {
        const actual = g.ranks.filter(n => n.trim() !== "");
        const myIdx = actual.indexOf(playerName);
        actual.forEach((p, pIdx) => {
            if (p !== playerName && h2h[p]) {
                h2h[p].match++;
                if (myIdx < pIdx) h2h[p].win++; 
                else if (myIdx > pIdx) h2h[p].loss++; 
            }
        });
    });

    let opponentList = [];
    players.forEach(p => {
        if (p === playerName) return;
        const s = h2h[p];
        const winRate = s.match > 0 ? Math.round((s.win / s.match) * 100) : -1;
        opponentList.push({ name: p, stats: s, winRate: winRate });
    });

    opponentList.sort((a, b) => {
        if (a.stats.match === 0 && b.stats.match > 0) return 1;
        if (b.stats.match === 0 && a.stats.match > 0) return -1;
        if (a.stats.match === 0 && b.stats.match === 0) return 0;
        if (type === 'nemesis') { return a.winRate - b.winRate || b.stats.loss - a.stats.loss; } 
        else { return b.winRate - a.winRate || b.stats.win - a.stats.win; }
    });

    let html = `<div style="display: flex; flex-direction: column; gap: 10px; width: 100%; color: #333; margin-top:5px;">`;
    
    opponentList.forEach(item => {
        const p = item.name;
        const s = item.stats;
        
        if (s.match === 0) {
            html += `<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(0,0,0,0.03); padding:12px 15px; border-radius:12px;">
                        <span style="font-weight:900; font-size:15px; color:${getPlayerColor(p)}">${playerThemes[p].emoji} ${p}</span>
                        <span style="font-size:12px; font-weight:800; color:#999;">해당 조건 전적 없음</span>
                     </div>`;
        } else {
            const winRate = item.winRate;
            let rateColor = '#795548'; 
            if (winRate > 50) rateColor = '#1A237E'; 
            else if (winRate < 50) rateColor = '#e74c3c'; 
            
            html += `<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(0,0,0,0.03); padding:12px 15px; border-radius:12px; border:1px solid rgba(0,0,0,0.02);">
                        <span style="font-weight:900; font-size:16px; color:${getPlayerColor(p)}">${playerThemes[p].emoji} ${p}</span>
                        <span style="font-weight:900; color:${rateColor}; font-size:15px; text-align:right;">
                            승률 ${winRate}% <br>
                            <span style="font-size:11px; color:#666; font-weight:800; display:block; margin-top:2px;">(${s.match}전 ${s.win}승 ${s.loss}패)</span>
                        </span>
                     </div>`;
        }
    });
    html += `</div>`;
    
    const titleEl = document.getElementById('info-modal-title');
    const descEl = document.getElementById('info-modal-desc');
    document.getElementById('info-modal-icon').innerHTML = "⚔️";
    
    let monthText = monthVal ? `, ${monthVal}월` : '';
    let countText = filterVal === 'all' ? '' : `, ${filterVal}인`;
    const suffix = type === 'nemesis' ? '천적 순' : '샌드백 순';
    
    titleEl.innerHTML = `${playerName}의 상성 분석 <br><span style="font-size:12px; color:var(--sub-text); margin-top:5px; display:block;">(${suffix}${monthText}${countText})</span>`;
    descEl.innerHTML = html;
    
    const currentAppTheme = document.documentElement.getAttribute('data-theme');
    if (currentAppTheme === 'dark' || currentAppTheme === 'navy') { titleEl.style.setProperty('color', '#2980b9', 'important'); } 
    else { titleEl.style.removeProperty('color'); titleEl.style.color = 'var(--rank1)'; }
    
    if (infoModalCountdownInterval) { clearInterval(infoModalCountdownInterval); infoModalCountdownInterval = null; }
    if (dashInfoCountdownInterval) { clearInterval(dashInfoCountdownInterval); dashInfoCountdownInterval = null; }
    const timerEl = document.getElementById('dash-info-timer'); if (timerEl) timerEl.remove();
    setInfoModalShareTarget(null);
    document.getElementById('info-modal').style.display = 'flex';
}

function showQuickViewModal(dateStr, round) {
    triggerHaptic(10);
    const targetGame = gameLogs.find(g => g.dateStr === dateStr && g.round === round);
    if (!targetGame) { showToastMsg("데이터 없음"); return; }
    if (!targetGame.startOrder || targetGame.startOrder.length === 0) { showToastMsg("저장된 순서 정보가 없습니다."); return; }
    
    const startOrder = targetGame.startOrder;
    const actualRanks = targetGame.ranks.filter(n => n && n.trim() !== ""); 
    const sameDateGames = gameLogs.filter(x => x.dateStr === dateStr);
    const gameNumber = sameDateGames.findIndex(x => x.round === round) + 1;
    
    let html = `<div style="font-size:40px; margin-bottom:10px; display:block; text-align:center;">🎯</div>
                <div style="font-size:18px; font-weight:900; color:var(--text-color); margin-bottom:5px; display:block; text-align:center;">${dateStr}</div>
                <div style="font-size:14px; font-weight:800; color:var(--sub-text); margin-bottom: 20px; display:block; text-align:center;">[ ${getGameTypeBadgeHTML(normalizeGameType(targetGame))}${gameNumber}G 초구 및 순서와 순위 ]</div>
                <div style="display:block; font-weight:900;">`;
    
    startOrder.forEach((name, i) => {
        const orderLabel = (i === 0) ? "1번 (초구)🎱" : `${i + 1}번`;
        const orderColor = (i === 0) ? 'var(--rank1)' : 'var(--text-color)';
        const rankIdx = actualRanks.indexOf(name);
        let finalRankLabel = ""; let finalRankColor = "var(--sub-text)"; 
        if (rankIdx !== -1) {
            if (rankIdx === 0) { finalRankLabel = "(1위)"; finalRankColor = "var(--rank1)"; } 
            else if (rankIdx === actualRanks.length - 1 && actualRanks.length > 1) { finalRankLabel = "(꼴찌)"; finalRankColor = "var(--rankL)"; } 
            else { finalRankLabel = `(${rankIdx + 1}위)`; }
        }
        html += `<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.4); padding:12px 20px; border-radius:15px; border:1px solid rgba(0,0,0,0.05); box-shadow: inset 1px 1px 3px rgba(255,255,255,0.7); margin-bottom:8px;">
                    <div style="color:${orderColor}; font-size:${i === 0 ? '16px' : '14px'}; font-weight:${i === 0 ? '900' : '800'};">${orderLabel}</div>
                    <div style="color:${orderColor}; font-size:${i === 0 ? '22px' : '16px'}; font-weight:${i === 0 ? '900' : '800'}; text-align:right;">
                        ${name} <span style="font-size:14px; font-weight:900; color:${finalRankColor}; margin-left:6px; letter-spacing:-0.5px;">${finalRankLabel}</span>
                    </div>
                 </div>`;
    });
    
    html += `</div><button class="save-btn" style="background:#bdc3c7; margin-top:15px; color:#444; width:100%; box-shadow:none;" onclick="closeQuickViewModal()">닫기</button>`;
    
    const modal = document.getElementById('quick-view-modal'); const content = document.getElementById('quick-view-content');
    content.innerHTML = html; modal.style.display = 'flex'; 
    content.style.animation = 'scaleUpPopup 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards';
    closeAllOverlays(); 
}

function closeQuickViewModal() {
    const modal = document.getElementById('quick-view-modal'); const content = document.getElementById('quick-view-content');
    if(!modal || !content) return;
    content.style.animation = 'scaleDownPopup 0.3s ease-in forwards';
    setTimeout(() => { modal.style.display = 'none'; content.style.animation = 'none'; }, 300);
}

function showTodayReplay() {
    triggerHaptic(10);
    const games = gameLogs.filter(g => g.dateStr === selectedDateStr);
    if (games.length === 0) return showToastMsg("복기할 데이터가 없습니다.");
    const validGames = games.filter(g => g.startOrder && g.startOrder.length > 0);
    if (validGames.length === 0) return showToastMsg("이전 기록은 복기를 지원하지 않습니다.");
    validGames.sort((a, b) => parseInt(a.round) - parseInt(b.round));

    const modal = document.getElementById('replay-modal'); const content = document.getElementById('replay-content');
    modal.style.display = 'flex';
    let currentIndex = 0; if (replayInterval) clearInterval(replayInterval);

    function renderStep() {
        if (currentIndex >= validGames.length) {
            if (replayInterval) clearInterval(replayInterval);
            content.innerHTML = `<div class="replay-card" style="cursor:pointer;" onclick="closeReplayModal()"><div style="font-size:50px; margin-bottom:20px;">🏁</div><div style="font-size:20px; font-weight:900; margin-bottom:20px; color:#fff;">오늘의 복기 종료!</div><div style="font-size:12px; color:#b0bec5; font-weight:800; margin-bottom:20px;">(화면을 터치하면 닫힙니다.)</div><button class="save-btn" style="background:#bdc3c7; color:#444;" onclick="event.stopPropagation(); closeReplayModal()">닫기</button></div>`;
            return;
        }
        const g = validGames[currentIndex]; const actualRanks = g.ranks.filter(n => n && n.trim() !== "");
        const firstP = g.startOrder[0]; const winnerP = actualRanks[0]; const loserP = actualRanks[actualRanks.length - 1];
        
        content.innerHTML = `<div class="replay-card" style="cursor:pointer;" onclick="skipToNextReplay()"><div class="replay-header">DAY'S REPLAY - ${selectedDateStr}</div><div class="replay-round">제 ${currentIndex + 1} 경기</div><div class="replay-row"><div class="replay-label">초구 (1번) 🎱</div><div class="replay-value" style="color:var(--rank1);">${firstP}</div></div><div class="replay-row"><div class="replay-label">1위 🥇</div><div class="replay-value" style="color:#ffeb3b;">${winnerP}</div></div><div class="replay-row"><div class="replay-label">꼴찌 💀</div><div class="replay-value" style="color:var(--rankL);">${loserP}</div></div><div style="margin-top:20px; font-size:11px; color:#90caf9; font-weight:800; opacity:0.8;">(화면을 터치하면 다음으로 넘어갑니다.)</div></div>`;
        triggerHaptic(15); currentIndex++;
    }

    window.skipToNextReplay = function() { triggerHaptic(10); if (replayInterval) clearInterval(replayInterval); renderStep(); if (currentIndex <= validGames.length) { replayInterval = setInterval(renderStep, 10000); } };
    renderStep(); replayInterval = setInterval(renderStep, 10000); 
}

function closeReplayModal() { if (replayInterval) { clearInterval(replayInterval); replayInterval = null; } if (window.skipToNextReplay) { delete window.skipToNextReplay; } const modal = document.getElementById('replay-modal'); if (modal) modal.style.display = 'none'; }

function exportData() { 
    if (gameLogs.length === 0) return alert("데이터 없음"); 
    const link = document.createElement('a'); 
    link.href = 'data:application/json;charset=utf-8,'+ encodeURIComponent(JSON.stringify(gameLogs, null, 2)); 
    link.download = `billiard_backup_${new Date().toLocaleDateString('sv-SE')}.json`; 
    link.click(); 
}

function triggerImport() { document.getElementById('importFile').click(); }

function importData(event) {
    const file = event.target.files[0]; if (!file) return; const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const importedData = JSON.parse(e.target.result);
            if (!Array.isArray(importedData)) throw new Error("Invalid format");
            if (!confirm(`백업 파일에서 ${importedData.length}개의 데이터를 발견했습니다.\n전체 복구를 진행하시겠습니까?`)) { event.target.value = ''; return; }
            showLoading(true, "기존 데이터 초기화 중...");
            await fetch(GAS_URL, { method: 'POST', body: JSON.stringify({ apiKey: API_SECRET_KEY, action: "RESET" }) });
            for (let i = 0; i < importedData.length; i++) {
                showLoading(true, `데이터 복구 중... (${i + 1} / ${importedData.length})`);
                const game = importedData[i]; const ranks = game.ranks || [];
                const payload = { apiKey: API_SECRET_KEY, action: "SAVE", date: game.dateStr, ranks: [ranks[0] || "", ranks[1] || "", ranks[2] || "", ranks[3] || "", ranks[4] || ""], startOrder: game.startOrder || null, gameType: normalizeGameType(game) };
                await fetch(GAS_URL, { method: 'POST', body: JSON.stringify(payload) });
            }
            alert("데이터 복구가 성공적으로 완료되었습니다!"); event.target.value = ''; showLoading(true, "최신 데이터 불러오는 중..."); await fetchData();
        } catch (err) { alert("복구 중 오류가 발생했습니다.\n오류 내용: " + err.message); showLoading(false); event.target.value = ''; }
    };
    reader.readAsText(file);
}

function setDefaultSearchDates() { if (searchFlatpickr) searchFlatpickr.setDate(new Date()); }

function resetSearch() {
    const dateInput = document.getElementById('searchDateRange'); const playerInput = document.getElementById('searchPlayer');
    const sArea = document.getElementById('searchSummaryArea'); const lArea = document.getElementById('searchHistoryListArea');
    const shareBtn = document.getElementById('search-share-btn');
    const gameTypeInput = document.getElementById('searchGameType');
    if(dateInput) dateInput.value = ''; if(playerInput) playerInput.value = ''; if(gameTypeInput) gameTypeInput.value = 'all';
    if(sArea) { sArea.innerHTML = ''; sArea.style.display = 'none'; }
    if(lArea) { lArea.innerHTML = ''; lArea.style.display = 'none'; }
    if(shareBtn) shareBtn.style.display = 'none';
    if (typeof setDefaultSearchDates === 'function') setDefaultSearchDates();
}

function searchRecords() {
    let mon = document.getElementById('searchDateRange').value; const player = document.getElementById('searchPlayer').value;
    const searchGameType = document.getElementById('searchGameType')?.value || "all";
    const searchGameTypeText = getFilterGameTypeLabel(searchGameType);
    if (mon === "전체 기간") mon = "";
    if(!player) return alert("선수를 선택해줘!");
    
    const filtered = gameLogs.filter(g => {
        if (mon && !g.dateStr.startsWith(mon)) return false;
        if (!matchesGameTypeFilter(g, searchGameType)) return false;
        return g.ranks.includes(player);
    });
    filtered.sort((a, b) => (new Date(b.dateStr) - new Date(a.dateStr)) || ((parseInt(b.round) || 0) - (parseInt(a.round) || 0)));
    
    const sArea = document.getElementById('searchSummaryArea'); const lArea = document.getElementById('searchHistoryListArea');
    
    if(filtered.length === 0) { 
        sArea.innerHTML = `<div class="empty-search-msg" style="text-align:center; padding:20px; font-weight:800; color:var(--sub-text);">기록 없음</div>`; 
        sArea.style.display = 'block'; lArea.style.display = 'none'; 
        document.getElementById('search-share-btn').style.display = 'none'; return; 
    }
    
    let r = [0, 0, 0, 0, 0]; let monthlyTotalScore = 0;
    filtered.forEach(g => { 
        const actual = g.ranks.filter(n => n.trim() !== ""); const rIdx = actual.indexOf(player); 
        if (rIdx === actual.length - 1 && actual.length > 1) r[4]++; else if (rIdx < 4) r[rIdx]++; 
        monthlyTotalScore += getEarnedScore(rIdx, actual.length);
    });
    
    let monthlyAvgScore = filtered.length > 0 ? (monthlyTotalScore / filtered.length).toFixed(2) : "0.00";
    let winRateFloat = filtered.length > 0 ? ((r[0] / filtered.length) * 100).toFixed(1) : "0.0";
    let safetyRate = filtered.length > 0 ? Math.round(((filtered.length - r[4]) / filtered.length) * 100) : 0;
    
    let monthlyStatsAll = {}; players.forEach(p => monthlyStatsAll[p] = { played: 0, score: 0, win: 0 });
    const allGamesThisMonth = gameLogs.filter(g => (!mon || g.dateStr.startsWith(mon)) && matchesGameTypeFilter(g, searchGameType));
    allGamesThisMonth.forEach(g => {
        const actual = g.ranks.filter(n => n.trim() !== "");
        actual.forEach((pName, idx) => {
            if (monthlyStatsAll[pName]) {
                monthlyStatsAll[pName].played++; monthlyStatsAll[pName].score += getEarnedScore(idx, actual.length);
                if (idx === 0) monthlyStatsAll[pName].win++;
            }
        });
    });
    
    const monthlyRankedPlayers = [...players].sort((a,b) => {
        if (monthlyStatsAll[a].played === 0 && monthlyStatsAll[b].played > 0) return 1;
        if (monthlyStatsAll[b].played === 0 && monthlyStatsAll[a].played > 0) return -1;
        const avgA = monthlyStatsAll[a].score / monthlyStatsAll[a].played || 0;
        const avgB = monthlyStatsAll[b].score / monthlyStatsAll[b].played || 0;
        const wrA = monthlyStatsAll[a].win / monthlyStatsAll[a].played || 0;
        const wrB = monthlyStatsAll[b].win / monthlyStatsAll[b].played || 0;
        return (avgB - avgA) || (wrB - wrA) || (monthlyStatsAll[b].win - monthlyStatsAll[a].win);
    });
    
    let myMonthlyRank = 1; let currentRank = 1;
    for (let i = 0; i < monthlyRankedPlayers.length; i++) {
        const p = monthlyRankedPlayers[i];
        if (i > 0) {
            const prevP = monthlyRankedPlayers[i - 1];
            const avgP = monthlyStatsAll[p].score / monthlyStatsAll[p].played || 0;
            const avgPrev = monthlyStatsAll[prevP].score / monthlyStatsAll[prevP].played || 0;
            const wrP = monthlyStatsAll[p].win / monthlyStatsAll[p].played || 0;
            const wrPrev = monthlyStatsAll[prevP].win / monthlyStatsAll[prevP].played || 0;
            if (avgP !== avgPrev || wrP !== wrPrev) { currentRank = i + 1; }
        }
        if (p === player) { myMonthlyRank = currentRank; break; }
    }
    
    const tier = getTier(monthlyTotalScore);
    const wRatio = filtered.length > 0 ? r[0] / filtered.length : 0;
    const lRatio = filtered.length > 0 ? r[4] / filtered.length : 0;
    let cond = (wRatio >= 0.3 && lRatio >= 0.3) ? ["⚡", "도깨비", "var(--rank3)"] : (wRatio >= 0.3 ? ["☀️", "최상", "var(--rankL)"] : (lRatio >= 0.3 ? ["🌧️", "비상", "var(--rank1)"] : ["⛅", "보통", "var(--rank2)"]));
  
    let winRateVal = Math.round(winRateFloat); let avgScoreVal = Math.min(100, Math.round((parseFloat(monthlyAvgScore) / 7) * 100)); let safetyVal = safetyRate;

    const spotlightColors = [{ bg: 'rgba(255, 173, 173, 0.25)', shadow: 'rgba(255, 173, 173, 0.5)', border: '#FFADAD' }, { bg: 'rgba(255, 214, 165, 0.25)', shadow: 'rgba(255, 214, 165, 0.5)', border: '#FFD6A5' }, { bg: 'rgba(253, 255, 182, 0.25)', shadow: 'rgba(253, 255, 182, 0.5)', border: '#FDFFB6' }, { bg: 'rgba(202, 255, 191, 0.25)', shadow: 'rgba(202, 255, 191, 0.5)', border: '#CAFFBF' }, { bg: 'rgba(155, 246, 255, 0.25)', shadow: 'rgba(155, 246, 255, 0.5)', border: '#9BF6FF' }, { bg: 'rgba(160, 196, 255, 0.25)', shadow: 'rgba(160, 196, 255, 0.5)', border: '#A0C4FF' }, { bg: 'rgba(189, 178, 255, 0.25)', shadow: 'rgba(189, 178, 255, 0.5)', border: '#BDB2FF' }, { bg: 'rgba(255, 198, 255, 0.25)', shadow: 'rgba(255, 198, 255, 0.5)', border: '#FFC6FF' }];
    const pick = spotlightColors[Math.floor(Math.random() * spotlightColors.length)];

    function createSpotlightCard(label, value, subValue = "") {
        const neonColor = pick.border; 
        return `<div style="background: ${pick.bg}; padding: 15px 10px; border-radius: 14px; text-align: center; border: 2.5px solid ${neonColor}; box-shadow: 0 0 10px ${neonColor}, 0 0 20px ${pick.shadow}, inset 0 0 8px rgba(255,255,255,0.3); backdrop-filter: blur(5px); transition: all 0.4s ease; margin: 2px;">
                    <div style="font-size: 12px; font-weight: 800; color: var(--sub-text); margin-bottom: 8px; text-shadow: 0 0 5px rgba(255,255,255,0.5);">${label}</div>
                    <div style="font-size: 18px; font-weight: 900; color: var(--text-color); text-shadow: 1px 1px 2px rgba(0,0,0,0.1), 0 0 8px ${pick.shadow};">${value} ${subValue}</div>
                </div>`;
    }

    let billiardsStyle = ""; let styleDesc = ""; let styleColor = "";
    if (winRateVal >= 35 && safetyVal >= 80) { billiardsStyle = "👑 전략적 지배자"; styleDesc = "공수 밸런스가 완벽한 최강의 포식자!<br>상대를 압도하는 실력자!"; styleColor = "var(--rank1)"; } 
    else if (winRateVal >= 35 && safetyVal < 80) { billiardsStyle = "🐅 폭격형 호랑이"; styleDesc = "화끈한 공격력으로 경기를 주도!<br>하지만, 수비가 다소 불안한 공격수!"; styleColor = "#FF6B81"; } 
    else if (winRateVal < 35 && safetyVal >= 80) { billiardsStyle = "🐢 철벽 거북이"; styleDesc = "좀처럼 무너지지 않는 멘탈!<br>다양한 공략법으로 득점하는 짠당구의 고수!"; styleColor = "#3498DB"; } 
    else { billiardsStyle = "🐣 성장하는 꿈나무"; styleDesc = "아직은 경험이 더 필요한 단계!<br>하지만 잠재력만큼은 무궁무진!"; styleColor = "#95a5a6"; }

    function createRing(val, color, label, type) {
        return `<div style="display:flex; flex-direction:column; align-items:center; cursor:pointer; flex: 1;" onclick="showRingCriteria('${type}')">
            <svg viewBox="0 0 36 36" style="width:70px; height:70px; margin-bottom:8px; overflow:visible;">
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="rgba(150,150,150,0.2)" stroke-width="4.5" />
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="${color}" stroke-width="4.5" stroke-dasharray="${val}, 100" stroke-linecap="round" />
                <text x="18" y="21.5" text-anchor="middle" font-size="10" font-weight="900" fill="${color}">${val}%</text>
            </svg>
            <span style="font-size:12px; font-weight:900; color:var(--sub-text);">${label}</span>
        </div>`;
    }

   const uniqueDates = new Set(filtered.map(g => g.dateStr));
    const totalDays = uniqueDates.size;
    
    const allPeriodGames = gameLogs.filter(g => {
        if (mon && !g.dateStr.startsWith(mon)) return false;
        if (!matchesGameTypeFilter(g, searchGameType)) return false;
        return true;
    });
    const uniquePeriodDates = new Set(allPeriodGames.map(g => g.dateStr));
    const totalPeriodDays = uniquePeriodDates.size;

    const monText = mon ? mon : "전체";

    sArea.innerHTML = `<div class="summary-box" style="margin: 0 -5px; box-sizing: border-box; background:var(--record-bg); border:2px solid var(--record-border); border-radius:15px; padding:25px 15px;">
                           <div class="search-summary-title" style="text-align:center; font-weight:900; color:var(--text-color); margin-bottom:20px; font-size:clamp(13px, 4.2vw, 17px); letter-spacing:-0.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">[ ${player}, ${monText}, ${searchGameTypeText}, ${totalPeriodDays}일 중 ${totalDays}일 ]</div>                           <div style="display: flex; justify-content: center; align-items: center; width: 100%; box-sizing: border-box; margin-bottom: 35px;">${createRing(winRateVal, '#9B59B6', '승률', 'win')}${createRing(avgScoreVal, '#FF6B81', '평균득점', 'score')}${createRing(safetyVal, '#3498DB', '생존율', 'safety')}</div>
                           <div style="background: rgba(255,255,255,0.7); border: 2px dashed ${styleColor}; border-radius: 12px; padding: 15px; margin-bottom: 20px; text-align: center; cursor: pointer; transition: all 0.2s;" onclick="showInfoModal('style')">
                               <div style="font-size: 13px; font-weight: 800; color: var(--sub-text); margin-bottom: 5px;">나의 당구 MBTI <span style="font-size:10px; opacity:0.6;">(터치 시 기준 안내)</span></div>
                               <div style="font-size: 20px; font-weight: 900; color: ${styleColor}; margin-bottom: 8px;">${billiardsStyle}</div><div style="font-size: 12px; font-weight: 700; color: #555; line-height: 1.4; word-break: keep-all;">${styleDesc}</div>
                           </div>
                           <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">${createSpotlightCard("월간순위", `${myMonthlyRank}위`)}${createSpotlightCard("총/평균 승점", `${monthlyTotalScore}점`, `<span style="font-size:13px; color:var(--sub-text);">(${monthlyAvgScore})</span>`)}${createSpotlightCard("티어", `<span style="color: ${tier.color};">${tier.icon}${tier.name}</span>`)}${createSpotlightCard("컨디션", `<span style="color: ${cond[2]};">${cond[0]}${cond[1]}</span>`)}</div>
                       </div>`;
                      
    lArea.innerHTML = `<div style="max-height:250px; overflow-y:auto; padding-right:5px; margin-top:15px;">
                           ${filtered.map(g => {
                               const actual = g.ranks.filter(n=>n.trim()!==''); const rankIndex = actual.indexOf(player);
                               const rankColor = rankIndex === 0 ? 'darkblue' : (rankIndex === actual.length-1 ? 'red' : 'var(--text-color)');
                               const rankLabel = rankIndex === 0 ? '1위🥇' : (rankIndex === actual.length-1 ? '꼴찌💀' : (rankIndex+1)+'위');
                               const sameDateGames = gameLogs.filter(x => x.dateStr === g.dateStr); const gameNumber = sameDateGames.findIndex(x => x.round === g.round) + 1;
                               return `<div class="history-item search-result-card" style="flex-direction:column; align-items:flex-start; gap:5px;">
                                           <div style="display:flex; justify-content:space-between; width:100%;"><div style="font-size:13px; color:var(--sub-text);">${getGameTypeBadgeHTML(normalizeGameType(g))}${g.dateStr} <span style="font-size:12px; font-weight:900; color:var(--rank1); margin-left:6px;">${gameNumber}G</span></div><div style="font-size:14px; font-weight:900; color:${rankColor};">${rankLabel}</div></div>
                                           <div style="font-size:12px; display:inline-flex; align-items:center;">${generateNamesHTML(actual)}</div>
                                       </div>`;
                           }).join('')}
                       </div>`;
                       
    sArea.style.display = 'block'; lArea.style.display = 'block'; document.getElementById('search-share-btn').style.display = 'block';
    setTimeout(() => { const target = document.getElementById('search-capture-area'); if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
}

// [V9.80] 신규 로직 추가: 선수별 마지막 최하위 기록(꼴찌) 탐색 및 산출 독립 함수 (어떠한 최적화/변수 공유도 없음)
function renderLastPlaceRecord() {
    const tbody = document.getElementById('lastPlaceBody');
    if (!tbody) return;

    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const lpLabelEl = document.getElementById('lastPlaceFilterLabel');
    if (lpLabelEl) lpLabelEl.innerText = `(전체, 전체, ${gameTypeText})`;

    let stats = {};
    players.forEach(p => {
        stats[p] = { lastDate: null, lastRound: null, lastGameNumber: null, gamesSinceLast: 0, hasRecord: false };
    });

    // 시간 순으로 선택된 게임 방식 정렬 (순방향)
    const sortedGames = gameLogs.filter(g => matchesGameTypeFilter(g, gameTypeVal)).sort((a, b) => {
        const dateA = new Date(a.dateStr);
        const dateB = new Date(b.dateStr);
        if (dateA - dateB !== 0) return dateA - dateB;
        return (parseInt(a.round) || 0) - (parseInt(a.round) || 0);
    });

    const dailyGameIndex = {};
    sortedGames.forEach(g => {
        if (!dailyGameIndex[g.dateStr]) {
            dailyGameIndex[g.dateStr] = sortedGames.filter(x => x.dateStr === g.dateStr).map(x => x.round);
        }
        const gameNumber = dailyGameIndex[g.dateStr].indexOf(g.round) + 1;
        const actual = g.ranks.filter(n => n && n.trim() !== "");
        
        // 혼자 게임한 경우 등은 꼴찌로 카운트하지 않음 방어 로직
        if (actual.length <= 1) return;

        actual.forEach((p, idx) => {
            if (!stats[p]) return;
            stats[p].hasRecord = true;
            
            if (idx === actual.length - 1) {
                // 이 게임이 최하위일 경우, 기록 덮어씌우고 카운터 0 초기화
                stats[p].lastDate = g.dateStr;
                stats[p].lastRound = g.round;
                stats[p].lastGameNumber = gameNumber;
                stats[p].gamesSinceLast = 0;
            } else {
                // 최하위가 아닐 경우, 기존에 꼴찌 기록이 존재한다면 무사고 생존 게임 수 1 증가
                if (stats[p].lastDate !== null) {
                    stats[p].gamesSinceLast++;
                }
            }
        });
    });

    const activePlayers = players.filter(p => stats[p].hasRecord);
    if (activePlayers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--sub-text); font-weight:800;">데이터 없음</td></tr>`;
        return;
    }

    // 정렬 로직: 무패자 최상단 -> 무사고 생존 게임수가 많은 순서대로
    activePlayers.sort((a, b) => {
        if (!stats[a].lastDate && stats[b].lastDate) return -1;
        if (stats[a].lastDate && !stats[b].lastDate) return 1;
        if (!stats[a].lastDate && !stats[b].lastDate) return 0;
        return stats[b].gamesSinceLast - stats[a].gamesSinceLast;
    });

    // 날짜 차이 계산을 위해 타임존 오류를 없애고 자정으로 강제 통일
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let html = '';
    activePlayers.forEach((p) => {
        const s = stats[p];
        let dateText = "-";
        let gameText = "-";
        let durationText = "-";

        if (s.lastDate) {
            dateText = s.lastDate;
            gameText = s.lastGameNumber + "G";
            
            const lastD = new Date(s.lastDate);
            lastD.setHours(0, 0, 0, 0);
            
            const diffTime = Math.abs(today - lastD);
            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
            
            durationText = `${s.gamesSinceLast}G / ${diffDays}일째`;
        } else {
            dateText = "기록 없음";
            durationText = `무패행진 중!`;
        }

        const isLongSafe = (!s.lastDate || s.gamesSinceLast >= 15);
        const dateColor = isLongSafe ? "#8D6E63" : "var(--text-color)";
        const gameColor = isLongSafe ? "#8D6E63" : "var(--sub-text)";
        const durationColor = isLongSafe ? "#8D6E63" : "var(--accent)";

        html += `<tr style="background:rgba(255,255,255,0.4);">
            <td style="color:${getPlayerColor(p)}; font-weight:900;">${p}</td>
            <td style="color:${dateColor}; font-weight:800; font-size:13px;">${dateText}</td>
            <td style="color:${gameColor}; font-weight:800; font-size:13px;">${gameText}</td>
            <td style="color:${durationColor}; font-weight:900; font-size:13px;">${durationText}</td>
        </tr>`;
    });

    tbody.innerHTML = html;
}

// [V9.80] 신규 로직 추가: 공유 버튼 연동
function shareLastPlaceRecord() {
    captureAndShare('lastPlace-capture-area', 'lastPlace-share-btn', 'last_place_record.png', '선수별 마지막 최하위 기록', '멤버별 마지막 최하위 기록 결과입니다!');
}
// [V9.88] 신규 로직 추가: 연승 & 연속 꼴찌 기네스북 탐색 및 산출 독립 함수 (기존 로직/변수 공유 없음)
function renderStreakRecords() {
    const tbody = document.getElementById('streakBody');
    if (!tbody) return;

    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const labelEl = document.getElementById('streakFilterLabel');
    if (labelEl) {
        let countText = filterVal === "all" ? "전체" : filterVal + "인";
        let monthText = monthVal ? monthVal : "전체";
        labelEl.innerText = `(${monthText}, ${countText}, ${gameTypeText})`;
    }

    let stats = {};
    players.forEach(p => {
        stats[p] = {
            played: 0,
            curWin: 0,
            maxWin: 0,
            maxWinDate: "",
            curLoss: 0,
            maxLoss: 0,
            maxLossDate: ""
        };
    });

    // 시간 순으로 전체 게임 정렬 (오래된 게임 -> 최근 게임 순방향)
    const sortedGames = [...gameLogs].sort((a, b) => {
        const dateA = new Date(a.dateStr);
        const dateB = new Date(b.dateStr);
        if (dateA - dateB !== 0) return dateA - dateB;
        return (parseInt(a.round) || 0) - (parseInt(b.round) || 0);
    });

    sortedGames.forEach(g => {
        if (monthVal && !g.dateStr.startsWith(monthVal)) return;
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        const actual = g.ranks.filter(n => n && n.trim() !== "");
        if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
        if (actual.length <= 1) return;

        actual.forEach((p, idx) => {
            if (!stats[p]) return;
            stats[p].played++;

            // 1. 연승(1위) 카운트 계산
            if (idx === 0) {
                stats[p].curWin++;
                if (stats[p].curWin >= stats[p].maxWin) {
                    stats[p].maxWin = stats[p].curWin;
                    stats[p].maxWinDate = g.dateStr.slice(5);
                }
            } else {
                stats[p].curWin = 0;
            }

            // 2. 연속 꼴찌 카운트 계산
            if (idx === actual.length - 1) {
                stats[p].curLoss++;
                if (stats[p].curLoss >= stats[p].maxLoss) {
                    stats[p].maxLoss = stats[p].curLoss;
                    stats[p].maxLossDate = g.dateStr.slice(5);
                }
            } else {
                stats[p].curLoss = 0;
            }
        });
    });

    const activePlayers = players.filter(p => stats[p].played > 0);
    if (activePlayers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--sub-text); font-weight:800;">해당 조건의 데이터가 없습니다.</td></tr>`;
        return;
    }

    // 정렬 기준: 최다 연승 높은 순 -> 현재 연승 높은 순 -> 최다 연꼴 낮은 순
    activePlayers.sort((a, b) => {
        if (stats[b].maxWin !== stats[a].maxWin) return stats[b].maxWin - stats[a].maxWin;
        if (stats[b].curWin !== stats[a].curWin) return stats[b].curWin - stats[a].curWin;
        return stats[a].maxLoss - stats[b].maxLoss;
    });

    const topMaxWin = Math.max(...activePlayers.map(p => stats[p].maxWin));
    const topMaxLoss = Math.max(...activePlayers.map(p => stats[p].maxLoss));

    let html = '';
    activePlayers.forEach(p => {
        const s = stats[p];

        let maxWinHtml = s.maxWin > 0 
            ? `<span style="color:${s.maxWin === topMaxWin && topMaxWin >= 2 ? 'var(--rank1)' : 'var(--text-color)'}; font-weight:900; font-size:14px;">${s.maxWin}연승${s.maxWin === topMaxWin && topMaxWin >= 2 ? '👑' : ''}</span><span style="display:block; font-size:10px; color:var(--sub-text); font-weight:800; margin-top:2px;">(${s.maxWinDate})</span>` 
            : `<span style="color:var(--sub-text); font-size:12px;">-</span>`;

        let maxLossHtml = s.maxLoss > 0 
            ? `<span style="color:${s.maxLoss === topMaxLoss && topMaxLoss >= 2 ? 'var(--rankL)' : 'var(--text-color)'}; font-weight:900; font-size:14px;">${s.maxLoss}연꼴${s.maxLoss === topMaxLoss && topMaxLoss >= 2 ? '💸' : ''}</span><span style="display:block; font-size:10px; color:var(--sub-text); font-weight:800; margin-top:2px;">(${s.maxLossDate})</span>` 
            : `<span style="color:var(--sub-text); font-size:12px;">-</span>`;

        let currentStatusHtml = `<span style="color:var(--sub-text); font-size:12px; font-weight:800;">평온 ⛅</span>`;
        if (s.curWin >= 2) {
            currentStatusHtml = `<span style="color:var(--rank1); font-weight:900; font-size:13px;">🔥 ${s.curWin}연승 중!</span>`;
        } else if (s.curWin === 1) {
            currentStatusHtml = `<span style="color:var(--rank2); font-weight:800; font-size:12px;">✨ 직전 1위</span>`;
        } else if (s.curLoss >= 2) {
            currentStatusHtml = `<span style="color:var(--rankL); font-weight:900; font-size:13px;">🚨 ${s.curLoss}연꼴 중!</span>`;
        } else if (s.curLoss === 1) {
            currentStatusHtml = `<span style="color:#e67e22; font-weight:800; font-size:12px;">💀 직전 꼴찌</span>`;
        }

        html += `<tr style="background:rgba(255,255,255,0.4);">
            <td style="color:${getPlayerColor(p)}; font-weight:900;">${p}</td>
            <td style="line-height:1.2;">${maxWinHtml}</td>
            <td style="line-height:1.2;">${maxLossHtml}</td>
            <td>${currentStatusHtml}</td>
        </tr>`;
    });

    tbody.innerHTML = html;
}

// [V9.88] 신규 로직 추가: 기네스북 스크린샷 공유 버튼 연동
function shareStreakRecord() {
    captureAndShare('streak-capture-area', 'streak-share-btn', 'streak_guinness_record.png', '연승 & 연속 꼴찌 기네스북', '멤버별 연승 및 연속 꼴찌 기네스북 기록입니다!');
}
// [V9.88] 신규 로직 추가: 초구 추첨 결과 팝업용 실시간 현장 주의보 배지 생성 독립 함수
function generateOrderAlertBadgesHTML(drawnOrder) {
    if (!drawnOrder || drawnOrder.length === 0 || !gameLogs || gameLogs.length === 0) return "";

    const sortedGames = [...gameLogs].sort((a, b) => {
        const dateA = new Date(a.dateStr);
        const dateB = new Date(b.dateStr);
        if (dateA - dateB !== 0) return dateA - dateB;
        return (parseInt(a.round) || 0) - (parseInt(b.round) || 0);
    });

    // 오늘 경기 중 뒷주자 평균 순위가 가장 낮은(방어력 1위) 선수 탐색
    const todayGames = sortedGames.filter(g => g.dateStr === selectedDateStr && g.startOrder && g.startOrder.length > 0);
    let todayDefLeader = null;
    let maxDefAvg = -1;
    if (todayGames.length > 0) {
        let defStats = {};
        drawnOrder.forEach(p => defStats[p] = { sum: 0, cnt: 0 });
        todayGames.forEach(g => {
            const actual = g.ranks.filter(n => n && n.trim() !== "");
            for (let i = 0; i < g.startOrder.length; i++) {
                const curP = g.startOrder[i];
                const nextP = g.startOrder[(i + 1) % g.startOrder.length];
                const rIdx = actual.indexOf(nextP);
                if (rIdx !== -1 && defStats[curP]) {
                    defStats[curP].sum += (rIdx + 1);
                    defStats[curP].cnt++;
                }
            }
        });
        drawnOrder.forEach(p => {
            if (defStats[p].cnt > 0) {
                const avg = defStats[p].sum / defStats[p].cnt;
                if (avg > maxDefAvg && avg >= 2.5) {
                    maxDefAvg = avg;
                    todayDefLeader = p;
                }
            }
        });
    }

    let badges = [];

    drawnOrder.forEach((p, orderIdx) => {
        const pGames = sortedGames.filter(g => g.ranks.filter(n => n && n.trim() !== "").includes(p));
        if (pGames.length === 0) return;

        let curWin = 0;
        let curLoss = 0;
        let firstBreakGames = 0;
        let firstBreakWins = 0;

        pGames.forEach(g => {
            const actual = g.ranks.filter(n => n && n.trim() !== "");
            const rIdx = actual.indexOf(p);
            if (rIdx === 0) { curWin++; curLoss = 0; }
            else if (rIdx === actual.length - 1 && actual.length > 1) { curLoss++; curWin = 0; }
            else { curWin = 0; curLoss = 0; }

            if (g.startOrder && g.startOrder[0] === p) {
                firstBreakGames++;
                if (rIdx === 0) firstBreakWins++;
            }
        });

        let tagText = "";
        let tagColor = "var(--text-color)";

        // 우선순위: 1. 2연승 이상 -> 2. 2연꼴 이상 -> 3. 초구자 초구승률 강자 -> 4. 직전 1위 -> 5. 직전 꼴찌 -> 6. 오늘 철벽 방어 1위
        if (curWin >= 2) {
            tagText = `🔥 ${curWin}연승 질주! 집중 견제 요망`;
            tagColor = "var(--rank1)";
        } else if (curLoss >= 2) {
            tagText = `🚨 ${curLoss}연속 꼴찌 중 (멘탈 주의)`;
            tagColor = "var(--rankL)";
        } else if (orderIdx === 0 && firstBreakGames >= 3 && (firstBreakWins / firstBreakGames) >= 0.45) {
            const fbRate = Math.round((firstBreakWins / firstBreakGames) * 100);
            tagText = `🎱 초구 승률 ${fbRate}%! 선공 주의보`;
            tagColor = "#e67e22";
        } else if (curWin === 1) {
            tagText = `✨ 직전 게임 1위 (연승 도전)`;
            tagColor = "var(--rank2)";
        } else if (curLoss === 1) {
            tagText = `💀 직전 게임 꼴찌 (독기 품음)`;
            tagColor = "#8e44ad";
        } else if (todayDefLeader === p) {
            const nextP = drawnOrder[(orderIdx + 1) % drawnOrder.length];
            tagText = `🛡️ 오늘의 철벽 (${nextP} 겐세이 주의!)`;
            tagColor = "var(--edit)";
        }

        if (tagText) {
            badges.push(`<div class="order-alert-badge">
                            <span style="color:${getPlayerColor(p)}; font-weight:900; margin-right:8px; white-space:nowrap;">${playerThemes[p] ? playerThemes[p].emoji : '🎱'} ${p}</span>
                            <span style="color:${tagColor}; font-weight:800; text-align:right; letter-spacing:-0.5px;">${tagText}</span>
                         </div>`);
        }
    });

    if (badges.length === 0) return "";

    return `<div class="order-alert-wrap">
                <div class="order-alert-title">🚨 실시간 현장 주의보 브리핑</div>
                <div class="order-alert-list">${badges.join('')}</div>
            </div>`;
}
// [V9.88] 신규 로직 추가: 라운드별(첫판·중반·막판/장기전) 체력 및 집중력 분석 독립 함수
function analyzeStaminaStats() {
    const selectEl = document.getElementById('staminaPlayer');
    const area = document.getElementById('staminaResultArea');
    const shareBtn = document.getElementById('stamina-share-btn');
    if (!selectEl || !area) return;

    const filterVal = document.getElementById('statsFilterCount')?.value || "all";
    const monthVal = document.getElementById('statsFilterMonth')?.value || "";
    const gameTypeVal = getFilterGameType();
    const gameTypeText = getFilterGameTypeLabel(gameTypeVal);
    const staminaLabelEl = document.getElementById('staminaFilterLabel');
    if (staminaLabelEl) staminaLabelEl.innerText = `(${monthVal || "전체"}, ${filterVal === "all" ? "전체" : filterVal + "인"}, ${gameTypeText})`;

    const player = selectEl.value;
    if (!player) {
        area.style.display = 'none';
        if (shareBtn) shareBtn.style.display = 'none';
        return;
    }

    // 날짜별 선택된 게임 방식의 경기를 라운드 순으로 정리하여 몇 번째 게임인지, 그날 총 몇 게임을 했는지 파악
    const gamesByDate = {};
    gameLogs.forEach(g => {
        if (!matchesGameTypeFilter(g, gameTypeVal)) return;
        if (!gamesByDate[g.dateStr]) gamesByDate[g.dateStr] = [];
        gamesByDate[g.dateStr].push(g);
    });
    Object.keys(gamesByDate).forEach(d => {
        gamesByDate[d].sort((a, b) => (parseInt(a.round) || 0) - (parseInt(b.round) || 0));
    });

    let stats = {
        early: { label: "🌅 첫판 (1G)", games: 0, totalRank: 0, scoreSum: 0, wins: 0, lasts: 0, color: "var(--rank1)" },
        mid: { label: "☀️ 중반 (예열 구간)", games: 0, totalRank: 0, scoreSum: 0, wins: 0, lasts: 0, color: "var(--rank2)" },
        late: { label: "🌙 막판 & 장기전 (클러치)", games: 0, totalRank: 0, scoreSum: 0, wins: 0, lasts: 0, color: "var(--accent)" }
    };

    let totalPlayed = 0;

    Object.keys(gamesByDate).sort().forEach(dateStr => {
        if (monthVal && !dateStr.startsWith(monthVal)) return;
        const dayGames = gamesByDate[dateStr];
        const totalDayGames = dayGames.length;

        dayGames.forEach((g, idx) => {
            const actual = g.ranks.filter(n => n && n.trim() !== "");
            if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
            if (!actual.includes(player) || actual.length <= 1) return;

            const gameNum = idx + 1;
            const myRankIdx = actual.indexOf(player);
            const earned = getEarnedScore(myRankIdx, actual.length);

            // 구간 분류: 1G는 무조건 첫판 / 2게임 이상 한 날의 마지막 게임이거나 4G 이상이면 막판&장기전 / 나머지는 중반
            let phaseKey = "mid";
            if (gameNum === 1) {
                phaseKey = "early";
            } else if (gameNum === totalDayGames || gameNum >= 4) {
                phaseKey = "late";
            } else {
                phaseKey = "mid";
            }

            const target = stats[phaseKey];
            target.games++;
            target.totalRank += (myRankIdx + 1);
            target.scoreSum += earned;
            if (myRankIdx === 0) target.wins++;
            if (myRankIdx === actual.length - 1) target.lasts++;
            totalPlayed++;
        });
    });

    if (totalPlayed === 0) {
        area.innerHTML = `<div style="text-align:center; padding:20px; color:var(--sub-text); font-weight:800;">해당 조건의 분석 가능한 데이터가 없습니다.</div>`;
        area.style.display = 'block';
        if (shareBtn) shareBtn.style.display = 'none';
        return;
    }

    const earlyAvgScore = stats.early.games > 0 ? (stats.early.scoreSum / stats.early.games) : null;
    const midAvgScore = stats.mid.games > 0 ? (stats.mid.scoreSum / stats.mid.games) : null;
    const lateAvgScore = stats.late.games > 0 ? (stats.late.scoreSum / stats.late.games) : null;

    const earlyWinRate = stats.early.games > 0 ? (stats.early.wins / stats.early.games) * 100 : 0;
    const lateWinRate = stats.late.games > 0 ? (stats.late.wins / stats.late.games) * 100 : 0;
    const lateLastRate = stats.late.games > 0 ? (stats.late.lasts / stats.late.games) * 100 : 0;

    // 체력/집중력 스타일 자동 진단
    let typeTitle = "⚖️ 기복 없는 밸런스형";
    let typeDesc = "첫판부터 마지막 판까지 흔들림 없이 일정한 경기력을 유지하는 안정형 선수!";
    let typeColor = "var(--rank2)";

    if (earlyAvgScore !== null && lateAvgScore !== null) {
        const diff = lateAvgScore - earlyAvgScore;
        if (earlyAvgScore >= 2.0 && lateAvgScore >= 2.0 && earlyWinRate >= 35 && lateWinRate >= 35) {
            typeTitle = "🤖 무결점 강철체력";
            typeDesc = "첫판부터 막판까지 지치지 않고 승점을 쓸어 담는 공포의 에너자이저!";
            typeColor = "var(--rank1)";
        } else if (diff >= 0.45 || (lateWinRate - earlyWinRate >= 15)) {
            typeTitle = "🔥 막판 스퍼트 (슬로우 스타터)";
            typeDesc = "초반엔 몸을 풀고 게임이 후반으로 갈수록 집중력이 폭발하는 역전의 승부사!";
            typeColor = "var(--accent)";
        } else if (diff <= -0.45 && lateLastRate >= 35) {
            typeTitle = "🔋 후반 체력 방전형";
            typeDesc = "첫판엔 날카롭지만 게임이 길어지면 급격히 흔들립니다. 당분 보충이 필수!";
            typeColor = "var(--rankL)";
        } else if (diff <= -0.4) {
            typeTitle = "⚡ 첫판 제왕 (초반 강자)";
            typeDesc = "큐대를 잡자마자 1G에서 기선을 제압하는 초반 집중력 최강자!";
            typeColor = "#e67e22";
        } else if (midAvgScore !== null && midAvgScore > earlyAvgScore && midAvgScore > lateAvgScore) {
            typeTitle = "☀️ 중반 라운드 지배자";
            typeDesc = "몸이 적당히 풀린 2~3번째 게임에서 가장 무서운 퍼포먼스를 발휘합니다!";
            typeColor = "#9b59b6";
        }
    } else if (earlyAvgScore !== null && earlyWinRate >= 40) {
        typeTitle = "⚡ 첫판 제왕 (초반 강자)";
        typeDesc = "시작과 동시에 승기를 잡는 초반 집중력이 뛰어난 선수!";
        typeColor = "#e67e22";
    }

    let filterText = filterVal === "all" ? "전체 인원" : filterVal + "인";
    let monthText = monthVal ? monthVal : "전체 기간";

    let html = `<div style="text-align:center; font-size:12px; color:var(--sub-text); font-weight:800; margin-bottom:12px;">[ ${player} / ${monthText}, ${filterText} 기준 ]</div>`;

    html += `<div style="background: rgba(255,255,255,0.65); border: 2px dashed ${typeColor}; border-radius: 12px; padding: 14px 12px; margin-bottom: 15px; text-align: center; cursor: pointer;" onclick="showInfoModal('stamina')">
                <div style="font-size: 11px; font-weight: 800; color: var(--sub-text); margin-bottom: 4px;">체력 & 집중력 진단 <span style="font-size:10px; opacity:0.7;">(터치 시 기준 안내)</span></div>
                <div style="font-size: 18px; font-weight: 900; color: ${typeColor}; margin-bottom: 6px;">${typeTitle}</div>
                <div style="font-size: 12px; font-weight: 700; color: #555; line-height: 1.4; word-break: keep-all;">${typeDesc}</div>
             </div>`;

    const phaseOrder = ["early", "mid", "late"];
    phaseOrder.forEach(key => {
        const s = stats[key];
        if (s.games === 0) return;

        const avgRank = (s.totalRank / s.games).toFixed(1);
        const avgScore = (s.scoreSum / s.games).toFixed(2);
        const winP = Math.round((s.wins / s.games) * 100);
        const lastP = Math.round((s.lasts / s.games) * 100);
        const otherCount = s.games - s.wins - s.lasts;
        const otherP = Math.max(0, 100 - winP - lastP);

        html += `<div style="background:var(--bg); border:1px solid rgba(0,0,0,0.05); padding:15px 11px; border-radius:12px; margin-bottom:10px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:4px; white-space:nowrap;">
                        <div style="font-size:13.5px; font-weight:900; color:${s.color}; letter-spacing:-0.8px; white-space:nowrap; flex-shrink:0;">${s.label} <span style="font-size:12px; font-weight:900; color:var(--text-color); margin-left:2px; letter-spacing:-0.5px;">(${s.games}G)</span></div>
                        <div style="font-size:12.5px; font-weight:800; color:var(--text-color); letter-spacing:-0.6px; white-space:nowrap; flex-shrink:0;">평균 ${avgRank}위 <span style="color:var(--sub-text);">/ ${avgScore}점</span></div>
                    </div>
                    <div style="display:flex; gap:6px;">
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;">
                            <div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">1위 확률</div>
                            <div style="font-size:15px; font-weight:900; color:var(--rank1);">${winP}%, <span style="font-size:12px; color:var(--sub-text);">${s.wins}회</span></div>
                        </div>
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;">
                            <div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">기타 확률</div>
                            <div style="font-size:15px; font-weight:900; color:var(--rank2);">${otherP}%, <span style="font-size:12px; color:var(--sub-text);">${otherCount}회</span></div>
                        </div>
                        <div style="flex:1; background:rgba(255,255,255,0.5); padding:10px 2px; border-radius:8px; text-align:center;">
                            <div style="font-size:12px; color:var(--sub-text); margin-bottom:6px; font-weight:800;">꼴찌 확률</div>
                            <div style="font-size:15px; font-weight:900; color:var(--rankL);">${lastP}%, <span style="font-size:12px; color:var(--sub-text);">${s.lasts}회</span></div>
                        </div>
                    </div>
                 </div>`;
    });

    area.innerHTML = html;
    area.style.display = 'block';
    if (shareBtn) shareBtn.style.display = 'block';
    setTimeout(() => { area.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
}

// [V9.88] 신규 로직 추가: 체력/집중력 분석 스크린샷 공유 버튼 연동
function shareStaminaResult() {
    const player = document.getElementById('staminaPlayer').value;
    captureAndShare('stamina-capture-area', 'stamina-share-btn', `stamina_stats_${player}.png`, '라운드별 체력/집중력 분석', `${player} 선수의 라운드별 체력 및 집중력 분석 결과입니다!`);
}
// [V9.89] 신규 로직 추가: 단일 경기 맥락 분석 및 LIVE 한줄 중계 멘트 생성 독립 함수
function buildSingleGameLiveComment(targetGame, gameNumber, dayGamesSorted) {
    const actual = targetGame.ranks.filter(n => n && n.trim() !== "");
    if (actual.length <= 1) return "";

    const winner = actual[0];
    const loser = actual[actual.length - 1];
    const pCount = actual.length;
    const startOrder = (targetGame.startOrder && targetGame.startOrder.length > 0) ? targetGame.startOrder : null;

    // 당일 이 경기 직전까지의 누적 흐름(연승/연꼴/직전 순위) 계산
    let winStreak = 1;
    let lossStreak = 1;
    let prevWinnerWasLoser = false;

    const targetIdxInDay = dayGamesSorted.findIndex(x => x.round === targetGame.round);
    if (targetIdxInDay > 0) {
        const prevGames = dayGamesSorted.slice(0, targetIdxInDay);

        // winner의 당일 직전 경기들 추적
        const winnerPrevGames = prevGames.filter(g => g.ranks.filter(n => n && n.trim() !== "").includes(winner));
        for (let i = winnerPrevGames.length - 1; i >= 0; i--) {
            const act = winnerPrevGames[i].ranks.filter(n => n && n.trim() !== "");
            if (act.indexOf(winner) === 0) winStreak++;
            else break;
        }
        if (winnerPrevGames.length > 0) {
            const lastAct = winnerPrevGames[winnerPrevGames.length - 1].ranks.filter(n => n && n.trim() !== "");
            if (lastAct.indexOf(winner) === lastAct.length - 1 && lastAct.length > 1) {
                prevWinnerWasLoser = true;
            }
        }

        // loser의 당일 직전 경기들 추적
        const loserPrevGames = prevGames.filter(g => g.ranks.filter(n => n && n.trim() !== "").includes(loser));
        for (let i = loserPrevGames.length - 1; i >= 0; i--) {
            const act = loserPrevGames[i].ranks.filter(n => n && n.trim() !== "");
            if (act.indexOf(loser) === act.length - 1 && act.length > 1) lossStreak++;
            else break;
        }
    }

    const wSpan = `<b style="color:${getPlayerColor(winner)};">${winner}</b>`;
    const lSpan = `<b style="color:${getPlayerColor(loser)};">${loser}</b>`;

    // 상황별 우선순위 브리핑 생성
    if (startOrder && pCount >= 3) {
        const firstBreaker = startOrder[0];
        const lastBreaker = startOrder[startOrder.length - 1];
        const winnerOrderIdx = startOrder.indexOf(winner);
        const nextOfWinner = winnerOrderIdx !== -1 ? startOrder[(winnerOrderIdx + 1) % startOrder.length] : null;

        // 1. 말구 출발 1위 + 초구 출발 꼴찌 (최고의 드라마)
        if (winner === lastBreaker && loser === firstBreaker) {
            return `⚡ <b>[${gameNumber}G 대역전극]</b> 말구였던 ${wSpan} 선수가 판을 뒤집고 짜릿한 1위🥇! 반면 초구를 잡았던 ${lSpan} 선수는 꼴찌💀로 추락하는 대이변이 일어납니다!`;
        }
        // 2. 말구 출발 1위 (역전승)
        if (winner === lastBreaker) {
            return `⚡ <b>[${gameNumber}G 역전승]</b> 가장 불리한 말구에서 출발한 ${wSpan} 선수, 엄청난 뒷심으로 역전 1위🥇를 차지합니다! (${lSpan} 아쉬운 꼴찌💀)`;
        }
        // 3. 초구 출발 1위 + 당일 2연승 이상
        if (winner === firstBreaker && winStreak >= 2) {
            return `🔥 <b>[${gameNumber}G 파죽지세]</b> 초구자 ${wSpan} 선수, 시작부터 끝까지 리드를 지키며 오늘 <b>${winStreak}연승</b>🥇을 질주합니다! (${lSpan} 꼴찌💀)`;
        }
        // 4. 초구 출발 1위 (선공 완승)
        if (winner === firstBreaker) {
            return `🎱 <b>[${gameNumber}G 선공 완승]</b> 초구를 잡은 ${wSpan} 선수, 단 한 번도 주도권을 내주지 않고 깔끔하게 1위🥇로 골인합니다! (${lSpan} 꼴찌💀)`;
        }
        // 5. 1위 선수가 바로 뒷순서 선수를 꼴찌로 보냄 (겐세이 발동)
        if (nextOfWinner === loser) {
            return `😈 <b>[${gameNumber}G 철벽 겐세이]</b> ${wSpan} 선수가 1위🥇로 치고 나가면서 바로 뒷주자였던 ${lSpan} 선수를 꽁꽁 묶어 꼴찌💀로 떨어뜨립니다!`;
        }
    }

    // 6. 당일 2연승 이상 질주
    if (winStreak >= 2) {
        return `🔥 <b>[${gameNumber}G 연승 행진]</b> 누구도 막을 수 없다! ${wSpan} 선수가 거침없는 기세로 오늘 <b>${winStreak}연속 1위🥇</b>를 달성합니다! (${lSpan} 꼴찌💀)`;
    }
    // 7. 직전 경기 꼴찌가 바로 다음 경기 1위 (설욕전)
    if (prevWinnerWasLoser) {
        return `🔄 <b>[${gameNumber}G 완벽한 설욕]</b> 직전 게임 꼴찌로 자존심을 구겼던 ${wSpan} 선수, 곧바로 1위🥇로 부활하며 복수에 성공합니다! (${lSpan} 꼴찌💀)`;
    }
    // 8. 당일 2연속 이상 꼴찌 발생
    if (lossStreak >= 2) {
        return `🚨 <b>[${gameNumber}G 지갑 비상]</b> ${wSpan} 선수가 1위🥇를 챙긴 가운데, ${lSpan} 선수는 오늘 <b>${lossStreak}연속 꼴찌💀</b>의 늪에 빠집니다!`;
    }

    // 9. 기본 접전 브리핑
    return `⚔️ <b>[${gameNumber}G 치열한 접전]</b> 물고 물리는 승부 끝에 ${wSpan} 선수가 최종 1위🥇의 영광을 차지합니다! (${lSpan} 꼴찌💀)`;
}

// [V9.89] 신규 로직 추가: 당일 대표 LIVE 경기 한줄 중계 배너 HTML 생성
function generateDayLiveCastBannerHTML() {
    const dayGames = gameLogs.filter(g => g.dateStr === selectedDateStr);
    if (dayGames.length === 0) return "";

    const sortedDayGames = [...dayGames].sort((a, b) => (parseInt(a.round) || 0) - (parseInt(b.round) || 0));
    const latestGame = sortedDayGames[sortedDayGames.length - 1];
    const latestGameNum = sortedDayGames.length;

    const comment = buildSingleGameLiveComment(latestGame, latestGameNum, sortedDayGames);
    if (!comment) return "";

    return `<div class="live-cast-banner" onclick="showDayLiveCastModal()">
                <div class="live-cast-header">
                    <span class="live-cast-badge"><span class="live-cast-dot"></span>🎙️ LIVE 경기 한줄 중계 (자동 브리핑)</span>
                    <span class="live-cast-more">전체 ${sortedDayGames.length}G 중계 보기 ▸</span>
                </div>
                <div class="live-cast-text">${comment}</div>
            </div>`;
}

// [V9.89] 신규 로직 추가: 배너 터치 시 당일 전체 경기 한줄 중계록 모달 표시
function showDayLiveCastModal() {
    triggerHaptic(10);
    const dayGames = gameLogs.filter(g => g.dateStr === selectedDateStr);
    if (dayGames.length === 0) return;

    const sortedDayGames = [...dayGames].sort((a, b) => (parseInt(a.round) || 0) - (parseInt(b.round) || 0));

    let listHtml = `<div style="display:flex; flex-direction:column; gap:10px; max-height:320px; overflow-y:auto; padding-right:4px;">`;
    sortedDayGames.forEach((g, idx) => {
        const cmt = buildSingleGameLiveComment(g, idx + 1, sortedDayGames);
        if (cmt) {
            listHtml += `<div style="background:rgba(0,0,0,0.04); padding:12px; border-radius:10px; border-left:3.5px solid var(--rank1); font-size:13px; font-weight:800; color:#333; line-height:1.5; word-break:keep-all; text-align:left;">
                            ${cmt}
                         </div>`;
        }
    });
    listHtml += `</div>`;

    const titleEl = document.getElementById('info-modal-title');
    const descEl = document.getElementById('info-modal-desc');
    document.getElementById('info-modal-icon').innerHTML = "🎙️";

    titleEl.innerHTML = `LIVE 경기 한줄 중계록<br><span style="font-size:12px; color:var(--sub-text); margin-top:4px; display:block;">[ ${selectedDateStr} 전체 브리핑 ]</span>`;
    descEl.innerHTML = listHtml;

    const currentAppTheme = document.documentElement.getAttribute('data-theme');
    if (currentAppTheme === 'dark' || currentAppTheme === 'navy') {
        titleEl.style.setProperty('color', '#2980b9', 'important');
    } else {
        titleEl.style.removeProperty('color');
        titleEl.style.color = 'var(--rank1)';
    }

    if (infoModalCountdownInterval) { clearInterval(infoModalCountdownInterval); infoModalCountdownInterval = null; }
    if (dashInfoCountdownInterval) { clearInterval(dashInfoCountdownInterval); dashInfoCountdownInterval = null; }
    const timerEl = document.getElementById('dash-info-timer');
    if (timerEl) timerEl.remove();
    setInfoModalShareTarget(null);

    document.getElementById('info-modal').style.display = 'flex';
}
// [V9.91] 신규 로직 추가: AI 승부 예측 배너 초기화 및 숨김 독립 함수
function clearAiPredictionBanner() {
    const area = document.getElementById('aiPredictionArea');
    if (!area) return;
    area.innerHTML = "";
    area.style.display = "none";
}

// [V9.91] 신규 로직 추가: 초구 추첨 직후 본 화면에 표시되는 라인업 AI 승부 예측 브리핑 독립 함수
function renderAiPredictionBanner(drawnOrder) {
    const area = document.getElementById('aiPredictionArea');
    if (!area) return;
    if (!drawnOrder || drawnOrder.length < 2 || !gameLogs || gameLogs.length === 0) {
        area.style.display = "none";
        return;
    }

    const pCount = drawnOrder.length;
    const baseProb = 1 / pCount;

    // 시간 순 정렬 (오래된 경기 -> 최근 경기)
    const sortedGames = [...gameLogs].sort((a, b) => {
        const dateA = new Date(a.dateStr);
        const dateB = new Date(b.dateStr);
        if (dateA - dateB !== 0) return dateA - dateB;
        return (parseInt(a.round) || 0) - (parseInt(b.round) || 0);
    });

    // 날짜별 경기 목록 구성 (당일 몇 번째 경기인지 및 구간 판별용)
    const gamesByDate = {};
    sortedGames.forEach(g => {
        if (!gamesByDate[g.dateStr]) gamesByDate[g.dateStr] = [];
        gamesByDate[g.dateStr].push(g);
    });

    const todayPlayedCount = gamesByDate[selectedDateStr] ? gamesByDate[selectedDateStr].length : 0;
    const nextGameNum = todayPlayedCount + 1;
    let currentPhase = "mid";
    if (nextGameNum === 1) currentPhase = "early";
    else if (nextGameNum >= 4) currentPhase = "late";

    let rawPredictions = [];

    drawnOrder.forEach((player, orderIdx) => {
        const prevPlayer = drawnOrder[(orderIdx - 1 + pCount) % pCount];
        let orderType = "";
        if (orderIdx === 0) orderType = "first";
        else if (orderIdx === pCount - 1 && pCount > 1) orderType = "last";
        else orderType = "mid_" + orderIdx;

        let totalGames = 0, totalWins = 0, totalLasts = 0;
        let orderGames = 0, orderWins = 0, orderLasts = 0;
        let prevGames = 0, prevWins = 0, prevLasts = 0;
        let phaseGames = 0, phaseWins = 0, phaseLasts = 0;

        const personalGames = [];

        Object.keys(gamesByDate).forEach(dStr => {
            const dGames = gamesByDate[dStr];
            const dTotal = dGames.length;
            dGames.forEach((g, idxInDay) => {
                const actual = g.ranks.filter(n => n && n.trim() !== "");
                if (actual.length <= 1 || !actual.includes(player)) return;

                const myRankIdx = actual.indexOf(player);
                const isWin = (myRankIdx === 0);
                const isLast = (myRankIdx === actual.length - 1);

                totalGames++;
                if (isWin) totalWins++;
                if (isLast) totalLasts++;
                personalGames.push({ g: g, actual: actual, myRankIdx: myRankIdx });

                // 1. 배정 순번 성적 집계
                if (g.startOrder && g.startOrder.includes(player)) {
                    const sIdx = g.startOrder.indexOf(player);
                    const sLen = g.startOrder.length;
                    let gOrderType = "";
                    if (sIdx === 0) gOrderType = "first";
                    else if (sIdx === sLen - 1 && sLen > 1) gOrderType = "last";
                    else gOrderType = "mid_" + sIdx;

                    if (gOrderType === orderType) {
                        orderGames++;
                        if (isWin) orderWins++;
                        if (isLast) orderLasts++;
                    }

                    // 2. 앞주자 상성 성적 집계
                    const gPrevP = g.startOrder[(sIdx - 1 + sLen) % sLen];
                    if (gPrevP === prevPlayer) {
                        prevGames++;
                        if (isWin) prevWins++;
                        if (isLast) prevLasts++;
                    }
                }

                // 3. 라운드 체력 구간 성적 집계
                const gNum = idxInDay + 1;
                let gPhase = "mid";
                if (gNum === 1) gPhase = "early";
                else if (gNum === dTotal || gNum >= 4) gPhase = "late";

                if (gPhase === currentPhase) {
                    phaseGames++;
                    if (isWin) phaseWins++;
                    if (isLast) phaseLasts++;
                }
            });
        });

        // 표본 부족 방어용 베이지안 스무딩 함수 (3경기 가중치)
        const overallWinRate = totalGames > 0 ? (totalWins + 2 * baseProb) / (totalGames + 2) : baseProb;
        const overallLastRate = totalGames > 0 ? (totalLasts + 2 * baseProb) / (totalGames + 2) : baseProb;

        const orderWinRate = (orderWins + 3 * overallWinRate) / (orderGames + 3);
        const orderLastRate = (orderLasts + 3 * overallLastRate) / (orderGames + 3);

        const prevWinRate = (prevWins + 3 * overallWinRate) / (prevGames + 3);
        const prevLastRate = (prevLasts + 3 * overallLastRate) / (prevGames + 3);

        const phaseWinRate = (phaseWins + 3 * overallWinRate) / (phaseGames + 3);
        const phaseLastRate = (phaseLasts + 3 * overallLastRate) / (phaseGames + 3);

        // 4. 최근 7G 컨디션 집계
        const recent7 = personalGames.slice(-7);
        let rWins = 0, rLasts = 0, rScoreRatioSum = 0;
        recent7.forEach(item => {
            if (item.myRankIdx === 0) rWins++;
            if (item.myRankIdx === item.actual.length - 1) rLasts++;
            const maxPossible = getEarnedScore(0, item.actual.length) || 1;
            const earned = getEarnedScore(item.myRankIdx, item.actual.length);
            rScoreRatioSum += (earned / maxPossible);
        });
        const recentWinRate = recent7.length > 0 ? ((rWins / recent7.length) * 0.6 + (rScoreRatioSum / recent7.length) * 0.4) : overallWinRate;
        const recentLastRate = recent7.length > 0 ? ((rLasts + 2 * overallLastRate) / (recent7.length + 2)) : overallLastRate;

        // 4대 지표 가중 합산 (앞주자 상성 30% + 순번 25% + 최근 7G 25% + 라운드 체력 20%)
        const winPower = Math.max(0.05, (prevWinRate * 0.30) + (orderWinRate * 0.25) + (recentWinRate * 0.25) + (phaseWinRate * 0.20));
        const lastRisk = Math.max(0.05, (prevLastRate * 0.30) + (orderLastRate * 0.25) + (recentLastRate * 0.25) + (phaseLastRate * 0.20));
        
        // 선수별 핵심 강점 태그 생성
        let reasonTag = `${orderIdx === 0 ? '초구(1번)' : (orderIdx === pCount - 1 ? '말구' : (orderIdx + 1) + '번')} 배정`;
        if (orderGames >= 3 && (orderWins / orderGames) >= 0.4) {
            reasonTag = `${orderIdx === 0 ? '초구' : (orderIdx === pCount - 1 ? '말구' : (orderIdx + 1) + '번')} 승률 ${Math.round((orderWins / orderGames) * 100)}%`;
        } else if (prevGames >= 3 && (prevWins / prevGames) >= 0.4) {
            reasonTag = `${prevPlayer} 뒤 승률 ${Math.round((prevWins / prevGames) * 100)}%`;
        } else if (recent7.length >= 3 && rWins >= 3) {
            reasonTag = `최근 7G ${rWins}승 상승세`;
        } else if (phaseGames >= 3 && (phaseWins / phaseGames) >= 0.4) {
            reasonTag = `${currentPhase === 'early' ? '첫판' : (currentPhase === 'late' ? '장기전' : '중반')} 강자`;
        }

        rawPredictions.push({
            name: player,
            orderIdx: orderIdx,
            prevPlayer: prevPlayer,
            winPower: winPower,
            lastRisk: lastRisk,
            reasonTag: reasonTag
        });
    });

    // 확률 합계가 정확히 100%가 되도록 정규화
    const totalWinPower = rawPredictions.reduce((sum, p) => sum + p.winPower, 0) || 1;
    const totalLastRisk = rawPredictions.reduce((sum, p) => sum + p.lastRisk, 0) || 1;

    rawPredictions.forEach(p => {
        p.winPct = Math.round((p.winPower / totalWinPower) * 100);
        p.lastPct = Math.round((p.lastRisk / totalLastRisk) * 100);
    });

    // 반올림 오차 보정 (1위 확률 총합 100% 맞춤)
    const sumWinPct = rawPredictions.reduce((sum, p) => sum + p.winPct, 0);
    if (sumWinPct !== 100 && rawPredictions.length > 0) {
        let maxIdx = 0;
        for (let i = 1; i < rawPredictions.length; i++) {
            if (rawPredictions[i].winPower > rawPredictions[maxIdx].winPower) maxIdx = i;
        }
        rawPredictions[maxIdx].winPct += (100 - sumWinPct);
    }

    // 우승 유력 1위 및 꼴찌 위험 1위 도출
    const sortedByWin = [...rawPredictions].sort((a, b) => b.winPower - a.winPower);
    const topWinner = sortedByWin[0];

    const sortedByLast = [...rawPredictions].sort((a, b) => b.lastRisk - a.lastRisk);
    const topLoser = sortedByLast[0];

    const phaseLabel = currentPhase === "early" ? "🌅 첫판(1G)" : (currentPhase === "late" ? `🌙 장기전(${nextGameNum}G)` : `☀️ 중반(${nextGameNum}G)`);

    let rowsHtml = "";
    rawPredictions.forEach(p => {
        const isTopWin = (p.name === topWinner.name);
        const isTopLose = (p.name === topLoser.name && p.name !== topWinner.name);
        const orderLabel = p.orderIdx === 0 ? "1번(초구)" : (p.orderIdx === pCount - 1 ? `${p.orderIdx + 1}번(말구)` : `${p.orderIdx + 1}번`);
        const pColor = getPlayerColor(p.name);

        let badgeHtml = "";
        if (isTopWin) {
            badgeHtml = `<span class="ai-predict-tag win-tag">👑 1위 유력</span>`;
        } else if (isTopLose) {
            badgeHtml = `<span class="ai-predict-tag risk-tag">💀 꼴찌 주의(${p.lastPct}%)</span>`;
        } else {
            badgeHtml = `<span class="ai-predict-tag sub-tag">${p.reasonTag}</span>`;
        }

        rowsHtml += `<div class="ai-predict-row">
                        <div class="ai-predict-row-top">
                            <div class="ai-predict-player">
                                <span class="ai-predict-order">${orderLabel}</span>
                                <span style="color:${pColor}; font-weight:900; font-size:14px;">${playerThemes[p.name] ? playerThemes[p.name].emoji : '🎱'} ${p.name}</span>
                                ${badgeHtml}
                            </div>
                            <div class="ai-predict-pct" style="color:${isTopWin ? 'var(--rank1)' : 'var(--text-color)'};">1위 확률 <b>${p.winPct}%</b></div>
                        </div>
                        <div class="ai-predict-bar-bg">
                            <div class="ai-predict-bar-fill" style="width:${Math.min(100, Math.max(8, p.winPct))}%; background:${isTopWin ? 'linear-gradient(90deg, #2196f3, #00e5ff)' : (isTopLose ? 'linear-gradient(90deg, #ff7675, #ff4757)' : 'linear-gradient(90deg, #95a5a6, #7f8c8d)')};"></div>
                        </div>
                     </div>`;
    });

    area.innerHTML = `<div class="ai-predict-box">
                        <div class="ai-predict-header">
                            <div class="ai-predict-title" onclick="showInfoModal('aiPredict')">
                                <span>🔮 이번 GAME AI 승부 예측 브리핑</span>
                                <span class="ai-predict-phase">${phaseLabel} · 기준 안내 ⓘ</span>
                            </div>
                            <div class="ai-predict-close" onclick="clearAiPredictionBanner()">닫기 ✕</div>
                        </div>
                        <div class="ai-predict-summary">
                            🏆 우승 유력: <b style="color:${getPlayerColor(topWinner.name)};">${topWinner.name}(${topWinner.winPct}%)</b> <span style="opacity:0.4; margin:0 4px;">|</span> 🚨 지갑 주의: <b style="color:var(--rankL);">${topLoser.name}(${topLoser.lastPct}%)</b>
                        </div>
                        <div class="ai-predict-list">${rowsHtml}</div>
                      </div>`;
    area.style.display = "block";
}


// [V9.95 신규] 초구 추첨 모드 선택 및 안내 문구 갱신 독립 함수
function selectDrawMode(mode) {
    triggerHaptic(10);
    currentDrawMode = mode;
    const btns = document.querySelectorAll('.draw-mode-btn');
    btns.forEach(btn => {
        if (btn.getAttribute('data-mode') === mode) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    const descEl = document.getElementById('drawModeDesc');
    if (descEl) {
        if (mode === 'random') {
            descEl.innerText = '직전 초구 연속 방지 및 순번 중복을 최소화하여 공정하게 무작위 추첨.';
        } else if (mode === 'loserFirst') {
            descEl.innerText = '오늘 직전 게임 꼴찌에게 1번(초구) 우선권을 부여하고 나머지 순번만 추첨.';
        } else if (mode === 'aiBalance') {
            descEl.innerText = '상성·순번·최근 7G·체력 데이터를 분석해 승률 격차가 가장 적은 황금 라인업을 매칭.';
        }
    }
}

// [V9.95 신규] AI 밸런스 매칭용 후보 순번 조합의 승률 균형도 평가 독립 함수
function evaluateLineupBalance(candidateOrder) {
    if (!candidateOrder || candidateOrder.length < 2 || !gameLogs || gameLogs.length === 0) {
        return { spread: 0 };
    }

    const pCount = candidateOrder.length;
    const baseProb = 1 / pCount;

    const sortedGames = [...gameLogs].sort((a, b) => {
        const dateA = new Date(a.dateStr);
        const dateB = new Date(b.dateStr);
        if (dateA - dateB !== 0) return dateA - dateB;
        return (parseInt(a.round) || 0) - (parseInt(b.round) || 0);
    });

    const gamesByDate = {};
    sortedGames.forEach(g => {
        if (!gamesByDate[g.dateStr]) gamesByDate[g.dateStr] = [];
        gamesByDate[g.dateStr].push(g);
    });

    const todayPlayedCount = gamesByDate[selectedDateStr] ? gamesByDate[selectedDateStr].length : 0;
    const nextGameNum = todayPlayedCount + 1;
    let currentPhase = "mid";
    if (nextGameNum === 1) currentPhase = "early";
    else if (nextGameNum >= 4) currentPhase = "late";

    let winPowers = [];

    candidateOrder.forEach((player, orderIdx) => {
        const prevPlayer = candidateOrder[(orderIdx - 1 + pCount) % pCount];
        let orderType = "";
        if (orderIdx === 0) orderType = "first";
        else if (orderIdx === pCount - 1 && pCount > 1) orderType = "last";
        else orderType = "mid_" + orderIdx;

        let totalGames = 0, totalWins = 0;
        let orderGames = 0, orderWins = 0;
        let prevGames = 0, prevWins = 0;
        let phaseGames = 0, phaseWins = 0;
        const personalGames = [];

        Object.keys(gamesByDate).forEach(dStr => {
            const dGames = gamesByDate[dStr];
            const dTotal = dGames.length;
            dGames.forEach((g, idxInDay) => {
                const actual = g.ranks.filter(n => n && n.trim() !== "");
                if (actual.length <= 1 || !actual.includes(player)) return;

                const myRankIdx = actual.indexOf(player);
                const isWin = (myRankIdx === 0);

                totalGames++;
                if (isWin) totalWins++;
                personalGames.push({ actual: actual, myRankIdx: myRankIdx });

                if (g.startOrder && g.startOrder.includes(player)) {
                    const sIdx = g.startOrder.indexOf(player);
                    const sLen = g.startOrder.length;
                    let gOrderType = "";
                    if (sIdx === 0) gOrderType = "first";
                    else if (sIdx === sLen - 1 && sLen > 1) gOrderType = "last";
                    else gOrderType = "mid_" + sIdx;

                    if (gOrderType === orderType) {
                        orderGames++;
                        if (isWin) orderWins++;
                    }

                    const gPrevP = g.startOrder[(sIdx - 1 + sLen) % sLen];
                    if (gPrevP === prevPlayer) {
                        prevGames++;
                        if (isWin) prevWins++;
                    }
                }

                const gNum = idxInDay + 1;
                let gPhase = "mid";
                if (gNum === 1) gPhase = "early";
                else if (gNum === dTotal || gNum >= 4) gPhase = "late";

                if (gPhase === currentPhase) {
                    phaseGames++;
                    if (isWin) phaseWins++;
                }
            });
        });

        const overallWinRate = totalGames > 0 ? (totalWins + 2 * baseProb) / (totalGames + 2) : baseProb;
        const orderWinRate = (orderWins + 3 * overallWinRate) / (orderGames + 3);
        const prevWinRate = (prevWins + 3 * overallWinRate) / (prevGames + 3);
        const phaseWinRate = (phaseWins + 3 * overallWinRate) / (phaseGames + 3);

        const recent7 = personalGames.slice(-7);
        let rWins = 0, rScoreRatioSum = 0;
        recent7.forEach(item => {
            if (item.myRankIdx === 0) rWins++;
            const maxPossible = getEarnedScore(0, item.actual.length) || 1;
            const earned = getEarnedScore(item.myRankIdx, item.actual.length);
            rScoreRatioSum += (earned / maxPossible);
        });
        const recentWinRate = recent7.length > 0 ? ((rWins / recent7.length) * 0.6 + (rScoreRatioSum / recent7.length) * 0.4) : overallWinRate;

        const winPower = Math.max(0.05, (prevWinRate * 0.30) + (orderWinRate * 0.25) + (recentWinRate * 0.25) + (phaseWinRate * 0.20));
        winPowers.push(winPower);
    });

    const totalWinPower = winPowers.reduce((sum, v) => sum + v, 0) || 1;
    const winPcts = winPowers.map(v => (v / totalWinPower) * 100);
    const maxPct = Math.max(...winPcts);
    const minPct = Math.min(...winPcts);

    return { spread: maxPct - minPct };
}
// [V9.96 신규] 1:1 라이벌 정밀 비교 (헤드투헤드 매치업 분석) 독립 함수
function analyzeRivalMatchup() {
 const selA = document.getElementById('rivalPlayerA');
 const selB = document.getElementById('rivalPlayerB');
 const area = document.getElementById('rivalResultArea');
 const resetBtn = document.getElementById('rival-reset-btn');
 const shareBtn = document.getElementById('rival-share-btn');
 if (!selA || !selB || !area) return;

 const playerA = selA.value;
 const playerB = selB.value;

 const filterVal = document.getElementById('statsFilterCount')?.value || "all";
 const monthVal = document.getElementById('statsFilterMonth')?.value || "";
 const rivalGameType = document.getElementById('rivalGameType')?.value || getFilterGameType();
 const rivalGameTypeText = getFilterGameTypeLabel(rivalGameType);
 const labelEl = document.getElementById('rivalFilterLabel');
 if (labelEl) {
 let countText = filterVal === "all" ? "전체" : filterVal + "인";
 let monthText = monthVal ? monthVal : "전체";
 labelEl.innerText = `(${monthText}, ${countText}, ${rivalGameTypeText})`;
 }

 if (!playerA || !playerB) {
 area.style.display = 'none';
 if (resetBtn) resetBtn.style.display = 'none';
 if (shareBtn) shareBtn.style.display = 'none';
 return;
 }

 if (playerA === playerB) {
 area.innerHTML = `<div style="text-align:center; padding:18px; color:var(--accent); font-weight:900; font-size:13.5px;">⚠️ 서로 다른 두 선수를 선택해 주세요!</div>`;
 area.style.display = 'block';
 if (resetBtn) resetBtn.style.display = 'none';
 if (shareBtn) shareBtn.style.display = 'none';
 return;
 }

 const sortedGames = [...gameLogs].sort((a, b) => {
 const dateA = new Date(a.dateStr);
 const dateB = new Date(b.dateStr);
 if (dateA - dateB !== 0) return dateA - dateB;
 return (parseInt(a.round) || 0) - (parseInt(b.round) || 0);
 });

 let matchCount = 0;
 let winA = 0, winB = 0;
 let rankSumA = 0, rankSumB = 0;
 let scoreSumA = 0, scoreSumB = 0;
 let topWinA = 0, topWinB = 0;
 let lastPlaceA = 0, lastPlaceB = 0;
 let curStreakA = 0, maxStreakA = 0;
 let curStreakB = 0, maxStreakB = 0;
 let matchHistory = [];

 sortedGames.forEach(g => {
 if (monthVal && !g.dateStr.startsWith(monthVal)) return;
 if (!matchesGameTypeFilter(g, rivalGameType)) return;
 const actual = g.ranks.filter(n => n && n.trim() !== "");
 if (filterVal !== "all" && actual.length !== parseInt(filterVal)) return;
 if (!actual.includes(playerA) || !actual.includes(playerB)) return;

 const idxA = actual.indexOf(playerA);
 const idxB = actual.indexOf(playerB);
 const pCount = actual.length;

 matchCount++;
 rankSumA += (idxA + 1);
 rankSumB += (idxB + 1);
 scoreSumA += getEarnedScore(idxA, pCount);
 scoreSumB += getEarnedScore(idxB, pCount);

 if (idxA === 0) topWinA++;
 if (idxB === 0) topWinB++;
 if (idxA === pCount - 1 && pCount > 1) lastPlaceA++;
 if (idxB === pCount - 1 && pCount > 1) lastPlaceB++;

 let winnerSide = "";
 if (idxA < idxB) {
 winA++;
 curStreakA++;
 curStreakB = 0;
 if (curStreakA > maxStreakA) maxStreakA = curStreakA;
 winnerSide = "A";
 } else if (idxB < idxA) {
 winB++;
 curStreakB++;
 curStreakA = 0;
 if (curStreakB > maxStreakB) maxStreakB = curStreakB;
 winnerSide = "B";
 }

 const sameDateGames = sortedGames.filter(x => x.dateStr === g.dateStr);
 const gameNumber = sameDateGames.findIndex(x => x.round === g.round) + 1;
 matchHistory.push({
 dateStr: g.dateStr,
 gameNumber: gameNumber,
 rankA: idxA + 1,
 rankB: idxB + 1,
 pCount: pCount,
 winnerSide: winnerSide,
 gameType: normalizeGameType(g)
 });
 });

 if (matchCount === 0) {
 area.innerHTML = `<div style="text-align:center; padding:20px; color:var(--sub-text); font-weight:800;">해당 조건에서 두 선수의 맞대결 기록이 없습니다.</div>`;
 area.style.display = 'block';
 if (resetBtn) resetBtn.style.display = 'none';
 if (shareBtn) shareBtn.style.display = 'none';
 return;
 }

 const pctA = Math.round((winA / matchCount) * 100);
 const pctB = 100 - pctA;
 const avgRankA = (rankSumA / matchCount).toFixed(2);
 const avgRankB = (rankSumB / matchCount).toFixed(2);
 const avgScoreA = (scoreSumA / matchCount).toFixed(2);
 const avgScoreB = (scoreSumB / matchCount).toFixed(2);

 const colorA = getPlayerColor(playerA);
 const colorB = getPlayerColor(playerB);
 const emojiA = playerThemes[playerA] ? playerThemes[playerA].emoji : "🎱";
 const emojiB = playerThemes[playerB] ? playerThemes[playerB].emoji : "🎱";

 let verdictText = "⚖️ 팽팽한 호각세! 한 치 양보 없는 라이벌전";
 if (winA > winB) {
 const diff = winA - winB;
 verdictText = diff >= 10
 ? `🔥 ${playerA} 선수가 상대 전적에서 압도적 우위 (+${diff}승)`
 : `👑 ${playerA} 선수가 근소하게 우세 (+${diff}승 리드)`;
 } else if (winB > winA) {
 const diff = winB - winA;
 verdictText = diff >= 10
 ? `🔥 ${playerB} 선수가 상대 전적에서 압도적 우위 (+${diff}승)`
 : `👑 ${playerB} 선수가 근소하게 우세 (+${diff}승 리드)`;
 }

 const recent5 = matchHistory.slice(-5).reverse();
 let recentHtml = recent5.map(m => {
 const labelA = m.rankA === 1 ? "1위🥇" : (m.rankA === m.pCount ? "꼴찌💀" : `${m.rankA}위`);
 const labelB = m.rankB === 1 ? "1위🥇" : (m.rankB === m.pCount ? "꼴찌💀" : `${m.rankB}위`);
 const badgeWinner = m.winnerSide === "A"
 ? `<span style="color:var(--rank1); font-weight:900;">${playerA} 승</span>`
 : `<span style="color:var(--rankL); font-weight:900;">${playerB} 승</span>`;
 return `<div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.55); padding:8px 10px; border-radius:8px; margin-bottom:6px; font-size:12px; font-weight:800;">
 <span style="color:var(--sub-text);">${getGameTypeBadgeHTML(m.gameType)}${m.dateStr.slice(5)} (${m.gameNumber}G)</span>
 <span style="color:var(--text-color);">${playerA}(${labelA}) vs ${playerB}(${labelB})</span>
 ${badgeWinner}
 </div>`;
 }).join('');

 area.innerHTML = `
 <div style="background:var(--bg); border:1.5px solid rgba(0,0,0,0.06); border-radius:14px; padding:15px 12px;">
 <div style="text-align:center; font-size:12.5px; font-weight:900; color:var(--text-color); margin-bottom:12px;">
 <div style="margin-bottom:4px;">총 <span style="color:var(--accent);">${matchCount}전</span> 맞대결</div>
 <div style="word-break:keep-all; line-height:1.4;">${verdictText}</div>
 </div>

 <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
 <div style="text-align:left;">
 <div style="font-size:16px; font-weight:900; color:${colorA};">${emojiA} ${playerA}</div>
 <div style="font-size:18px; font-weight:900; color:var(--rank1);">${winA}승 <span style="font-size:12px;">(${pctA}%)</span></div>
 </div>
 <div style="text-align:right;">
 <div style="font-size:16px; font-weight:900; color:${colorB};">${emojiB} ${playerB}</div>
 <div style="font-size:18px; font-weight:900; color:var(--rankL);">${winB}승 <span style="font-size:12px;">(${pctB}%)</span></div>
 </div>
 </div>

 <div class="rival-gauge-wrap">
 <div class="rival-gauge-a" style="width:${pctA}%;"></div>
 <div class="rival-gauge-b" style="width:${pctB}%;"></div>
 </div>

 <div style="display:flex; flex-direction:column; gap:6px; margin-top:12px; font-size:12.5px; font-weight:800;">
 <div style="display:flex; justify-content:space-between; background:rgba(255,255,255,0.55); padding:8px 12px; border-radius:8px;">
 <span style="color:${colorA}; font-weight:900;">${avgRankA}위</span>
 <span style="color:var(--sub-text);">맞대결 평균 순위</span>
 <span style="color:${colorB}; font-weight:900;">${avgRankB}위</span>
 </div>
 <div style="display:flex; justify-content:space-between; background:rgba(255,255,255,0.55); padding:8px 12px; border-radius:8px;">
 <span style="color:${colorA}; font-weight:900;">${avgScoreA}점</span>
 <span style="color:var(--sub-text);">맞대결 평균 승점</span>
 <span style="color:${colorB}; font-weight:900;">${avgScoreB}점</span>
 </div>
 <div style="display:flex; justify-content:space-between; background:rgba(255,255,255,0.55); padding:8px 12px; border-radius:8px;">
 <span style="color:var(--rank1); font-weight:900;">${topWinA}회 / ${lastPlaceA}회</span>
 <span style="color:var(--sub-text);">동반 게임 1위 / 꼴찌</span>
 <span style="color:var(--rankL); font-weight:900;">${topWinB}회 / ${lastPlaceB}회</span>
 </div>
 <div style="display:flex; justify-content:space-between; background:rgba(255,255,255,0.55); padding:8px 12px; border-radius:8px;">
 <span style="color:${colorA}; font-weight:900;">${maxStreakA}연승</span>
 <span style="color:var(--sub-text);">맞대결 최다 연승</span>
 <span style="color:${colorB}; font-weight:900;">${maxStreakB}연승</span>
 </div>
 </div>

 <div style="margin-top:14px; border-top:1px dashed rgba(0,0,0,0.1); padding-top:10px;">
 <div style="font-size:11.5px; font-weight:900; color:var(--sub-text); margin-bottom:8px; text-align:center;">최근 맞대결 기록 (최대 5G)</div>
 ${recentHtml}
 </div>
 </div>
 `;

 area.style.display = 'block';
 if (resetBtn) resetBtn.style.display = 'block';
 if (shareBtn) shareBtn.style.display = 'block';
 setTimeout(() => { area.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
}

// [V9.96 신규] 1:1 라이벌 정밀 비교 스크린샷 공유 버튼 연동
function shareRivalResult() {
  const pA = document.getElementById('rivalPlayerA')?.value || "선수A";
  const pB = document.getElementById('rivalPlayerB')?.value || "선수B";
  captureAndShare('rival-capture-area', 'rival-share-btn', `rival_${pA}_vs_${pB}.png`, '1:1 라이벌 정밀 비교', `${pA} vs ${pB} 헤드투헤드 매치업 분석 결과입니다!`);
}

// [V10.00] 화면 우측 하단 "맨 위로" 버튼 클릭 시 앱 최상단 이동 독립 함수
function scrollToAppTop() {
  triggerHaptic(10);
  try {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
}

// [V10.00] 스크롤 위치에 따른 "맨 위로" 버튼 자동 노출/숨김 제어 독립 함수
function updateScrollTopBtnVisibility() {
  const btn = document.getElementById('scrollTopBtn');
  if (!btn) return;
  const scrollY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
  if (scrollY > 120) {
    btn.classList.add('visible');
  } else {
    btn.classList.remove('visible');
  }
}

window.addEventListener('scroll', updateScrollTopBtnVisibility, { passive: true });
window.addEventListener('load', updateScrollTopBtnVisibility);// [V9.96] 1:1 라이벌 정밀 비교 선택 및 결과 초기화 독립 함수
function resetRivalMatchup() {
 triggerHaptic(10);
 const selA = document.getElementById('rivalPlayerA');
 const selB = document.getElementById('rivalPlayerB');
 const area = document.getElementById('rivalResultArea');
 const resetBtn = document.getElementById('rival-reset-btn');
 const shareBtn = document.getElementById('rival-share-btn');
 const selGT = document.getElementById('rivalGameType');
 if (selA) selA.value = '';
 if (selB) selB.value = '';
 if (selGT) selGT.value = getFilterGameType();
 if (area) {
 area.innerHTML = '';
 area.style.display = 'none';
 }
 if (resetBtn) resetBtn.style.display = 'none';
 if (shareBtn) shareBtn.style.display = 'none';
}

// ============================================================
// 📘 V11.30 앱 내장 도움말(Help Guide) 독립 모듈
// ============================================================
const BILLIARD_HELP_CATEGORIES = [
  { key: 'all', label: '전체' },
  { key: 'play', label: '🎮 경기·초구' },
  { key: 'dash', label: '🎛️ 대시보드·달력' },
  { key: 'score', label: '🏆 승점·티어·전적' },
  { key: 'analysis', label: '📊 심층 분석' },
  { key: 'search', label: '🔍 검색·공유' },
  { key: 'settings', label: '⚙️ 설정·백업' }
];

const BILLIARD_HELP_SECTIONS = [
  {
    id: 'help-score-system',
    category: 'score',
    badge: 'v11.30 핵심',
    title: '인원별 차등 승점제 (정수 7점 만점 기준)',
    keywords: '승점 점수 2인 3인 4인 5인 7점 평균승점 v11.30 차등',
    targetId: 'scoreRankCard',
    targetLabel: '멤버별 승점 순위 카드로 이동',
    html: `
      <div>2인 경기 1위 시 평균 승점이 하락하는 문제를 해소하기 위해 <b>인원별 차등 승점제(최대 7점)</b>를 적용합니다. 모든 인원수에서 <b>꼴찌는 0점</b>입니다.</div>
      <table class="help-mini-table">
        <thead>
          <tr><th>인원</th><th>1위🥇</th><th>2위</th><th>3위</th><th>4위</th><th>꼴찌💀</th></tr>
        </thead>
        <tbody>
          <tr><td><b>2인</b></td><td><b>+4</b></td><td>-</td><td>-</td><td>-</td><td>0</td></tr>
          <tr><td><b>3인</b></td><td><b>+5</b></td><td>+2</td><td>-</td><td>-</td><td>0</td></tr>
          <tr><td><b>4인</b></td><td><b>+6</b></td><td>+3</td><td>+1</td><td>-</td><td>0</td></tr>
          <tr><td><b>5인</b></td><td><b>+7</b></td><td>+4</td><td>+2</td><td>+1</td><td>0</td></tr>
        </tbody>
      </table>
      <div class="help-tip-box">💡 월별 선수 전적 검색의 <b>평균득점 원형 링 그래프</b>도 7점 만점 기준으로 자동 동기화됩니다.</div>
    `
  },
  {
    id: 'help-game-type',
    category: 'play',
    badge: '경기 설정',
    title: '게임 방식(4구 / 3구) 및 인원(2~5명) 선택',
    keywords: '4구 3구 게임방식 인원수 2명 3명 4명 5명 분류 규칙',
    targetId: 'inputCard',
    targetLabel: '경기 입력 카드로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>게임 인원</b>: 2명~5명 선택 시 순위 입력 칸이 자동 조정되며 초구 추첨 영역으로 이동합니다.</li>
        <li><b>게임 방식</b>: <b>4구 / 3구</b> 라디오 버튼으로 경기 방식을 구분하여 저장합니다.</li>
        <li><b>과거 데이터 호환 규칙</b>: <b>2026년 11월 이전</b> 누적 기록은 자동으로 <b>4구</b>로 분류되며, <b>2026년 12월 이후</b>부터는 저장된 방식(4구/3구)으로 분리 집계됩니다.</li>
      </ul>
    `
  },
  {
    id: 'help-first-break',
    category: 'play',
    badge: '초구 추첨',
    title: '초구 추첨 3가지 모드 & 중복 방지 로직',
    keywords: '초구 추첨 랜덤 꼴찌 우선 AI 밸런스 매칭 순서 결정',
    targetId: 'drawModeWrap',
    targetLabel: '초구 추첨 영역으로 이동',
    html: `
      <div>참여 선수 칩을 인원수에 맞게 선택한 뒤 3가지 모드 중 하나를 골라 추첨합니다.</div>
      <ul class="help-bullet-list">
        <li><b>🎲 기본 랜덤</b>: 직전 게임 초구 당첨자 연속 배제 및 순번 중복을 최소화해 공정하게 추첨합니다.</li>
        <li><b>💀 직전 꼴찌 우선</b>: 직전 게임 최하위 선수에게 초구 우선권을 부여합니다.</li>
        <li><b>⚖️ AI 밸런스 매칭</b>: 누적 상성·순번 데이터를 분석해 가장 균형 잡힌 타순을 자동 추천합니다.</li>
      </ul>
      <div class="help-tip-box">🚨 초구 추첨 후 경기가 끝나면 깜빡이는 <b>순위 저장</b> 버튼을 눌러 반드시 기록을 저장하세요!</div>
    `
  },
  {
    id: 'help-ai-predict',
    category: 'play',
    badge: 'AI 브리핑',
    title: 'AI 승부 예측 브리핑 & 실시간 현장 주의보',
    keywords: 'AI 승부예측 확률 주의보 브리핑 10G 그래프 최근 흐름',
    targetId: 'drawCardArea',
    targetLabel: '초구 추첨 / AI 예측으로 이동',
    html: `
      <div>초구 추첨을 완료하면 누적 빅데이터를 기반으로 <b>이번 GAME AI 승부 예측</b>과 <b>현장 주의보</b>가 자동 표시됩니다.</div>
      <ul class="help-bullet-list">
        <li><b>앞주자 상성 성적 (30%)</b>: 바로 앞 순서 선수 뒤에서 쳤을 때의 실제 성적</li>
        <li><b>배정 순번 실전 승률 (25%)</b>: 뽑힌 순번(초구~말구)에서의 역대 승률</li>
        <li><b>최근 7G 컨디션 (25%)</b>: 최근 7경기 평균 승점 및 연승/연꼴 흐름</li>
        <li><b>당일 라운드 체력 (20%)</b>: 첫판·중반·장기전 구간별 강점</li>
      </ul>
      <div class="help-tip-box">📈 추첨 팝업 직후 <b>참여 선수 최근 10경기 흐름 그래프</b>가 10초 카운트다운과 함께 표시됩니다.</div>
    `
  },
  {
    id: 'help-save-edit-replay',
    category: 'play',
    badge: '기록·복기',
    title: '순위 저장/수정/삭제 · 오늘의 복기 · LIVE 한줄 중계록',
    keywords: '저장 수정 삭제 오늘의 복기 한줄 중계록 순서 확인',
    targetId: 'inputCard',
    targetLabel: '오늘의 경기 기록으로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>순위 저장</b>: 1위~꼴찌까지 선수를 선택 후 저장하면 구글 시트 클라우드에 실시간 동기화됩니다.</li>
        <li><b>수정 / 삭제 / 순서 보기</b>: 하단 <b>DAY'S RECORD</b>의 각 게임 항목을 터치하면 오버레이 메뉴(순서·수정·삭제)가 열립니다.</li>
        <li><b>오늘의 복기 & LIVE 중계록</b>: 당일 경기 요약 배너에서 초구·1위·꼴찌 흐름 복기 팝업과 경기별 한줄 중계록을 확인할 수 있습니다.</li>
      </ul>
    `
  },
  {
    id: 'help-dashboard',
    category: 'dash',
    badge: '대시보드',
    title: '대시보드 8대 핵심 지표 & 카드 터치 상세 팝업',
    keywords: '대시보드 총게임수 럭키가이 MVP 지갑전사 최다초구 최다말구 7게임 레코드 철벽방어',
    targetId: 'dashboardCard',
    targetLabel: '대시보드로 이동',
    html: `
      <div>대시보드의 <b>모든 지표 카드를 터치</b>하면 산출 기준 및 순위 상세 팝업이 열리며 바로 스크린샷 공유도 가능합니다.</div>
      <ul class="help-bullet-list">
        <li><b>최고의 럭키 가이 🍀</b>: 평균 승점·평균 순위 기반 최고 가성비 선수</li>
        <li><b>월간 MVP 👑 / 지갑 전사 💸</b>: 최고 평균 승점 선수 / 최다 꼴찌 비율 선수</li>
        <li><b>MOST FIRST BREAKS 🎱 / LAST TURNS 💀</b>: 본인 참여 경기 기준 최다 초구·말구 확률</li>
        <li><b>최근 7게임 레코드 & 철벽 방어 🛡️</b>: 최근 7G 다승·최고승점 및 뒷순서 견제 1위</li>
      </ul>
    `
  },
  {
    id: 'help-timeline-awards',
    category: 'dash',
    badge: '타임라인·시상식',
    title: '실시간 게임 타임라인 & 월간 종합 하이라이트 시상식',
    keywords: '타임라인 선공승 역전승 치열한승부 월간 종합 하이라이트 시상식',
    targetId: 'live-timeline-container',
    targetLabel: '실시간 타임라인으로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>실시간 타임라인 (최대 10G)</b>: 초구 1위(🔥 압도적 선공승), 말구 1위(⚡ 짜릿한 역전승), 중간 순번·2인전(⚔️ 치열한 승부)으로 자동 분류합니다.</li>
        <li><b>🏆 월간 종합 하이라이트</b>: 원하는 월을 선택하고 버튼을 누르면 해당 월의 주요 부문 수상자를 시상식 카드로 모아보며 이미지로 공유할 수 있습니다.</li>
      </ul>
    `
  },
  {
    id: 'help-calendar',
    category: 'dash',
    badge: '캘린더',
    title: '달력 기록 날짜 선택 & 빠른 이동',
    keywords: '달력 캘린더 날짜 기록없음 월이동',
    targetId: 'calendarGrid',
    targetLabel: '달력으로 이동',
    html: `
      <ul class="help-bullet-list">
        <li>◀ / ▶ 버튼으로 월을 이동할 수 있으며, 경기가 있었던 날짜는 강조 표시 및 하단 기록 날짜 바로가기 버튼으로 표시됩니다.</li>
        <li>날짜를 터치하면 해당 일자의 경기 기록을 불러오며, 기록이 없는 날짜는 <b>기록 없음</b> 안내 토스트가 표시됩니다.</li>
      </ul>
    `
  },
  {
    id: 'help-cumulative-stats',
    category: 'score',
    badge: '누적 전적',
    title: '멤버별 누적 전적 (3중 필터 & 횟수/% 전환)',
    keywords: '누적전적 필터 월별 인원별 방식별 승률 퍼센트 횟수 전환',
    targetId: 'stats-capture-area',
    targetLabel: '멤버별 누적 전적으로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>3중 통합 필터</b>: <b>월별 순위</b> · <b>인원(전체/2~5인)</b> · <b>방식(전체/4구/3구)</b>을 조합하면 대시보드와 하단 모든 분석 카드가 실시간 연동됩니다.</li>
        <li><b>횟수 ↔ 비율(%) 토글</b>: 표 상단의 <b>1위🥇 · 2위 · 3위 · 4위 · 꼴찌💀</b> 헤더를 터치하면 횟수 표시와 퍼센트(%) 표시가 즉시 전환됩니다.</li>
        <li><b>정렬 기준</b>: 기본적으로 <b>평균 승점</b>이 높은 순으로 자동 정렬됩니다.</li>
      </ul>
    `
  },
  {
    id: 'help-profile-tier-mbti',
    category: 'score',
    badge: '상세 프로필',
    title: '개인 상세 프로필 (티어 5단계 · 컨디션 · 당구 MBTI · 천적)',
    keywords: '티어 챌린저 플래티넘 골드 실버 브론즈 컨디션 도깨비 MBTI 천적 샌드백 최근10경기',
    targetId: 'stats-capture-area',
    targetLabel: '누적 전적(선수 클릭)으로 이동',
    html: `
      <div>누적 전적 표에서 <b>선수 이름을 터치</b>하면 최근 10경기 흐름과 상세 프로필 카드가 열립니다.</div>
      <ul class="help-bullet-list">
        <li><b>랭킹 티어</b>: 👑챌린저(60+) · 💎플래티넘(50+) · 🥇골드(40+) · 🥈실버(30+) · 🥉브론즈(30미만)</li>
        <li><b>최근 컨디션</b>: ☀️최상(1위 30%↑) · ⛅보통 · ⚡도깨비(1위·꼴찌 모두 30%↑) · 🌧️비상(꼴찌 30%↑)</li>
        <li><b>당구 MBTI 성향</b>: 승률 35% & 생존율 80% 기준 4유형(전략적 지배자·폭격형 호랑이·철벽 거북이·성장하는 꿈나무)</li>
        <li><b>나의 천적 / 나의 샌드백</b>: 1:1 상대 승률 기반 가장 까다로운 상대와 가장 강한 상대 표시</li>
      </ul>
    `
  },
  {
    id: 'help-defense',
    category: 'analysis',
    badge: '디펜스',
    title: '🛡️ Defense 순위 (뒷순서 견제력 분석)',
    keywords: '디펜스 defense 뒷순서 방어 평균순위 견제',
    targetId: 'defenseCard',
    targetLabel: 'Defense 순위 카드로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>집계 원리</b>: 본인 바로 뒷순서에서 친 선수들의 평균 순위를 집계합니다. 뒷순서 선수의 평균 순위 숫자가 클수록(하위권일수록) <b>철벽 방어력</b>이 높음을 뜻합니다.</li>
        <li><b>상세 팝업</b>: 디펜스 표에서 선수 행을 터치하면 어떤 선수들에게 특히 강한 견제를 했는지 타 선수별 상세 순위 팝업을 볼 수 있습니다.</li>
      </ul>
    `
  },
  {
    id: 'help-lastplace-streak',
    category: 'analysis',
    badge: '기록·기네스',
    title: '📉 마지막 최하위 기록(D-DAY+) & 🔥 연승·연꼴 기네스북',
    keywords: '마지막 최하위 꼴찌 D-DAY 연승 연속꼴찌 기네스북 현재흐름',
    targetId: 'lastPlaceCard',
    targetLabel: '최하위·기네스북 카드로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>마지막 최하위 기록</b>: 각 선수가 가장 최근에 꼴찌를 기록한 날짜, 이후 무꼴찌 연속 게임 수, 경과 일수(<b>D-DAY+</b>)를 추적합니다.</li>
        <li><b>연승 & 연속 꼴찌 기네스북</b>: 역대 최다 연승🥇, 최다 연속 꼴찌💀 기록과 현재 진행 중인 연승/연꼴 흐름을 한눈에 보여줍니다.</li>
      </ul>
    `
  },
  {
    id: 'help-strategy-order',
    category: 'analysis',
    badge: '상성·순번',
    title: '🎯 멤버별 상성 분석 & 🎲 순번별 성적 분석',
    keywords: '상성 특정선수 뒤 순번별 초구 중구 말구 성적 분석',
    targetId: 'strategyCard',
    targetLabel: '상성·순번 분석 카드로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>멤버별 상성 분석</b>: 분석 선수를 선택하면 <b>특정 선수 바로 뒷순서</b>에서 쳤을 때의 1위율·꼴찌율·평균 순위를 비교해 유리한 앞주자를 찾아줍니다.</li>
        <li><b>순번별 성적 분석</b>: 초구(1번)~말구(마지막) 각 순번별 승률과 평균 승점을 분석해 본인에게 가장 잘 맞는 타순을 확인합니다.</li>
      </ul>
    `
  },
  {
    id: 'help-stamina-rival',
    category: 'analysis',
    badge: '체력·라이벌',
    title: '⏱️ 라운드별 체력/집중력 분석 & ⚔️ 1:1 라이벌 정밀 비교',
    keywords: '체력 집중력 첫판 중반 막판 장기전 라이벌 1:1 헤드투헤드 매치업',
    targetId: 'staminaCard',
    targetLabel: '체력·라이벌 비교 카드로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>체력/집중력 분석</b>: 당일 <b>첫판(1G) · 중반 · 막판/장기전(4G+)</b> 성적을 비교해 6가지 체력 유형(강철체력·슬로우 스타터·첫판 제왕 등)을 진단합니다.</li>
        <li><b>1:1 라이벌 정밀 비교</b>: 선수 A와 선수 B를 선택하면 같은 게임에 동반 참여한 경기만 추출해 상대 전적, 우위 승률, 최근 흐름을 헤드투헤드로 정밀 비교합니다.</li>
      </ul>
    `
  },
  {
    id: 'help-monthly-search',
    category: 'search',
    badge: '전적 검색',
    title: '🔍 월별 선수 전적 검색 & 아이폰 원형 링 그래프',
    keywords: '월별 검색 전체기간 원형링 그래프 승률 평균득점 생존율 참여일수',
    targetId: 'searchCard',
    targetLabel: '월별 선수 전적 검색으로 이동',
    html: `
      <ul class="help-bullet-list">
        <li>검색월(또는 <b>전체 기간으로 리셋</b>), 선수명, 게임 방식(전체/4구/3구)을 지정해 상세 전적을 조회합니다.</li>
        <li>실제 게임 <b>참여 일수</b>, 월간 순위·총/평균 승점·티어·컨디션과 함께 <b>승률 · 평균득점(7점 기준) · 생존율</b> 3종 원형 링 그래프를 제공합니다.</li>
      </ul>
    `
  },
  {
    id: 'help-share-screenshot',
    category: 'search',
    badge: '공유',
    title: '📸 모든 카드 & 팝업 원터치 스크린샷 공유',
    keywords: '스크린샷 캡처 공유 카카오톡 이미지 저장 html2canvas',
    targetId: 'stats-share-btn',
    targetLabel: '스크린샷 공유 버튼 확인',
    html: `
      <div>누적 전적, 승점 순위, 디펜스, 최하위 기록, 기네스북, 상성·순번·체력·라이벌, 월별 검색 및 대시보드 상세 팝업까지 모두 <b>📸 스크린샷 공유</b>를 지원합니다.</div>
      <div class="help-tip-box">💡 현재 선택된 테마(모던 미니멀·라운지 골드·네이비 글래스 등)의 배경색과 가독성이 그대로 깔끔하게 캡처됩니다.</div>
    `
  },
  {
    id: 'help-themes-zoom',
    category: 'settings',
    badge: '화면·테마',
    title: '🎨 11종 테마 모드 · 화면 확대(1.2x) · 맨위로 버튼',
    keywords: '테마 모던미니멀 라운지골드 네이비글래스 다크 파스텔 확대 줌 맨위로',
    targetId: 'inputCard',
    targetLabel: '테마·화면 크기 설정으로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>11종 테마</b>: 모던 미니멀(기본), 라운지 골드, 네이비 글래스 프리미엄 3종 + 네이비, 다크, 파스텔 6종을 지원하며 선택한 테마는 자동 저장됩니다.</li>
        <li><b>화면 크기</b>: 기본(1.0배) / 확대(1.2배) 전환 가능하며 팝업과 플로팅 버튼은 화면 밖으로 넘치지 않게 자동 역보정됩니다.</li>
        <li><b>▲ 맨위로 & ❓ 도움말</b>: 우측 하단 반투명 플로팅 버튼으로 언제든 최상단 이동 및 도움말 열기가 가능합니다.</li>
      </ul>
    `
  },
  {
    id: 'help-backup-sync',
    category: 'settings',
    badge: '백업·연동',
    title: '📥 데이터 백업/복구 · 클라우드 동기화 · 안전 초기화',
    keywords: '백업 복구 JSON 구글시트 동기화 초기화 앱종료',
    targetId: 'resetSteps',
    targetLabel: '데이터 관리 영역으로 이동',
    html: `
      <ul class="help-bullet-list">
        <li><b>클라우드 자동 동기화</b>: 모든 경기 기록은 구글 시트(Apps Script)에 안전하게 저장·동기화됩니다.</li>
        <li><b>📥 백업 / 📤 복구</b>: 전체 경기 기록을 JSON 파일로 내려받거나 복구할 수 있습니다.</li>
        <li><b>⚠️ 모든 데이터 초기화</b>: 실수 방지를 위해 다단계 확인 절차를 거쳐야만 실행됩니다.</li>
      </ul>
    `
  }
];

let currentHelpCategory = 'all';
let currentHelpKeyword = '';
let openHelpItemIds = new Set(['help-score-system']);

function escapeHelpHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFilteredHelpItems() {
  const kw = currentHelpKeyword.trim().toLowerCase();
  return BILLIARD_HELP_SECTIONS.filter((item) => {
    const catMatch = currentHelpCategory === 'all' || item.category === currentHelpCategory;
    if (!catMatch) return false;
    if (!kw) return true;
    const hay = `${item.title} ${item.badge} ${item.keywords} ${item.html.replace(/<[^>]+>/g, ' ')}`.toLowerCase();
    return hay.includes(kw);
  });
}

function renderHelpTabs() {
  const wrap = document.getElementById('helpCategoryTabs');
  if (!wrap) return;
  wrap.innerHTML = BILLIARD_HELP_CATEGORIES.map((cat) => {
    const activeCls = currentHelpCategory === cat.key ? 'active' : '';
    return `<button type="button" class="help-tab-btn ${activeCls}" onclick="selectHelpCategory('${cat.key}')">${cat.label}</button>`;
  }).join('');
}

function renderHelpList() {
  const listEl = document.getElementById('helpBodyList');
  const countEl = document.getElementById('helpResultCount');
  if (!listEl) return;

  const items = getFilteredHelpItems();
  if (countEl) {
    countEl.textContent = `총 ${items.length}개 항목 · v11.30 기준`;
  }

  if (items.length === 0) {
    listEl.innerHTML = `<div class="help-empty-state">🔍 "<b>${escapeHelpHtml(currentHelpKeyword)}</b>"에 해당하는 도움말이 없습니다.<br>다른 키워드(예: 승점, 초구, 디펜스, 3구, 백업)로 검색해 보세요.</div>`;
    return;
  }

  if (currentHelpKeyword.trim() && items.length <= 4) {
    items.forEach((it) => openHelpItemIds.add(it.id));
  }

  listEl.innerHTML = items.map((item) => {
    const isOpen = openHelpItemIds.has(item.id);
    const jumpBtn = item.targetId
      ? `<button type="button" class="help-jump-btn" onclick="jumpToHelpSection('${item.targetId}')">📍 ${item.targetLabel}</button>`
      : '';
    return `
      <div class="help-accordion-item ${isOpen ? 'open' : ''}" id="acc-${item.id}">
        <button type="button" class="help-accordion-head" onclick="toggleHelpAccordion('${item.id}')" aria-expanded="${isOpen ? 'true' : 'false'}">
          <div class="help-accordion-head-left">
            <span class="help-item-badge">${item.badge}</span>
            <span class="help-item-title">${item.title}</span>
          </div>
          <span class="help-accordion-arrow">▼</span>
        </button>
        <div class="help-accordion-body">
          ${item.html}
          ${jumpBtn}
        </div>
      </div>
    `;
  }).join('');
}

function openHelpModal(initialCategory = 'all', initialKeyword = '') {
  if (typeof triggerHaptic === 'function') triggerHaptic(10);
  currentHelpCategory = initialCategory || 'all';
  currentHelpKeyword = initialKeyword || '';

  const input = document.getElementById('helpSearchInput');
  const clearBtn = document.getElementById('helpSearchClearBtn');
  if (input) input.value = currentHelpKeyword;
  if (clearBtn) clearBtn.style.display = currentHelpKeyword ? 'flex' : 'none';

  renderHelpTabs();
  renderHelpList();

  const modal = document.getElementById('help-modal');
  if (modal) modal.style.display = 'flex';
}

function closeHelpModal() {
  const modal = document.getElementById('help-modal');
  if (modal) modal.style.display = 'none';
}

function selectHelpCategory(catKey) {
  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  currentHelpCategory = catKey;
  renderHelpTabs();
  renderHelpList();
  const listEl = document.getElementById('helpBodyList');
  if (listEl) listEl.scrollTop = 0;
}

function filterHelpByKeyword(val) {
  currentHelpKeyword = val || '';
  const clearBtn = document.getElementById('helpSearchClearBtn');
  if (clearBtn) clearBtn.style.display = currentHelpKeyword ? 'flex' : 'none';
  renderHelpList();
}

function clearHelpSearch() {
  const input = document.getElementById('helpSearchInput');
  if (input) {
    input.value = '';
    input.focus();
  }
  filterHelpByKeyword('');
}

function toggleHelpAccordion(itemId) {
  if (typeof triggerHaptic === 'function') triggerHaptic(6);
  if (openHelpItemIds.has(itemId)) {
    openHelpItemIds.delete(itemId);
  } else {
    openHelpItemIds.add(itemId);
  }
  const el = document.getElementById(`acc-${itemId}`);
  if (el) {
    const isOpen = openHelpItemIds.has(itemId);
    el.classList.toggle('open', isOpen);
    const btn = el.querySelector('.help-accordion-head');
    if (btn) btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }
}

function jumpToHelpSection(targetId) {
  if (typeof triggerHaptic === 'function') triggerHaptic(10);
  closeHelpModal();
  setTimeout(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const card = target.closest('.card, .calendar-card, .danger-zone') || target;
    card.classList.remove('help-jump-highlight');
    void card.offsetWidth;
    card.classList.add('help-jump-highlight');
    setTimeout(() => card.classList.remove('help-jump-highlight'), 1700);
  }, 140);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const modal = document.getElementById('help-modal');
    if (modal && modal.style.display === 'flex') {
      closeHelpModal();
    }
  }
});
