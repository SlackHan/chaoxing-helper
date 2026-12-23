// ==========================================
// 路由模块: mooc2/work/dowork & work/doHomeWorkNew (独立作业自动作答、UEditor 写入与安全提交)
// ==========================================

function normalizeAssignmentType(rawType, typeCode) {
    const t = String(rawType || '').replace(/[\(\)（）\[\]【】\s]/g, '').trim();
    if (/单选/.test(t)) return { type: '单选题', typeCode: '0' };
    if (/多选/.test(t)) return { type: '多选题', typeCode: '1' };
    if (/填空/.test(t)) return { type: '填空题', typeCode: '2' };
    if (/判断/.test(t)) return { type: '判断题', typeCode: '3' };
    if (/简答|论述|计算|名词解释|分析|问答|主观|作文|翻译/.test(t)) {
        return { type: t || '简答题', typeCode: '4' };
    }
    const c = String(typeCode || '').trim();
    if (c === '0') return { type: '单选题', typeCode: '0' };
    if (c === '1') return { type: '多选题', typeCode: '1' };
    if (c === '2') return { type: '填空题', typeCode: '2' };
    if (c === '3') return { type: '判断题', typeCode: '3' };
    if (['4', '5', '6', '7', '8'].includes(c)) return { type: '简答题', typeCode: '4' };
    return { type: t || '未知题型', typeCode: c || 'unknown' };
}

function cleanAssignmentTitleHtml(htmlStr) {
    if (!htmlStr || typeof htmlStr !== 'string') return '';
    // 剔除题型标注 span.colorShallow（如 (单选题)）
    let s = htmlStr.replace(/<span[^>]*class\s*=\s*['"][^'"]*colorShallow[^'"]*['"][^>]*>[\s\S]*?<\/span>/gi, '');
    s = handleImgs(s)
        .replace(/(<([^>]+)>)/ig, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/^\s*\d{1,4}\s*[\.\、\)]\s*/, '')
        .replace(/^\s*[\(（\[【]\s*(?:单选题|多选题|判断题|填空题|简答题|论述题|名词解释|计算题|主观题)(?:[^\)）\]】]*)[\)）\]】]\s*/i, '')
        .replace(/[\(（]\s*\d+(?:\.\d+)?\s*分\s*[\)）]/ig, '')
        .replace(/\r?\n/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return s;
}

function findUEditorInstance(blockEl, win) {
    const targetWin = win || _w;
    if (!blockEl || !targetWin || !targetWin.UE) return null;
    const UE = targetWin.UE;
    const iframe = blockEl.querySelector ? blockEl.querySelector('iframe[id^="ueditor_"], iframe') : null;
    const textarea = blockEl.querySelector ? blockEl.querySelector('textarea') : null;

    // 1. 优先从 iframe src 中精准解析 ueditorInstantX
    if (iframe && UE.instants) {
        const src = iframe.getAttribute ? (iframe.getAttribute('src') || '') : '';
        const match = src.match(/ueditorInstant\d+/);
        if (match && UE.instants[match[0]]) {
            return UE.instants[match[0]];
        }
        // 2. 遍历 instants 按 iframe / textarea 引用比对
        for (const key in UE.instants) {
            const inst = UE.instants[key];
            if (!inst) continue;
            if (inst.iframe === iframe || (iframe.id && inst.iframe && inst.iframe.id === iframe.id)) {
                return inst;
            }
            if (textarea && (inst.textarea === textarea || (textarea.id && inst.textarea && inst.textarea.id === textarea.id))) {
                return inst;
            }
        }
    }

    // 3. 通过 textarea.id 调用 UE.getEditor
    if (textarea && textarea.id && typeof UE.getEditor === 'function') {
        try {
            return UE.getEditor(textarea.id);
        } catch (e) { }
    }

    return null;
}

function readEditorBlockText(blockEl, win) {
    if (!blockEl) return '';
    const ue = findUEditorInstance(blockEl, win);
    if (ue && typeof ue.getContentTxt === 'function') {
        try {
            return String(ue.getContentTxt() || '').trim();
        } catch (e) { }
    }
    const iframe = blockEl.querySelector ? blockEl.querySelector('iframe[id^="ueditor_"], iframe') : null;
    if (iframe) {
        try {
            const body = iframe.contentDocument && iframe.contentDocument.body;
            if (body) {
                return String(body.innerText || body.textContent || '').trim();
            }
        } catch (e) { }
    }
    const field = blockEl.querySelector ? blockEl.querySelector('textarea, input[type="text"]') : null;
    if (field && field.value) {
        return String(field.value).trim();
    }
    return '';
}

function writeEditorBlock(blockEl, text, isMultiLine, win) {
    if (!blockEl) return false;
    const cleanStr = String(text || '').trim();
    const lines = isMultiLine ? cleanStr.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : [cleanStr];
    const htmlContent = lines.length > 0
        ? lines.map(line => '<p>' + escapeHtml(line) + '</p>').join('')
        : '<p></p>';

    const ue = findUEditorInstance(blockEl, win);
    const iframe = blockEl.querySelector ? blockEl.querySelector('iframe[id^="ueditor_"], iframe') : null;
    const textarea = blockEl.querySelector ? blockEl.querySelector('textarea') : null;
    const textInput = (!textarea && blockEl.querySelector) ? blockEl.querySelector('input[type="text"]') : null;

    let wrote = false;
    if (ue && typeof ue.setContent === 'function') {
        try {
            ue.setContent(htmlContent, false);
            if (typeof ue.sync === 'function') ue.sync();
            if (typeof ue.fireEvent === 'function') {
                ue.fireEvent('contentChange');
                ue.fireEvent('blur');
            }
            wrote = true;
        } catch (e) { }
    }

    if (!wrote && iframe) {
        try {
            const body = iframe.contentDocument && iframe.contentDocument.body;
            if (body) {
                body.innerHTML = htmlContent;
                body.dispatchEvent(new Event('input', { bubbles: true }));
                body.dispatchEvent(new Event('blur', { bubbles: true }));
                wrote = true;
            }
        } catch (e) { }
    }

    if (textarea) {
        try {
            if (!wrote || !textarea.value || !textarea.value.trim()) {
                textarea.value = iframe ? htmlContent : cleanStr;
            }
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            textarea.dispatchEvent(new Event('change', { bubbles: true }));
            textarea.dispatchEvent(new Event('blur', { bubbles: true }));
            wrote = true;
        } catch (e) { }
    } else if (textInput) {
        try {
            textInput.value = cleanStr;
            textInput.dispatchEvent(new Event('input', { bubbles: true }));
            textInput.dispatchEvent(new Event('change', { bubbles: true }));
            textInput.dispatchEvent(new Event('blur', { bubbles: true }));
            wrote = true;
        } catch (e) { }
    }

    return wrote;
}

function syncAllUEditors(win) {
    const targetWin = win || _w;
    try {
        if (targetWin && targetWin.UE && targetWin.UE.instants) {
            for (const key in targetWin.UE.instants) {
                const inst = targetWin.UE.instants[key];
                if (inst && typeof inst.sync === 'function') {
                    inst.sync();
                }
            }
        }
    } catch (e) { }
}

