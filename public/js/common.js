// 創建新文件 common.js 用於共享功能

/**
 * 顯示警告提示框
 * @param {string} message - 警告訊息內容
 * @param {boolean} isAutoClose - 是否自動關閉提示框，預設為 true
 * @param {boolean} playSound - 是否播放音效，預設為 false
 * @param {boolean} skipNodeCheck - 是否跳過節點顏色檢查，預設為 false (用於恢復警告)
 */
function showWarningAlert(message, isAutoClose = true, playSound = false, skipNodeCheck = false) {
    console.log(`[common.js] 嘗試顯示警告: "${message}", 自動關閉: ${isAutoClose}, 播放音效: ${playSound}, 跳過節點檢查: ${skipNodeCheck}`);
    
    // 從sessionStorage載入已關閉警告列表
    if (!window.closedWarnings || Object.keys(window.closedWarnings).length === 0) {
        const savedClosedWarnings = sessionStorage.getItem('closedWarnings');
        if (savedClosedWarnings) {
            try {
                window.closedWarnings = JSON.parse(savedClosedWarnings);
                console.log(`[common.js] 已從sessionStorage載入已關閉警告列表，共 ${Object.keys(window.closedWarnings).length} 項`);
            } catch (e) {
                console.error('[common.js] 解析已關閉警告列表失敗:', e);
                window.closedWarnings = {};
            }
        } else {
            window.closedWarnings = {};
        }
    }
    
    // 檢查是否為已關閉的警告，若是，則不再顯示
    // 但對於來自MQTT的特定警告（節點1、節點2和節點3的誤闖警告），我們仍允許再次顯示
    // 如果不是MQTT警告或者已經被關閉，則不顯示
    // 注意：訊息可能帶有 ID 前綴，如 "#1 有人誤闖節點1"，所以使用 includes 匹配
    const isMqttWarning = playSound && (message.includes("有人誤闖節點1") || message.includes("有人誤闖節點2") || message.includes("有人誤闘節點3"));
    if (window.closedWarnings[message] && !isMqttWarning) {
        console.log(`[common.js] 此警告已被使用者關閉，不再顯示: "${message}"`);
        return;
    }
    
    // 載入最新的節點狀態
    loadNodeStates();
    
    // 檢查是否已有相同消息的警告框
    const existingAlerts = document.querySelectorAll('div[data-alert-type="warning"]');
    console.log(`[common.js] 目前頁面已有 ${existingAlerts.length} 個警告框`);
    
    for (const alert of existingAlerts) {
        const msgElement = alert.querySelector('.alert-message');
        if (msgElement && msgElement.textContent === message) {
            console.log(`[common.js] 已存在相同消息的警告框，不重複顯示: "${message}"`);
            return; // 如果已有相同消息的警告框，則不再顯示
        }
    }
    
    // 檢查節點1警告，若節點已處於警告狀態且未指定跳過檢查，則不顯示
    if (!skipNodeCheck && (message.includes('節點1') || message.includes('node1') || message.includes('Node1'))) {
        // 優先檢查DOM節點顏色（在地圖頁面），其次檢查存儲的節點狀態（在其他頁面）
        let node1HasWarning = false;
        
        if (window.location.pathname.includes('map')) {
            const node1 = document.getElementById('node1');
            if (node1 && (node1.classList.contains('red') || node1.classList.contains('blue'))) {
                node1HasWarning = true;
            }
        } else {
            node1HasWarning = window.nodeStates.node1.isWarning;
        }
        
        if (node1HasWarning) {
            console.log(`[common.js] 節點1已處於警告狀態，不顯示警告: "${message}"`);
            return;
        }
    }
    
    // 檢查節點2警告，若節點已處於警告狀態且未指定跳過檢查，則不顯示
    if (!skipNodeCheck && (message.includes('節點2') || message.includes('node2') || message.includes('Node2'))) {
        // 優先檢查DOM節點顏色（在地圖頁面），其次檢查存儲的節點狀態（在其他頁面）
        let node2HasWarning = false;
        
        if (window.location.pathname.includes('map')) {
            const node2 = document.getElementById('node2');
            if (node2 && (node2.classList.contains('red') || node2.classList.contains('blue'))) {
                node2HasWarning = true;
            }
        } else {
            node2HasWarning = window.nodeStates.node2.isWarning;
        }
        
        if (node2HasWarning) {
            console.log(`[common.js] 節點2已處於警告狀態，不顯示警告: "${message}"`);
            return;
        }
    }
    
    // 檢查節點3警告，若節點已處於警告狀態且未指定跳過檢查，則不顯示
    if (!skipNodeCheck && (message.includes('節點3') || message.includes('node3') || message.includes('Node3'))) {
        // 優先檢查DOM節點顏色（在地圖頁面），其次檢查存儲的節點狀態（在其他頁面）
        let node3HasWarning = false;
        
        if (window.location.pathname.includes('map')) {
            const node3 = document.getElementById('node3');
            if (node3 && (node3.classList.contains('red') || node3.classList.contains('blue'))) {
                node3HasWarning = true;
            }
        } else {
            node3HasWarning = window.nodeStates.node3.isWarning;
        }
        
        if (node3HasWarning) {
            console.log(`[common.js] 節點3已處於警告狀態，不顯示警告: "${message}"`);
            return;
        }
    }
    
    console.log(`[common.js] 創建新警告框: "${message}"`);
    
    // 只在指定需要音效時才創建音效
    let alertSound = null;
    if (playSound) {
        alertSound = createAlertSound(message);
    }
    
    // 更新節點狀態（對於MQTT警告）
    if (isMqttWarning) {
        if (message === "有人誤闖節點1") {
            window.nodeStates.node1.isWarning = true;
            saveNodeStates();
        } else if (message === "有人誤闖節點2") {
            window.nodeStates.node2.isWarning = true;
            saveNodeStates();
        } else if (message === "有人誤闖節點3") {
            window.nodeStates.node3.isWarning = true;
            saveNodeStates();
        }
    }
    
    const alertDiv = document.createElement('div'); // 創建警告提示框元素
    alertDiv.setAttribute('data-alert-type', 'warning'); // 添加標記用於識別
    alertDiv.setAttribute('data-created-at', new Date().toISOString()); // 添加創建時間
    const timestamp = new Date().toLocaleString(); // 獲取當前時間
    
    // 生成唯一ID用於關聯音效
    const alertId = 'warning-alert-' + new Date().getTime();
    alertDiv.id = alertId;
    
    // 計算彈窗堆疊位置（避免重疊）
    const existingWarningAlerts = document.querySelectorAll('div[data-alert-type="warning"]');
    let topPosition = 20;
    existingWarningAlerts.forEach(alert => {
        const rect = alert.getBoundingClientRect();
        if (rect.top + rect.height + 10 > topPosition) {
            topPosition = rect.top + rect.height + 10;
        }
    });
    
    // 設定警告提示框的樣式
    alertDiv.style.cssText = `
        position: fixed;
        top: ${topPosition}px;
        right: 20px;
        padding: 15px;
        background: #ff4444;
        color: white;
        border-radius: 4px;
        box-shadow: 0 2px 4px rgba(0,0,0,0.2);
        z-index: 1000;
        min-width: 300px;
        transition: top 0.3s ease;
    `;
    
    // 設定警告提示框的內容
    alertDiv.innerHTML = `
        <div style="margin-right: 20px;">
            <div style="font-size: 12px; margin-bottom: 5px;">${timestamp}</div>
            <div class="alert-message" style="margin-bottom: 10px;">${message}</div>
            <div style="display: flex; justify-content: flex-end;">
                <button onclick="closeWarningAlert('${alertId}'); console.log('[common.js] 警告框被手動關閉');" style="
                background: #ffffff;
                border: none;
                border-radius: 4px;
                color: #ff4444;
                cursor: pointer;
                padding: 5px 15px;
                font-size: 14px;
                font-weight: bold;
            ">關閉</button>
            </div>
        </div>
    `;
    
    // 將警告提示框添加到頁面
    document.body.appendChild(alertDiv);
    console.log(`[common.js] 警告框已添加到頁面: "${message}"`);
    
    // 儲存警告信息到 sessionStorage，使其在頁面切換後仍然存在
    saveActiveWarning({
        id: alertId,
        message: message,
        timestamp: timestamp,
        isAutoClose: isAutoClose,
        playSound: playSound,
        createdAt: new Date().toISOString()
    });
    
    // 只有在需要播放音效時才播放
    if (playSound && alertSound) {
        playAlertSound(alertSound, alertId);
    }
    
    // 只有在指定自動關閉時才設置定時器
    if (isAutoClose) {
        setTimeout(() => {
            closeWarningAlert(alertId);
        }, 5000); // 5秒後自動關閉
    }
}

