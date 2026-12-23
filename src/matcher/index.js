// ==========================================
// 题目解析提取器与高精度题型匹配引擎（纯决策核心 + H5 章节测验适配器）
// ==========================================

function isSubjectiveQuestionType(type, typeCode) {
    const t = String(type || '');
    const c = String(typeCode || '');
    return c === '4' || c === '5' || c === '6' || c === '7' || c === '8' ||
        /简答|论述|计算|名词解释|分析|问答|主观|作文|翻译/.test(t);
}

/**
 * 纯决策匹配引擎（与 DOM 完全解耦，供章节测验与独立作业共用）
 * 返回值:
 *   {
 *     matched: boolean,
 *     selectedLetters?: string[],   // 单选/多选/判断(字母兜底)
 *     judgeValue?: 'true' | 'false',// 判断题语义值
 *     blankAnswers?: string[],      // 填空题拆分后的各空答案
 *     essayAnswer?: string          // 主观/简答题清洗后答案
 *   }
 */
function resolveQuestionDecision(quu, rawResult, extra = {}) {
    const blankCount = extra && extra.blankCount ? extra.blankCount : 1;
    if (rawResult === null || rawResult === undefined) {
        return { matched: false };
    }

    const optEntries = [];
    const validLetterSet = new Set();
    if (quu && quu.options) {
        for (const optText in quu.options) {
            if (optText === 'length') continue;
            const meta = quu.options[optText];
            if (!meta) continue;
            const letter = String(meta.value || '').trim().toUpperCase();
            if (letter) validLetterSet.add(letter);
            optEntries.push({
                text: optText,
                clean: cleanText(optText),
                letter: letter
            });
        }
    }

    const qType = quu ? quu.type : '';
    const qCode = quu ? quu.typeCode : '';

    if (qType === '判断题') {
        let s = toCDB(String(rawResult)).trim();
        s = s.replace(/^(?:答案|正确答案|判断)[:：\s]*/i, '').replace(/[*_`【】\(\)\[\]"']/g, '').trim();
        const lower = s.toLowerCase();

        if (/^(?:错|×|错误|否|false|f|0|不对|不正确|不是)/i.test(lower) || /不正确|错误|为错|为假|false/i.test(lower)) {
            return { matched: true, judgeValue: 'false' };
        }
        if (/^(?:对|√|正确|是|true|t|1)/i.test(lower) || /正确|为对|为真|true/i.test(lower)) {
            return { matched: true, judgeValue: 'true' };
        }

        const letterMatch = s.match(/^([A-Ba-b])(?:\.|\、|\:|\s|$)/);
        if (letterMatch) {
            return { matched: true, selectedLetters: [letterMatch[1].toUpperCase()] };
        }
        return { matched: false };
    }

    if (qType === '单选题') {
        const cleanRes = toCDB(String(rawResult)).trim();
        const s = cleanRes.replace(/^(?:答案|正确答案|选项)[:：\s]*/i, '').replace(/[*_`【】\(\)\[\]"']/g, '').trim();
        const cleanResText = cleanText(s);

        // 1. 优先尝试选项全文本精准相等匹配（避免英文句子如 "A computer" 被首字母误判为选项 A）
        if (cleanResText) {
            for (const entry of optEntries) {
                if (entry.clean && entry.clean === cleanResText && entry.letter) {
                    return { matched: true, selectedLetters: [entry.letter] };
                }
            }
        }

        // 2. 纯选项字母匹配（如 "A", "A.", "A、", "选A", "A选项"）
        const pureLetterMatch = s.match(/^(?:选|选项)?\s*([A-Za-z])(?:[\.\、\:\)]|选项)?$/i);
        if (pureLetterMatch) {
            const targetLetter = pureLetterMatch[1].toUpperCase();
            if (validLetterSet.size === 0 || validLetterSet.has(targetLetter)) {
                return { matched: true, selectedLetters: [targetLetter] };
            }
        }

        // 3. 字母+标点+内容前缀（如 "A. 遵义会议" 或 "B、红军长征"）
        const prefixedLetterMatch = s.match(/^([A-Za-z])[\.\、\:\)]\s*(.+)$/);
        if (prefixedLetterMatch) {
            const targetLetter = prefixedLetterMatch[1].toUpperCase();
            const restClean = cleanText(prefixedLetterMatch[2]);
            // 若后半段文本精准命中另一个选项，优先按文本，避免题库顺序乱序时点错字母
            if (restClean) {
                for (const entry of optEntries) {
                    if (entry.clean && entry.clean === restClean && entry.letter) {
                        return { matched: true, selectedLetters: [entry.letter] };
                    }
                }
            }
            if (validLetterSet.size === 0 || validLetterSet.has(targetLetter)) {
                return { matched: true, selectedLetters: [targetLetter] };
            }
        }

        // 4. 文本长子串包含匹配（按选项长度从长到短优先匹配，杜绝短词截胡，且要求子串长 >= 2）
        const sortedEntries = optEntries.slice().sort((a, b) => b.text.length - a.text.length);
        for (const entry of sortedEntries) {
            if (entry.clean && cleanResText && entry.clean.length >= 2 && (entry.clean.includes(cleanResText) || cleanResText.includes(entry.clean))) {
                if (entry.letter) {
                    return { matched: true, selectedLetters: [entry.letter] };
                }
            }
        }

        // 5. 兜底：若答案以 "单字母 + 空白" 开头且上述文本均未匹配，仅当字母有效时接受
        const looseLetterMatch = s.match(/^([A-Za-z])\s+/);
        if (looseLetterMatch) {
            const targetLetter = looseLetterMatch[1].toUpperCase();
            if (validLetterSet.size === 0 || validLetterSet.has(targetLetter)) {
                return { matched: true, selectedLetters: [targetLetter] };
            }
        }

        return { matched: false };
    }

    if (qType === '多选题') {
        const matchedLetters = new Set();
        const addIfValid = (ltr) => {
            const up = String(ltr || '').trim().toUpperCase();
            if (!up) return;
            if (validLetterSet.size === 0 || validLetterSet.has(up)) {
                matchedLetters.add(up);
            }
        };

        if (Array.isArray(rawResult)) {
            for (const item of rawResult) {
                const itemStr = toCDB(String(item)).trim().replace(/[*_`【】\(\)\[\]"']/g, '').trim();
                if (/^[A-Za-z]$/.test(itemStr)) {
                    addIfValid(itemStr);
                } else {
                    const cleanItem = cleanText(itemStr);
                    const sortedEntries = optEntries.slice().sort((a, b) => b.text.length - a.text.length);
                    for (const entry of sortedEntries) {
                        if (entry.clean && cleanItem && (entry.clean === cleanItem || (entry.clean.length >= 2 && cleanItem.includes(entry.clean)))) {
                            addIfValid(entry.letter);
                            break;
                        }
                    }
                }
            }
        } else {
            const s = toCDB(String(rawResult)).trim()
                .replace(/^(?:答案|正确答案|选项)[:：\s]*/i, '')
                .replace(/[*_`【】\(\)\[\]"']/g, '')
                .trim();

            if (/^[A-Za-z\s,#、|&;\/]+$/.test(s)) {
                const letters = s.toUpperCase().match(/[A-Z]/g);
                if (letters && letters.length > 0) {
                    letters.forEach(addIfValid);
                }
            } else {
                // 尝试按分隔符拆分多选文本（如 "选项一###选项二" 或换行）
                let segments = [s];
                if (s.includes('###')) segments = s.split('###');
                else if (s.includes('===')) segments = s.split('===');
                else if (s.includes('#')) segments = s.split('#');
                else if (s.includes('\n')) segments = s.split('\n');

                const sortedEntries = optEntries.slice().sort((a, b) => b.text.length - a.text.length);
                if (segments.length > 1) {
                    for (const seg of segments) {
                        const segClean = cleanText(seg);
                        if (!segClean) continue;
                        for (const entry of sortedEntries) {
                            if (entry.clean && (entry.clean === segClean || (entry.clean.length >= 2 && (segClean.includes(entry.clean) || entry.clean.includes(segClean))))) {
                                addIfValid(entry.letter);
                                break;
                            }
                        }
                    }
                }

                // 若分段未命中，再做整体包含扫描
                if (matchedLetters.size === 0) {
                    const answerData = cleanText(s);
                    for (const entry of sortedEntries) {
                        if (entry.clean && answerData && entry.clean.length >= 2 && (answerData.includes(entry.clean) || entry.clean.includes(answerData))) {
                            addIfValid(entry.letter);
                        }
                    }
                }
            }
        }

        if (matchedLetters.size > 0) {
            return { matched: true, selectedLetters: Array.from(matchedLetters).sort() };
        }
        return { matched: false };
    }

    if (qType === '填空题') {
        let answers = [];
        if (Array.isArray(rawResult)) {
            answers = rawResult.map(v => String(v));
        } else {
            const s = String(rawResult).trim().replace(/^(?:答案|正确答案)[:：\s]*/i, '');
            if (blankCount > 1) {
                if (s.includes('###')) answers = s.split('###');
                else if (s.includes('===')) answers = s.split('===');
                else if (s.includes('#')) answers = s.split('#');
                else if (s.includes('|')) answers = s.split('|');
                else if (s.includes('\n')) answers = s.split('\n');
                else answers = [s];
            } else {
                answers = [s];
            }
        }

        const cleanedBlanks = [];
        const total = Math.max(1, blankCount);
        for (let b = 0; b < total; b++) {
            let ans = (answers[b] !== undefined ? answers[b] : answers[0]) || '';
            ans = trim(ans).replace(/^(答案[:：]|\d+[\.、])/g, '').replace(/[*_`]/g, '').trim();
            cleanedBlanks.push(ans);
        }
        if (cleanedBlanks.some(v => v.length > 0)) {
            return { matched: true, blankAnswers: cleanedBlanks };
        }
        return { matched: false };
    }

    if (isSubjectiveQuestionType(qType, qCode)) {
        const rawText = Array.isArray(rawResult)
            ? rawResult.map(v => String(v || '').trim()).filter(Boolean).join('\n')
            : String(rawResult);

        let cleaned = rawText
            .replace(/^(?:参考答案|标准答案|正确答案|答案|答)[:：\s]*/i, '')
            .replace(/^```[a-z]*\s*/i, '')
            .replace(/```$/i, '')
            .replace(/\*\*(.*?)\*\*/g, '$1')
            .replace(/^\s*#{1,6}\s+/gm, '')
            .trim();

        // 保护合法技术词汇（如 C#、F#、#include、#define、十六进制色值），避免被误当题库分隔符切分
        const placeholders = [];
        const protectToken = (match) => {
            const idx = placeholders.length;
            placeholders.push(match);
            return '__CX_HASH_KEEP_' + idx + '__';
        };
        cleaned = cleaned
            .replace(/(^|[\s,，、。（(\[])([CFcf]#)(?![A-Za-z0-9#])/g, (_, pre, tok) => pre + protectToken(tok))
            .replace(/#(?:include|define|ifdef|ifndef|endif|pragma|elif|else|if)\b/g, protectToken)
            .replace(/#[0-9a-fA-F]{3,8}\b/g, protectToken);

        // 将题库多要点分隔符（###、===、单个 #）统一转为分段换行，并剔除首尾残留 #
        cleaned = cleaned
            .replace(/\s*(?:#{2,}|={3,})\s*/g, '\n')
            .replace(/\s*#+\s*/g, '\n')
            .replace(/__CX_HASH_KEEP_(\d+)__/g, (_, i) => placeholders[Number(i)] || '')
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean)
            .join('\n')
            .trim();

        if (cleaned) {
            return { matched: true, essayAnswer: cleaned };
        }
        return { matched: false };
    }

    return { matched: false };
}

function parseQuestionsFromDom() {
    const questionList = [];
    const questionsElement = _d.getElementsByClassName('Py-mian1');

    for (let i = 0; i < questionsElement.length; i++) {
        const questionElement = questionsElement[i];
        const idElements = questionElement.getElementsByTagName('input');
        let questionId = '0';
        const titleElement = questionElement.getElementsByClassName('Py-m1-title fs16')[0];
        if (!titleElement) continue;

        let question = titleElement.innerHTML;
        question = handleImgs(question)
            .replace(/(<([^>]+)>)/ig, '')
            .replace(/[0-9]{1,3}\.[\[【](.*?)[\]】]/ig, '')
            .replace(/[0-9]{1,3}\.\[(.*?)\]/ig, '')
            .replace(/[\(（]\s*\d+(?:\.\d+)?\s*分\s*[\)）]/ig, '')
            .replaceAll('\n', '')
            .replace(/^\s+/ig, '').replace(/\s+$/ig, '');

        for (let z = 0, k = idElements.length; z < k; z++) {
            try {
                const nameAttr = idElements[z].getAttribute('name');
                if (nameAttr && nameAttr.indexOf('answer') >= 0) {
                    questionId = nameAttr.replace('type', '');
                    break;
                }
            } catch (e) {
                continue;
            }
        }
        if (questionId === '0' || question === '') continue;

        const typeE = questionElement.getElementsByTagName('input');
        if (!typeE || typeE.length === 0) continue;

        let typeN = 'unknown';
        for (let g = 0, h = typeE.length; g < h; g++) {
            if (typeE[g].id === 'answertype' + questionId.replace('answer', '').replace('check', '')) {
                typeN = typeE[g].value;
                break;
            }
        }

        // 支持 0:单选, 1:多选, 2:填空, 3:判断
        if (['0', '1', '2', '3'].indexOf(typeN) < 0) {
            pushWorkLog('遇到暂不支持的题型(题型代码:' + typeN + ')，已跳过');
            continue;
        }

        const type = {
            '0': '单选题',
            '1': '多选题',
            '2': '填空题',
            '3': '判断题'
        }[typeN];

        const optionList = { length: 0 };
        if (['单选题', '多选题'].indexOf(type) >= 0) {
            const answerListContainer = questionElement.getElementsByClassName('answerList')[0];
            if (answerListContainer) {
                const answersElements = answerListContainer.getElementsByTagName('li');
                for (let x = 0, j = answersElements.length; x < j; x++) {
                    const optionE = answersElements[x];
                    const emE = optionE.getElementsByTagName('em')[0];
                    let optionValue = emE ? (emE.getAttribute('id-param') || emE.innerText || emE.textContent || '').trim() : '';
                    const optionTextE = trim(optionE.innerHTML.replace(/(^\s*)|(\s*$)/g, ""));
                    const optionId = optionE.getAttribute('id-param');
                    if (!optionValue) {
                        optionValue = optionTextE.slice(0, 1).toUpperCase();
                    }
                    let optionText = optionTextE.replace(/^[A-Za-z][\.\、\:\s]*/, '').replace(/(^\s*)|(\s*$)/g, "");
                    if (!optionText) {
                        optionText = optionValue;
                    }
                    optionList[optionText] = {
                        'id': optionId,
                        'value': optionValue
                    };
                    optionList.length++;
                }
            }
        }

        questionList.push({
            'index': i,
            'question': question,
            'type': type,
            'typeCode': typeN,
            'questionid': questionId,
            'options': optionList
        });
    }

    return questionList;
}

// 统一答案填涂与题型精准匹配（移动端章节测验 work/phone/doHomeWork）
function applyQuestionAnswer(res, quu, contextObj) {
    const { choiceEs, cleanQId, questionsElement, curRandomDo, curAccuracy, onAnswerMatched } = contextObj;
    const ctResult = res || { 'code': -1, 'data': '未找到答案' };
    let isMatched = false;

    function clickOptionByLetter(letter) {
        if (!letter) return false;
        const targetLtr = String(letter).trim().toUpperCase();
        for (let y = 0, j = choiceEs.length; y < j; y++) {
            const em = choiceEs[y].getElementsByTagName('em');
            if (em.length < 1) continue;
            const emLetter = (em[0].getAttribute('id-param') || em[0].innerText || '').trim();
            if (emLetter.toUpperCase() === targetLtr && choiceEs[y].getAttribute('id-param') === cleanQId) {
                const cls = choiceEs[y].getAttribute('class') || '';
                if (!cls.includes('cur')) {
                    choiceEs[y].click();
                }
                return true;
            }
        }
        return false;
    }

    function clickJudgeOption(valStr, requireEm = false) {
        const targetVal = String(valStr);
        for (let u = 0, k = choiceEs.length; u < k; u++) {
            if (requireEm && choiceEs[u].getElementsByTagName('em').length < 1) continue;
            if (choiceEs[u].getAttribute('val-param') === targetVal && choiceEs[u].getAttribute('id-param') === cleanQId) {
                choiceEs[u].click();
                return true;
            }
        }
        return false;
    }

    const handleAnswerMatched = () => {
        isMatched = true;
        if (typeof onAnswerMatched === 'function') {
            try {
                onAnswerMatched();
            } catch (e) { }
        }
    };

    const recordWorkResult = () => {
        if (_w.top && Array.isArray(_w.top.unrivalWorkResults)) {
            _w.top.unrivalWorkResults[quu.index] = {
                index: quu.index + 1,
                type: quu.type,
                question: quu.question,
                answer: ctResult.code === 1 ? (typeof ctResult.data === 'object' ? JSON.stringify(ctResult.data) : String(ctResult.data)) : '未找到答案',
                from: ctResult.from || (ctResult.code === 1 ? '公共题库' : '-'),
                matched: isMatched
            };
        }
    };

    try {
        if (ctResult['code'] !== 1) {
            pushWorkLog('题目：' + quu['question'] + '：未搜索到答案');

            // 未命中答案时的盲猜机制（当允许盲猜且合格正确率不为100%时）
            if (curRandomDo == 1 && curAccuracy < 100) {
                if (quu['type'] === '判断题') {
                    pushWorkLog(quu['question'] + '：未找到答案，自动选【错】');
                    if (clickJudgeOption('false', true)) return;
                } else if (quu['type'] === '单选题') {
                    pushWorkLog(quu['question'] + '：未找到答案，自动选【B】');
                    if (clickOptionByLetter('B')) return;
                } else if (quu['type'] === '多选题') {
                    pushWorkLog(quu['question'] + '：未找到答案，自动全选');
                    let clicked = false;
                    for (let option in quu['options']) {
                        if (option === 'length') continue;
                        if (clickOptionByLetter(quu['options'][option]['value'])) {
                            clicked = true;
                        }
                    }
                    if (!clicked) {
                        for (let y = 0, j = choiceEs.length; y < j; y++) {
                            if (choiceEs[y].getElementsByTagName('em').length < 1) continue;
                            if (choiceEs[y].getAttribute('id-param') === cleanQId) {
                                const cls = choiceEs[y].getAttribute('class') || '';
                                if (!cls.includes('cur')) {
                                    choiceEs[y].click();
                                }
                            }
                        }
                    }
                }
            }
            return;
        }

        const result = ctResult['data'];
        pushWorkLog((ctResult['from'] ? '[' + ctResult['from'] + '] ' : '') + '题目：' + quu['question'] + '：' + (typeof result === 'object' ? JSON.stringify(result) : result));

        switch (quu['type']) {
            case '判断题': {
                const decision = resolveQuestionDecision(quu, result);
                if (decision.matched && decision.judgeValue) {
                    if (clickJudgeOption(decision.judgeValue)) {
                        handleAnswerMatched();
                        return;
                    }
                }
                if (decision.matched && decision.selectedLetters && decision.selectedLetters.length > 0) {
                    if (clickOptionByLetter(decision.selectedLetters[0])) {
                        handleAnswerMatched();
                        return;
                    }
                }
                if (curRandomDo == 1 && curAccuracy < 100) {
                    pushWorkLog(quu['question'] + '：未匹配到判断结果，自动选【错】');
                    if (clickJudgeOption('false', true)) return;
                }
                break;
            }

            case '单选题': {
                const decision = resolveQuestionDecision(quu, result);
                if (decision.matched && decision.selectedLetters && decision.selectedLetters.length > 0) {
                    if (clickOptionByLetter(decision.selectedLetters[0])) {
                        handleAnswerMatched();
                        return;
                    }
                }
                if (curRandomDo == 1 && curAccuracy < 100) {
                    pushWorkLog(quu['question'] + '：未匹配到正确答案，自动选【B】');
                    clickOptionByLetter('B');
                }
                break;
            }

            case '多选题': {
                const decision = resolveQuestionDecision(quu, result);
                let hasAnswer = false;
                if (decision.matched && decision.selectedLetters && decision.selectedLetters.length > 0) {
                    decision.selectedLetters.forEach(ltr => {
                        if (clickOptionByLetter(ltr)) hasAnswer = true;
                    });
                }
                if (hasAnswer) {
                    handleAnswerMatched();
                } else if (curRandomDo == 1 && curAccuracy < 100) {
                    pushWorkLog(quu['question'] + '：未匹配到正确答案，自动全选');
                    for (let option in quu['options']) {
                        if (option === 'length') continue;
                        clickOptionByLetter(quu['options'][option]['value']);
                    }
                }
                break;
            }

            case '填空题': {
                let qEl = questionsElement[quu['index']];
                if (!qEl) {
                    qEl = _d.getElementById('question' + cleanQId) || questionsElement[0];
                }
                let inputEs = qEl ? qEl.querySelectorAll('textarea, input[type="text"]') : [];
                if (!inputEs || inputEs.length === 0) {
                    inputEs = qEl ? qEl.getElementsByTagName('textarea') : [];
                }
                if (!inputEs || inputEs.length === 0) {
                    inputEs = qEl ? Array.from(qEl.getElementsByTagName('input')).filter(el => {
                        const t = (el.getAttribute('type') || 'text').toLowerCase();
                        return t === 'text' || t === '';
                    }) : [];
                }
                if (inputEs && inputEs.length > 0) {
                    const decision = resolveQuestionDecision(quu, result, { blankCount: inputEs.length });
                    const blanks = (decision.matched && decision.blankAnswers) ? decision.blankAnswers : [];
                    let filledCount = 0;
                    for (let b = 0; b < inputEs.length; b++) {
                        const ans = (blanks[b] !== undefined ? blanks[b] : (blanks[0] || ''));
                        inputEs[b].value = ans;
                        inputEs[b].dispatchEvent(new Event('input', { bubbles: true }));
                        inputEs[b].dispatchEvent(new Event('change', { bubbles: true }));
                        filledCount++;
                    }
                    if (filledCount > 0) {
                        handleAnswerMatched();
                    }
                }
                break;
            }
        }
    } catch (e) {
        console.log(e);
    } finally {
        recordWorkResult();
    }
}