/**
 * 提取新版 mooc2/work/dowork（及兼容旧版 work/doHomeWorkNew）页面中的所有题目
 */
function extractAssignmentQuestions(doc, win) {
    const targetDoc = doc || _d;
    const targetWin = win || _w;
    const list = [];

    // 优先适配新版 mooc2/work/dowork
    let nodes = Array.from(targetDoc.querySelectorAll('.questionLi.singleQuesId'));
    let isLegacy = false;
    if (nodes.length === 0) {
        nodes = Array.from(targetDoc.querySelectorAll('.questionLi, div[id^="question"]'));
    }
    if (nodes.length === 0) {
        // 兼容旧版 work/doHomeWorkNew
        nodes = Array.from(targetDoc.querySelectorAll('.TiMu')).filter(el => el.id !== 'fanyaMarking');
        isLegacy = nodes.length > 0;
    }

    for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        const qid = (el.getAttribute('data') || (el.id || '').replace(/^question/, '') || String(i + 1)).trim();

        const titleEl = el.querySelector('h3.mark_name, .mark_name, .Zy_TItle .fontLabel, .Zy_TItle');
        if (!titleEl) continue;

        const rawTypeAttr = el.getAttribute('typename') || '';
        const typeTagEl = titleEl.querySelector('.colorShallow');
        const rawTypeTag = typeTagEl ? (typeTagEl.innerText || typeTagEl.textContent || '') : '';
        const typeInput = el.querySelector('input[id^="answertype"], input[name^="answertype"]');
        const rawTypeCode = typeInput ? typeInput.value : '';

        const norm = normalizeAssignmentType(rawTypeAttr || rawTypeTag, rawTypeCode);
        const questionText = cleanAssignmentTitleHtml(titleEl.innerHTML);
        if (!questionText) continue;

        const hasImage = hasImageContent(el.innerHTML || '');
        const optionList = { length: 0 };
        const optionDomMap = [];

        if (!isLegacy) {
            const answerBgs = Array.from(el.querySelectorAll('.stem_answer .answerBg'));
            for (let x = 0; x < answerBgs.length; x++) {
                const bg = answerBgs[x];
                const span = bg.querySelector('span.num_option, span.num_option_dx, span[data]');
                const rawData = span ? (span.getAttribute('data') || '').trim() : '';
                const spanText = span ? (span.innerText || span.textContent || '').trim().toUpperCase() : '';
                const pEl = bg.querySelector('.answer_p');
                let optText = pEl ? trim(pEl.innerHTML) : trim(bg.innerHTML);
                optText = optText.replace(/^[A-Za-z][\.\、\:\s]*/, '').trim();

                let letterVal = spanText || rawData.toUpperCase();
                if (norm.type === '判断题') {
                    const judgeData = rawData.toLowerCase();
                    optionDomMap.push({
                        el: bg,
                        span: span,
                        letter: spanText || (judgeData === 'true' ? 'A' : 'B'),
                        data: judgeData,
                        text: optText
                    });
                    const keyText = optText || (judgeData === 'true' ? '对' : '错');
                    optionList[keyText] = { id: qid, value: spanText || (judgeData === 'true' ? 'A' : 'B'), data: judgeData };
                    optionList.length++;
                } else {
                    if (!letterVal && optText) letterVal = String.fromCharCode(65 + x);
                    const finalOptText = optText || letterVal;
                    optionDomMap.push({
                        el: bg,
                        span: span,
                        letter: letterVal,
                        data: rawData || letterVal,
                        text: finalOptText
                    });
                    optionList[finalOptText] = { id: qid, value: letterVal };
                    optionList.length++;
                }
            }
        } else {
            // 旧版兼容选项提取
            const lis = Array.from(el.querySelectorAll('ul.Zy_ulTop li, ul.Zy_ulBottom li'));
            for (let x = 0; x < lis.length; x++) {
                const li = lis[x];
                const input = li.querySelector('input[type="radio"], input[type="checkbox"]');
                const val = input ? String(input.value || '').trim() : String.fromCharCode(65 + x);
                const optText = trim(li.innerHTML).replace(/^[A-Za-z][\.\、\:\s]*/, '').trim() || val;
                optionDomMap.push({
                    el: input || li,
                    span: li,
                    letter: val.toUpperCase(),
                    data: val.toLowerCase(),
                    text: optText
                });
                optionList[optText] = { id: qid, value: val.toUpperCase() };
                optionList.length++;
            }
        }

        // 检测是否已作答 + 填空空数
        let blankBlocks = [];
        let blankCount = 0;
        let isAnswered = false;

        if (norm.type === '单选题' || norm.type === '多选题' || norm.type === '判断题') {
            if (!isLegacy) {
                isAnswered = !!el.querySelector('.check_answer, .check_answer_dx');
            } else {
                isAnswered = !!el.querySelector('input:checked');
            }
        } else if (norm.type === '填空题') {
            blankBlocks = Array.from(el.querySelectorAll('.stem_answer .Answer'));
            if (blankBlocks.length === 0) {
                blankBlocks = Array.from(el.querySelectorAll('.divText, textarea, input[type="text"]'));
            }
            blankCount = Math.max(1, blankBlocks.length);
            isAnswered = blankBlocks.some(b => readEditorBlockText(b, targetWin).length > 0);
        } else if (isSubjectiveQuestionType(norm.type, norm.typeCode)) {
            const editBlock = el.querySelector('.stem_answer .eidtDiv') || el.querySelector('.stem_answer') || el;
            isAnswered = readEditorBlockText(editBlock, targetWin).length > 0;
        }

        list.push({
            index: i,
            qid: qid,
            el: el,
            isLegacy: isLegacy,
            question: questionText,
            type: norm.type,
            typeCode: norm.typeCode,
            questionid: 'answer' + qid,
            options: optionList,
            optionDomMap: optionDomMap,
            blankBlocks: blankBlocks,
            blankCount: blankCount,
            hasImage: hasImage,
            isSubjective: isSubjectiveQuestionType(norm.type, norm.typeCode),
            isAnswered: isAnswered
        });
    }

    return list;
}

/**
 * 将纯决策引擎输出填涂至独立作业页面 DOM（支持单选/多选/判断/填空UEditor/简答UEditor）
 */