/**
 * 關閉警告提示框
 * @param {string} alertId - 警告框ID
 */
function closeWarningAlert(alertId) {
    const alertDiv = document.getElementById(alertId);
    if (alertDiv && alertDiv.parentElement) {
        // 記錄警告消息內容，以避免相同消息再次彈出
        const msgElement = alertDiv.querySelector('.alert-message');
        if (msgElement && msgElement.textContent) {
            // 將消息記錄到已關閉警告列表，使用消息內容作為鍵，值為關閉時間
            window.closedWarnings[msgElement.textContent] = new Date().getTime();
            // 存儲到sessionStorage以跨頁面保持記錄
            sessionStorage.setItem('closedWarnings', JSON.stringify(window.closedWarnings));
            console.log(`[common.js] 已記錄關閉的警告: "${msgElement.textContent}"`);
        }
        
        alertDiv.remove(); // 移除提示框
        stopAlertSound(alertId); // 停止音效
        removeActiveWarning(alertId); // 從存儲中移除
        repositionWarningAlerts(); // 重新排列剩餘警告框
        console.log(`[common.js] 警告框已關閉: "${alertId}"`);
    }
}

/**
 * 重新排列警告彈窗位置（當彈窗關閉時調用）
 */
function repositionWarningAlerts() {
    const warningAlerts = document.querySelectorAll('div[data-alert-type="warning"]');
    let currentTop = 20;
    
    warningAlerts.forEach(alert => {
        alert.style.top = currentTop + 'px';
        currentTop += alert.offsetHeight + 10;
    });
}

