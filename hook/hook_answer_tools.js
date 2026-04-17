// ==UserScript==
// @name         2026宪法与基本法自动答题工具（仅宪法_高中组）
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  Load remote answer bank and auto answer the ADVANCED assessment
// @author       Assistant
// @match        https://www.lawmatch.net/constitution/frontend/public/assessment.html?group=ADVANCED
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      你的服务器ip
// ==/UserScript==

/* global unsafeWindow, GM_xmlhttpRequest */

(function () {
    'use strict';

    const BANK_URLS = [
        '你的服务器ip/all_test.json' // 或者改为把内容写入插件中
    ];
    const AUTO_START = false;
    const BUTTON_ID = 'lawmatch-auto-answer-start-btn';
    const BUTTON_STATUS_ID = 'lawmatch-auto-answer-status';
    const LOOP_DELAY_MS = 220;
    const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    let answerBankPromise = null;
    let runningPromise = null;
    let startButton = null;
    let statusTag = null;

    function toInt(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) {
            return NaN;
        }
        return Math.trunc(n);
    }

    function getRuntimeState() {
        const nextQuestionFn =
            typeof page.nextQestion === 'function'
                ? page.nextQestion
                : typeof page.nextQuestion === 'function'
                    ? page.nextQuestion
                    : null;

        return {
            data: page.data,
            index: toInt(page.index),
            maxcount: toInt(page.maxcount),
            submit: page.submit,
            nextQuestion: nextQuestionFn
        };
    }

    function ensureAnswerStores() {
        if (!Array.isArray(page.customerAnswerData)) {
            page.customerAnswerData = [];
        }

        if (!Array.isArray(page.questtion_answers) && Array.isArray(page.question_answers)) {
            page.questtion_answers = page.question_answers;
        }

        if (!Array.isArray(page.questtion_answers)) {
            page.questtion_answers = [];
        }

        if (!Array.isArray(page.question_answers)) {
            page.question_answers = page.questtion_answers;
        }
    }

    function fetchText(url) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: 15000,
                onload(response) {
                    if (response.status >= 200 && response.status < 300) {
                        resolve(response.responseText);
                        return;
                    }
                    reject(new Error(`HTTP ${response.status} when loading ${url}`));
                },
                onerror(error) {
                    reject(new Error(`Network error when loading ${url}: ${JSON.stringify(error)}`));
                },
                ontimeout() {
                    reject(new Error(`Timeout when loading ${url}`));
                }
            });
        });
    }

    async function loadAnswerBankFromUrls() {
        let lastError = null;
        for (const url of BANK_URLS) {
            try {
                const text = await fetchText(url);
                const parsed = JSON.parse(text);
                console.info('[AutoAnswer] Answer bank loaded from:', url);
                return parsed;
            } catch (error) {
                lastError = error;
                console.warn('[AutoAnswer] Failed to load answer bank from:', url, error);
            }
        }
        throw lastError || new Error('Failed to load answer bank from all candidate URLs');
    }

    function loadAnswerBank() {
        if (!answerBankPromise) {
            answerBankPromise = loadAnswerBankFromUrls();
        }
        return answerBankPromise;
    }

    function waitForQuestionData() {
        return new Promise((resolve, reject) => {
            const startedAt = Date.now();

            function poll() {
                const state = getRuntimeState();
                if (
                    Array.isArray(state.data) &&
                    state.data.length > 0 &&
                    Number.isInteger(state.maxcount) &&
                    Number.isInteger(state.index)
                ) {
                    resolve();
                    return;
                }

                if (Date.now() - startedAt > 30000) {
                    reject(new Error('Timed out waiting for assessment data'));
                    return;
                }

                setTimeout(poll, 500);
            }

            poll();
        });
    }

    function normalizeText(text) {
        return String(text || '')
            .replace(/\s+/g, '')
            .replace(/[（）()]/g, '')
            .trim();
    }

    function stripChoicePrefix(text) {
        return String(text || '')
            .replace(/^[A-F]\.\s*/i, '')
            .trim();
    }

    function clickRadio(radio) {
        if (!radio) {
            return false;
        }

        radio.checked = true;
        radio.click();
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }

    function selectAnswerByValue(questionId, answerValue) {
        const radio = document.querySelector(`input[name="${questionId}"][value="${answerValue}"]`);
        return clickRadio(radio);
    }

    function selectAnswerByChoiceText(questionId, choiceText) {
        const normalizedExpected = normalizeText(choiceText);
        const radios = document.querySelectorAll(`input[name="${questionId}"]`);

        for (const radio of radios) {
            const li = radio.closest('li');
            const choiceDiv = li ? li.querySelector('.choice_div') : null;
            const currentText = normalizeText(stripChoicePrefix(choiceDiv ? choiceDiv.textContent : ''));

            if (currentText === normalizedExpected) {
                return clickRadio(radio) ? String(radio.value) : null;
            }
        }

        return null;
    }

    function getQuestionRecord(bank, questionId) {
        const key = String(questionId);
        return bank.questionsById && bank.questionsById[key] ? bank.questionsById[key] : null;
    }

    function getCorrectAnswer(bank, questionId) {
        const key = String(questionId);
        const record = getQuestionRecord(bank, questionId);

        if (record && record.correctAnswer !== undefined) {
            return record.correctAnswer;
        }

        if (bank.answerMap && Object.prototype.hasOwnProperty.call(bank.answerMap, key)) {
            return bank.answerMap[key];
        }

        return undefined;
    }

    function getCorrectChoiceText(record, correctAnswer) {
        if (record && record.correctChoiceText) {
            return record.correctChoiceText;
        }

        if (!record || !Array.isArray(record.choices)) {
            return '';
        }

        const matched = record.choices.find((choice) => String(choice.code) === String(correctAnswer));
        return matched ? matched.text : '';
    }

    function ensureQuestionAnswer(indexValue, questionId, answerValue) {
        ensureAnswerStores();
        page.customerAnswerData[indexValue] = answerValue;

        const questionAnswer = page.questtion_answers[indexValue] || {};
        questionAnswer.questionId = questionId;
        questionAnswer.customerAnswer = answerValue;
        page.questtion_answers[indexValue] = questionAnswer;
        page.question_answers[indexValue] = questionAnswer;
    }

    function answerCurrentQuestion(bank) {
        const state = getRuntimeState();
        if (!Array.isArray(state.data) || !Number.isInteger(state.index) || !state.data[state.index]) {
            return false;
        }

        const question = state.data[state.index];
        const record = getQuestionRecord(bank, question.id);
        const correctAnswer = getCorrectAnswer(bank, question.id);

        if (correctAnswer === undefined) {
            console.warn(`Missing answer for question ${question.id}`);
            return false;
        }

        let selectedValue = null;

        if (question.type === 'TrueOrFalseQuestion') {
            selectedValue = String(correctAnswer);
            if (!selectAnswerByValue(question.id, selectedValue)) {
                console.warn(`Failed to select true/false answer for question ${question.id}`);
                return false;
            }
        } else {
            const correctChoiceText = getCorrectChoiceText(record, correctAnswer);

            if (correctChoiceText) {
                selectedValue = selectAnswerByChoiceText(question.id, correctChoiceText);
            }

            if (selectedValue === null) {
                selectedValue = String(correctAnswer);
                if (!selectAnswerByValue(question.id, selectedValue)) {
                    console.warn(`Failed to select answer for question ${question.id}`);
                    return false;
                }
            }
        }

        ensureQuestionAnswer(state.index, question.id, selectedValue);
        return true;
    }

    function runAnswerLoop(bank) {
        return new Promise((resolve) => {
            function answerLoop() {
                const state = getRuntimeState();

                if (state.index >= state.maxcount) {
                    if (typeof state.submit === 'function') {
                        state.submit();
                    }
                    resolve();
                    return;
                }

                answerCurrentQuestion(bank);
                const afterAnswerState = getRuntimeState();

                if (afterAnswerState.index === afterAnswerState.maxcount - 1) {
                    if (typeof afterAnswerState.submit === 'function') {
                        afterAnswerState.submit();
                    }
                    resolve();
                    return;
                }

                if (typeof afterAnswerState.nextQuestion !== 'function') {
                    console.error('nextQuestion/nextQestion is not available');
                    resolve();
                    return;
                }

                afterAnswerState.nextQuestion();
                setTimeout(answerLoop, LOOP_DELAY_MS);
            }

            answerLoop();
        });
    }

    async function autoFillAndSubmit() {
        if (runningPromise) {
            return runningPromise;
        }

        setButtonState(true, '执行中');
        runningPromise = (async () => {
            const [bank] = await Promise.all([loadAnswerBank(), waitForQuestionData()]);
            console.info('[AutoAnswer] Start from question index:', getRuntimeState().index);
            await runAnswerLoop(bank);
        })()
            .then(() => {
                setButtonState(false, '完成');
            })
            .catch((error) => {
                setButtonState(false, '失败');
                console.error('Auto answer bootstrap failed:', error);
            })
            .finally(() => {
                runningPromise = null;
            });

        return runningPromise;
    }

    function findTimerElement() {
        const selectorCandidates = [
            '.countdown',
            '.count-down',
            '.timer',
            '.time',
            '.time-box',
            '.clock',
            '.clock_box'
        ];

        for (const selector of selectorCandidates) {
            const element = document.querySelector(selector);
            if (element && /\b\d{2}:\d{2}:\d{2}\b/.test(element.textContent || '')) {
                return element;
            }
        }

        const allNodes = document.querySelectorAll('div, span, p');
        for (const node of allNodes) {
            if (/\b\d{2}:\d{2}:\d{2}\b/.test((node.textContent || '').trim())) {
                return node;
            }
        }

        return null;
    }

    function setButtonState(running, statusText) {
        if (startButton) {
            startButton.disabled = running;
            startButton.textContent = running ? '自动答题中...' : '开始自动答题';
            startButton.style.opacity = running ? '0.72' : '1';
            startButton.style.cursor = running ? 'not-allowed' : 'pointer';
        }

        if (statusTag) {
            statusTag.textContent = statusText || (running ? '执行中' : '就绪');
        }
    }

    function syncControlPosition() {
        if (!startButton || !statusTag) {
            return;
        }

        const timerElement = findTimerElement();
        if (!timerElement) {
            startButton.style.position = 'fixed';
            startButton.style.top = '180px';
            startButton.style.right = '24px';
            startButton.style.left = 'auto';
        } else {
            const rect = timerElement.getBoundingClientRect();
            const targetTop = rect.top + rect.height / 2 - 20;
            let targetLeft = rect.right + 24;
            const maxLeft = window.innerWidth - 210;
            if (targetLeft > maxLeft) {
                targetLeft = maxLeft;
            }

            startButton.style.position = 'fixed';
            startButton.style.top = `${Math.max(88, targetTop)}px`;
            startButton.style.left = `${Math.max(16, targetLeft)}px`;
            startButton.style.right = 'auto';
        }

        const rect = startButton.getBoundingClientRect();
        statusTag.style.left = `${rect.left}px`;
        statusTag.style.top = `${Math.max(48, rect.top - 30)}px`;
    }

    function renderStartButton() {
        if (document.getElementById(BUTTON_ID)) {
            startButton = document.getElementById(BUTTON_ID);
            statusTag = document.getElementById(BUTTON_STATUS_ID);
            syncControlPosition();
            return;
        }

        const button = document.createElement('button');
        button.id = BUTTON_ID;
        button.type = 'button';
        button.textContent = '开始自动答题';
        button.style.zIndex = '99999';
        button.style.height = '40px';
        button.style.minWidth = '168px';
        button.style.border = '0';
        button.style.borderRadius = '10px';
        button.style.padding = '0 16px';
        button.style.color = '#fff';
        button.style.background = 'linear-gradient(90deg, #ff7a59 0%, #ff4f5f 100%)';
        button.style.boxShadow = '0 8px 20px rgba(255,79,95,0.28)';
        button.style.fontSize = '16px';
        button.style.fontWeight = '600';

        const status = document.createElement('span');
        status.id = BUTTON_STATUS_ID;
        status.textContent = '就绪';
        status.style.position = 'fixed';
        status.style.zIndex = '99999';
        status.style.color = '#ff4f5f';
        status.style.fontSize = '13px';
        status.style.fontWeight = '600';
        status.style.background = 'rgba(255,255,255,0.92)';
        status.style.border = '1px solid rgba(255,79,95,0.32)';
        status.style.borderRadius = '99px';
        status.style.padding = '3px 10px';

        button.addEventListener('click', () => {
            autoFillAndSubmit();
        });

        document.body.appendChild(button);
        document.body.appendChild(status);

        startButton = button;
        statusTag = status;
        setButtonState(false, '就绪');
        syncControlPosition();
        window.addEventListener('resize', syncControlPosition);
        window.addEventListener('scroll', syncControlPosition, { passive: true });
        setInterval(syncControlPosition, 1000);
    }

    window.addEventListener('load', function () {
        renderStartButton();
        if (AUTO_START) {
            setTimeout(autoFillAndSubmit, 1000);
        }
    });
})();