function applyAssignmentDecision(item, decision, options = {}) {
    const win = options.win || _w;
    const overwrite = !!options.overwriteAnswered;

    const isSpanSelected = (opt) => {
        if (!opt) return false;
        if (item.isLegacy) {
            return !!(opt.el && opt.el.checked);
        }
        const cls = opt.span ? (opt.span.getAttribute('class') || '') : '';
        return cls.includes('check_answer') || cls.includes('check_answer_dx');
    };

    const clickOption = (opt, shouldSelect) => {
        if (!opt || !opt.el) return false;
        const currentlySelected = isSpanSelected(opt);
        if (shouldSelect && !currentlySelected) {
            opt.el.click();
            return true;
        }
        if (!shouldSelect && currentlySelected) {
            opt.el.click();
            return true;
        }
        return currentlySelected === shouldSelect;
    };

    if (!decision || !decision.matched) {
        return false;
    }

    if (item.type === '单选题') {
        const target = decision.selectedLetters && decision.selectedLetters[0];
        if (!target) return false;
        const matchedOpt = item.optionDomMap.find(o => o.letter === target || o.data.toUpperCase() === target);
        if (!matchedOpt) return false;
        return clickOption(matchedOpt, true);
    }

    if (item.type === '多选题') {
        const targets = new Set(decision.selectedLetters || []);
        if (targets.size === 0) return false;
        let appliedAny = false;
        for (const opt of item.optionDomMap) {
            const inTarget = targets.has(opt.letter) || targets.has(String(opt.data || '').toUpperCase());
            if (inTarget) {
                if (clickOption(opt, true)) appliedAny = true;
            } else if (overwrite && isSpanSelected(opt)) {
                clickOption(opt, false);
            }
        }
        return appliedAny;
    }

    if (item.type === '判断题') {
        let matchedOpt = null;
        if (decision.judgeValue) {
            matchedOpt = item.optionDomMap.find(o => String(o.data || '').toLowerCase() === decision.judgeValue);
            if (!matchedOpt) {
                matchedOpt = item.optionDomMap.find(o => {
                    const txt = cleanText(o.text);
                    if (decision.judgeValue === 'true') return /^(对|正确|是|true|√)$/.test(txt);
                    return /^(错|错误|否|false|×)$/.test(txt);
                });
            }
        }
        if (!matchedOpt && decision.selectedLetters && decision.selectedLetters[0]) {
            const ltr = decision.selectedLetters[0];
            matchedOpt = item.optionDomMap.find(o => o.letter === ltr);
        }
        if (!matchedOpt) return false;
        return clickOption(matchedOpt, true);
    }

    if (item.type === '填空题') {
        const blanks = decision.blankAnswers || [];
        if (blanks.length === 0) return false;
        const blocks = item.blankBlocks && item.blankBlocks.length > 0 ? item.blankBlocks : [item.el];
        let filled = 0;
        for (let b = 0; b < blocks.length; b++) {
            const ans = blanks[b] !== undefined ? blanks[b] : (blanks[0] || '');
            if (writeEditorBlock(blocks[b], ans, false, win)) {
                filled++;
            }
        }
        return filled > 0;
    }

    if (item.isSubjective && decision.essayAnswer) {
        const editBlock = item.el.querySelector('.stem_answer .eidtDiv') || item.el.querySelector('.stem_answer') || item.el;
        return writeEditorBlock(editBlock, decision.essayAnswer, true, win);
    }

    return false;
}

function applyAssignmentBlindGuess(item) {
    if (item.type === '判断题') {
        return applyAssignmentDecision(item, { matched: true, judgeValue: 'false' });
    }
    if (item.type === '单选题') {
        const bOpt = item.optionDomMap.find(o => o.letter === 'B') || item.optionDomMap[0];
        if (bOpt) return applyAssignmentDecision(item, { matched: true, selectedLetters: [bOpt.letter] });
    }
    if (item.type === '多选题') {
        const allLetters = item.optionDomMap.map(o => o.letter).filter(Boolean);
        if (allLetters.length > 0) {
            return applyAssignmentDecision(item, { matched: true, selectedLetters: allLetters });
        }
    }
    return false;
}

function isElementVisible(el) {
    if (!el) return false;
    try {
        const style = _w.getComputedStyle ? _w.getComputedStyle(el) : null;
        if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) {
            return false;
        }
        return !!(el.offsetWidth || el.offsetHeight || (el.getClientRects && el.getClientRects().length));
    } catch (e) {
        return true;
    }
}

function triggerAssignmentSave(onStatus) {
    syncAllUEditors(_w);
    try {
        if (typeof _w.saveWork === 'function') {
            _w.saveWork();
            if (onStatus) onStatus('已触发「暂时保存」', 'green');
            return true;
        }
    } catch (e) { }

    const saveBtn = _d.querySelector('.subNav a[onclick*="saveWork"], a[onclick*="saveWork"], .saveBtn, a.btnGray');
    if (saveBtn) {
        saveBtn.click();
        if (onStatus) onStatus('已点击「暂时保存」按钮', 'green');
        return true;
    }
    if (onStatus) onStatus('未找到保存按钮，请手动点击页面右上角「暂时保存」', 'orange');
    return false;
}

function triggerAssignmentSubmit(onStatus) {
    syncAllUEditors(_w);

    const tryConfirmModal = (attempt) => {
        const popups = Array.from(_d.querySelectorAll('.popDiv, #submitTest, .maskDiv, .dialog, [role="dialog"]'))
            .filter(isElementVisible);

        for (const pop of popups) {
            const text = (pop.innerText || pop.textContent || '').trim();
            if (/验证码|滑块|安全验证|拖动|captcha|geetest/i.test(text)) {
                if (onStatus) onStatus('⚠️ 检测到验证码/安全校验弹窗，请手动完成验证并提交', 'red');
                return;
            }
        }

        for (const pop of popups) {
            const btns = Array.from(pop.querySelectorAll('a, button, input[type="button"]')).filter(isElementVisible);
            const confirmBtn = btns.find(b => {
                const txt = (b.innerText || b.textContent || b.value || '').trim();
                const oc = b.getAttribute('onclick') || '';
                return /^(确定|确认|确认提交|提交|交卷)$/.test(txt) || /submitWork|confirmSubmit/i.test(oc);
            });
            if (confirmBtn) {
                confirmBtn.click();
                if (onStatus) onStatus('✅ 已自动确认提交弹窗，等待超星提交响应...', 'green');
                return;
            }
        }

        if (attempt < 3) {
            setTimeout(() => tryConfirmModal(attempt + 1), 400);
        } else {
            if (onStatus) onStatus('已触发提交动作，如页面仍有确认框请手动点确认', 'blue');
        }
    };

    // 临时放行原生 confirm（仅在主动提交期间短暂生效）
    const origConfirm = _w.confirm;
    _w.confirm = () => true;
    setTimeout(() => { _w.confirm = origConfirm; }, 2500);

    let triggered = false;
    try {
        if (typeof _w.submitValidate === 'function') {
            _w.submitValidate();
            triggered = true;
        } else if (typeof _w.btnBlueSubmit === 'function') {
            _w.btnBlueSubmit();
            triggered = true;
        }
    } catch (e) { }

    if (!triggered) {
        const submitBtn = _d.querySelector('.subNav a.completeBtn, a[onclick*="submitValidate"], a[onclick*="btnBlueSubmit"], .btnBlueSubmit');
        if (submitBtn) {
            submitBtn.click();
            triggered = true;
        }
    }

    if (triggered) {
        if (onStatus) onStatus('正在校验并提交作业...', 'blue');
        setTimeout(() => tryConfirmModal(1), 450);
        return true;
    }

    if (onStatus) onStatus('未找到提交按钮，请手动点击页面右上角「提交」', 'red');
    return false;
}

// ==========================================
// 独立作业悬浮控制面板与并发作答引擎
// ==========================================