/**
 * 保存活躍警告到 sessionStorage
 * @param {Object} warningData - 警告數據
 */
function saveActiveWarning(warningData) {
    // 獲取現有的活躍警告列表
    const activeWarnings = JSON.parse(sessionStorage.getItem('activeWarnings') || '[]');
    
    // 檢查是否已存在相同警告
    const existingIndex = activeWarnings.findIndex(w => w.message === warningData.message);
    if (existingIndex >= 0) {
        // 更新現有警告
        activeWarnings[existingIndex] = warningData;
    } else {
        // 添加新警告
        activeWarnings.push(warningData);
    }
    
    // 保存回 sessionStorage
    sessionStorage.setItem('activeWarnings', JSON.stringify(activeWarnings));
    console.log(`[common.js] 已保存警告到 sessionStorage: ${warningData.id}`);
}

/**
 * 從 sessionStorage 中移除活躍警告
 * @param {string} alertId - 警告ID
 */
function removeActiveWarning(alertId) {
    // 獲取現有的活躍警告列表
    const activeWarnings = JSON.parse(sessionStorage.getItem('activeWarnings') || '[]');
    
    // 過濾掉要移除的警告
    const filteredWarnings = activeWarnings.filter(warning => warning.id !== alertId);
    
    // 保存回 sessionStorage
    sessionStorage.setItem('activeWarnings', JSON.stringify(filteredWarnings));
    console.log(`[common.js] 已從 sessionStorage 移除警告: ${alertId}`);
}

/**
 * 創建警告音效元素
 * @param {string} message - 警告訊息內容
 * @returns {HTMLAudioElement} Audio元素
 */
function createAlertSound(message) {
    // 創建音效元素
    const audio = document.createElement('audio');
    
    // 所有警告類型都使用 alert.mp3
    audio.src = '/sounds/alert.mp3';
    console.log(`[common.js] 使用蜂鳴器提示音`);
    
    // 設置音效屬性
    audio.loop = false; // 不使用自動循環，我們將手動控制循環
    audio.volume = 0.8; // 提高音量到80%
    
    return audio;
}

