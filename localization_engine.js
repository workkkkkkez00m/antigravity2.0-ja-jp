const fs = require('fs');
const path = require('path');
const child_process = require('child_process');
const readline = require('readline');
const crypto = require('crypto');

const PROJECT_ID = 'antigravity2-ja-jp';
const PROJECT_NAME = 'Antigravity 2.0 日本語化パッケージ';
const ENGINE_VERSION = '1.1.0';
const SIGNATURE = 'JA-JP';

const SIGNATURE_START = '/* --- ANTIGRAVITY JA-JP LOCALIZATION START --- */';
const SIGNATURE_END = '/* --- ANTIGRAVITY JA-JP LOCALIZATION END --- */';

function resolveAsarCli() {
    const localAsarPath = path.join(__dirname, 'node_modules', '@electron', 'asar', 'bin', 'asar.mjs');
    if (fs.existsSync(localAsarPath)) {
        return localAsarPath;
    }
    return null;
}

function runAsarCommand(action, args) {
    const asarCli = resolveAsarCli();
    if (!asarCli) {
        console.error('[エラー] ローカルの @electron/asar CLI が見つかりません。');
        console.error('  プロジェクトのルートで npm install を実行してからやり直してください。');
        return { success: false, stdout: '', stderr: 'ローカルの @electron/asar がインストールされていません' };
    }

    try {
        const stdout = child_process.execFileSync(process.execPath, [asarCli, action, ...args], { encoding: 'utf8' });
        return { success: true, stdout, stderr: '' };
    } catch (error) {
        return { success: false, stdout: error.stdout || '', stderr: error.stderr || error.message };
    }
}

function checkEnvironment() {
    const asarCli = resolveAsarCli();
    if (!asarCli) {
        console.error('[エラー] @electron/asar CLI が見つかりません。プロジェクトのルートで npm install を実行してください。');
        return false;
    }
    console.log(`[環境確認] asar CLI を確認しました：${asarCli}`);
    return true;
}

function normalizeText(text) {
    if (!text) return '';
    return text
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"');
}

function loadDictionary() {
    const totalMap = {};
    const dictsDir = path.join(__dirname, 'dicts');

    if (!fs.existsSync(dictsDir)) {
        throw new Error(`辞書ディレクトリが見つかりません：${dictsDir}`);
    }

    const files = ['app_shell.json', 'page_agents.json', 'page_settings.json'];

    for (const file of files) {
        try {
            const filePath = path.join(dictsDir, file);
            const fileContent = fs.readFileSync(filePath, 'utf-8');
            const data = JSON.parse(fileContent);

            if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length === 0) {
                throw new Error('辞書の形式が無効です。');
            }
            for (const [k, v] of Object.entries(data)) {
                if (typeof v !== 'string' || !v.trim()) throw new Error(`訳文が無効です：${k}`);
                const normK = normalizeText(k);
                if (normK) totalMap[normK] = v;
            }
        } catch (e) {
            throw new Error(`辞書を読み込めません：${file} (${e.message})`);
        }
    }

    return totalMap;
}

