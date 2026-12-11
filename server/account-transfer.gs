/**
 * Account replacement endpoint for UNDERGROUND 10,000 v1.16.
 * In the existing Apps Script project rename the original doPost(e)
 * to legacyDoPost_(e), then add this file. Keep all other functions.
 * Existing mutating endpoints MUST use the same script lock.
 */
function doPost(e) {
  var p;
  try { p = JSON.parse(e.postData.contents); } catch (_) { return legacyDoPost_(e); }
  if (!p) return legacyDoPost_(e);
  if (p.action === 'progress') {
    try { return transferJson_(progressUpdate_(p)); }
    catch (_) { return transferJson_({ok:false,progress:true,code:'SERVER_ERROR'}); }
  }
  if (p.action === 'reset') {
    var response=legacyDoPost_(e);
    try { if(JSON.parse(response.getContent()).ok===true) progressResetCleanup_(p); }
    catch (_) { console.warn('Progress reset cleanup failed; next authenticated report will replace old summary.'); }
    return response;
  }
  if (p.action !== 'replaceAccount') return legacyDoPost_(e);
  try { return transferJson_(replaceAccount_(p)); }
  catch (_) { return transferJson_({ok:false, transfer:true, definitive:false, message:'계정 이전 결과 확인 필요. 같은 요청으로 다시 시도하세요.'}); }
}
function transferJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
function transferReject_(message) {
  return {ok:false,transfer:true,definitive:true,message:message};
}
function transferSheet_() {
  var id=PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw Error('Missing SHEET_ID');
  var sheet=SpreadsheetApp.openById(id).getSheetByName('players');
  if (!sheet) throw Error('Missing players');
  return sheet;
}
function transferRow_(sheet,id) {
  var n=sheet.getLastRow()-1;
  if(n<=0) return null;
  var rows=sheet.getRange(2,1,n,3).getValues(),found=null;
  for(var i=0;i<rows.length;i++) {
    if(String(rows[i][0])!==id) continue;
    if(found) throw Error('Duplicate player ID');
    found={row:i+2,id:id,hash:String(rows[i][2])};
  }
  if(found&&!found.hash) throw Error('Missing authentication hash');
  return found;
}
function transferAuthenticate_(id,token) {
  // Delegate to existing server authentication, never expose hashes or tokens.
  var body=JSON.stringify({action:'player',id:id,token:token});
  var result=JSON.parse(legacyDoPost_({postData:{contents:body,type:'text/plain',length:body.length},parameter:{},parameters:{}}).getContent());
  if(!result||typeof result.ok!=='boolean') throw Error('Invalid authentication response');
  if(result.ok) return true;
  if(result.code==='PLAYER_NOT_FOUND'||result.code==='AUTH_FAILED') return false;
  throw Error('Authentication status uncertain');
}
function transferSameRow_(a,b) {
  return !!a&&!!b&&a.id===b.id&&a.hash===b.hash;
}
function replaceAccount_(p) {
  var uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function tokenOK(t){return typeof t==='string'&&t.length===72&&uuid.test(t.slice(0,36))&&uuid.test(t.slice(36));}
  if(typeof p.id!=='string'||typeof p.targetId!=='string'||!uuid.test(p.id)||!uuid.test(p.targetId)||p.id.toLowerCase()===p.targetId.toLowerCase()||!tokenOK(p.token)||!tokenOK(p.targetToken))return transferReject_('잘못된 계정 이전 요청입니다.');
  var sheet=transferSheet_(),old=transferRow_(sheet,p.id),target=transferRow_(sheet,p.targetId);
  // Authenticate outside the script lock: the existing player endpoint may itself lock.
  if(!target||!transferAuthenticate_(p.targetId,p.targetToken))return transferReject_('불러올 계정 인증 실패');
  if(old&&!transferAuthenticate_(p.id,p.token))return transferReject_('기존 계정 인증 실패');
  var lock=LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    sheet=transferSheet_();
    var currentTarget=transferRow_(sheet,p.targetId),currentOld=transferRow_(sheet,p.id);
    // Re-check authentication hashes under lock. Rows may have moved.
    if(!transferSameRow_(target,currentTarget))return transferReject_('불러올 계정이 변경되었습니다.');
    if(currentOld&&!transferSameRow_(old,currentOld))return transferReject_('기존 계정이 변경되었습니다.');
    var cache=CacheService.getScriptCache();
    transferClearRankingCache_(cache);
    if(currentOld) { sheet.deleteRow(currentOld.row); SpreadsheetApp.flush(); }
    transferClearRankingCache_(cache);
    // Already absent is an idempotent success; no other row is touched.
    return {ok:true,transfer:true,deletedId:p.id,targetId:p.targetId};
  } finally { lock.releaseLock(); }
}

function transferClearRankingCache_(cache) {
  var keys=['ranking100','ranking100_v115'];
  if(typeof CACHE_KEY==='string'&&keys.indexOf(CACHE_KEY)<0)keys.push(CACHE_KEY);
  keys.forEach(function(k){cache.remove(k);});
}