/**
 * 全局存儲正在播放的警告音效和計時器
 */
window.activeAlertSounds = window.activeAlertSounds || {};
window.activeAlertTimers = window.activeAlertTimers || {};

/**
 * 播放警告音效
 * @param {HTMLAudioElement} audioElement - 音效元素
 * @param {string} alertId - 警告框ID
 */
function playAlertSound(audioElement, alertId) {
    // 將音效元素存儲到全局對象中便於後續控制
    window.activeAlertSounds[alertId] = audioElement;
    
    // 清除可能存在的先前計時器
    if (window.activeAlertTimers[alertId]) {
        clearTimeout(window.activeAlertTimers[alertId]);
    }
    
    // 播放循環函數
    function playCycle() {
        // 檢查警告框是否還存在
        const alertDiv = document.getElementById(alertId);
        if (!alertDiv) {
            console.log(`[common.js] 警告框已關閉，停止音效循環，ID: ${alertId}`);
            return; // 如果警告框已被移除，則停止循環
        }
        
        // 連續播放三次
        playSequence(0);
        
        function playSequence(count) {
            if (count < 3) { // 播放三次
                // 重置音頻
                audioElement.currentTime = 0;
                
                audioElement.play()
                    .then(() => {
                        console.log(`[common.js] 播放警告音效第 ${count+1} 次，ID: ${alertId}`);
                    })
                    .catch(error => {
                        console.error(`[common.js] 警告音效播放失敗:`, error);
                    });
                
                // 音效結束事件處理
                audioElement.onended = function() {
                    setTimeout(() => playSequence(count + 1), 200); // 短暫間隔後播放下一次
                };
            } else {
                // 三次播放完成，等待2秒後重新開始
                console.log(`[common.js] 警告音效播放三次完成，等待2秒，ID: ${alertId}`);
                window.activeAlertTimers[alertId] = setTimeout(playCycle, 2000);
            }
        }
    }
    
    // 開始第一個播放循環
    playCycle();
}

/**
 * 停止警告音效播放
 * @param {string} alertId - 警告框ID
 */
function stopAlertSound(alertId) {
    const audioElement = window.activeAlertSounds[alertId];
    if (audioElement) {
        try {
            audioElement.pause();
            audioElement.currentTime = 0;
            delete window.activeAlertSounds[alertId];
            
            // 清除任何相關的計時器
            if (window.activeAlertTimers[alertId]) {
                clearTimeout(window.activeAlertTimers[alertId]);
                delete window.activeAlertTimers[alertId];
            }
            
            console.log(`[common.js] 已停止警告音效播放，ID: ${alertId}`);
        } catch (error) {
            console.error(`[common.js] 停止警告音效出錯:`, error);
        }
    }
}

/**
 * 建立 WebSocket 連接
 * @returns {WebSocket} - WebSocket 連接對象
 */
