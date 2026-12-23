// ==========================================
// 页面环境参数提取与弹窗拦截
// ==========================================

const classId = getQueryVariable('clazzid') || getQueryVariable('clazzId') || getQueryVariable('classid') || getQueryVariable('classId');
const courseId = getQueryVariable('courseid') || getQueryVariable('courseId');
let UID = getCookie('_uid') || getCookie('UID');
let FID = getCookie('fid');
const jq = _w.top.$ || _w.top.jQuery;

// 劫持拦截超星各种阻塞式 confirm 确认弹窗（独立作业页保留原生确认框防手误）
const isStandaloneAssignmentPage = _l.href.includes('mooc2/work/dowork') || _l.href.includes('work/doHomeWorkNew');
if (!isStandaloneAssignmentPage) {
    _w.confirm = (msg) => true;
    setInterval(function () {
        _w.confirm = (msg) => true;
    }, 2000);
}