function generateJs() {
    const fullDict = loadDictionary();
    const longEntries = Object.entries(fullDict).sort((a, b) => b[0].length - a[0].length);

    const dictJson = JSON.stringify(fullDict, null, 4);
    const entriesJson = JSON.stringify(longEntries);

    const jsSource = `${SIGNATURE_START}
(() => {
    if (window.__ANTIGRAVITY_JA_JP_LOADED__) return;
    window.__ANTIGRAVITY_JA_JP_LOADED__ = true;

    const injectStyle = () => {
        if (!document.getElementById('ag-ja-jp-tooltip-style')) {
            const style = document.createElement('style');
            style.id = 'ag-ja-jp-tooltip-style';
            style.textContent = \`
                .react-tooltip-content-wrapper:not([data-ag-tooltip-ready="true"]),
                [class*="react-tooltip" i]:not([data-ag-tooltip-ready="true"]) {
                    visibility: hidden !important;
                    opacity: 0 !important;
                }
            \`;
            const parent = document.head || document.documentElement;
            if (parent) parent.appendChild(style);
        }
    };
    injectStyle();

    const map = new Map(Object.entries(DICT_PLACEHOLDER));
    const lowerMap = new Map();
    for (const [k, v] of map.entries()) lowerMap.set(k.toLowerCase(), v);
    const conversationControlLabels = {
        'Response actions': '回答の操作',
        'Table options': '表のオプション'
    };

    const longEntries = REPLACEMENT_ENTRIES_PLACEHOLDER;
    const done = new WeakSet();

    const tooltipPortalSelectors = [
        '.react-tooltip-content-wrapper', '[class*="react-tooltip" i]',
        '[role="tooltip"]', '[data-radix-popper-content-wrapper]',
        '[data-radix-tooltip-content]', '[data-slot="tooltip-content"]',
        '[data-side][data-align]', '.tooltip', '.Tooltip',
        '.tooltip-content', '.tooltipContent', '.popover',
        '.popover-content', '.PopoverContent'
    ];

    const BLOCKED_CLASSES = ['monaco-editor', 'editor-container', 'terminal', 'output-view', 'debug-console', 'code-view', 'artifact-container', 'suggest-widget'];
    const BLOCKED_TAGS = ['SCRIPT', 'STYLE', 'CODE', 'PRE', 'INPUT', 'TEXTAREA', 'SVG', 'CANVAS', 'SYMBOL', 'PATH'];

    function norm(s) {
        if (!s) return '';
        return s.replace(/\\s+/g, ' ').replace(/[\\u2018\\u2019]/g, "'").replace(/[\\u201C\\u201D]/g, '"').trim();
    }

    function translateCancelShortcut(value) {
        const match = value.match(/^(\\s*)Cancel(\\s*\\([^()]+\\))(\\s*)$/i);
        return match ? match[1] + (map.get('Cancel') || 'キャンセル') + match[2] + match[3] : null;
    }

    const greetingRules = [
        [/^Hi (.+), what can we get done today\\?$/, name => name + 'さん、今日は何をしましょうか？'],
        [/^Hey (.+), what should we build today\\?$/, name => name + 'さん、今日は何を作りましょうか？'],
        [/^Welcome back, (.+)\\. Where should we pick up\\?$/, name => name + 'さん、おかえりなさい。どこから再開しましょうか？'],
        [/^Good to see you, (.+)\\. What's next\\?$/, name => name + 'さん、またお会いできてうれしいです。次は何をしましょうか？']
    ];

    const sshConnectionStatusRules = [
        [/^Checking (.+)…$/, '', ' を確認中…'],
        [/^Downloading the Antigravity server on (.+)…$/, '', ' に Antigravity サーバーをダウンロード中…'],
        [/^Installed the Antigravity server on (.+)[.]$/, '', ' に Antigravity サーバーをインストールしました。'],
        [/^Starting the Antigravity server on (.+)…$/, '', ' で Antigravity サーバーを起動中…'],
        [/^Connecting to the running server on (.+)…$/, '', ' で稼働中のサーバーに接続中…'],
        [/^Restarting the Antigravity server on (.+)…$/, '', ' で Antigravity サーバーを再起動中…'],
        [/^Connecting to (.+)…$/, '', ' に接続中…']
    ];

    const sshExtendedConnectionStatusRules = [
        [/^Waiting for another window to finish installing on (.+)…$/, match => '別のウィンドウで ' + match[1] + ' へのインストールが完了するのを待っています…'],
        [/^Replacing an invalid server binary on (.+)…$/, match => match[1] + ' の無効なサーバーバイナリを置き換えています…'],
        [/^Checking whether another host still runs your Antigravity server…$/, match => '別のホストで Antigravity サーバーがまだ動作しているか確認中…'],
        [/^Moving the Antigravity server to (.+)…$/, match => 'Antigravity サーバーを ' + match[1] + ' に移動中…']
    ];

    const sshDisconnectedHeadingRules = [
        [/^Reconnecting to (.+)…$/, match => match[1] + ' に再接続中…'],
        [/^Disconnected from (.+)$/, match => match[1] + ' から切断されました']
    ];

    const sshDisconnectedBodyRules = [
        [/^This window opens it again once it has started\\.$/, match => 'サーバーが起動すると、このウィンドウで再び開きます。'],
        [/^Its server on (.+) stopped, and its agents with it\\.$/, match => match[1] + ' のサーバーが停止し、エージェントも停止しました。'],
        [/^Agents keep running on (.+) unless its server stopped\\.$/, match => 'サーバーが停止していない限り、エージェントは ' + match[1] + ' で引き続き実行されます。'],
        [/^Agents keep running on (.+)\\.$/, match => 'エージェントは ' + match[1] + ' で引き続き実行されます。'],
        [/^Its agents on (.+) stopped with it\\.$/, match => match[1] + ' のエージェントはサーバーとともに停止しました。']
    ];

    function formatLimitDuration(value, abbreviated) {
        const match = abbreviated
            ? value.match(/^(\\d+)\\s*([dhm])(?:\\s+(\\d+)\\s*([dhm]))?(?:\\s+(\\d+)\\s*([dhm]))?$/i)
            : value.match(/^(\\d+)\\s+(days?|hours?|minutes?)(?:,\\s*(\\d+)\\s+(days?|hours?|minutes?))?(?:,\\s*(\\d+)\\s+(days?|hours?|minutes?))?$/i);
        if (!match) return null;

        const units = abbreviated
            ? { d: ['日', 0], h: ['時間', 1], m: ['分', 2] }
            : { day: ['日', 0], hour: ['時間', 1], minute: ['分', 2] };
        const parts = [];
        let previousOrder = -1;
        for (let i = 1; i < match.length; i += 2) {
            if (!match[i]) continue;
            const unit = match[i + 1].toLowerCase().replace(/s$/, '');
            const [label, order] = units[unit];
            if (order <= previousOrder) return null;
            parts.push(match[i] + label);
            previousOrder = order;
        }
        return parts.join(' ');
    }

    function isInBlockedZone(node) {
        let curr = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        let depth = 0;

        while (curr && depth < 12) {
            if (curr.nodeType === Node.ELEMENT_NODE) {
                const tag = curr.tagName.toUpperCase();
                if (BLOCKED_TAGS.includes(tag)) return true;
                if (curr.getAttribute('contenteditable') === 'true') return true;

                const className = curr.className || '';
                if (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls))) {
                    return true;
                }
            }

            curr = curr.parentElement || (curr.parentNode && curr.parentNode.host);
            depth++;
        }

        return false;
    }

    function translateString(originalVal) {
        if (!originalVal || typeof originalVal !== 'string') return originalVal;
        const cancelShortcutTranslation = translateCancelShortcut(originalVal);
        if (cancelShortcutTranslation !== null) return cancelShortcutTranslation;
        const valNorm = norm(originalVal);
        if (!valNorm) return originalVal;
        if (conversationControlLabels[valNorm]) return conversationControlLabels[valNorm];
        const breakdownCountMatch = valNorm.match(/^Show ([0-9]+) breakdowns?$/);
        if (breakdownCountMatch) {
            return breakdownCountMatch[1] + ' 件の内訳を表示';
        }
        for (const [pattern, translate] of sshExtendedConnectionStatusRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match);
        }
        for (const [pattern, translate] of sshDisconnectedHeadingRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match);
        }
        for (const [pattern, translate] of sshDisconnectedBodyRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match);
        }
        for (const [pattern, prefix, suffix] of sshConnectionStatusRules) {
            const match = valNorm.match(pattern);
            if (match) return prefix + match[1] + suffix;
        }
        const weeklyCountdown = valNorm.match(/^Weekly limit,\\s*resets in (.+)$/i);
        if (weeklyCountdown) {
            const duration = formatLimitDuration(weeklyCountdown[1], true);
            return duration ? '週間上限（' + duration + '後にリセット）' : originalVal;
        }
        const resetCountdown = valNorm.match(/^Resets in (.+)$/i);
        if (resetCountdown) {
            const duration = formatLimitDuration(resetCountdown[1], true);
            return duration ? duration + '後にリセット' : originalVal;
        }
        const refreshCountdown = valNorm.match(/^You have used some of your (weekly|5-hour) limit, it will fully refresh in (.+)\\.$/i);
        if (refreshCountdown) {
            const duration = formatLimitDuration(refreshCountdown[2], false);
            if (!duration) return originalVal;
            const limit = refreshCountdown[1].toLowerCase() === 'weekly' ? '週間' : '5 時間';
            return limit + 'の利用枠を一部使用しました。' + duration + '後に全枠が回復します。';
        }
        for (const [pattern, translate] of greetingRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match[1]);
        }

        const valLower = valNorm.toLowerCase();
        let newVal = originalVal;

        if (map.has(valNorm)) {
            newVal = map.get(valNorm);
        } else if (lowerMap.has(valLower)) {
            newVal = lowerMap.get(valLower);
        } else if (originalVal.startsWith('Replace secret:')) {
            const replaceSecretTranslation = map.get('Replace secret:');
            if (replaceSecretTranslation) {
                newVal = replaceSecretTranslation + originalVal.slice('Replace secret:'.length);
            }
        } else {
            const shortcutMatch = valNorm.match(/^(.+?)(\\s+(?:↵|⏎|Enter|Return))$/);
            if (shortcutMatch) {
                const label = shortcutMatch[1];
                const labelLower = label.toLowerCase();
                if (map.has(label)) {
                    newVal = map.get(label) + shortcutMatch[2];
                } else if (lowerMap.has(labelLower)) {
                    newVal = lowerMap.get(labelLower) + shortcutMatch[2];
                }
            }
            if (newVal === originalVal) {
                for (const [key, translated] of longEntries) {
                    if (key.length > 20 && valNorm.includes(key)) {
                        newVal = newVal.split(key).join(translated);
                    }
                }
            }
        }
        if (newVal === originalVal) {
            const selectEnvironmentTranslation = map.get('Select Environment') || '環境を選択';
            const deleteProjectMatch = valNorm.match(/^Permanently delete (.+?) including (\\d+) active conversations? and (\\d+) archived conversations?\\.$/);
            if (valNorm.includes('Select Environment')) {
                newVal = originalVal.replace('Select Environment', selectEnvironmentTranslation);
            } else if (deleteProjectMatch) {
                newVal = deleteProjectMatch[1] + ' を完全に削除します。進行中の会話 ' + deleteProjectMatch[2] + ' 件とアーカイブ済みの会話 ' + deleteProjectMatch[3] + ' 件も削除されます。';
            } else {
                const deleteProjectPrefixMatch = valNorm.match(/^Permanently delete (.+)$/);
                const activeConversationsMatch = valNorm.match(/^(\\d+) active conversations?$/);
                const archivedConversationsMatch = valNorm.match(/^(\\d+) archived conversations?$/);

                if (deleteProjectPrefixMatch) {
                    newVal = '完全に削除：' + deleteProjectPrefixMatch[1];
                } else if (activeConversationsMatch) {
                    newVal = '進行中の会話 ' + activeConversationsMatch[1] + ' 件';
                } else if (archivedConversationsMatch) {
                    newVal = 'アーカイブ済みの会話 ' + archivedConversationsMatch[1] + ' 件';
                } else if (valNorm === 'including') {
                    newVal = '、削除対象：';
                } else if (valNorm === 'and') {
                    newVal = 'と';
                }
            }
        }
        return newVal;
    }

    function isTranslatablePlaceholderElement(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
        const tag = el.tagName.toUpperCase();
        return tag === 'TEXTAREA' || (tag === 'INPUT'
            && (['search', 'text'].includes((el.getAttribute('type') || 'text').toLowerCase())
                || ((el.getAttribute('type') || '').toLowerCase() === 'password'
                    && el.getAttribute('placeholder') === 'Paste secret key (hidden after saving)')));
    }

    function translateAttributes(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return;
        const tag = el.tagName.toUpperCase();
        const canTranslatePlaceholder = isTranslatablePlaceholderElement(el);
        if (BLOCKED_TAGS.includes(tag) && !canTranslatePlaceholder) return;
        const className = el.className || '';
        if (canTranslatePlaceholder && (el.getAttribute('contenteditable') === 'true'
            || (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls))))) return;
        if (isInBlockedZone(canTranslatePlaceholder ? (el.parentElement || el) : el)) return;

        for (const attr of ['placeholder', 'title', 'aria-label']) {
            if ((tag === 'INPUT' || tag === 'TEXTAREA') && attr !== 'placeholder') continue;
            const v = el.getAttribute(attr);
            if (!v) continue;
            const t = norm(v);
            const cancelShortcutTranslation = translateCancelShortcut(v);
            if (cancelShortcutTranslation !== null) {
                el.setAttribute(attr, cancelShortcutTranslation);
            } else if (conversationControlLabels[t]) {
                el.setAttribute(attr, conversationControlLabels[t]);
            } else if (map.has(t)) {
                el.setAttribute(attr, map.get(t));
            } else if (lowerMap.has(t.toLowerCase())) {
                el.setAttribute(attr, lowerMap.get(t.toLowerCase()));
            }
        }
    }

    function isApprovalNoTextNode(node) {
        if (!/^\\s*(?:4\\s+)?No\\s*$/.test(node.nodeValue || '') || !node.parentElement) return false;
        const placeholder = map.get('(tell the agent what to do instead)');
        let option = node.parentElement;
        for (let depth = 0; option && depth < 4; depth++, option = option.parentElement) {
            const hasPlaceholder = Array.from(option.querySelectorAll('input[placeholder], textarea[placeholder]')).some(el => {
                const value = el.getAttribute('placeholder');
                return value === '(tell the agent what to do instead)' || value === placeholder;
            });
            if (hasPlaceholder) {
                return option.querySelectorAll('[role="radio"], input[type="radio"]').length <= 1;
            }
        }
        return false;
    }

    function sweepAttributes(root) {
        if (!root || !root.querySelectorAll) return;
        const els = root.querySelectorAll('[title], [aria-label], [placeholder]');
        for (const el of els) {
            translateAttributes(el);
        }
    }

    const splitTextTranslationKeys = new Set([
        'No Projects found',
        'No automations yet'
    ]);

    const splitTextTranslationKeysLower = new Set(
        [...splitTextTranslationKeys].map(key => key.toLowerCase())
    );

    function translateSplitTextElement(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
        if (isInBlockedZone(el)) return false;
        if (el.matches && el.matches('button, input, textarea, select, option, [role="button"], [contenteditable="true"]')) return false;
        if (el.querySelector('button, input, textarea, select, option, svg, canvas, [contenteditable="true"]')) return false;

        const normalized = norm(el.textContent || '');
        if (!splitTextTranslationKeysLower.has(normalized.toLowerCase())) return false;

        const translated = map.get(normalized) || lowerMap.get(normalized.toLowerCase());
        if (!translated || translated === normalized) return false;

        const textNodes = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const current = walker.currentNode;
            if (!current.nodeValue || !current.nodeValue.trim()) continue;
            if (isInBlockedZone(current) || isConversationBodyNode(current)) return false;
            textNodes.push(current);
        }

        if (textNodes.length < 2 || textNodes.length > 4) return false;

        textNodes[0].nodeValue = translated;
        done.add(textNodes[0]);
        setTimeout(() => done.delete(textNodes[0]), 1000);

        for (let i = 1; i < textNodes.length; i++) {
            textNodes[i].nodeValue = '';
            done.add(textNodes[i]);
            setTimeout(() => done.delete(textNodes[i]), 1000);
        }

        return true;
    }

    const splitPhraseRules = [
        {
            key: 'when working in this project.',
            pattern: /when\\s*working\\s*in\\s*this\\s*project\\s*\\./i
        },
        {
            key: 'when working in these conversations.',
            pattern: /when\\s*working\\s*in\\s*these\\s*conversations\\s*\\./i
        },
        {
            key: 'This project is managed by the Swarm automation and can only be deleted by deleting that automation.',
            pattern: /This\\s*(?:project|プロジェクト)\\s*is\\s*managed\\s*by\\s*the\\s*Swarm\\s*automation\\s*and\\s*can\\s*only\\s*be\\s*deleted\\s*by\\s*deleting\\s*that\\s*automation\\s*\\./i
        },
        {
            key: 'Modified in',
            pattern: /\\bModified\\s+in\\b/i
        }
    ];
    const splitPhraseFragmentPattern = /\\b(?:when|working|in|this|project|these|conversations|Swarm|automation|Modified)\\b|プロジェクト/i;
    const splitPhraseInteractiveSelector = 'a, button, input, textarea, select, option, [role="link"], [role="button"], [contenteditable="true"]';
    const splitPhraseMaxParentTextLength = 400;
    const splitPhraseMaxParentDepth = 4;

    function translateSplitPhraseTextNode(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE || isInBlockedZone(node)) return false;

        let parent = node.parentElement;
        for (let depth = 0; parent && depth < splitPhraseMaxParentDepth; depth++) {
            if (isInBlockedZone(parent) || isConversationBodyNode(parent)) return false;

            const parentText = parent.textContent || '';
            if (parentText.length > splitPhraseMaxParentTextLength) break;
            const matchedRule = splitPhraseRules.find(rule => rule.pattern.test(parentText));
            if (!matchedRule) {
                parent = parent.parentElement;
                continue;
            }

            const textNodes = [];
            let offset = 0;
            const walker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const current = walker.currentNode;
                if (isConversationBodyNode(current)) return false;
                const value = current.nodeValue || '';
                textNodes.push({ node: current, start: offset, end: offset + value.length });
                offset += value.length;
            }

            const combinedText = textNodes.map(entry => entry.node.nodeValue || '').join('');
            const match = combinedText.match(matchedRule.pattern);
            if (!match || match.index === undefined) {
                parent = parent.parentElement;
                continue;
            }

            const translated = map.get(matchedRule.key)
                || lowerMap.get(matchedRule.key.toLowerCase());
            if (!translated) return false;

            const matchStart = match.index;
            const matchEnd = matchStart + match[0].length;
            const matchedNodes = textNodes.filter(entry => entry.start < matchEnd && entry.end > matchStart);
            if (!matchedNodes.length) return false;

            for (const entry of matchedNodes) {
                const entryParent = entry.node.parentElement;
                if (entryParent && entryParent.closest(splitPhraseInteractiveSelector)) return false;
            }

            let replacementWritten = false;
            for (const entry of matchedNodes) {
                const value = entry.node.nodeValue || '';
                const localStart = Math.max(matchStart, entry.start) - entry.start;
                const localEnd = Math.min(matchEnd, entry.end) - entry.start;
                const replacement = replacementWritten ? '' : translated;
                replacementWritten = true;
                entry.node.nodeValue = value.slice(0, localStart) + replacement + value.slice(localEnd);
                done.add(entry.node);
                setTimeout(() => done.delete(entry.node), 1000);
            }

            return true;
        }

        return false;
    }

    function translateAutomationProjectNotice(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE || isInBlockedZone(node)) return false;

        const notices = [
            {
                key: 'This project was created for the {automation} automation.',
                pattern: /(This\\s+(?:project|プロジェクト)\\s+was\\s+created\\s+for\\s+the\\s+)(.+?)(\\s+automation\\.)/i
            },
            {
                key: 'This project is managed by the {automation} automation and can only be deleted by deleting that automation.',
                pattern: /(This\\s+(?:project|プロジェクト)\\s+is\\s+managed\\s+by\\s+the\\s+)(.+?)(\\s+automation\\s+and\\s+can\\s+only\\s+be\\s+deleted\\s+by\\s+deleting\\s+that\\s+automation\\.)/i
            }
        ];

        let parent = node.parentElement;
        for (let depth = 0; parent && depth < splitPhraseMaxParentDepth; depth++) {
            if (isInBlockedZone(parent) || isConversationBodyNode(parent)) return false;
            const parentText = parent.textContent || '';
            if (parentText.length > splitPhraseMaxParentTextLength) break;
            let match;
            let template;
            for (const notice of notices) {
                const translation = map.get(notice.key);
                if (!translation || !translation.includes('{automation}')) continue;
                const candidate = parentText.match(notice.pattern);
                if (candidate) {
                    match = candidate;
                    template = translation;
                    break;
                }
            }
            if (!match || match.index === undefined) {
                parent = parent.parentElement;
                continue;
            }
            const [prefixTranslation, suffixTranslation] = template.split('{automation}');

            const textNodes = [];
            let offset = 0;
            const walker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const current = walker.currentNode;
                if (isConversationBodyNode(current)) return false;
                const value = current.nodeValue || '';
                textNodes.push({ node: current, start: offset, end: offset + value.length });
                offset += value.length;
            }

            const prefixStart = match.index;
            const prefixEnd = prefixStart + match[1].length;
            const suffixStart = prefixEnd + match[2].length;
            const suffixEnd = suffixStart + match[3].length;
            const prefixNodes = textNodes.filter(entry => entry.start < prefixEnd && entry.end > prefixStart);
            const suffixNodes = textNodes.filter(entry => entry.start < suffixEnd && entry.end > suffixStart);
            if (!prefixNodes.length || !suffixNodes.length) return false;
            if ([...prefixNodes, ...suffixNodes].some(entry => entry.node.parentElement?.closest(splitPhraseInteractiveSelector))) return false;

            const replaceSpan = (entries, start, end, replacement) => {
                let written = false;
                for (const entry of entries) {
                    const value = entry.node.nodeValue || '';
                    const localStart = Math.max(start, entry.start) - entry.start;
                    const localEnd = Math.min(end, entry.end) - entry.start;
                    entry.node.nodeValue = value.slice(0, localStart) + (written ? '' : replacement) + value.slice(localEnd);
                    written = true;
                    done.add(entry.node);
                    setTimeout(() => done.delete(entry.node), 1000);
                }
            };

            replaceSpan(suffixNodes, suffixStart, suffixEnd, suffixTranslation);
            replaceSpan(prefixNodes, prefixStart, prefixEnd, prefixTranslation);
            return true;
        }

        return false;
    }

    function hasTranslatableEnglishText(node) {
        if (!node) return false;
        const text = node.textContent || '';
        if (!text) return false;

        for (const [key, translated] of map.entries()) {
            if (key.length >= 3 && key !== translated && text.includes(key)) {
                return true;
            }
        }
        for (const [key, translated] of longEntries) {
            if (key.length >= 3 && key !== translated && text.includes(key)) {
                return true;
            }
        }
        return false;
    }

    function translateTooltipNodeWithReadyCheck(node, attempt = 1) {
        try {
            translateNode(node);
            translateAttributes(node);
            sweepAttributes(node);
        } finally {
            try {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    const checkAndSetReady = () => {
                        let hasEnglish = false;
                        if (node.matches && node.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                            if (hasTranslatableEnglishText(node)) hasEnglish = true;
                        } else {
                            const subTooltips = node.querySelectorAll('.react-tooltip-content-wrapper, [class*="react-tooltip" i]');
                            for (const t of subTooltips) {
                                if (hasTranslatableEnglishText(t)) hasEnglish = true;
                            }
                        }

                        if (hasEnglish && attempt <= 5) {
                            requestAnimationFrame(() => {
                                translateTooltipNodeWithReadyCheck(node, attempt + 1);
                            });
                        } else {
                            if (node.matches && node.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                                node.setAttribute('data-ag-tooltip-ready', 'true');
                            }
                            const subTooltips = node.querySelectorAll('.react-tooltip-content-wrapper, [class*="react-tooltip" i]');
                            for (const t of subTooltips) {
                                t.setAttribute('data-ag-tooltip-ready', 'true');
                            }
                        }
                    };
                    checkAndSetReady();
                }
            } catch (e) {}
        }
    }

    function translateTooltipPortals() {
        try {
            const portals = document.querySelectorAll(tooltipPortalSelectors.join(', '));
            for (const portal of portals) {
                if (!isInBlockedZone(portal)) {
                    if (portal.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                        translateTooltipNodeWithReadyCheck(portal);
                    } else {
                        translateNode(portal);
                        translateAttributes(portal);
                        sweepAttributes(portal);
                    }
                }
            }
        } catch (e) {}
    }

    function translateAroundPointer(e) {
        try {
            let el = e.target;
            while (el && el !== document.body) {
                translateAttributes(el);
                el = el.parentElement;
            }

            if (e.clientX !== undefined && e.clientY !== undefined) {
                const elsUnderPointer = document.elementsFromPoint(e.clientX, e.clientY);
                for (const elem of elsUnderPointer) {
                    translateAttributes(elem);
                }
            }

        } catch (err) {}
    }

    function isConversationBodyNode(node) {
        const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
        if (el.closest('[data-base-ui-portal] [role="tooltip"]')) return false;
        if (el.closest('button, [role="button"]')) return false;
        return !!el.closest(
            '[data-testid="agent-response"] [data-markdown-root], '
            + '[data-testid="user-message-content"] div.whitespace-pre-wrap[data-quotable]'
        );
    }

    function translateNode(node) {
        try {
            if (!node) return;
            if (node.nodeType === Node.TEXT_NODE && isConversationBodyNode(node)) return;
            if (done.has(node)) {
                if (node.nodeType !== Node.TEXT_NODE) return;
                const currentValue = node.nodeValue || '';
                if (translateString(currentValue) === currentValue && !splitPhraseFragmentPattern.test(currentValue)) return;
                done.delete(node);
            }

            if (node.nodeType === Node.ELEMENT_NODE) {
                translateAttributes(node);
                if (!isConversationBodyNode(node) && translateSplitTextElement(node)) return;
                if (node.shadowRoot) translateNode(node.shadowRoot);
                for (const child of node.childNodes) translateNode(child);
                return;
            }

            if (node.nodeType === Node.TEXT_NODE) {
                const originalVal = node.nodeValue;
                if (!originalVal || originalVal.trim().length < 1) return;
                if (isInBlockedZone(node)) return;
                if (translateSplitTextElement(node.parentElement)) return;
                const hasSplitPhraseFragment = splitPhraseFragmentPattern.test(originalVal);
                if (hasSplitPhraseFragment && translateAutomationProjectNotice(node)) return;
                if (hasSplitPhraseFragment && translateSplitPhraseTextNode(node)) return;

                let newVal = isApprovalNoTextNode(node)
                    ? originalVal.replace(/No(?=\\s*$)/, 'いいえ')
                    : translateString(originalVal);

                if (newVal === originalVal && !hasSplitPhraseFragment && translateSplitPhraseTextNode(node)) return;

                if (newVal !== originalVal) {
                    node.nodeValue = newVal;
                    done.add(node);
                    setTimeout(() => done.delete(node), 1000);
                }
            }
        } catch (e) {}
    }

    const pendingTextNodes = new Set();
    let textFramePending = false;
    function queueTextNode(node) {
        pendingTextNodes.add(node);
        if (textFramePending) return;
        textFramePending = true;
        requestAnimationFrame(() => {
            const nodes = [...pendingTextNodes];
            pendingTextNodes.clear();
            textFramePending = false;
            for (const textNode of nodes) translateNode(textNode);
        });
    }

    function shouldTranslateTextImmediately(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE || !el.closest) return true;
        try {
            return !!el.closest('[data-base-ui-portal], ' + tooltipPortalSelectors.join(', '));
        } catch (e) {
            return true;
        }
    }

    const observer = new MutationObserver(mutations => {
        for (const m of mutations) {
            if (m.type === 'childList') {
                for (const n of m.addedNodes) {
                    if (n.nodeType === Node.TEXT_NODE) {
                        if (shouldTranslateTextImmediately(m.target)) {
                            translateNode(n);
                        } else if (!isConversationBodyNode(n)) {
                            queueTextNode(n);
                        }
                    } else {
                        translateNode(n);
                    }
                    if (n.nodeType === Node.ELEMENT_NODE) {
                        try {
                            if (n.matches && n.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                                n.removeAttribute('data-ag-tooltip-ready');
                                translateTooltipNodeWithReadyCheck(n);
                            } else if (n.querySelector && n.querySelector('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                                const tooltips = n.querySelectorAll('.react-tooltip-content-wrapper, [class*="react-tooltip" i]');
                                for (const t of tooltips) {
                                    t.removeAttribute('data-ag-tooltip-ready');
                                    translateTooltipNodeWithReadyCheck(t);
                                }
                            }

                            if (n.matches && n.matches(tooltipPortalSelectors.join(', '))) {
                                sweepAttributes(n);
                            }
                            if (n.querySelectorAll) {
                                for (const tooltip of n.querySelectorAll(tooltipPortalSelectors.join(', '))) {
                                    translateNode(tooltip);
                                    sweepAttributes(tooltip);
                                }
                            }
                        } catch(e) {}
                    }
                }
            } else if (m.type === 'characterData') {
                if (m.target.nodeType === Node.TEXT_NODE) {
                    if (shouldTranslateTextImmediately(m.target.parentElement)) {
                        translateNode(m.target);
                    } else if (!isConversationBodyNode(m.target)) {
                        queueTextNode(m.target);
                    }
                } else {
                    translateNode(m.target);
                }
            } else if (m.type === 'attributes') {
                const el = m.target;
                if (!el || el.nodeType !== Node.ELEMENT_NODE) continue;
                const attr = m.attributeName;
                const canTranslatePlaceholder = attr === 'placeholder' && isTranslatablePlaceholderElement(el);
                const className = el.className || '';
                if (canTranslatePlaceholder && (el.getAttribute('contenteditable') === 'true'
                    || (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls))))) continue;
                if (isInBlockedZone(canTranslatePlaceholder ? (el.parentElement || el) : el)) continue;
                if (attr === 'title' || attr === 'aria-label' || attr === 'placeholder') {
                    const v = el.getAttribute(attr);
                    if (v) {
                        const translated = translateString(v);
                        if (translated !== v) {
                            el.setAttribute(attr, translated);
                        }
                    }
                }
            }
        }
    });

    const obsOpts = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] };

    let initialTooltipScanDone = false;
    const startEngine = () => {
        const target = document.body || document.documentElement;
        if (!target) return;

        try {
            observer.observe(target, obsOpts);
            translateNode(target);
            sweepAttributes(target);
            if (!initialTooltipScanDone) {
                initialTooltipScanDone = true;
                translateTooltipPortals();
            }
        } catch (e) {}
    };

    const origAttachShadow = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function() {
        const sr = origAttachShadow.apply(this, arguments);
        try { observer.observe(sr, obsOpts); } catch (e) {}
        return sr;
    };

    const origSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value) {
        if (typeof value === 'string' && (name === 'title' || name === 'aria-label' || name === 'placeholder')) {
            const canTranslatePlaceholder = name === 'placeholder' && isTranslatablePlaceholderElement(this);
            const className = this.className || '';
            if (!(canTranslatePlaceholder && (this.getAttribute('contenteditable') === 'true'
                || (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls)))))
                && !isInBlockedZone(canTranslatePlaceholder ? (this.parentElement || this) : this)
                && (!BLOCKED_TAGS.includes(this.tagName.toUpperCase()) || canTranslatePlaceholder)) {
                const translated = translateString(value);
                return origSetAttribute.call(this, name, translated);
            }
        }
        return origSetAttribute.call(this, name, value);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startEngine);
    } else {
        startEngine();
    }

    window.addEventListener('load', startEngine);
    setTimeout(startEngine, 100);
    setTimeout(startEngine, 300);
    setTimeout(startEngine, 1000);
    setTimeout(startEngine, 3000);
    setTimeout(startEngine, 6000);

    document.addEventListener('pointerover', translateAroundPointer, true);
    document.addEventListener('focusin', translateAroundPointer, true);
})();
${SIGNATURE_END}`;

    return jsSource
        .replace('DICT_PLACEHOLDER', () => dictJson)
        .replace('REPLACEMENT_ENTRIES_PLACEHOLDER', () => entriesJson);
}

