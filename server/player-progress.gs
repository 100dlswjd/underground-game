/**
 * Private operational progress summaries for v1.52 (rebirth-aware, backward compatible).
 * Requires account-transfer.gs in the same Apps Script project.
 * A:F unchanged; G:W legacy summary; X:AI expanded statistics.
 */
var PROGRESS_HEADERS_=['현재 행성 번호','현재 행성 이름','최고 방문 행성','최고 해금 행성','현재 깊이(m)','클리어 행성 수','평균 장비 레벨','골드 가수','골드 지수','누적 플레이 시간(초)','시간 집계 범위','개봉 상자 수','광물 수집량','일반 유물 수집량','마지막 진행 갱신','게임 버전','진행 인증 세대'];
var PROGRESS_COL_=7;
var PROGRESS_BASE_LAST_=23;
var PROGRESS_STATS_COL_=24;
var PROGRESS_STATS_HEADERS_=['환생 횟수','누적 환생 포인트','사용 환생 포인트','보유 환생 포인트','이번 회차 클리어 수','역대 확인 최고 평균 장비 레벨','최고 일반 유물 레벨','평균 일반 유물 레벨(보유)','일반 유물 종류 수','MAX 장비 수','MAX 일반 유물 수','상세 통계 갱신일'];
var PROGRESS_LAST_=35;
function progressHeaders_(sh,start,headers) {
  var range=sh.getRange(1,start,1,headers.length),existing=range.getValues()[0];
  if(existing.every(function(v){return v==='';})){
    if(sh.getLastColumn()>=start)throw Error('Unrecognized existing columns at '+start);
    range.setValues([headers]);
  }else if(existing.some(function(v,i){return v!==headers[i];}))throw Error('Progress columns conflict at '+start);
}
function progressColumns_(sh) {
  if(sh.getMaxColumns()<PROGRESS_LAST_)sh.insertColumnsAfter(sh.getMaxColumns(),PROGRESS_LAST_-sh.getMaxColumns());
  progressHeaders_(sh,PROGRESS_COL_,PROGRESS_HEADERS_);
  progressHeaders_(sh,PROGRESS_STATS_COL_,PROGRESS_STATS_HEADERS_);
}
function progressStatsValid_(x,average) {
  if(!x||typeof x!=='object'||Array.isArray(x))return false;
  function int(n,max){return Number.isSafeInteger(n)&&n>=0&&n<=max;}
  function level(n){return Number.isFinite(n)&&n>=0&&n<=10000;}
  return int(x.rebirthCount,1000000000000)&&int(x.rebirthEarned,1000000000000)
    &&int(x.rebirthSpent,x.rebirthEarned)&&int(x.rebirthAvailable,x.rebirthEarned)
    &&x.rebirthSpent+x.rebirthAvailable===x.rebirthEarned
    &&int(x.cycleCleared,50)&&level(x.peakAverageLevel)&&x.peakAverageLevel>=Math.min(10000,average)
    &&int(x.relicKinds,1000)&&int(x.maxRelicLevel,10000)&&level(x.avgRelicLevel)
    &&x.avgRelicLevel<=x.maxRelicLevel
    &&(x.relicKinds===0?x.maxRelicLevel===0&&x.avgRelicLevel===0:x.maxRelicLevel>=1&&x.avgRelicLevel>=1)
    &&int(x.maxEquipmentCount,30)&&int(x.maxRelicCount,x.relicKinds)
    &&(x.maxRelicCount===0||x.maxRelicLevel===10000);
}
function progressStatsRow_(snapshot,prior,sameGeneration,now){
  var x=snapshot.stats,previous=sameGeneration?prior.slice(17):Array(PROGRESS_STATS_HEADERS_.length).fill('');
  // The previous server-observed average is useful even for legacy clients.
  var peak=Math.max(Math.min(10000,snapshot.averageLevel),sameGeneration&&typeof prior[6]==='number'?Math.min(10000,prior[6]):0,typeof previous[5]==='number'?previous[5]:0,x?x.peakAverageLevel:0);
  if(!x){previous[5]=peak;return previous;}
  return [x.rebirthCount,x.rebirthEarned,x.rebirthSpent,x.rebirthAvailable,x.cycleCleared,peak,x.maxRelicLevel,x.avgRelicLevel,x.relicKinds,x.maxEquipmentCount,x.maxRelicCount,now];
}
function progressGeneration_(hash) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,'UG10K-progress-generation:'+hash));
}
function progressValid_(s) {
  if(!s||typeof s!=='object'||Array.isArray(s))return false;
  function integer(n,min,max){return Number.isSafeInteger(n)&&n>=min&&n<=max;}
  function count(n){return integer(n,0,Number.MAX_SAFE_INTEGER);}
  return integer(s.planet,1,50)&&integer(s.highestVisited,s.planet,50)&&integer(s.highestUnlocked,s.planet,50)
    &&integer(s.depth,0,10000)&&integer(s.cleared,0,50)
    &&typeof s.planetName==='string'&&s.planetName.length>=1&&s.planetName.length<=60&&!/^[=+@\-\s]|[\x00-\x1f\x7f]/.test(s.planetName)
    &&Number.isFinite(s.averageLevel)&&s.averageLevel>=0&&s.averageLevel<=1000000000000
    &&Number.isFinite(s.goldM)&&integer(s.goldE,-1000000000000000,1000000000000000)&&(s.goldM===0?s.goldE===0:s.goldM>=1&&s.goldM<10)
    &&count(s.playSeconds)&&typeof s.playtimeComplete==='boolean'&&count(s.opened)&&count(s.oreCount)&&count(s.relicCount)
    &&typeof s.version==='string'&&/^\d{1,3}\.\d{1,3}(?:\.\d{1,3})?$/.test(s.version)
    &&(!Object.prototype.hasOwnProperty.call(s,'stats')||progressStatsValid_(s.stats,s.averageLevel));
}
function progressUpdate_(p) {
  var s=p.snapshot;
  if(typeof p.id!=='string'||p.id.length!==36||typeof p.token!=='string'||p.token.length!==72||!progressValid_(s))return {ok:false,progress:true,code:'INVALID_PROGRESS'};
  var sh=transferSheet_(),before=transferRow_(sh,p.id);
  if(!before||!transferAuthenticate_(p.id,p.token))return {ok:false,progress:true,code:'AUTH_FAILED'};
  var lock=LockService.getScriptLock();lock.waitLock(15000);
  try {
    sh=transferSheet_();
    var current=transferRow_(sh,p.id);
    if(!transferSameRow_(before,current))return {ok:false,progress:true,code:'AUTH_CHANGED'};
    progressColumns_(sh);
    var row=sh.getRange(current.row,PROGRESS_COL_,1,PROGRESS_LAST_-PROGRESS_COL_+1);
    var prior=row.getValues()[0],generation=progressGeneration_(current.hash),now=new Date();
    // Rate limit ordinary and repeated requests; a token reset starts a fresh generation.
    if(prior[16]===generation&&prior[14] instanceof Date){
      var remaining=5000-(now.getTime()-prior[14].getTime());
      if(remaining>0)return {ok:false,progress:true,code:'RATE_LIMIT',retryAfterMs:remaining};
    }
    // G:AI written in one batch; A:F remain untouched. Legacy clients retain the last detailed report.
    sh.getRange(current.row,8).setNumberFormat('@');
    sh.getRange(current.row,22).setNumberFormat('@');
    sh.getRange(current.row,21).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sh.getRange(current.row,35).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    var extended=progressStatsRow_(s,prior,prior[16]===generation,now);
    row.setValues([[s.planet,s.planetName,s.highestVisited,s.highestUnlocked,s.depth,s.cleared,s.averageLevel,s.goldM,s.goldE,s.playSeconds,s.playtimeComplete?'전체':'부분',s.opened,s.oreCount,s.relicCount,now,s.version,generation].concat(extended)]);
    SpreadsheetApp.flush();
    return {ok:true,progress:true};
  }finally{lock.releaseLock();}
}
function progressResetCleanup_(p) {
  if(typeof p.id!=='string'||typeof p.newToken!=='string')return;
  var sh=transferSheet_(),before=transferRow_(sh,p.id);
  if(!before||!transferAuthenticate_(p.id,p.newToken))return;
  var lock=LockService.getScriptLock();lock.waitLock(15000);
  try {
    sh=transferSheet_();var current=transferRow_(sh,p.id);
    if(!transferSameRow_(before,current))return;
    progressColumns_(sh);
    var row=sh.getRange(current.row,PROGRESS_COL_,1,PROGRESS_LAST_-PROGRESS_COL_+1),prior=row.getValues()[0];
    if(prior[16]!==progressGeneration_(current.hash)){row.clearContent();SpreadsheetApp.flush();}
  }finally{lock.releaseLock();}
}
/**
 * Run manually once from the Apps Script editor after backing up the sheet.
 * Creates a private operational dashboard; does not publish or share the file.
 */