function initAssignmentPage() {
    if (_d.getElementById('cxAssignPanel')) return;

    // 注入独立作用域 CSS，不污染原超星页面
    const styleEl = _d.createElement('style');
    styleEl.id = 'cxAssignStyle';
    styleEl.textContent = `
        #cxAssignPanel {
            position: fixed;
            top: 64px;
            right: 20px;
            width: 390px;
            max-width: calc(100vw - 24px);
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16);
            z-index: 999999;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
            font-size: 12.5px;
            color: #1e293b;
            line-height: 1.45;
            overflow: hidden;
        }
        #cxAssignPanel * { box-sizing: border-box; }
        #cxAssignHeader {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 9px 12px;
            background: #f8fafc;
            border-bottom: 1px solid #e2e8f0;
            cursor: move;
            user-select: none;
        }
        .cxa-title { font-weight: 600; font-size: 13px; color: #0f172a; display: flex; align-items: center; gap: 6px; }
        .cxa-badge { font-size: 11px; padding: 1px 6px; border-radius: 10px; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; font-weight: 500; }
        #cxAssignBody { padding: 10px 12px; max-height: calc(100vh - 130px); overflow-y: auto; }
        .cxa-progress-wrap { height: 6px; background: #e2e8f0; border-radius: 3px; overflow: hidden; margin: 6px 0 8px; }
        .cxa-progress-bar { height: 100%; width: 0%; background: #2563eb; transition: width 0.25s; }
        .cxa-stats { display: flex; justify-content: space-between; font-size: 11.5px; color: #475569; }
        .cxa-btn-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
        .cxa-btn {
            display: inline-flex; align-items: center; justify-content: center; gap: 4px;
            height: 27px; padding: 0 9px; font-size: 12px; font-weight: 500;
            border-radius: 4px; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;
            cursor: pointer; user-select: none; white-space: nowrap; transition: all 0.15s;
        }
        .cxa-btn:hover { background: #f1f5f9; color: #0f172a; }
        .cxa-btn-xs { height: 22px; padding: 0 7px; font-size: 11px; }
        .cxa-btn-primary { background: #2563eb; color: #fff; border-color: #1d4ed8; }
        .cxa-btn-primary:hover { background: #1d4ed8; color: #fff; }
        .cxa-btn-success { background: #16a34a; color: #fff; border-color: #15803d; }
        .cxa-btn-success:hover { background: #15803d; color: #fff; }
        .cxa-btn-warn { background: #d97706; color: #fff; border-color: #b45309; }
        .cxa-btn-warn:hover { background: #b45309; color: #fff; }
        .cxa-btn-danger { background: #dc2626; color: #fff; border-color: #b91c1c; }
        .cxa-btn-danger:hover { background: #b91c1c; color: #fff; }
        .cxa-section { margin-top: 9px; padding-top: 8px; border-top: 1px solid #f1f5f9; }
        .cxa-opt-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 8px; font-size: 12px; }
        .cxa-check { display: flex; align-items: center; gap: 5px; cursor: pointer; color: #334155; user-select: none; }
        .cxa-inline { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-size: 12px; color: #475569; flex-wrap: wrap; }
        .cxa-input { height: 25px; padding: 2px 6px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px; color: #1e293b; background: #fff; }
        .cxa-status { margin-top: 8px; padding: 6px 8px; border-radius: 4px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 11.5px; color: #334155; word-break: break-all; }
        .cxa-countdown { margin-top: 8px; padding: 8px 10px; border-radius: 4px; background: #fef3c7; border: 1px solid #f59e0b; color: #92400e; display: none; align-items: center; justify-content: space-between; gap: 8px; font-weight: 600; }
        .cxa-filter-bar { display: flex; gap: 4px; margin-bottom: 6px; }
        .cxa-tab { padding: 2px 8px; border-radius: 10px; font-size: 11px; background: #f1f5f9; color: #475569; cursor: pointer; border: 1px solid transparent; }
        .cxa-tab.active { background: #eff6ff; color: #2563eb; border-color: #bfdbfe; font-weight: 600; }
        .cxa-table-wrap { max-height: 210px; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 4px; }
        .cxa-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
        .cxa-table th { position: sticky; top: 0; background: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 4px 6px; text-align: left; color: #475569; font-weight: 600; }
        .cxa-table td { padding: 4px 6px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
        .cxa-table tr { cursor: pointer; }
        .cxa-table tr:hover { background: #f8fafc; }
        .cxa-table tr.is-warn { background: #fffbeb; }
        .cxa-table tr.is-warn:hover { background: #fef3c7; }
        .cxa-q-highlight { outline: 2px solid #2563eb !important; outline-offset: 4px; border-radius: 6px; transition: outline 0.3s; }
        .cxa-drawer { display: none; margin-top: 6px; padding: 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; }
        .cxa-drawer.open { display: block; }
        .cxa-field { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
        .cxa-field label { width: 62px; flex-shrink: 0; color: #475569; font-size: 11.5px; }
        .cxa-field .cxa-input { flex: 1; min-width: 0; }
    `;
    (_d.head || _d.documentElement).appendChild(styleEl);

    const panel = _d.createElement('div');
    panel.id = 'cxAssignPanel';
    panel.innerHTML = `
        <div id="cxAssignHeader">
            <div class="cxa-title">
                <span>📝 作业助手 Next</span>
                <span class="cxa-badge" id="cxaCountBadge">解析中...</span>
            </div>
            <div style="display:flex;gap:4px;">
                <button type="button" class="cxa-btn cxa-btn-xs" id="cxaConfigBtn">⚙️ AI/题库</button>
                <button type="button" class="cxa-btn cxa-btn-xs" id="cxaCollapseBtn">收起</button>
            </div>
        </div>
        <div id="cxAssignBody">
            <div class="cxa-stats">
                <span id="cxaProgressText">就绪，点击开始自动作答</span>
                <span id="cxaAccuracyText">命中率: -</span>
            </div>
            <div class="cxa-progress-wrap"><div class="cxa-progress-bar" id="cxaProgressBar"></div></div>

            <div class="cxa-btn-row">
                <button type="button" class="cxa-btn cxa-btn-primary" id="cxaStartBtn">▶ 开始作答</button>
                <button type="button" class="cxa-btn" id="cxaRetryBtn" title="仅重答未命中题目">🔄 重答未命中</button>
                <button type="button" class="cxa-btn" id="cxaSaveBtn">💾 暂存</button>
                <button type="button" class="cxa-btn cxa-btn-success" id="cxaSubmitBtn">🚀 提交</button>
            </div>

            <div class="cxa-countdown" id="cxaCountdownBox">
                <span id="cxaCountdownText">达标，5 秒后自动提交...</span>
                <button type="button" class="cxa-btn cxa-btn-xs cxa-btn-danger" id="cxaCancelSubmitBtn">取消提交</button>
            </div>

            <div class="cxa-status" id="cxaStatusBox">正在等待页面初始化...</div>

            <!-- 可折叠 AI / 题库快捷配置 -->
            <div class="cxa-drawer" id="cxaConfigDrawer">
                <div class="cxa-field">
                    <label>启用 AI</label>
                    <input type="checkbox" id="cxaAiEnable">
                    <select class="cxa-input" id="cxaAiProvider" style="flex:1;">
                        <option value="deepseek">DeepSeek 官方</option>
                        <option value="custom">自定义 OpenAI 兼容</option>
                    </select>
                </div>
                <div class="cxa-field" id="cxaCustomUrlRow" style="display:none;">
                    <label>接口地址</label>
                    <input type="text" class="cxa-input" id="cxaCustomUrl" placeholder="https://api.openai.com/v1/chat/completions">
                </div>
                <div class="cxa-field">
                    <label>模型</label>
                    <select class="cxa-input" id="cxaDsModel">
                        <option value="deepseek-flash">deepseek-flash</option>
                        <option value="deepseek-v4-pro">deepseek-v4-pro</option>
                        <option value="deepseek-chat">deepseek-chat</option>
                        <option value="deepseek-reasoner">deepseek-reasoner</option>
                    </select>
                    <input type="text" class="cxa-input" id="cxaCustomModel" style="display:none;" placeholder="gpt-4o-mini">
                </div>
                <div class="cxa-field">
                    <label>API Key</label>
                    <input type="password" class="cxa-input" id="cxaAiKey" placeholder="sk-...">
                </div>
                <div class="cxa-field">
                    <label>题库Token</label>
                    <input type="text" class="cxa-input" id="cxaTikuToken" placeholder="一之哥哥公共题库 Token (可选)">
                </div>
                <div style="display:flex;gap:6px;justify-content:flex-end;">
                    <button type="button" class="cxa-btn cxa-btn-xs cxa-btn-primary" id="cxaSaveCfgBtn">保存配置</button>
                    <button type="button" class="cxa-btn cxa-btn-xs" id="cxaTestAiBtn">测试 AI</button>
                </div>
            </div>

            <!-- 独立作业策略配置 -->
            <div class="cxa-section">
                <div class="cxa-opt-grid">
                    <label class="cxa-check" title="跳过公共题库直接调用 AI，大题量提速明显"><input type="checkbox" id="cxaDirectAi"> 直连 AI (极速)</label>
                    <label class="cxa-check" title="已填写过的题目默认跳过，支持断点续答"><input type="checkbox" id="cxaSkipAnswered"> 跳过已作答题</label>
                    <label class="cxa-check" title="使用 AI 自动生成并填入简答/论述题"><input type="checkbox" id="cxaDoSubjective"> 作答主观简答题</label>
                    <label class="cxa-check" title="未命中时自动盲猜（独立作业默认关闭）"><input type="checkbox" id="cxaRandomDo"> 未命中盲猜</label>
                    <label class="cxa-check" title="命中率达标且无安全熔断时，倒计时 5 秒自动提交"><input type="checkbox" id="cxaAutoSubmit"> 达标自动提交</label>
                    <label class="cxa-check" title="遇到含图题或主观题时阻止自动提交并转为暂存"><input type="checkbox" id="cxaSafeGuard"> 含图/主观熔断</label>
                </div>
                <div class="cxa-inline">
                    <span>达标率</span>
                    <input type="number" class="cxa-input" id="cxaAccuracyInput" style="width:52px;" min="0" max="100">
                    <span>%</span>
                    <span style="margin-left:8px;">并发</span>
                    <select class="cxa-input" id="cxaConcurrencySelect" style="width:54px;">
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                    </select>
                    <label class="cxa-check" style="margin-left:6px;"><input type="checkbox" id="cxaAutoSave"> 完成自动暂存</label>
                </div>
            </div>

            <!-- 实时答题速览（点击平滑滚动至原题） -->
            <div class="cxa-section">
                <div class="cxa-filter-bar" id="cxaFilterBar">
                    <span class="cxa-tab active" data-filter="all">全部</span>
                    <span class="cxa-tab" data-filter="unmatched">⚠️ 未命中</span>
                    <span class="cxa-tab" data-filter="image">📷 含图</span>
                    <span class="cxa-tab" data-filter="subjective">✍️ 主观</span>
                </div>
                <div class="cxa-table-wrap">
                    <table class="cxa-table">
                        <thead>
                            <tr>
                                <th style="width:36px;">#</th>
                                <th style="width:46px;">题型</th>
                                <th>题目 / 答案（点击定位原题）</th>
                                <th style="width:44px;text-align:center;">状态</th>
                            </tr>
                        </thead>
                        <tbody id="cxaTableBody">
                            <tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:12px;">等待解析题目...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
    _d.body.appendChild(panel);

    // 拖拽移动面板
    (function enableDrag() {
        const header = _d.getElementById('cxAssignHeader');
        let dragging = false, startX = 0, startY = 0, origRight = 20, origTop = 64;
        header.addEventListener('mousedown', (e) => {
            if (e.target && e.target.tagName === 'BUTTON') return;
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            const rect = panel.getBoundingClientRect();
            origTop = rect.top;
            origRight = Math.max(8, _w.innerWidth - rect.right);
            e.preventDefault();
        });
        _d.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            panel.style.top = Math.max(8, Math.min(_w.innerHeight - 50, origTop + dy)) + 'px';
            panel.style.right = Math.max(8, Math.min(_w.innerWidth - 120, origRight - dx)) + 'px';
        });
        _d.addEventListener('mouseup', () => { dragging = false; });
    })();

    // UI 元素引用
    const bodyEl = _d.getElementById('cxAssignBody');
    const collapseBtn = _d.getElementById('cxaCollapseBtn');
    const configBtn = _d.getElementById('cxaConfigBtn');
    const configDrawer = _d.getElementById('cxaConfigDrawer');
    const countBadge = _d.getElementById('cxaCountBadge');
    const progressText = _d.getElementById('cxaProgressText');
    const accuracyText = _d.getElementById('cxaAccuracyText');
    const progressBar = _d.getElementById('cxaProgressBar');
    const statusBox = _d.getElementById('cxaStatusBox');
    const startBtn = _d.getElementById('cxaStartBtn');
    const retryBtn = _d.getElementById('cxaRetryBtn');
    const saveBtn = _d.getElementById('cxaSaveBtn');
    const submitBtn = _d.getElementById('cxaSubmitBtn');
    const countdownBox = _d.getElementById('cxaCountdownBox');
    const countdownText = _d.getElementById('cxaCountdownText');
    const cancelSubmitBtn = _d.getElementById('cxaCancelSubmitBtn');
    const tableBody = _d.getElementById('cxaTableBody');
    const filterBar = _d.getElementById('cxaFilterBar');

    // 配置控件绑定（全部持久化到 GM_getValue）
    const cfgDirectAi = _d.getElementById('cxaDirectAi');
    const cfgSkipAnswered = _d.getElementById('cxaSkipAnswered');
    const cfgDoSubjective = _d.getElementById('cxaDoSubjective');
    const cfgRandomDo = _d.getElementById('cxaRandomDo');
    const cfgAutoSubmit = _d.getElementById('cxaAutoSubmit');
    const cfgSafeGuard = _d.getElementById('cxaSafeGuard');
    const cfgAutoSave = _d.getElementById('cxaAutoSave');
    const cfgAccuracy = _d.getElementById('cxaAccuracyInput');
    const cfgConcurrency = _d.getElementById('cxaConcurrencySelect');

    cfgDirectAi.checked = GM_getValue('assignDirectAi', '0') === '1';
    cfgSkipAnswered.checked = GM_getValue('assignSkipAnswered', '1') === '1';
    cfgDoSubjective.checked = GM_getValue('assignDoSubjective', '1') === '1';
    cfgRandomDo.checked = GM_getValue('assignRandomDo', '0') === '1';
    cfgAutoSubmit.checked = GM_getValue('assignAutoSubmit', '0') === '1';
    cfgSafeGuard.checked = GM_getValue('assignSafeGuard', '1') === '1';
    cfgAutoSave.checked = GM_getValue('assignAutoSave', '1') === '1';
    cfgAccuracy.value = GM_getValue('assignAccuracy', 90);
    cfgConcurrency.value = String(GM_getValue('assignConcurrency', '2'));

    cfgDirectAi.onchange = () => GM_setValue('assignDirectAi', cfgDirectAi.checked ? '1' : '0');
    cfgSkipAnswered.onchange = () => GM_setValue('assignSkipAnswered', cfgSkipAnswered.checked ? '1' : '0');
    cfgDoSubjective.onchange = () => GM_setValue('assignDoSubjective', cfgDoSubjective.checked ? '1' : '0');
    cfgRandomDo.onchange = () => GM_setValue('assignRandomDo', cfgRandomDo.checked ? '1' : '0');
    cfgAutoSubmit.onchange = () => GM_setValue('assignAutoSubmit', cfgAutoSubmit.checked ? '1' : '0');
    cfgSafeGuard.onchange = () => GM_setValue('assignSafeGuard', cfgSafeGuard.checked ? '1' : '0');
    cfgAutoSave.onchange = () => GM_setValue('assignAutoSave', cfgAutoSave.checked ? '1' : '0');
    cfgAccuracy.onchange = () => {
        const v = Math.max(0, Math.min(100, parseInt(cfgAccuracy.value, 10) || 0));
        cfgAccuracy.value = v;
        GM_setValue('assignAccuracy', v);
    };
    cfgConcurrency.onchange = () => GM_setValue('assignConcurrency', cfgConcurrency.value);

    // 快捷 AI / 题库配置抽屉同步（与主控制面板共享存储键）
    const aiEnableEl = _d.getElementById('cxaAiEnable');
    const aiProviderEl = _d.getElementById('cxaAiProvider');
    const customUrlRow = _d.getElementById('cxaCustomUrlRow');
    const customUrlEl = _d.getElementById('cxaCustomUrl');
    const dsModelEl = _d.getElementById('cxaDsModel');
    const customModelEl = _d.getElementById('cxaCustomModel');
    const aiKeyEl = _d.getElementById('cxaAiKey');
    const tikuTokenEl = _d.getElementById('cxaTikuToken');

    const syncDrawerFields = () => {
        aiEnableEl.checked = GM_getValue('aiTikuEnable', '0') === '1';
        const prov = GM_getValue('aiTikuProvider', 'deepseek') || 'deepseek';
        aiProviderEl.value = prov === 'custom' ? 'custom' : 'deepseek';
        customUrlEl.value = GM_getValue('aiCustomUrl', '');
        dsModelEl.value = GM_getValue('aiTikuModel', 'deepseek-flash') || 'deepseek-flash';
        customModelEl.value = GM_getValue('aiCustomModel', '');
        tikuTokenEl.value = GM_getValue('tikutoken', '');
        const isCustom = aiProviderEl.value === 'custom';
        customUrlRow.style.display = isCustom ? 'flex' : 'none';
        dsModelEl.style.display = isCustom ? 'none' : 'block';
        customModelEl.style.display = isCustom ? 'block' : 'none';
        aiKeyEl.value = isCustom ? GM_getValue('aiCustomApiKey', '') : GM_getValue('aiTikuApiKey', '');
    };
    syncDrawerFields();
    aiProviderEl.onchange = () => {
        const isCustom = aiProviderEl.value === 'custom';
        customUrlRow.style.display = isCustom ? 'flex' : 'none';
        dsModelEl.style.display = isCustom ? 'none' : 'block';
        customModelEl.style.display = isCustom ? 'block' : 'none';
        aiKeyEl.value = isCustom ? GM_getValue('aiCustomApiKey', '') : GM_getValue('aiTikuApiKey', '');
    };

    const setStatus = (msg, tone = 'normal') => {
        const colorMap = { normal: '#334155', green: '#15803d', blue: '#1d4ed8', orange: '#b45309', red: '#dc2626' };
        statusBox.style.color = colorMap[tone] || '#334155';
        statusBox.textContent = msg;
    };

    _d.getElementById('cxaSaveCfgBtn').onclick = () => {
        const prov = aiProviderEl.value;
        GM_setValue('aiTikuEnable', aiEnableEl.checked ? '1' : '0');
        GM_setValue('aiTikuProvider', prov);
        GM_setValue('tikutoken', tikuTokenEl.value.trim());
        if (prov === 'custom') {
            GM_setValue('aiCustomUrl', customUrlEl.value.trim());
            GM_setValue('aiCustomModel', customModelEl.value.trim());
            GM_setValue('aiCustomApiKey', aiKeyEl.value.trim());
        } else {
            GM_setValue('aiTikuModel', dsModelEl.value);
            GM_setValue('aiTikuApiKey', aiKeyEl.value.trim());
        }
        setStatus('✅ AI 与题库配置已保存（与课程控制面板全局同步）', 'green');
    };

    _d.getElementById('cxaTestAiBtn').onclick = () => {
        const prov = aiProviderEl.value;
        const key = aiKeyEl.value.trim();
        if (!key) {
            setStatus('❌ 请先填写 API Key', 'red');
            return;
        }
        setStatus('⏳ 正在测试 AI 接口连通性...', 'blue');
        requestAiCompletion({
            provider: prov,
            apiKey: key,
            rawUrl: customUrlEl.value.trim(),
            model: prov === 'custom' ? customModelEl.value.trim() : dsModelEl.value,
            effort: GM_getValue('aiTikuEffort', 'low') || 'low',
            messages: [{ role: 'user', content: '仅回复 OK' }],
            timeout: 15000,
            onSuccess: ({ content, ms }) => setStatus(`✅ AI 连通正常 (${ms}ms): ${content}`, 'green'),
            onError: ({ status, message }) => setStatus(`❌ AI 测试失败 [${status}]: ${message}`, 'red')
        });
    };

    // 折叠与抽屉按钮
    let collapsed = false;
    collapseBtn.onclick = () => {
        collapsed = !collapsed;
        bodyEl.style.display = collapsed ? 'none' : 'block';
        collapseBtn.textContent = collapsed ? '展开' : '收起';
    };
    configBtn.onclick = () => {
        configDrawer.classList.toggle('open');
        if (configDrawer.classList.contains('open')) syncDrawerFields();
    };

    // 运行状态机
    let questions = [];
    let results = []; // { qIndex, qid, type, question, answer, from, status: 'pending'|'matched'|'unmatched'|'skipped'|'guessed', hasImage, isSubjective }
    let currentFilter = 'all';
    let isRunning = false;
    let isPaused = false;
    let runSessionId = 0;
    let countdownTimer = null;

    const workIdInput = _d.getElementById('workId') || _d.querySelector('input[name="workRelationId"]');
    const currentWorkId = (workIdInput && workIdInput.value) || getQueryVariable('workId') || '';
    const titleNode = _d.querySelector('.mark_title');
    const assignmentCourseTitle = (titleNode ? (titleNode.innerText || titleNode.textContent || '').trim() : '') || getCourseName();

    const cancelCountdown = () => {
        if (countdownTimer) {
            clearInterval(countdownTimer);
            countdownTimer = null;
        }
        countdownBox.style.display = 'none';
    };
    cancelSubmitBtn.onclick = () => {
        cancelCountdown();
        setStatus('已取消自动提交，请人工核对后手动提交或暂存', 'orange');
    };

    const updateProgressAndStats = () => {
        const total = results.length;
        const done = results.filter(r => r.status !== 'pending').length;
        const matched = results.filter(r => r.status === 'matched' || r.status === 'skipped').length;
        const unmatched = results.filter(r => r.status === 'unmatched' || r.status === 'guessed').length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const acc = done > 0 ? Math.floor((matched / done) * 100) : 0;

        countBadge.textContent = `${done}/${total}`;
        progressBar.style.width = `${pct}%`;
        progressText.textContent = isRunning
            ? (isPaused ? `已暂停 (${done}/${total})` : `作答中 ${done}/${total} (未命中 ${unmatched})`)
            : `已完成 ${done}/${total} (未命中 ${unmatched})`;
        accuracyText.textContent = done > 0 ? `命中率: ${acc}%` : '命中率: -';
    };

    const renderTable = () => {
        const filtered = results.filter(r => {
            if (currentFilter === 'unmatched') return r.status === 'unmatched' || r.status === 'guessed';
            if (currentFilter === 'image') return r.hasImage;
            if (currentFilter === 'subjective') return r.isSubjective;
            return true;
        });

        if (filtered.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:12px;">当前筛选条件下无题目</td></tr>';
            return;
        }

        const statusMap = {
            pending: '<span style="color:#94a3b8;">待答</span>',
            matched: '<span style="color:#16a34a;font-weight:600;">✅</span>',
            skipped: '<span style="color:#2563eb;">⏭️</span>',
            guessed: '<span style="color:#d97706;font-weight:600;">🎲</span>',
            unmatched: '<span style="color:#dc2626;font-weight:600;">⚠️</span>'
        };

        let html = '';
        for (const r of filtered) {
            const warnCls = (r.status === 'unmatched' || r.status === 'guessed' || r.hasImage) ? 'is-warn' : '';
            const tags = (r.hasImage ? '📷' : '') + (r.isSubjective ? '✍️' : '');
            const qShort = r.question.length > 26 ? r.question.slice(0, 26) + '...' : r.question;
            const ansShort = r.answer ? (r.answer.length > 28 ? r.answer.slice(0, 28) + '...' : r.answer) : '-';
            html += `
                <tr class="${warnCls}" data-qidx="${r.qIndex}">
                    <td style="color:#64748b;font-weight:600;">${r.qIndex + 1}</td>
                    <td><span style="background:#e2e8f0;color:#334155;padding:1px 3px;border-radius:3px;font-size:10.5px;">${escapeHtml(r.type.slice(0, 2))}</span>${tags}</td>
                    <td style="max-width:210px;">
                        <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#0f172a;" title="${escapeHtml(r.question)}">${escapeHtml(qShort)}</div>
                        <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#475569;font-size:11px;" title="${escapeHtml(r.answer || '')}">答: ${escapeHtml(ansShort)}</div>
                    </td>
                    <td style="text-align:center;">${statusMap[r.status] || '-'}</td>
                </tr>
            `;
        }
        tableBody.innerHTML = html;
    };

    // 事件委托：点击速览行平滑滚动定位原题并高亮
    tableBody.addEventListener('click', (e) => {
        const tr = e.target && e.target.closest ? e.target.closest('tr[data-qidx]') : null;
        if (!tr) return;
        const idx = parseInt(tr.getAttribute('data-qidx'), 10);
        const item = questions[idx];
        if (!item || !item.el) return;
        try {
            item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            item.el.classList.add('cxa-q-highlight');
            setTimeout(() => item.el.classList.remove('cxa-q-highlight'), 1800);
        } catch (err) { }
    });

    filterBar.addEventListener('click', (e) => {
        const tab = e.target && e.target.closest ? e.target.closest('.cxa-tab[data-filter]') : null;
        if (!tab) return;
        currentFilter = tab.getAttribute('data-filter') || 'all';
        Array.from(filterBar.querySelectorAll('.cxa-tab')).forEach(t => {
            t.classList.toggle('active', t === tab);
        });
        renderTable();
    });

    const handleRunFinished = () => {
        isRunning = false;
        isPaused = false;
        startBtn.textContent = '▶ 开始作答';
        startBtn.className = 'cxa-btn cxa-btn-primary';
        updateProgressAndStats();
        renderTable();

        const total = results.length;
        const matched = results.filter(r => r.status === 'matched' || r.status === 'skipped').length;
        const unmatched = results.filter(r => r.status === 'unmatched' || r.status === 'guessed').length;
        const imgCount = results.filter(r => r.hasImage).length;
        const subCount = results.filter(r => r.isSubjective).length;
        const acc = total > 0 ? Math.floor((matched / total) * 100) : 100;
        const threshold = Math.max(0, Math.min(100, parseInt(cfgAccuracy.value, 10) || 0));

        if (cfgAutoSubmit.checked) {
            // 安全熔断校验
            if (acc < threshold) {
                setStatus(`🛡️ 命中率 ${acc}% < 阈值 ${threshold}%（未命中 ${unmatched} 题），已熔断取消自动提交并暂存草稿`, 'orange');
                triggerAssignmentSave();
                return;
            }
            if (cfgSafeGuard.checked && (imgCount > 0 || subCount > 0)) {
                const reasons = [];
                if (imgCount > 0) reasons.push(`含图题 ${imgCount} 道`);
                if (subCount > 0) reasons.push(`主观简答题 ${subCount} 道`);
                setStatus(`🛡️ 安全熔断：检测到 ${reasons.join('、')}，已自动暂存草稿，请快速复核后手动提交`, 'orange');
                triggerAssignmentSave();
                return;
            }

            // 5 秒倒计时确认提交
            let sec = 5;
            countdownBox.style.display = 'flex';
            countdownText.textContent = `✅ 命中率 ${acc}% 达标，${sec} 秒后自动提交...`;
            setStatus(`所有校验通过（命中率 ${acc}%），即将自动提交...`, 'green');
            countdownTimer = setInterval(() => {
                sec--;
                if (sec <= 0) {
                    cancelCountdown();
                    triggerAssignmentSubmit(setStatus);
                } else {
                    countdownText.textContent = `✅ 命中率 ${acc}% 达标，${sec} 秒后自动提交...`;
                }
            }, 1000);
        } else if (cfgAutoSave.checked) {
            setStatus(`✅ 作答完成（命中 ${matched}/${total}，命中率 ${acc}%），正在自动暂存草稿...`, 'green');
            triggerAssignmentSave(setStatus);
        } else {
            setStatus(`✅ 作答完成（命中 ${matched}/${total}，命中率 ${acc}%），请核对后手动暂存或提交`, 'green');
        }
    };

    const runQueue = (targetIndices) => {
        cancelCountdown();
        if (!targetIndices || targetIndices.length === 0) {
            setStatus('没有需要作答的题目', 'orange');
            return;
        }

        const preferAiOnly = cfgDirectAi.checked;
        if (preferAiOnly && GM_getValue('aiTikuEnable', '0') !== '1') {
            setStatus('⚠️ 您勾选了「直连 AI」但尚未启用 AI，请先点击右上角「⚙️ AI/题库」启用并填写 Key', 'red');
            configDrawer.classList.add('open');
            return;
        }

        isRunning = true;
        isPaused = false;
        const mySession = ++runSessionId;
        startBtn.textContent = '⏸ 暂停作答';
        startBtn.className = 'cxa-btn cxa-btn-warn';

        const concurrency = Math.max(1, Math.min(3, parseInt(cfgConcurrency.value, 10) || 2));
        const skipAnswered = cfgSkipAnswered.checked;
        const doSubjective = cfgDoSubjective.checked;
        const allowGuess = cfgRandomDo.checked;
        const queue = targetIndices.slice();
        let activeWorkers = 0;

        setStatus(`🚀 开始作答（共 ${queue.length} 题，并发 ${concurrency}，${preferAiOnly ? '直连 AI 极速模式' : '三级降级查题'}）`, 'blue');

        const processOne = (qIdx, doneCb) => {
            const item = questions[qIdx];
            const row = results[qIdx];
            if (!item || !row) {
                doneCb();
                return;
            }

            if (skipAnswered && item.isAnswered) {
                row.status = 'skipped';
                row.answer = '已作答(跳过)';
                row.from = '已有答案';
                updateProgressAndStats();
                renderTable();
                doneCb();
                return;
            }

            if (item.isSubjective && !doSubjective) {
                row.status = 'unmatched';
                row.answer = '已配置跳过主观题';
                row.from = '-';
                updateProgressAndStats();
                renderTable();
                doneCb();
                return;
            }

            const jitter = 250 + Math.floor(Math.random() * 400);
            setTimeout(() => {
                if (mySession !== runSessionId) return;
                searchQuestionAnswer(item, (res) => {
                    if (mySession !== runSessionId) return;
                    const ctResult = res || { code: -1, data: '未找到答案' };
                    let applied = false;

                    if (ctResult.code === 1 && ctResult.data !== undefined && ctResult.data !== '') {
                        const decision = resolveQuestionDecision(item, ctResult.data, { blankCount: item.blankCount });
                        if (decision.matched) {
                            applied = applyAssignmentDecision(item, decision, {
                                win: _w,
                                overwriteAnswered: !skipAnswered
                            });
                        }
                        row.answer = (item.isSubjective && decision.essayAnswer)
                            ? decision.essayAnswer.replace(/\n+/g, '；')
                            : (typeof ctResult.data === 'object' ? JSON.stringify(ctResult.data) : String(ctResult.data));
                        row.from = ctResult.from || '公共题库';
                    } else {
                        row.answer = '未找到答案';
                        row.from = '-';
                    }

                    if (applied) {
                        row.status = 'matched';
                        item.isAnswered = true;
                    } else if (allowGuess && applyAssignmentBlindGuess(item)) {
                        row.status = 'guessed';
                        row.answer = (row.answer === '未找到答案' ? '' : row.answer + ' | ') + '已盲猜';
                        item.isAnswered = true;
                    } else {
                        row.status = 'unmatched';
                    }

                    updateProgressAndStats();
                    renderTable();
                    doneCb();
                }, currentWorkId, {
                    preferAiOnly: preferAiOnly,
                    courseName: assignmentCourseTitle
                });
            }, jitter);
        };

        const pump = () => {
            if (mySession !== runSessionId) return;
            if (isPaused) return;
            while (activeWorkers < concurrency && queue.length > 0) {
                const nextIdx = queue.shift();
                activeWorkers++;
                processOne(nextIdx, () => {
                    activeWorkers--;
                    if (mySession !== runSessionId) return;
                    if (queue.length === 0 && activeWorkers === 0) {
                        handleRunFinished();
                    } else {
                        pump();
                    }
                });
            }
            if (queue.length === 0 && activeWorkers === 0) {
                handleRunFinished();
            }
        };

        // 保存 pump 引用供恢复暂停使用
        panel._resumePump = pump;
        pump();
    };

    startBtn.onclick = () => {
        if (!isRunning) {
            const allIdx = questions.map((_, idx) => idx);
            runQueue(allIdx);
        } else if (!isPaused) {
            isPaused = true;
            startBtn.textContent = '▶ 继续作答';
            startBtn.className = 'cxa-btn cxa-btn-primary';
            updateProgressAndStats();
            setStatus('⏸ 已暂停队列（等待当前在途请求返回）', 'orange');
        } else {
            isPaused = false;
            startBtn.textContent = '⏸ 暂停作答';
            startBtn.className = 'cxa-btn cxa-btn-warn';
            updateProgressAndStats();
            setStatus('▶ 已恢复作答队列...', 'blue');
            if (typeof panel._resumePump === 'function') panel._resumePump();
        }
    };

    retryBtn.onclick = () => {
        if (isRunning) {
            setStatus('请先暂停当前任务后再执行重答', 'orange');
            return;
        }
        const unmatchedIdx = results
            .filter(r => r.status === 'unmatched' || r.status === 'guessed')
            .map(r => r.qIndex);
        if (unmatchedIdx.length === 0) {
            setStatus('当前没有未命中的题目', 'green');
            return;
        }
        // 重答时强制允许覆写未命中项
        for (const idx of unmatchedIdx) {
            if (questions[idx]) questions[idx].isAnswered = false;
            results[idx].status = 'pending';
        }
        runQueue(unmatchedIdx);
    };

    saveBtn.onclick = () => {
        cancelCountdown();
        triggerAssignmentSave(setStatus);
    };

    submitBtn.onclick = () => {
        cancelCountdown();
        triggerAssignmentSubmit(setStatus);
    };

    // 初始化：按需字体解密 -> 解析题目 -> 渲染速览
    decryptFontIfNeeded(() => {
        questions = extractAssignmentQuestions(_d, _w);
        results = questions.map(q => ({
            qIndex: q.index,
            qid: q.qid,
            type: q.type,
            question: q.question,
            answer: q.isAnswered ? '页面已有作答' : '',
            from: '-',
            status: 'pending',
            hasImage: q.hasImage,
            isSubjective: q.isSubjective
        }));

        const typeSummary = {};
        for (const q of questions) {
            typeSummary[q.type] = (typeSummary[q.type] || 0) + 1;
        }
        const summaryStr = Object.keys(typeSummary).map(k => `${k}${typeSummary[k]}`).join(' / ');
        const imgTotal = questions.filter(q => q.hasImage).length;

        updateProgressAndStats();
        renderTable();

        if (questions.length === 0) {
            setStatus('未检测到可作答题目（可能为已提交/已批阅页面）', 'orange');
        } else {
            setStatus(
                `已解析 ${questions.length} 题（${summaryStr}）${imgTotal > 0 ? `，含图题 ${imgTotal} 道` : ''}。点击「开始作答」即可运行。`,
                'green'
            );
        }
    });
}