function cleanJsContent(content) {
    const regex = new RegExp(escapeRegExp(SIGNATURE_START) + '[\\s\\S]*?' + escapeRegExp(SIGNATURE_END), 'g');
    return content.replace(regex, '');
}

function cleanMenuJsContent(content) {
    return content.replace(/\/\* --- MENU TRANSLATION START --- \*\/[\s\S]*?\/\* --- MENU TRANSLATION END --- \*\//g, '');
}

function cleanTrayJsContent(content) {
    const startMark = '/* --- TRAY TRANSLATION START --- */';
    const endMark = '/* --- TRAY TRANSLATION END --- */';
    const startIdx = content.indexOf(startMark);
    const endIdx = content.indexOf(endMark);

    if (startIdx !== -1 && endIdx !== -1 && startIdx < endIdx) {
        return content.substring(0, startIdx) + content.substring(endIdx + endMark.length);
    }

    return content;
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countWindowsAntigravityProcesses() {
    const script = '$ErrorActionPreference = "Stop"; try { $processes = @(Get-CimInstance Win32_Process -Filter "Name = \'Antigravity.exe\'"); [Console]::Out.WriteLine($processes.Count) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }';
    const output = child_process.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000
    }).trim();
    if (!/^\d+$/.test(output)) throw new Error('プロセス数を取得できませんでした');
    return Number(output);
}