function setupProgressDashboard() {
  var lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    var players=transferSheet_();progressColumns_(players);
    var ss=players.getParent(),name='progress_dashboard',sh=ss.getSheetByName(name);
    if(!sh)sh=ss.insertSheet(name);
    if(sh.getLastRow()>0&&sh.getRange('A1').getValue()!=='UNDERGROUND · 운영 대시보드')throw Error('Dashboard name already in use');
    var data=[
      ['UNDERGROUND · 운영 대시보드',''],
      ['전체 등록 유저','=COUNTA(players!A2:A)'],
      ['진행 정보 수집 유저','=COUNT(players!G2:G)'],
      ['최근 24시간 갱신 유저','=COUNTIF(players!U2:U,">="&NOW()-1)'],
      ['최근 7일 갱신 유저','=COUNTIF(players!U2:U,">="&NOW()-7)'],
      ['평균 플레이 시간(시간, 전체 집계만)','=IFERROR(AVERAGEIF(players!Q2:Q,"전체",players!P2:P)/3600,0)'],
      ['50행성 전부 클리어 유저','=COUNTIF(players!L2:L,50)'],
      ['전체 클리어율(수집 유저 기준)','=IFERROR(B7/B3,0)'],
      ['',''],
      ['최고 방문 행성 구간','유저 수'],
      ['1~10','=COUNTIFS(players!I2:I,">=1",players!I2:I,"<=10")'],
      ['11~20','=COUNTIFS(players!I2:I,">=11",players!I2:I,"<=20")'],
      ['21~30','=COUNTIFS(players!I2:I,">=21",players!I2:I,"<=30")'],
      ['31~40','=COUNTIFS(players!I2:I,">=31",players!I2:I,"<=40")'],
      ['41~49','=COUNTIFS(players!I2:I,">=41",players!I2:I,"<=49")'],
      ['50','=COUNTIF(players!I2:I,50)'],
      ['',''],
      ['집계 참고','클라이언트 신고값 · 랭킹 인증/클라우드 세이브 아님'],
      ['시간 집계','구버전 세이브는 복원 가능한 시간만 집계'],
      ['활성 유저','최근 서버 갱신 기준 · 실제 동시 접속자 아님'],
      ['',''],
      ['환생 · 장기 성장','집계'],
      ['상세 통계 수집 유저','=COUNT(players!X2:X)'],
      ['환생 경험 유저','=COUNTIF(players!X2:X,">0")'],
      ['환생 경험 비율','=IFERROR(B25/B24,0)'],
      ['전체 환생 횟수','=SUM(players!X2:X)'],
      ['누적 획득 환생 포인트','=SUM(players!Y2:Y)'],
      ['사용 환생 포인트','=SUM(players!Z2:Z)'],
      ['미사용 환생 포인트','=SUM(players!AA2:AA)'],
      ['평균 이번 회차 클리어 수','=IFERROR(AVERAGE(players!AB2:AB),0)'],
      ['최고 확인 평균 장비 레벨','=MAX(players!AC2:AC)'],
      ['최고 일반 유물 레벨','=MAX(players!AD2:AD)'],
      ['평균 보유 일반 유물 레벨(유저별 평균)','=IFERROR(AVERAGEIF(players!AF2:AF,">0",players!AE2:AE),0)'],
      ['전체 MAX 장비 수','=SUM(players!AG2:AG)'],
      ['전체 MAX 일반 유물 수','=SUM(players!AH2:AH)'],
      ['',''],
      ['환생 횟수 구간','유저 수'],
      ['0회','=COUNT(players!X2:X)-COUNTIF(players!X2:X,">0")'],
      ['1~5회','=COUNTIFS(players!X2:X,">=1",players!X2:X,"<=5")'],
      ['6~10회','=COUNTIFS(players!X2:X,">=6",players!X2:X,"<=10")'],
      ['11~20회','=COUNTIFS(players!X2:X,">=11",players!X2:X,"<=20")'],
      ['21회 이상','=COUNTIF(players!X2:X,">=21")'],
      ['최근 24시간 상세 갱신','=COUNTIF(players!AI2:AI,">="&NOW()-1)'],
      ['상세 통계 참고','구버전 상세값은 마지막 수신값 유지 · AI에 수신일 표시'],
      ['최고 장비 참고','기록 시작 이후 확인 가능한 최고 평균 · 이전 기록 복원 불가']
    ];
    sh.getRange(1,1,data.length,2).setValues(data);
    sh.getRange('A1:B1').setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
    sh.getRange('A10:B10').setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
    sh.getRange('B6').setNumberFormat('0.00');
    sh.getRange('B8').setNumberFormat('0.0%');
    sh.setColumnWidth(1,290);sh.setColumnWidth(2,390);sh.setFrozenRows(1);
    sh.getRange('A23:B23').setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
    sh.getRange('A38:B38').setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
    sh.getRange('B26').setNumberFormat('0.0%');
    sh.getRange('B31:B34').setNumberFormat('0.00');
    players.getRange('G1:AI1').setFontWeight('bold').setBackground('#e1ecf6');
    players.hideColumns(PROGRESS_BASE_LAST_);
    SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
}