function connectWebSocket() {
    // 檢查是否已經有全局 WebSocket 變量
    if (window.globalWebSocket && window.globalWebSocket.readyState === WebSocket.OPEN) {
        console.log('已存在的 WebSocket 連接被重用');
        return window.globalWebSocket;
    }
    
    // 根據當前頁面的主機名和端口建立 WebSocket 連接
    const ws = new WebSocket(`ws://${window.location.hostname}:${window.location.port}`);
    
    // 存儲到全局變量
    window.globalWebSocket = ws;
    
    // WebSocket 打開連接事件處理
    ws.onopen = () => {
        console.log('WebSocket 連接成功');
    };
    
    // WebSocket 收到消息事件處理
    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data); // 解析收到的 JSON 數據
            console.log('收到 WebSocket 消息:', data);
            
            if (data.type === 'Warning') {
                // 添加來源標記，方便調試
                console.log('警告來源: common.js WebSocket 處理', data.message);
                // MQTT 警告訊息不自動關閉，並啟用音效播放
                let msg = data.message;
                if (data.id) {
                    msg = `#${data.id} ${data.message.replace(/^#\d+\s*/, '')}`;
                }
                showWarningAlert(msg, false, true);
                // 如果在地圖頁面，更新表格
                if (window.location.pathname === '/map.html' && typeof updateWarningTable === 'function') {
                    updateWarningTable();
                }
            } else if (data.type === 'RescueRequest') {
                // 處理求救請求通知
                console.log('收到求救請求:', data);
                showRescueAlert(data);
                
                // 如果在地圖頁面，更新求救清單表格
                if (window.location.pathname === '/map.html' && typeof updateRescueTable === 'function') {
                    updateRescueTable();
                }
            }
        } catch (error) {
            console.error('處理 WebSocket 訊息時發生錯誤:', error);
        }
    };
    
    // WebSocket 錯誤事件處理
    ws.onerror = (error) => {
        console.error('WebSocket 錯誤:', error);
        window.globalWebSocket = null; // 清除全局引用
    };
    
    // WebSocket 關閉事件處理
    ws.onclose = () => {
        console.log('WebSocket 連接關閉，嘗試重新連接...');
        window.globalWebSocket = null; // 清除全局引用
        setTimeout(connectWebSocket, 5000); // 5秒後嘗試重新連接
    };
    
    return ws; // 返回 WebSocket 連接對象
}

// 初始化 WebSocket 連接 - 確保只初始化一次
if (!window.globalWebSocket) {
    window.globalWebSocket = connectWebSocket();
    console.log('初始化全局 WebSocket 連接');
}

// 監聽頁面可見性變化
document.addEventListener('visibilitychange', () => {
    // WebSocket 連接管理
    if (document.visibilityState === 'visible') {
        if (!window.globalWebSocket || window.globalWebSocket.readyState === WebSocket.CLOSED) {
            console.log('頁面可見性恢復，重新連接 WebSocket');
            window.globalWebSocket = connectWebSocket();
    }
        
        // 頁面恢復可見性時，也恢復活躍的警告
        setTimeout(() => {
            console.log('[common.js] 頁面可見性恢復，檢查並恢復警告談窗');
            restoreActiveWarnings();
        }, 200);
    }

    // 頁面不可見時，確保警告音效能夠繼續播放
    if (document.visibilityState === 'hidden') {
        console.log('[common.js] 頁面不可見，確保警告音效繼續播放');
        // 確保所有活動的警告音效能夠繼續播放
        for (let alertId in window.activeAlertSounds) {
            if (window.activeAlertSounds.hasOwnProperty(alertId)) {
                const audioElement = window.activeAlertSounds[alertId];
                if (audioElement && audioElement.paused) {
                    try {
                        audioElement.play();
                    } catch (error) {
                        console.error('[common.js] 頁面不可見時重新播放音效失敗:', error);
                    }
                }
            }
        }
    }
});

/**
 * 用戶登出功能
 */
function logout() {
    // 確認是否要登出
    if (confirm('確定要登出嗎？')) {
        // 清除登入狀態
        sessionStorage.removeItem('isLoggedIn');
        
        // 清除可能的其他狀態數據
        // 如果有其他數據需要清除，可以在這裡添加
        
        // 重定向到登入頁面
        window.location.href = '/login.html';
    }
}

/**
 * 恢復未關閉的警告
 */
function restoreActiveWarnings() {
    // 獲取活躍警告列表
    const activeWarnings = JSON.parse(sessionStorage.getItem('activeWarnings') || '[]');
    
    if (activeWarnings.length > 0) {
        console.log(`[common.js] 從 sessionStorage 恢復 ${activeWarnings.length} 個警告`);
        
        // 由於恢復時需要重新創建DOM元素，先延遲一段時間讓頁面加載完成
        setTimeout(() => {
            activeWarnings.forEach(warning => {
                // 檢查是否已經過期（如果是自動關閉的且已經超過5秒）
                if (warning.isAutoClose) {
                    const createdTime = new Date(warning.createdAt).getTime();
                    const now = new Date().getTime();
                    if (now - createdTime > 5000) {
                        // 已過期，不需恢復，直接從存儲中移除
                        removeActiveWarning(warning.id);
                        return;
                    }
                }
                
                // 檢查頁面上是否已存在相同ID的警告框
                if (document.getElementById(warning.id)) {
                    console.log(`[common.js] 警告框 ${warning.id} 已存在，不重複創建`);
                    return;
                }
                
                // 創建警告框 - 在恢復時跳過節點顏色檢查
                showWarningAlert(warning.message, warning.isAutoClose, warning.playSound, true);
            });
        }, 500);
    }
}