function listWindowsAntigravityUpdaterProcesses(installDir) {
    const script = '$ErrorActionPreference = "Stop"; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; try { $processes = @(Get-CimInstance Win32_Process | Select-Object ProcessId, Name, ExecutablePath, CommandLine); [Console]::Out.Write((ConvertTo-Json -InputObject $processes -Compress)) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }';
    const output = child_process.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000
    }).trim();
    if (!output) throw new Error('プロセスの照会結果が空です');

    let processes;
    try {
        processes = JSON.parse(output);
    } catch (e) {
        throw new Error(`プロセスの照会結果を解析できません：${e.message}`);
    }
    if (!Array.isArray(processes)) throw new Error('プロセスの一覧が無効です');

    const normalizedInstallDir = path.resolve(installDir).toLowerCase();
    return processes.filter(processInfo => {
        if (!processInfo || typeof processInfo !== 'object'
            || !Number.isInteger(processInfo.ProcessId)
            || typeof processInfo.Name !== 'string'
            || !Object.prototype.hasOwnProperty.call(processInfo, 'ExecutablePath')
            || !Object.prototype.hasOwnProperty.call(processInfo, 'CommandLine')
            || (processInfo.ExecutablePath !== null && typeof processInfo.ExecutablePath !== 'string')
            || (processInfo.CommandLine !== null && typeof processInfo.CommandLine !== 'string')) {
            throw new Error('プロセスの照会結果に無効な項目があります');
        }

        const processText = `${processInfo.Name}\n${processInfo.ExecutablePath || ''}\n${processInfo.CommandLine || ''}`;
        const hasUpdaterSignature = /(?:^|[\\\/\s"'])(?:Update|Updater)\.exe(?:$|[\s"'])/i.test(processText)
            || /\bSquirrel\b[\s\S]*\bUpdat(?:e|er|ed|ing)\b|\bUpdat(?:e|er|ed|ing)\b[\s\S]*\bSquirrel\b/i.test(processText)
            || /(?:^|[\\\/\s"'])installer\.exe(?:$|[\s"'])[\s\S]*(?:^|[\s"'])(?:--updated(?:$|[\s"'])|--package-file=)/i.test(processText);
        if (!hasUpdaterSignature) return false;

        const ownershipValues = [processInfo.ExecutablePath, processInfo.CommandLine]
            .filter(value => value !== null && value.trim() !== '');
        if (ownershipValues.length === 0) {
            throw new Error(`更新プロセス PID ${processInfo.ProcessId} の所属を確認できません`);
        }
        return ownershipValues.some(value => {
            const normalizedValue = value.toLowerCase();
            return normalizedValue.includes(normalizedInstallDir)
                || normalizedValue.includes('antigravity')
                || normalizedValue.includes('com.google.antigravity');
        });
    });
}

function readWindowsExeFileVersion(filePath) {
    const script = '$ErrorActionPreference = "Stop"; try { $filePath = [Environment]::GetEnvironmentVariable("ANTIGRAVITY_VERSION_FILE", "Process"); if ([string]::IsNullOrWhiteSpace($filePath)) { throw "Missing file path" }; $item = Get-Item -LiteralPath $filePath -ErrorAction Stop; if ($item.PSIsContainer) { throw "Path is not a file" }; [Console]::Out.Write($item.VersionInfo.FileVersion) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }';
    const version = child_process.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000,
        env: { ...process.env, ANTIGRAVITY_VERSION_FILE: filePath }
    }).trim();
    if (!/^\d+(?:\.\d+){1,3}$/.test(version)) throw new Error(`Invalid FileVersion: ${version}`);
    return version;
}

function compareWindowsFileVersions(left, right) {
    const leftParts = left.split('.').map(BigInt);
    const rightParts = right.split('.').map(BigInt);
    for (let index = 0; index < 4; index++) {
        const difference = (leftParts[index] || 0n) - (rightParts[index] || 0n);
        if (difference !== 0n) return difference > 0n ? 1 : -1;
    }
    return 0;
}

function hasValidWindowsPendingUpdate(installDir) {
    const updateConfig = fs.readFileSync(path.join(installDir, 'resources', 'app-update.yml'), 'utf8');
    const cacheNameMatch = updateConfig.match(/^[ \t]*updaterCacheDirName[ \t]*:[ \t]*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^#\r\n]+?))[ \t]*(?:#.*)?$/m);
    if (!cacheNameMatch) throw new Error('app-update.yml に有効な updaterCacheDirName がありません');

    const updaterCacheDirName = (cacheNameMatch[1] || cacheNameMatch[2] || cacheNameMatch[3]).trim();
    if (!updaterCacheDirName || path.win32.basename(updaterCacheDirName) !== updaterCacheDirName
        || path.win32.isAbsolute(updaterCacheDirName) || updaterCacheDirName.includes(':')
        || updaterCacheDirName === '.' || updaterCacheDirName === '..') {
        throw new Error('app-update.yml の updaterCacheDirName が安全ではありません');
    }
    if (!process.env.LOCALAPPDATA) throw new Error('LOCALAPPDATA が見つかりません');

    const pendingDir = path.join(process.env.LOCALAPPDATA, updaterCacheDirName, 'pending');
    let pendingStat;
    try {
        pendingStat = fs.lstatSync(pendingDir);
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
    if (!pendingStat.isDirectory()) throw new Error('pending はディレクトリではありません');

    const updateInfoPath = path.join(pendingDir, 'update-info.json');
    if (!fs.existsSync(updateInfoPath)) throw new Error('pending に update-info.json がありません');

    let updateInfo;
    try {
        updateInfo = JSON.parse(fs.readFileSync(updateInfoPath, 'utf8'));
    } catch (error) {
        throw new Error(`update-info.json を解析できません：${error.message}`);
    }
    if (!updateInfo || Array.isArray(updateInfo) || typeof updateInfo !== 'object'
        || typeof updateInfo.fileName !== 'string' || typeof updateInfo.sha512 !== 'string') {
        throw new Error('update-info.json の項目が無効です');
    }

    const fileName = updateInfo.fileName;
    if (!fileName || path.win32.basename(fileName) !== fileName
        || path.win32.isAbsolute(fileName) || fileName.includes(':') || fileName.trim() !== fileName
        || fileName === '.' || fileName === '..') {
        throw new Error('update-info.json の fileName が安全ではありません');
    }

    const updatePath = path.join(pendingDir, fileName);
    if (!fs.existsSync(updatePath) || !fs.lstatSync(updatePath).isFile()) {
        throw new Error('保留中の更新ファイルが存在しないか、通常のファイルではありません');
    }
    if (fileDigest(updatePath, 'sha512', 'base64') !== updateInfo.sha512) {
        throw new Error('保留中の更新ファイルの SHA-512 が一致しません');
    }
    const installedVersion = readWindowsExeFileVersion(path.join(installDir, 'Antigravity.exe'));
    const pendingVersion = readWindowsExeFileVersion(updatePath);
    return compareWindowsFileVersions(pendingVersion, installedVersion) > 0;
}

function checkWindowsUpdaterStatus(installDir) {
    if (process.platform !== 'win32') {
        console.error('[エラー] Windows の更新確認は Windows でのみ実行できます。');
        return 21;
    }

    try {
        if (hasValidWindowsPendingUpdate(installDir)) {
            console.warn('[安全のため中止] Antigravity の公式アップデートがダウンロード済みで、再起動を待っています。');
            return 20;
        }
    } catch (error) {
        console.error(`[エラー] 保留中の公式アップデートを確認できません：${error.message}`);
        return 21;
    }

    try {
        if (listWindowsAntigravityUpdaterProcesses(installDir).length > 0) {
            console.warn('[安全のため中止] Antigravity の公式アップデーターが実行中です。');
            return 20;
        }
        return 0;
    } catch (error) {
        console.error(`[エラー] 公式アップデーターの実行状態を確認できません：${error.message}`);
        return 21;
    }
}

function listMacAntigravityProcesses(appDir) {
    const appPaths = [appDir, fs.realpathSync(appDir)];
    const output = child_process.execFileSync('/bin/ps', ['-ww', '-axo', 'pid=,command='], { encoding: 'utf-8' });
    return output.split('\n').flatMap(line => {
        const match = line.match(/^\s*(\d+)\s+(.+)$/);
        if (!match) return [];
        const command = match[2];
        if (!appPaths.some(appPath => command.startsWith(`${appPath}/Contents/`))) return [];
        return [{ pid: Number(match[1]), command }];
    });
}

function listMacAntigravityUpdaterProcesses(installDir) {
    const selectedAppDir = path.resolve(installDir);
    let appDir = selectedAppDir;
    while (!appDir.endsWith('.app') && path.dirname(appDir) !== appDir) {
        appDir = path.dirname(appDir);
    }
    if (!appDir.endsWith('.app')) {
        throw new Error(`指定したパスから Antigravity.app を特定できません：${installDir}`);
    }

    const appPaths = [selectedAppDir, fs.realpathSync(selectedAppDir), appDir, fs.realpathSync(appDir)];
    const output = child_process.execFileSync('/bin/ps', ['-ww', '-axo', 'pid=,command='], { encoding: 'utf-8' });
    return output.split('\n').flatMap(line => {
        const match = line.match(/^\s*(\d+)\s+(.+)$/);
        if (!match) return [];
        const command = match[2];
        const hasUpdaterSignature = /(?:^|[\/\s])ShipIt(?:\s|$)/i.test(command)
            || /\bSquirrel\b.*\bUpdater\b/i.test(command);
        const belongsToAntigravity = command.includes('com.google.antigravity')
            || command.includes('Antigravity.app')
            || appPaths.some(appPath => command.includes(appPath));
        if (!hasUpdaterSignature || !belongsToAntigravity) return [];
        return [{ pid: Number(match[1]), command }];
    });
}

function resolveMacTargetAppDir(installDir) {
    let appDir = path.resolve(installDir);
    while (!appDir.endsWith('.app') && path.dirname(appDir) !== appDir) {
        appDir = path.dirname(appDir);
    }
    if (!appDir.endsWith('.app')) {
        throw new Error(`指定したパスから Antigravity.app を特定できません：${installDir}`);
    }
    return appDir;
}

function resolveMacConsoleUserHome() {
    const consoleUser = child_process.execFileSync('/usr/bin/stat', ['-f', '%Su', '/dev/console'], {
        encoding: 'utf-8'
    }).trim();
    if (!consoleUser || /^(?:root|loginwindow)$/i.test(consoleUser)
        || consoleUser === '.' || consoleUser === '..' || !/^[A-Za-z0-9._-]+$/.test(consoleUser)) {
        throw new Error(`macOS のコンソールユーザーを確認できません：${consoleUser || '(空)'}`);
    }

    const userRecord = child_process.execFileSync('/usr/bin/dscacheutil', [
        '-q', 'user', '-a', 'name', consoleUser
    ], { encoding: 'utf-8' });
    const userNames = userRecord.split(/\r?\n/).flatMap(line => {
        const match = line.match(/^name:\s*(.+)$/);
        return match ? [match[1]] : [];
    });
    const homeLines = userRecord.split(/\r?\n/).flatMap(line => {
        const match = line.match(/^dir:\s*(.+)$/);
        return match ? [match[1]] : [];
    });
    if (userNames.length !== 1 || userNames[0] !== consoleUser || homeLines.length !== 1) {
        throw new Error(`コンソールユーザー ${consoleUser} のホームを確認できません`);
    }

    const home = homeLines[0];
    if (!home || home === '/' || home.includes('\0') || !path.isAbsolute(home)
        || path.resolve(home) !== home || !fs.statSync(home).isDirectory()) {
        throw new Error(`コンソールユーザー ${consoleUser} のホームが不明です`);
    }
    fs.realpathSync(home);
    return home;
}

function isSafeMacPathName(value) {
    return typeof value === 'string' && value.length > 0 && value.trim() === value
        && value !== '.' && value !== '..' && !path.isAbsolute(value)
        && !/[\\/:\0]/.test(value) && path.basename(value) === value;
}

function readMacUpdaterCacheDirName(appDir) {
    const configPath = path.join(appDir, 'Contents', 'Resources', 'app-update.yml');
    const configStat = fs.lstatSync(configPath);
    if (!configStat.isFile()) {
        throw new Error(`app-update.yml が通常のファイルではありません：${configPath}`);
    }

    const lines = fs.readFileSync(configPath, 'utf-8').replace(/^\uFEFF/, '').split(/\r?\n/);
    const matches = lines.flatMap(line => {
        const match = line.match(/^updaterCacheDirName:\s*(.*?)\s*$/);
        return match ? [match[1]] : [];
    });
    if (matches.length !== 1 || !isSafeMacPathName(matches[0])) {
        throw new Error('app-update.yml の updaterCacheDirName が安全な単一のディレクトリ名ではありません');
    }
    return matches[0];
}

function lstatMacUpdaterPath(filePath) {
    try {
        return fs.lstatSync(filePath);
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
}

function sha512FileBase64(filePath) {
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
    const fd = fs.openSync(filePath, flags);
    try {
        if (!fs.fstatSync(fd).isFile()) {
            throw new Error(`更新ファイルが通常のファイルではありません：${filePath}`);
        }
        const hash = crypto.createHash('sha512');
        const buffer = Buffer.allocUnsafe(1024 * 1024);
        let bytesRead;
        while ((bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
            hash.update(buffer.subarray(0, bytesRead));
        }
        return hash.digest('base64');
    } finally {
        fs.closeSync(fd);
    }
}

function parseMacPlist(plistData, sourceDescription) {
    const jsonData = child_process.execFileSync('/usr/bin/plutil', [
        '-convert', 'json', '-o', '-', '-'
    ], { input: plistData, maxBuffer: 10 * 1024 * 1024 });
    const plist = JSON.parse(jsonData.toString('utf-8'));
    if (!plist || typeof plist !== 'object' || Array.isArray(plist)) {
        throw new Error(`${sourceDescription} を plist オブジェクトとして解析できません`);
    }
    return plist;
}

function readMacBundleInfo(plist, sourceDescription) {
    const keys = ['CFBundleIdentifier', 'CFBundleShortVersionString', 'CFBundleVersion'];
    for (const key of keys) {
        if (typeof plist[key] !== 'string' || plist[key].trim().length === 0) {
            throw new Error(`${sourceDescription} に有効な ${key} がありません`);
        }
    }
    return {
        bundleId: plist.CFBundleIdentifier,
        shortVersion: plist.CFBundleShortVersionString,
        bundleVersion: plist.CFBundleVersion
    };
}

function compareNumericVersions(leftVersion, rightVersion) {
    const parseVersion = version => {
        if (typeof version !== 'string' || !/^\d+(?:\.\d+)*$/.test(version)) {
            throw new Error(`バージョンの形式が無効です：${String(version)}`);
        }
        return version.split('.').map(part => BigInt(part));
    };

    const left = parseVersion(leftVersion);
    const right = parseVersion(rightVersion);
    const count = Math.max(left.length, right.length);
    for (let i = 0; i < count; i++) {
        const leftPart = left[i] ?? 0n;
        const rightPart = right[i] ?? 0n;
        if (leftPart < rightPart) return -1;
        if (leftPart > rightPart) return 1;
    }
    return 0;
}

function inspectMacPendingUpdate(installDir) {
    const appDir = resolveMacTargetAppDir(installDir);
    const consoleUserHome = resolveMacConsoleUserHome();
    const updaterCacheDirName = readMacUpdaterCacheDirName(appDir);
    const cacheDir = path.join(consoleUserHome, 'Library', 'Caches', updaterCacheDirName);
    const pendingDir = path.join(cacheDir, 'pending');
    const pendingStat = lstatMacUpdaterPath(pendingDir);
    if (!pendingStat) return null;
    if (!pendingStat.isDirectory()) {
        throw new Error(`更新用の pending が通常のディレクトリではありません：${pendingDir}`);
    }

    const metadataPath = path.join(pendingDir, 'update-info.json');
    const metadataStat = lstatMacUpdaterPath(metadataPath);
    if (!metadataStat || !metadataStat.isFile()) {
        throw new Error(`pending に通常のファイル update-info.json がありません：${metadataPath}`);
    }

    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)
        || typeof metadata.fileName !== 'string' || metadata.fileName.length === 0
        || typeof metadata.sha512 !== 'string' || metadata.sha512.length === 0) {
        throw new Error('update-info.json はオブジェクトで、fileName と sha512 は空でない文字列である必要があります');
    }
    if (!isSafeMacPathName(metadata.fileName)) {
        throw new Error('update-info.json の fileName が安全なファイル名ではありません');
    }

    const updatePath = path.join(pendingDir, metadata.fileName);
    const updateStat = lstatMacUpdaterPath(updatePath);
    if (!updateStat || !updateStat.isFile()) {
        throw new Error(`メタデータが指す更新ファイルが存在しないか、通常のファイルではありません：${updatePath}`);
    }
    const actualSha512 = sha512FileBase64(updatePath);
    if (actualSha512 !== metadata.sha512) {
        throw new Error('保留中の更新ファイルの SHA-512 が一致しません');
    }

    const plistEntry = 'Antigravity.app/Contents/Info.plist';
    const zipListing = child_process.execFileSync('/usr/bin/unzip', ['-l', updatePath], {
        encoding: 'utf-8', maxBuffer: 16 * 1024 * 1024
    });
    const plistEntryCount = zipListing.split(/\r?\n/).filter(line => {
        const match = line.match(/^\s*\d+\s+\S+\s+\S+\s+(.*)$/);
        return match && match[1] === plistEntry;
    }).length;
    if (plistEntryCount !== 1) {
        throw new Error(`更新 ZIP 内の ${plistEntry} は 1 件である必要があります（実際は ${plistEntryCount} 件）`);
    }

    const pendingPlistData = child_process.execFileSync('/usr/bin/unzip', [
        '-p', updatePath, plistEntry
    ], { maxBuffer: 10 * 1024 * 1024 });
    const installedPlistPath = path.join(appDir, 'Contents', 'Info.plist');
    if (!fs.lstatSync(installedPlistPath).isFile()) {
        throw new Error(`インストール済みの Info.plist が通常のファイルではありません：${installedPlistPath}`);
    }
    const installedInfo = readMacBundleInfo(
        parseMacPlist(fs.readFileSync(installedPlistPath), 'installed Info.plist'),
        'installed Info.plist'
    );
    const pendingInfo = readMacBundleInfo(
        parseMacPlist(pendingPlistData, 'pending Info.plist'),
        'pending Info.plist'
    );
    if (installedInfo.bundleId !== 'com.google.antigravity'
        || pendingInfo.bundleId !== installedInfo.bundleId) {
        throw new Error(`バンドル ID が一致しません：installed=${installedInfo.bundleId}, pending=${pendingInfo.bundleId}`);
    }

    let comparison;
    try {
        comparison = compareNumericVersions(pendingInfo.shortVersion, installedInfo.shortVersion);
    } catch (error) {
        throw new Error(`バージョンを比較できません：installed=${installedInfo.shortVersion} (${installedInfo.bundleVersion}), pending=${pendingInfo.shortVersion} (${pendingInfo.bundleVersion})。${error.message}`);
    }
    return { comparison, installedInfo, pendingInfo };
}

function checkMacUpdaterStatus(installDir) {
    if (process.platform !== 'darwin') {
        console.error('[エラー] macOS の更新確認は macOS でのみ実行できます。');
        return 21;
    }

    try {
        const pendingUpdate = inspectMacPendingUpdate(installDir);
        if (pendingUpdate && pendingUpdate.comparison > 0) {
            const { installedInfo, pendingInfo } = pendingUpdate;
            console.warn('[安全のため中止] 公式アップデートのダウンロードが完了し、Antigravity の終了を待っています。');
            console.warn(`installed=${installedInfo.shortVersion} (${installedInfo.bundleVersion})，pending=${pendingInfo.shortVersion} (${pendingInfo.bundleVersion})`);
            return 20;
        }
        if (pendingUpdate) {
            const { installedInfo, pendingInfo } = pendingUpdate;
            console.log(`[更新確認] 保留中のバージョン ${pendingInfo.shortVersion} (${pendingInfo.bundleVersion}) は現在の ${installedInfo.shortVersion} (${installedInfo.bundleVersion}) 以下です。アップデーターの確認を続けます。`);
        }
        if (listMacAntigravityUpdaterProcesses(installDir).length > 0) {
            console.warn('[安全のため中止] Antigravity の公式アップデーターが実行中です。');
            return 20;
        }
        return 0;
    } catch (error) {
        console.error(`[エラー] 公式アップデートの状態を確認できません：${error.message}`);
        return 21;
    }
}

async function stopMacAntigravityProcesses(installDir) {
    let appDir = path.resolve(installDir);
    while (!appDir.endsWith('.app') && path.dirname(appDir) !== appDir) {
        appDir = path.dirname(appDir);
    }
    if (!appDir.endsWith('.app')) {
        console.error(`[エラー] 指定したパスから Antigravity.app を特定できません：${installDir}。app.asar は変更していません。`);
        return false;
    }

    try {
        const running = listMacAntigravityProcesses(appDir);
        if (running.length === 0) return true;
        for (const { pid, command } of running) {
            if (!listMacAntigravityProcesses(appDir).some(item => item.pid === pid && item.command === command)) continue;
            try {
                process.kill(pid, 'SIGTERM');
            } catch (error) {
                if (error.code !== 'ESRCH') throw error;
            }
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
        const remaining = listMacAntigravityProcesses(appDir);
        if (remaining.length === 0) return true;

        console.warn(`[停止] 対象のアプリに ${remaining.length} 個のプロセスが残っています。PID を指定して停止します...`);
        for (const { pid, command } of remaining) {
            try {
                if (!listMacAntigravityProcesses(appDir).some(item => item.pid === pid && item.command === command)) continue;
                process.kill(pid, 'SIGKILL');
            } catch (e) {
                if (e.code !== 'ESRCH') console.error(`[停止] PID ${pid} を停止できません：${e.message}`);
            }
        }
        await new Promise(resolve => setTimeout(resolve, 500));
        const survivors = listMacAntigravityProcesses(appDir);
        if (survivors.length === 0) return true;

        console.error(`[エラー] Antigravity がまだ動作しています（PID：${survivors.map(item => item.pid).join(', ')}）。対象アプリとバックグラウンドプロセスを終了して再試行してください。app.asar は変更していません。`);
        return false;
    } catch (e) {
        console.error(`[エラー] Antigravity の終了を確認できません：${e.message}。app.asar は変更していません。`);
        return false;
    }
}

async function confirmAntigravityExited(installDir) {
    const reader = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answers = reader[Symbol.asyncIterator]();
    const ask = async (message, choices) => {
        while (true) {
            process.stdout.write(message);
            const answer = await answers.next();
            if (answer.done) return null;
            const choice = answer.value.trim();
            if (choices.includes(choice)) return choice;
            console.log(`[入力] ${choices.join(' または ')} を入力してください。`);
        }
    };

    try {
        console.log('[確認] Antigravity とそのバックグラウンドプロセスを強制終了します。未保存の作業は失われる可能性があります。先に作業を保存してください。');
        const ready = await ask('1. 実行する／2. キャンセル：', ['1', '2']);
        if (ready !== '1') return 'cancelled';

        if (process.platform === 'darwin') {
            if (checkMacUpdaterStatus(installDir) !== 0) {
                console.warn('更新中の強制終了による破損を防ぐため、プロセスの停止も app.asar の変更も行いませんでした。');
                console.warn('公式アップデートの完了後に Antigravity を起動してバージョンを確認し、終了してから再実行してください。');
                return 'failed';
            }
            return await stopMacAntigravityProcesses(installDir) ? 'ready' : 'failed';
        }
        if (process.platform === 'win32') {
            if (checkWindowsUpdaterStatus(installDir) !== 0) {
                console.warn('更新中の強制終了による破損を防ぐため、プロセスの停止も app.asar の変更も行いませんでした。');
                console.warn('公式アップデートの完了後に Antigravity を起動してバージョンを確認し、終了してから再実行してください。');
                return 'failed';
            }
            // 終了済みの場合も、プロセスの再確認で判定する。
            child_process.spawnSync('taskkill.exe', ['/f', '/im', 'Antigravity.exe', '/t'], { stdio: 'ignore' });
            try {
                for (let attempt = 0; attempt < 3; attempt++) {
                    if (countWindowsAntigravityProcesses() === 0) return 'ready';
                    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500));
                }
                console.error('[エラー] Antigravity.exe が実行中です。完全に終了して再試行してください。app.asar は変更していません。');
                return 'failed';
            } catch (e) {
                console.error(`[エラー] Antigravity.exe の終了を確認できません：${e.message}。app.asar は変更していません。`);
                return 'failed';
            }
        }
        return 'failed';
    } finally {
        reader.close();
    }
}

function detectInstallationDir(manualDir) {
    if (manualDir) {
        if (fs.existsSync(manualDir)) {
            return path.resolve(manualDir);
        }

        console.error(`[エラー] 指定されたインストール先が存在しません：${manualDir}`);
        process.exit(1);
    }

    const candidates = [];

    if (process.platform === 'win32') {
        const localAppdata = process.env.LOCALAPPDATA;
        if (localAppdata) {
            candidates.push(path.join(localAppdata, 'Programs', 'antigravity'));
        }

        candidates.push('D:\\Antigravity');
        candidates.push('C:\\Program Files\\Antigravity');
    } else if (process.platform === 'darwin') {
        candidates.push('/Applications/Antigravity.app');
        candidates.push(path.join(process.env.HOME || '', 'Applications', 'Antigravity.app'));
    }

    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            console.log(`[検出] Antigravity のインストール先：${candidate}`);
            return path.resolve(candidate);
        }
    }

    console.error('[エラー] Antigravity が見つかりません。--install-dir でパスを指定してください。');
    process.exit(1);
}

function createMenuTranslationPatch() {
    return `
    /* --- MENU TRANSLATION START --- */
    const translations = {
        'File': 'ファイル',
        'Edit': '編集',
        'View': '表示',
        'Window': 'ウィンドウ',
        'Help': 'ヘルプ',
        'New Window': '新規ウィンドウ',
        'Create Project': 'プロジェクトを作成',
        'Command Palette': 'コマンドパレット',
        'Docs': 'ドキュメント',
        'Check for Updates': '更新を確認',
        'Toggle Developer Tools': '開発者ツールを切り替え',
        'Undo': '元に戻す',
        'Redo': 'やり直し',
        'Cut': '切り取り',
        'Copy': 'コピー',
        'Paste': '貼り付け',
        'Select All': 'すべて選択',
        'Minimize': '最小化',
        'Maximize': '最大化',
        'Close': '閉じる',
        'Zoom': 'ズーム',
        'Reset Zoom': 'ズームをリセット',
        'Zoom In': '拡大',
        'Zoom Out': '縮小',
        'Toggle Full Screen': 'フルスクリーンを切り替え',
        'Bring All to Front': 'すべてを前面に表示',
        'Reload': '再読み込み',
        'Force Reload': '強制再読み込み',
        'Actual Size': '実際のサイズ',
        'Paste and Match Style': 'スタイルを合わせてペースト',
        'Delete': '削除',
        'Substitutions': '置換',
        'Show Substitutions': '置換を表示',
        'Smart Quotes': 'スマート引用符',
        'Smart Dashes': 'スマートダッシュ',
        'Text Replacement': 'テキスト置換',
        'Speech': 'スピーチ',
        'Start Speaking': '読み上げを開始',
        'Stop Speaking': '読み上げを停止',
        'Close Window': 'ウィンドウを閉じる'
    };

    function translateMenu(items) {
        for (const item of items) {
            const label = item.label || '';
            let cleanLabel = label;
            let mnemonic = '';

            const match = label.match(/&([a-zA-Z])/);
            if (match) {
                mnemonic = '(&' + match[1] + ')';
                cleanLabel = label.replace('&', '');
            }

            if (translations[cleanLabel]) {
                item.label = translations[cleanLabel] + mnemonic;
            } else if (translations[label]) {
                item.label = translations[label];
            }

            if (item.submenu && item.submenu.items) {
                translateMenu(item.submenu.items);
            }
        }
    }

    translateMenu(menu.items);
    /* --- MENU TRANSLATION END --- */
    `;
}

function createTrayCreatePatch() {
    return `function createTray(actions) {
    /* --- TRAY TRANSLATION START --- */
    const translations = {
        'No agents running': '実行中のエージェントはありません',
        'Open Antigravity': 'Antigravity を開く',
        'Quit': '終了'
    };

    for (const item of actions) {
        if (translations[item.label]) {
            item.label = translations[item.label];
        }
    }
    /* --- TRAY TRANSLATION END --- */`;
}

function verifyAsar(asarPath, localized) {
    const asar = require('@electron/asar');
    const stat = fs.statSync(asarPath);
    if (!stat.isFile() || stat.size === 0) throw new Error(`ASAR が空か、通常のファイルではありません：${asarPath}`);
    asar.uncache(asarPath);
    const rawHeader = asar.getRawHeader(asarPath);
    const dataSize = stat.size - 8 - rawHeader.headerSize;
    if (dataSize < 0) throw new Error(`ASAR ヘッダーが不完全です：${asarPath}`);
    const verifyEntries = entries => {
        for (const entry of Object.values(entries)) {
            if (entry.files) {
                verifyEntries(entry.files);
            } else if (!entry.unpacked && !entry.link && entry.size > 0) {
                const offset = Number(entry.offset);
                if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(entry.size)
                    || offset + entry.size > dataSize) {
                    throw new Error(`ASAR の内容が不完全です：${asarPath}`);
                }
            }
        }
    };
    verifyEntries(rawHeader.header.files);
    asar.listPackage(asarPath);
    const preload = asar.extractFile(asarPath, 'dist/preload.js').toString('utf-8');
    if (!preload) throw new Error(`ASAR 内の preload.js が空です：${asarPath}`);
    const hasTranslation = preload.includes(SIGNATURE_START) && preload.includes(SIGNATURE_END);
    if (preload.includes(SIGNATURE_START) !== preload.includes(SIGNATURE_END)) {
        throw new Error(`日本語化の識別マーカーが不完全です：${asarPath}`);
    }
    if (localized !== null && hasTranslation !== localized) {
        throw new Error(`ASAR の preload に対する日本語化の適用状態が想定と異なります：${asarPath}`);
    }
    return hasTranslation;
}

