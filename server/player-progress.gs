/**
 * Private operational progress summaries for v1.16.
 * Requires account-transfer.gs in the same Apps Script project.
 * Existing players columns A:F are untouched; G:W contain latest summary.
 */
var PROGRESS_HEADERS_=['현재 행성 번호','현재 행성 이름','최고 방문 행성','최고 해금 행성','현재 깊이(m)','클리어 행성 수','평균 장비 레벨','골드 가수','골드 지수','누적 플레이 시간(초)','시간 집계 범위','개봉 상자 수','광물 수집량','일반 유물 수집량','마지막 진행 갱신','게임 버전','진행 인증 세대'];
var PROGRESS_COL_=7;
var PROGRESS_LAST_=23;
function progressColumns_(sh) {
  if(sh.getMaxColumns()<PROGRESS_LAST_)sh.insertColumnsAfter(sh.getMaxColumns(),PROGRESS_LAST_-sh.getMaxColumns());
  var range=sh.getRange(1,PROGRESS_COL_,1,PROGRESS_HEADERS_.length),existing=range.getValues()[0];
  var blank=existing.every(function(v){return v==='';});
  if(blank){
    if(sh.getLastColumn()>=PROGRESS_COL_)throw Error('Unrecognized existing columns');
    range.setValues([PROGRESS_HEADERS_]);
  }else if(existing.some(function(v,i){return v!==PROGRESS_HEADERS_[i];}))throw Error('Progress columns conflict');
}
function progressGeneration_(hash) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,'UG10K-progress-generation:'+hash));
}
function progressValid_(s) {
  if(!s||typeof s!=='object'||Array.isArray(s))return false;
  function integer(n,min,max){return Number.isSafeInteger(n)&&n>=min&&n<=max;}
  function count(n){return integer(n,0,Number.MAX_SAFE_INTEGER);}
  return integer(s.planet,1,50)&&integer(s.highestVisited,s.planet,50)&&integer(s.highestUnlocked,s.highestVisited,50)
    &&integer(s.depth,0,10000)&&integer(s.cleared,0,50)
    &&typeof s.planetName==='string'&&s.planetName.length>=1&&s.planetName.length<=60&&!/^[=+@\-\s]|[\x00-\x1f\x7f]/.test(s.planetName)
    &&Number.isFinite(s.averageLevel)&&s.averageLevel>=0&&s.averageLevel<=1000000000000
    &&Number.isFinite(s.goldM)&&integer(s.goldE,-1000000000000000,1000000000000000)&&(s.goldM===0?s.goldE===0:s.goldM>=1&&s.goldM<10)
    &&count(s.playSeconds)&&typeof s.playtimeComplete==='boolean'&&count(s.opened)&&count(s.oreCount)&&count(s.relicCount)
    &&typeof s.version==='string'&&/^\d{1,3}\.\d{1,3}(?:\.\d{1,3})?$/.test(s.version);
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
    var row=sh.getRange(current.row,PROGRESS_COL_,1,PROGRESS_HEADERS_.length);
    var prior=row.getValues()[0],generation=progressGeneration_(current.hash),now=new Date();
    // Rate limit ordinary and repeated requests; a token reset starts a fresh generation.
    if(prior[16]===generation&&prior[14] instanceof Date){
      var remaining=5000-(now.getTime()-prior[14].getTime());
      if(remaining>0)return {ok:false,progress:true,code:'RATE_LIMIT',retryAfterMs:remaining};
    }
    // G:W written in one batch; do not change ranking score, nickname, ID or auth hash.
    sh.getRange(current.row,8).setNumberFormat('@');
    sh.getRange(current.row,22).setNumberFormat('@');
    sh.getRange(current.row,21).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    row.setValues([[s.planet,s.planetName,s.highestVisited,s.highestUnlocked,s.depth,s.cleared,s.averageLevel,s.goldM,s.goldE,s.playSeconds,s.playtimeComplete?'전체':'부분',s.opened,s.oreCount,s.relicCount,now,s.version,generation]]);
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
    var row=sh.getRange(current.row,PROGRESS_COL_,1,PROGRESS_HEADERS_.length),prior=row.getValues()[0];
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
      ['활성 유저','최근 서버 갱신 기준 · 실제 동시 접속자 아님']
    ];
    sh.getRange(1,1,data.length,2).setValues(data);
    sh.getRange('A1:B1').setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
    sh.getRange('A10:B10').setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
    sh.getRange('B6').setNumberFormat('0.00');
    sh.getRange('B8').setNumberFormat('0.0%');
    sh.setColumnWidth(1,290);sh.setColumnWidth(2,390);sh.setFrozenRows(1);
    players.getRange('G1:W1').setFontWeight('bold').setBackground('#e1ecf6');
    players.hideColumns(PROGRESS_LAST_);
    SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
}