// 將恢復警告功能暴露為全局函數，使其能在任何頁面被調用
window.restoreActiveWarnings = restoreActiveWarnings;

// 頁面加載完成後恢復未關閉的警告
document.addEventListener('DOMContentLoaded', function() {
    // 初始化已關閉警告列表
    initClosedWarnings();
    
    // 添加一個短暫延遲確保在所有頁面元素加載後再恢復警告
    setTimeout(() => {
        restoreActiveWarnings();
    }, 100);
    
    const currentPath = window.location.pathname; // 獲取當前頁面路徑
    const navLinks = document.querySelectorAll('.nav-menu a'); // 獲取所有導航鏈接
    
    // 遍歷所有導航鏈接
    navLinks.forEach(link => {
        const linkPath = link.getAttribute('href'); // 獲取鏈接的 href 屬性
        // 檢查當前路徑是否匹配導航鏈接
        if (currentPath === linkPath || 
            (currentPath === '/' && linkPath === '/map.html')) {
            link.classList.add('active'); // 添加選中狀態
        }
        
        // 為導航鏈接添加點擊事件攔截，確保警告存在狀態被保留
        link.addEventListener('click', function(e) {
            const activeWarnings = JSON.parse(sessionStorage.getItem('activeWarnings') || '[]');
            if (activeWarnings.length > 0) {
                console.log(`保留 ${activeWarnings.length} 個警告狀態，準備在新頁面恢復`);
                // 不需要阻止默認行為，會自動加載新頁面並恢復警告
        }
        });
    });
}); 

/**
 * 初始化已關閉警告列表
 */
function initClosedWarnings() {
    const savedClosedWarnings = sessionStorage.getItem('closedWarnings');
    if (savedClosedWarnings) {
        try {
            window.closedWarnings = JSON.parse(savedClosedWarnings);
            console.log(`[common.js] 初始化已關閉警告列表，載入 ${Object.keys(window.closedWarnings).length} 個已關閉警告`);
            
            // 清除過期的已關閉警告（超過12小時的）
            const now = new Date().getTime();
            const twelveHours = 12 * 60 * 60 * 1000;
            let expiredCount = 0;
            
            for (const message in window.closedWarnings) {
                const closeTime = window.closedWarnings[message];
                if (now - closeTime > twelveHours) {
                    delete window.closedWarnings[message];
                    expiredCount++;
                }
            }
            
            if (expiredCount > 0) {
                console.log(`[common.js] 已清除 ${expiredCount} 個過期的已關閉警告`);
                sessionStorage.setItem('closedWarnings', JSON.stringify(window.closedWarnings));
            }
        } catch (e) {
            console.error('[common.js] 解析已關閉警告列表失敗:', e);
            window.closedWarnings = {};
        }
    } else {
        window.closedWarnings = {};
    }
}

// 全局變量存儲已關閉的警告訊息，避免相同警告再次顯示
window.closedWarnings = window.closedWarnings || {};

// 全局變量存儲節點狀態
window.nodeStates = window.nodeStates || {
    node1: { isWarning: false },
    node2: { isWarning: false },
    node3: { isWarning: false }
};

/**
 * 保存節點狀態
 */
function saveNodeStates() {
    sessionStorage.setItem('nodeStates', JSON.stringify(window.nodeStates));
    console.log('[common.js] 節點狀態已保存');
}

/**
 * 載入節點狀態
 */
function loadNodeStates() {
    const savedStates = sessionStorage.getItem('nodeStates');
    if (savedStates) {
        try {
            window.nodeStates = JSON.parse(savedStates);
            console.log('[common.js] 節點狀態已載入');
        } catch (e) {
            console.error('[common.js] 載入節點狀態失敗:', e);
            window.nodeStates = {
                node1: { isWarning: false },
                node2: { isWarning: false },
                node3: { isWarning: false }
            };
        }
    } else {
        window.nodeStates = {
            node1: { isWarning: false },
            node2: { isWarning: false },
            node3: { isWarning: false }
        };
    }
} 