function fileDigest(filePath, algorithm = 'sha256', encoding = 'hex') {
    const hash = crypto.createHash(algorithm);
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(1024 * 1024);
    try {
        let count;
        while ((count = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
            hash.update(buffer.subarray(0, count));
        }
    } finally {
        fs.closeSync(fd);
    }
    return hash.digest(encoding);
}

function verifySameFile(source, copy) {
    if (fs.statSync(source).size !== fs.statSync(copy).size || fileDigest(source) !== fileDigest(copy)) {
        throw new Error(`コピー後のファイル内容が一致しません：${copy}`);
    }
}

function checkBackupCompatibility(asarPath, bakPath) {
    // 公式更新後に旧バージョンのバックアップを適用しない。
    if (!verifyAsar(asarPath, null) && fileDigest(asarPath) !== fileDigest(bakPath)) {
        throw new Error('現在の未適用の app.asar と既存のバックアップが異なります。公式版の更新を確認し、古い app.asar.bak を別の場所に保管してください。');
    }
}

function ensureOfficialBackup(asarPath, bakPath, stagedPath) {
    if (fs.existsSync(bakPath)) {
        verifyAsar(bakPath, false);
        checkBackupCompatibility(asarPath, bakPath);
        console.log('[バックアップ] 既存の app.asar.bak を使用します。');
        return;
    }

    verifyAsar(asarPath, false);
    console.log('[バックアップ] 公式版の app.asar をバックアップしています...');
    try {
        try {
            fs.copyFileSync(asarPath, stagedPath, fs.constants.COPYFILE_EXCL);
        } catch (copyErr) {
            if ((copyErr.code !== 'EPERM' && copyErr.code !== 'EACCES') || process.platform === 'win32') throw copyErr;
            child_process.execFileSync('/bin/cp', ['-p', asarPath, stagedPath]);
        }
        verifyAsar(stagedPath, false);
        verifySameFile(asarPath, stagedPath);
        // 検証後に同じディレクトリ内でハードリンクを作成し、既存のバックアップは上書きしない。
        fs.linkSync(stagedPath, bakPath);
        try {
            verifyAsar(bakPath, false);
        } catch (error) {
            fs.unlinkSync(bakPath);
            throw error;
        }
        console.log('[バックアップ] バックアップが完了しました。');
    } finally {
        if (fs.existsSync(stagedPath)) fs.unlinkSync(stagedPath);
    }
}

function reportRecoveryFiles(asarPath, bakPath, candidatePath, rollbackPath) {
    for (const filePath of [asarPath, bakPath, candidatePath, rollbackPath]) {
        if (fs.existsSync(filePath)) console.error(`[復旧] 保持したファイル：${filePath}`);
    }
}

function replaceAsar(asarPath, bakPath, candidatePath, rollbackPath, verifyInstalled) {
    const hadOriginal = fs.existsSync(asarPath);
    const originalDigest = hadOriginal ? fileDigest(asarPath) : null;
    let candidateInstalled = false;
    try {
        if (process.platform === 'win32') {
            // Windows では既存ファイルを先に移動してから新しいファイルを配置する。
            if (hadOriginal) fs.renameSync(asarPath, rollbackPath);
            fs.renameSync(candidatePath, asarPath);
        } else {
            // macOS では検証済みの復旧用コピーを残してから同じディレクトリ内で置き換える。
            if (hadOriginal) {
                fs.copyFileSync(asarPath, rollbackPath, fs.constants.COPYFILE_EXCL);
                verifySameFile(asarPath, rollbackPath);
            }
            fs.renameSync(candidatePath, asarPath);
        }
        candidateInstalled = true;
        verifyInstalled(asarPath);
        if (hadOriginal && fs.existsSync(rollbackPath)) {
            try { fs.unlinkSync(rollbackPath); }
            catch (error) { console.warn(`[警告] 復旧用コピーを削除できません：${rollbackPath} (${error.message})`); }
        }
        return { success: true, recovered: true };
    } catch (error) {
        console.error(`[エラー] 置き換えまたは検証に失敗しました：${error.message}`);
        if (candidateInstalled && fs.existsSync(asarPath) && !fs.existsSync(candidatePath)) {
            try {
                fs.renameSync(asarPath, candidatePath);
            } catch (moveError) {
                try {
                    fs.copyFileSync(asarPath, candidatePath, fs.constants.COPYFILE_EXCL);
                } catch (copyError) {
                    console.error(`[復旧] 置き換え用ファイルを保持できません：${copyError.message}`);
                }
            }
        }

        let recovered = !hadOriginal && !fs.existsSync(asarPath);
        if (hadOriginal && fs.existsSync(asarPath)) {
            try { recovered = fileDigest(asarPath) === originalDigest; }
            catch (verifyError) { console.error(`[復旧] 元のファイルの検証に失敗しました：${verifyError.message}`); }
        }
        if (hadOriginal && !recovered && fs.existsSync(rollbackPath)) {
            try {
                if (process.platform === 'win32' && fs.existsSync(asarPath)) fs.unlinkSync(asarPath);
                fs.renameSync(rollbackPath, asarPath);
            } catch (renameError) {
                try {
                    fs.copyFileSync(rollbackPath, asarPath);
                } catch (copyError) {
                    console.error(`[復旧] 復旧用のコピーに失敗しました：${copyError.message}`);
                }
            }
            try {
                recovered = fs.existsSync(asarPath) && fileDigest(asarPath) === originalDigest;
            } catch (verifyError) {
                console.error(`[復旧] 復旧後の検証に失敗しました：${verifyError.message}`);
            }
        }

        if (recovered) {
            console.error('[復旧] 置き換え前の app.asar に戻しました。');
        } else {
            console.error('[エラー] 置き換え前の app.asar に戻せません。手動で復旧するため、以下のファイルを保管してください。');
            reportRecoveryFiles(asarPath, bakPath, candidatePath, rollbackPath);
        }
        return { success: false, recovered };
    }
}

function install20(resourcesDir, translationJs) {
    const asarPath = path.join(resourcesDir, 'app.asar');
    const bakPath = path.join(resourcesDir, 'app.asar.bak');

    if (!fs.existsSync(asarPath)) {
        console.error(`[エラー] resources 内に app.asar が見つかりません：${resourcesDir}`);
        return false;
    }

    let transactionDir;
    let preserveTransaction = false;
    try {
        transactionDir = fs.mkdtempSync(path.join(resourcesDir, '.app-asar-'));
        const candidatePath = path.join(transactionDir, 'candidate.asar');
        const rollbackPath = path.join(transactionDir, 'rollback.asar');
        ensureOfficialBackup(asarPath, bakPath, path.join(transactionDir, 'backup.asar'));

        const tempDir = path.join(transactionDir, 'unpacked');

        console.log('[展開] app.asar を展開しています...');
        const extractRes = runAsarCommand('extract', [asarPath, tempDir]);
        if (!extractRes.success || !fs.existsSync(tempDir)) {
            console.error('[エラー] 展開に失敗しました。npm install が完了し、Node.js が正常に動作することを確認してください。');
            console.error(`詳細：${extractRes.stderr}\n${extractRes.stdout}`);
            return false;
        }

        const preloadPath = path.join(tempDir, 'dist', 'preload.js');
        if (!fs.existsSync(preloadPath)) {
            console.error(`[エラー] 展開後に preload.js が見つかりません：${preloadPath}`);
            fs.rmSync(tempDir, { recursive: true, force: true });
            return false;
        }

        console.log('[変更] 日本語辞書を組み込んでいます...');
        const preloadContent = fs.readFileSync(preloadPath, 'utf-8');
        const cleanedPreload = cleanJsContent(preloadContent);
        fs.writeFileSync(preloadPath, cleanedPreload + '\n' + translationJs, 'utf-8');

        const menuPath = path.join(tempDir, 'dist', 'menu.js');
        if (fs.existsSync(menuPath)) {
            const menuContent = fs.readFileSync(menuPath, 'utf-8');
            const menuCleaned = cleanMenuJsContent(menuContent);
            const menuTranslationJs = createMenuTranslationPatch();

            const targetStr = 'electron_1.Menu.setApplicationMenu(menu);';
            const idx = menuCleaned.indexOf(targetStr);

            if (idx !== -1) {
                const patchedMenuContent = menuCleaned.substring(0, idx) + menuTranslationJs + '\n    ' + menuCleaned.substring(idx);
                fs.writeFileSync(menuPath, patchedMenuContent, 'utf-8');
            } else {
                console.warn('[警告] menu.js の挿入位置が見つからないため、システムメニューの日本語化をスキップします。');
            }
        }

        const trayPath = path.join(tempDir, 'dist', 'tray.js');
        if (fs.existsSync(trayPath)) {
            const trayContent = fs.readFileSync(trayPath, 'utf-8');
            const trayCleaned = cleanTrayJsContent(trayContent);

            const targetCreate = 'function createTray(actions) {';
            const replacementCreate = createTrayCreatePatch();

            let trayPatched = trayCleaned.replace(targetCreate, replacementCreate);

            const countRegex = /countItem\.label\s*=\s*\([\s\S]*?' running';/g;
            const replacementCount = "countItem.label = count > 0 ? `${count} 件のエージェントが実行中` : '実行中のエージェントはありません';";
            trayPatched = trayPatched.replace(countRegex, replacementCount);

            fs.writeFileSync(trayPath, trayPatched, 'utf-8');
        }

        const loadingPath = path.join(tempDir, 'dist', 'loadingOverlay.js');
        if (fs.existsSync(loadingPath)) {
            let loadingContent = fs.readFileSync(loadingPath, 'utf-8');

            const targetText = '<div class="text">Loading Antigravity</div>';
            const replacementText = '<div class="text">Antigravity を起動中...</div>';
            loadingContent = loadingContent.replace(targetText, replacementText);

            fs.writeFileSync(loadingPath, loadingContent, 'utf-8');
        }

        console.log('[再構築] app.asar を再構築しています...');
        const packRes = runAsarCommand('pack', [tempDir, candidatePath]);
        fs.rmSync(tempDir, { recursive: true, force: true });

        if (!packRes.success) {
            console.error('[エラー] 再構築に失敗しました。');
            console.error(`詳細：${packRes.stderr}\n${packRes.stdout}`);
            return false;
        }

        verifyAsar(candidatePath, true);
        const replacement = replaceAsar(asarPath, bakPath, candidatePath, rollbackPath,
            installedPath => verifyAsar(installedPath, true));
        if (!replacement.success) {
            preserveTransaction = !replacement.recovered;
            return false;
        }

        console.log(`[完了] ${PROJECT_NAME} を適用しました。`);
        return true;
    } catch (error) {
        console.error(`[エラー] app.asar のインストールに失敗しました：${error.message}`);
        return false;
    } finally {
        if (transactionDir && !preserveTransaction) {
            try { fs.rmSync(transactionDir, { recursive: true, force: true }); }
            catch (error) { console.warn(`[警告] 一時ディレクトリを削除できません：${transactionDir} (${error.message})`); }
        }
    }
}

function restore20(resourcesDir) {
    const asarPath = path.join(resourcesDir, 'app.asar');
    const bakPath = path.join(resourcesDir, 'app.asar.bak');

    if (!fs.existsSync(bakPath)) {
        console.log('[案内] app.asar.bak が見つかりません。未適用か、バックアップが削除されています。');
        return false;
    }

    let transactionDir;
    let preserveTransaction = false;
    try {
        verifyAsar(bakPath, false);
        if (fs.existsSync(asarPath)) checkBackupCompatibility(asarPath, bakPath);
        transactionDir = fs.mkdtempSync(path.join(resourcesDir, '.app-asar-'));
        const candidatePath = path.join(transactionDir, 'candidate.asar');
        const rollbackPath = path.join(transactionDir, 'rollback.asar');
        console.log('[復元] 公式版の app.asar を復元しています...');
        fs.copyFileSync(bakPath, candidatePath, fs.constants.COPYFILE_EXCL);
        verifyAsar(candidatePath, false);
        verifySameFile(bakPath, candidatePath);
        const replacement = replaceAsar(asarPath, bakPath, candidatePath, rollbackPath,
            installedPath => { verifyAsar(installedPath, false); verifySameFile(bakPath, installedPath); });
        if (!replacement.success) {
            preserveTransaction = !replacement.recovered;
            return false;
        }
        try { fs.unlinkSync(bakPath); }
        catch (error) { console.warn(`[警告] 公式版のバックアップを削除できません：${bakPath} (${error.message})`); }
        console.log('[完了] 公式版の app.asar を復元しました。');
        return true;
    } catch (error) {
        console.error(`[エラー] app.asar の復元に失敗しました：${error.message}`);
        return false;
    } finally {
        if (transactionDir && !preserveTransaction) {
            try { fs.rmSync(transactionDir, { recursive: true, force: true }); }
            catch (error) { console.warn(`[警告] 一時ディレクトリを削除できません：${transactionDir} (${error.message})`); }
        }
    }
}

function locateResourcesDir(installDir) {
    const candidates = [
        path.join(installDir, 'resources'),
        path.join(installDir, 'Contents', 'Resources'),
        installDir
    ];

    for (const candidate of candidates) {
        if (fs.existsSync(path.join(candidate, 'app.asar')) || fs.existsSync(path.join(candidate, 'app.asar.bak'))) {
            return candidate;
        }
    }

    const normalized = installDir.replace(/\\/g, '/').replace(/\/$/, '');
    if (normalized.endsWith('/resources') && fs.existsSync(installDir)) {
        return installDir;
    }

    return path.join(installDir, 'resources');
}

function printVersion() {
    console.log(`${PROJECT_NAME}`);
    console.log(`Project ID: ${PROJECT_ID}`);
    console.log(`Engine version: ${ENGINE_VERSION}`);
    console.log(`Signature: ${SIGNATURE}`);
}

async function main() {
    let restore = false;
    let manualDir = '';

    const args = process.argv.slice(2);

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--huifu' || args[i] === '--restore') {
            restore = true;
        } else if (args[i] === '--install-dir') {
            manualDir = args[i + 1];
            if (!manualDir || manualDir.startsWith('--')) {
                throw new Error('--install-dir の後にインストール先を指定してください。');
            }
            i++;
        } else if (args[i] === '--version' || args[i] === '-v') {
            printVersion();
            return;
        }
    }

    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 12)) {
        throw new Error('Node.js 22.12.0 以上が必要です。');
    }

    const installDir = detectInstallationDir(manualDir);
    const resourcesDir = locateResourcesDir(installDir);

    if (!fs.existsSync(resourcesDir)) {
        console.error(`[エラー] 有効な resources ディレクトリが見つかりません：${resourcesDir}`);
        process.exit(1);
    }

    const asarPath = path.join(resourcesDir, 'app.asar');
    const bakPath = path.join(resourcesDir, 'app.asar.bak');

    if (!fs.existsSync(asarPath) && !(restore && fs.existsSync(bakPath))) {
        console.error('[エラー] app.asar が見つかりません。Antigravity 2.0 のみ対応しています。');
        process.exit(1);
    }

    if (!['darwin', 'win32'].includes(process.platform)) {
        throw new Error('Windows と macOS のみに対応しています。');
    }
    if (restore && !fs.existsSync(bakPath)) {
        throw new Error('app.asar.bak が見つかりません。未適用か、バックアップが削除されています。');
    }
    if (!checkEnvironment()) {
        process.exitCode = 1;
        return;
    }

    const translationJs = restore ? null : generateJs();
    const confirmation = await confirmAntigravityExited(installDir);
    if (confirmation !== 'ready') {
        if (confirmation === 'cancelled') {
            console.log(`[キャンセル] ${restore ? '復元' : 'インストール'}を中止しました。app.asar は変更していません。`);
            process.exitCode = 2;
        } else {
            process.exitCode = 1;
        }
        return;
    }

    let result;
    if (restore) {
        console.log(`====== ${PROJECT_NAME} の適用前の状態に復元しています ======`);
        result = restore20(resourcesDir);
    } else {
        console.log(`====== ${PROJECT_NAME} を適用しています ======`);
        result = install20(resourcesDir, translationJs);
    }

    if (result === false) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error(`[エラー] 処理に失敗しました：${error.message}`);
    process.exitCode = 1;
});