/**
 * 顯示求救請求通知
 * @param {Object} rescueData - 求救請求數據
 */
function showRescueAlert(rescueData) {
    // 格式化位置顯示
    const formatLocation = (location) => {
        if (!location) return '位置未知';
        // 直接顯示位置（如：節點一、節點二）
        return location;
    };
    
    const message = `🆘 緊急求救 - 位置: ${formatLocation(rescueData.location)}`;
    
    // 計算彈窗堆疊位置（避免重疊）
    const existingRescueAlerts = document.querySelectorAll('.rescue-alert');
    let topPosition = 20;
    existingRescueAlerts.forEach(alert => {
        const rect = alert.getBoundingClientRect();
        if (rect.top + rect.height + 10 > topPosition) {
            topPosition = rect.top + rect.height + 10;
        }
    });
    
    // 創建通知元素
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert rescue-alert';
    alertDiv.style.cssText = `
        position: fixed;
        top: ${topPosition}px;
        right: 20px;
        background-color: #dc3545;
        color: white;
        padding: 15px 20px;
        border-radius: 5px;
        box-shadow: 0 4px 8px rgba(0,0,0,0.1);
        z-index: 1000;
        max-width: 300px;
        font-family: Arial, sans-serif;
        border-left: 5px solid #c82333;
        animation: rescue-pulse 1s infinite;
        transition: top 0.3s ease;
    `;
    
    // 創建關閉按鈕（使用 addEventListener 避免 onclick 問題）
    const closeButton = document.createElement('button');
    closeButton.innerHTML = '×';
    closeButton.style.cssText = 'background: none; border: none; color: white; font-size: 18px; cursor: pointer; padding: 0; margin-left: 10px;';
    closeButton.onclick = function() {
        alertDiv.remove();
        repositionRescueAlerts();
    };
    
    const contentDiv = document.createElement('div');
    contentDiv.style.cssText = 'display: flex; justify-content: space-between; align-items: center;';
    
    const textDiv = document.createElement('div');
    textDiv.innerHTML = `
        <strong>🆘 緊急求救</strong><br>
        <span style="font-size: 14px;">${message}</span>
    `;
    
    contentDiv.appendChild(textDiv);
    contentDiv.appendChild(closeButton);
    alertDiv.appendChild(contentDiv);
    
    // 添加 CSS 動畫
    if (!document.getElementById('rescue-animation-style')) {
        const style = document.createElement('style');
        style.id = 'rescue-animation-style';
        style.textContent = `
            @keyframes rescue-pulse {
                0% { box-shadow: 0 0 0 0 rgba(220, 53, 69, 0.7); }
                70% { box-shadow: 0 0 0 10px rgba(220, 53, 69, 0); }
                100% { box-shadow: 0 0 0 0 rgba(220, 53, 69, 0); }
            }
        `;
        document.head.appendChild(style);
    }
    
    // 添加到頁面
    document.body.appendChild(alertDiv);
    
    // 播放緊急音效（可選）
    try {
        const audio = new Audio('/sounds/alert.mp3');
        audio.volume = 0.5;
        audio.play().catch(e => console.log('無法播放音效:', e));
    } catch (e) {
        console.log('音效播放失敗:', e);
    }
    
    // 10秒後自動移除通知（比聯繫請求更長）
    setTimeout(() => {
        if (alertDiv.parentNode) {
            alertDiv.remove();
            repositionRescueAlerts();
        }
    }, 10000);
}

/**
 * 重新排列求救彈窗位置（當彈窗關閉時調用）
 */
function repositionRescueAlerts() {
    const rescueAlerts = document.querySelectorAll('.rescue-alert');
    let currentTop = 20;
    
    rescueAlerts.forEach(alert => {
        alert.style.top = currentTop + 'px';
        currentTop += alert.offsetHeight + 10;
    });
} 