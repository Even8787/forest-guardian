// 在文件開頭添加登入檢查
if (!sessionStorage.getItem('isLoggedIn')) {
    window.location.href = '/login.html'; // 如果用戶未登入，重定向到登入頁面
}

// 全局變量：存儲警告和求救數據及排序順序
let warningsData = [];
let rescuesData = [];
let warningSortOrder = 'asc'; // 默認從早到晚
let rescueSortOrder = 'asc'; // 默認從早到晚

let editMode = false; // 編輯模式標誌
let nodes = document.querySelectorAll('.node'); // 獲取所有節點元素

/**
 * 從 localStorage 中載入節點位置
 * 用於恢復用戶自定義的節點佈局
 */
function loadNodePositions() {
    // 從 localStorage 獲取節點位置數據，若不存在則使用空對象
    const positions = JSON.parse(localStorage.getItem('nodePositions')) || {};
    
    // 遍歷所有儲存的節點位置，並應用到對應的節點元素
    Object.keys(positions).forEach(nodeId => {
        const node = document.getElementById(nodeId);
        if (node && positions[nodeId]) {
            node.style.left = positions[nodeId].left;
            node.style.top = positions[nodeId].top;
        }
    });
}

/**
 * 儲存節點位置到 localStorage
 * @param {string} nodeId - 節點ID
 * @param {string} left - 左邊位置（CSS值，如 "10%"）
 * @param {string} top - 頂部位置（CSS值，如 "20%"）
 */
function saveNodePosition(nodeId, left, top) {
    // 獲取現有的位置數據或創建新的
    const positions = JSON.parse(localStorage.getItem('nodePositions')) || {};
    
    // 更新或添加新的節點位置
    positions[nodeId] = { left, top };
    
    // 儲存回 localStorage
    localStorage.setItem('nodePositions', JSON.stringify(positions));
    console.log(`已儲存節點 ${nodeId} 的位置: ${left}, ${top}`);
}

/**
 * 切換編輯模式
 * 允許用戶拖曳節點以改變其位置
 */
function toggleEditMode() {
    editMode = !editMode;
    const editButton = document.querySelector('.edit-mode-btn');
    editButton.textContent = editMode ? '關閉編輯模式' : '開啟編輯模式';
    editButton.style.backgroundColor = editMode ? '#ff4444' : '#4CAF50';
    
    // 更新所有節點的游標樣式
    nodes.forEach(node => {
        node.style.cursor = editMode ? 'move' : 'pointer';
    });
}

// 節點拖曳功能
nodes.forEach(node => {
    node.addEventListener('mousedown', function(e) {
        if (!editMode) return; // 僅在編輯模式下可拖曳
        
        // 防止事件冒泡和默認行為
        e.preventDefault();
        e.stopPropagation();
        
        // 記錄鼠標起始位置相對於節點位置的偏移
        const startX = e.clientX - node.offsetLeft;
        const startY = e.clientY - node.offsetTop;
        
        /**
         * 移動節點的處理函數
         * @param {MouseEvent} e - 鼠標事件
         */
        function moveNode(e) {
            // 計算新位置
            const newLeft = e.clientX - startX;
            const newTop = e.clientY - startY;
            
            // 獲取容器尺寸以限制範圍
            const container = node.parentElement;
            const maxLeft = container.clientWidth - node.clientWidth;
            const maxTop = container.clientHeight - node.clientHeight;
            
            // 限制在容器內部
            const boundedLeft = Math.max(0, Math.min(newLeft, maxLeft));
            const boundedTop = Math.max(0, Math.min(newTop, maxTop));
            
            // 應用新位置
            node.style.left = `${boundedLeft}px`;
            node.style.top = `${boundedTop}px`;
        }
        
        /**
         * 停止移動節點的處理函數
         * @param {MouseEvent} e - 鼠標事件
         */
        function stopMoving(e) {
            document.removeEventListener('mousemove', moveNode);
            document.removeEventListener('mouseup', stopMoving);
            
            // 計算相對位置百分比，便於響應式顯示
            const container = node.parentElement;
            const leftPercent = (node.offsetLeft / container.clientWidth * 100).toFixed(2) + '%';
            const topPercent = (node.offsetTop / container.clientHeight * 100).toFixed(2) + '%';
            
            // 轉換為百分比位置
            node.style.left = leftPercent;
            node.style.top = topPercent;
            
            // 儲存節點位置
            saveNodePosition(node.id, leftPercent, topPercent);
        }
        
        // 添加鼠標移動和鼠標釋放事件監聽器
        document.addEventListener('mousemove', moveNode);
        document.addEventListener('mouseup', stopMoving);
    });
});

/**
 * 更新警告表格
 * 從伺服器獲取活動中的警告
 */
async function updateWarningTable() {
    try {
        // 獲取活動中的警告數據
        const response = await fetch('/api/warnings/active');
        if (!response.ok) {
            throw new Error('獲取警告數據失敗');
        }
        warningsData = await response.json();
        
        // 渲染警告表格
        renderWarningTable();

        // 確保任何已存在的警告談窗保持在頂層顯示
        document.querySelectorAll('div[data-alert-type="warning"]').forEach(alertDiv => {
            document.body.appendChild(alertDiv);
        });

        // 更新節點狀態
        await updateNodeStatus();
    } catch (error) {
        console.error('更新警告表格失敗:', error);
    }
}

/**
 * 渲染警告表格（根據當前排序順序）
 */
function renderWarningTable() {
    const tbody = document.getElementById('warningTableBody');
    if (!tbody) {
        console.error('找不到警告表格體元素');
        return;
    }

    // 根據排序順序排序數據
    const sortedWarnings = warningsData.slice().sort((a, b) => {
        const timeA = new Date(a.timestamp).getTime();
        const timeB = new Date(b.timestamp).getTime();
        return warningSortOrder === 'asc' ? timeA - timeB : timeB - timeA;
    });

    tbody.innerHTML = sortedWarnings.map(warning => `
        <tr>
            <td>${new Date(warning.timestamp).toLocaleString()}</td>
            <td>${warning.warning_message}</td>
            <td>
                <select onchange="updateStatus(${warning.id}, this.value)" 
                        class="status-select"
                        data-warning-id="${warning.id}">
                    <option value="pending" ${warning.status === 'pending' ? 'selected' : ''}>未處理</option>
                    <option value="processing" ${warning.status === 'processing' ? 'selected' : ''}>處理中</option>
                    <option value="completed" ${warning.status === 'completed' ? 'selected' : ''}>已完成</option>
                </select>
            </td>
        </tr>
    `).join('');
}

/**
 * 更新警告表格排序順序
 */
function updateWarningSortOrder() {
    const selector = document.getElementById('warningSortOrder');
    if (selector) {
        warningSortOrder = selector.value;
        renderWarningTable();
    }
}

/**
 * 更新節點狀態
 * 根據警告的狀態和連接狀態更新地圖上節點的顯示樣式
 */
async function updateNodeStatus() {
    try {
        // 首先獲取節點連接狀態
        const statusResponse = await fetch('/api/sensors/status');
        if (!statusResponse.ok) {
            console.error('獲取節點連接狀態失敗');
        }
        const connectionStatus = await statusResponse.json();
        
        // 獲取活動中的警告數據
        const warningResponse = await fetch('/api/warnings/active');
        if (!warningResponse.ok) {
            throw new Error('獲取警告數據失敗');
        }
        const warnings = await warningResponse.json();
        
        // 初始化節點狀態
        const nodeStates = {
            node1: { hasPending: false, hasProcessing: false, isConnected: true },
            node2: { hasPending: false, hasProcessing: false, isConnected: true },
            node3: { hasPending: false, hasProcessing: false, isConnected: true }
        };

        // 檢查節點連接狀態
        console.log('🔍 收到的連接狀態數據:', connectionStatus);
        
        if (connectionStatus) {
            if (connectionStatus['01']) {
                nodeStates.node1.isConnected = connectionStatus['01'].is_connected;
                console.log(`📡 節點1 連接狀態: ${connectionStatus['01'].is_connected}`, connectionStatus['01']);
            }
            if (connectionStatus['02']) {
                nodeStates.node2.isConnected = connectionStatus['02'].is_connected;
                console.log(`📡 節點2 連接狀態: ${connectionStatus['02'].is_connected}`, connectionStatus['02']);
            }
            if (connectionStatus['03']) {
                nodeStates.node3.isConnected = connectionStatus['03'].is_connected;
                console.log(`📡 節點3 連接狀態: ${connectionStatus['03'].is_connected}`, connectionStatus['03']);
            }
        }
        
        console.log('📊 最終節點狀態:', {
            node1: { ...nodeStates.node1 },
            node2: { ...nodeStates.node2 },
            node3: { ...nodeStates.node3 }
        });

        // 分析所有警告
        warnings.forEach(warning => {
            // 檢查是否包含節點1
            if (warning.warning_message.toLowerCase().includes('node1') || 
                warning.warning_message.toLowerCase().includes('節點1')) {
                if (warning.status === 'pending') {
                    nodeStates.node1.hasPending = true;
                } else if (warning.status === 'processing') {
                    nodeStates.node1.hasProcessing = true;
                }
            }
            // 檢查是否包含節點2
            if (warning.warning_message.toLowerCase().includes('node2') || 
                warning.warning_message.toLowerCase().includes('節點2')) {
                if (warning.status === 'pending') {
                    nodeStates.node2.hasPending = true;
                } else if (warning.status === 'processing') {
                    nodeStates.node2.hasProcessing = true;
                }
            }
            // 檢查是否包含節點3
            if (warning.warning_message.toLowerCase().includes('node3') || 
                warning.warning_message.toLowerCase().includes('節點3')) {
                if (warning.status === 'pending') {
                    nodeStates.node3.hasPending = true;
                } else if (warning.status === 'processing') {
                    nodeStates.node3.hasProcessing = true;
                }
            }
        });

        // 更新節點顯示
        const node1 = document.getElementById('node1');
        const node2 = document.getElementById('node2');
        const node3 = document.getElementById('node3');

        // 更新所有節點的狀態（使用循環處理，適用於任意數量的節點）
        const nodes = [
            { id: 'node1', nodeId: '01', name: '節點1', state: nodeStates.node1 },
            { id: 'node2', nodeId: '02', name: '節點2', state: nodeStates.node2 },
            { id: 'node3', nodeId: '03', name: '節點3', state: nodeStates.node3 }
        ];

        nodes.forEach(({ id, nodeId, name, state }) => {
            const nodeElement = document.getElementById(id);
            if (!nodeElement) {
                console.warn(`⚠️ 找不到節點元素: ${id}`);
                return;
            }

            console.log(`🎨 正在更新 ${name} (${id}) 的顯示，isConnected: ${state.isConnected}`);

            // 斷聯優先級最高（顯示為灰色，完全不透明）
            if (!state.isConnected) {
                console.log(`⛔ ${name} 斷聯，設置為灰色`);
                nodeElement.className = 'node disconnected'; // 使用 disconnected 類別
                nodeElement.style.backgroundColor = '#808080'; // 深灰色
                nodeElement.style.opacity = '1'; // 完全不透明
                nodeElement.title = `${name} (斷聯)`;
                
                // 更新全局節點狀態
                if (window.nodeStates[id]) {
                    window.nodeStates[id].isWarning = false;
                    window.nodeStates[id].isConnected = false;
                }
            } 
            // 未處理的警告（紅色）
            else if (state.hasPending) {
                nodeElement.className = 'node red';
                nodeElement.style.backgroundColor = '#FF0000';
                nodeElement.style.opacity = '1';
                nodeElement.title = `${name} (有未處理警告)`;
                
                if (window.nodeStates[id]) {
                    window.nodeStates[id].isWarning = true;
                    window.nodeStates[id].isConnected = true;
                }
            } 
            // 處理中的警告（藍色）
            else if (state.hasProcessing) {
                nodeElement.className = 'node blue';
                nodeElement.style.backgroundColor = '#0000FF';
                nodeElement.style.opacity = '1';
                nodeElement.title = `${name} (警告處理中)`;
                
                if (window.nodeStates[id]) {
                    window.nodeStates[id].isWarning = true;
                    window.nodeStates[id].isConnected = true;
                }
            } 
            // 正常狀態（綠色）
            else {
                nodeElement.className = 'node grey';
                nodeElement.style.backgroundColor = '#00ff00';
                nodeElement.style.opacity = '1';
                nodeElement.title = `${name} (正常)`;
                
                if (window.nodeStates[id]) {
                    window.nodeStates[id].isWarning = false;
                    window.nodeStates[id].isConnected = true;
                }
            }
        });
        
        // 儲存節點狀態，確保在其他頁面也可以使用
        if (typeof window.saveNodeStates === 'function') {
            window.saveNodeStates();
        } else {
            // 如果全局函數不可用，直接存儲
            sessionStorage.setItem('nodeStates', JSON.stringify(window.nodeStates));
        }

        console.log('節點狀態已更新:', nodeStates, '全局節點狀態:', window.nodeStates); // 調試日誌
    } catch (error) {
        console.error('更新節點狀態失敗:', error);
    }
}

// 更新狀態的函數
async function updateStatus(id, status) {
    try {
        console.log('正在更新狀態:', { id, status });
        
        // 先獲取警告信息，用於判斷是哪個節點
        const warningResponse = await fetch(`/api/warnings/${id}`);
        let warningInfo = null;
        
        if (warningResponse.ok) {
            warningInfo = await warningResponse.json();
            console.log('獲取到警告信息:', warningInfo);
        }
        
        // 更新狀態
        const response = await fetch(`/api/warnings/${id}/status`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status })
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || '更新失敗');
        }
        
        // 如果狀態變更為"completed"，且是節點警告，則更新節點狀態
        if (status === 'completed' && warningInfo && warningInfo.warning_message) {
            const message = warningInfo.warning_message.toLowerCase();
            // 檢查是否為節點1警告
            if (message.includes('節點1') || message.includes('node1')) {
                // 檢查是否還有其他節點1的活動警告
                const activeWarningsResponse = await fetch('/api/warnings/active');
                if (activeWarningsResponse.ok) {
                    const activeWarnings = await activeWarningsResponse.json();
                    const hasOtherNode1Warning = activeWarnings.some(w => 
                        (w.warning_message.toLowerCase().includes('節點1') || 
                         w.warning_message.toLowerCase().includes('node1')) && 
                        w.id !== id && 
                        w.status !== 'completed'
                    );
                    
                    // 如果沒有其他節點1警告，則將節點1狀態設為非警告
                    if (!hasOtherNode1Warning) {
                        window.nodeStates.node1.isWarning = false;
                        if (typeof window.saveNodeStates === 'function') {
                            window.saveNodeStates();
                        } else {
                            sessionStorage.setItem('nodeStates', JSON.stringify(window.nodeStates));
                        }
                        console.log('已清除節點1的警告狀態');
                    }
                }
            }
            
            // 檢查是否為節點2警告
            if (message.includes('節點2') || message.includes('node2')) {
                // 檢查是否還有其他節點2的活動警告
                const activeWarningsResponse = await fetch('/api/warnings/active');
                if (activeWarningsResponse.ok) {
                    const activeWarnings = await activeWarningsResponse.json();
                    const hasOtherNode2Warning = activeWarnings.some(w => 
                        (w.warning_message.toLowerCase().includes('節點2') || 
                         w.warning_message.toLowerCase().includes('node2')) && 
                        w.id !== id && 
                        w.status !== 'completed'
                    );
                    
                    // 如果沒有其他節點2警告，則將節點2狀態設為非警告
                    if (!hasOtherNode2Warning) {
                        window.nodeStates.node2.isWarning = false;
                        if (typeof window.saveNodeStates === 'function') {
                            window.saveNodeStates();
                        } else {
                            sessionStorage.setItem('nodeStates', JSON.stringify(window.nodeStates));
                        }
                        console.log('已清除節點2的警告狀態');
                    }
                }
            }
            
            // 檢查是否為節點3警告
            if (message.includes('節點3') || message.includes('node3')) {
                // 檢查是否還有其他節點3的活動警告
                const activeWarningsResponse = await fetch('/api/warnings/active');
                if (activeWarningsResponse.ok) {
                    const activeWarnings = await activeWarningsResponse.json();
                    const hasOtherNode3Warning = activeWarnings.some(w => 
                        (w.warning_message.toLowerCase().includes('節點3') || 
                         w.warning_message.toLowerCase().includes('node3')) && 
                        w.id !== id && 
                        w.status !== 'completed'
                    );
                    
                    // 如果沒有其他節點3警告，則將節點3狀態設為非警告
                    if (!hasOtherNode3Warning) {
                        window.nodeStates.node3.isWarning = false;
                        if (typeof window.saveNodeStates === 'function') {
                            window.saveNodeStates();
                        } else {
                            sessionStorage.setItem('nodeStates', JSON.stringify(window.nodeStates));
                        }
                        console.log('已清除節點3的警告狀態');
                    }
                }
            }
        }
        
        // 重新載入表格和更新節點狀態
        await updateWarningTable();
        await updateNodeStatus();
        
        // 顯示成功訊息
        const statusText = {
            'pending': '未處理',
            'processing': '處理中',
            'completed': '已完成'
        }[status];
        
        showWarningAlert(`警告 #${id} 狀態已更新為: ${statusText}`, true);
    } catch (error) {
        console.error('更新狀態失敗:', error);
        alert(`狀態更新失敗: ${error.message}`);
    }
}

// 刪除警告
async function deleteWarning(id) {
    if (!confirm('確定要刪除此警告？')) return;
    try {
        const response = await fetch(`/api/warnings/${id}`, {
            method: 'DELETE'
        });
        if (!response.ok) throw new Error('刪除失敗');
        updateWarningTable();
    } catch (error) {
        console.error('刪除警告失敗:', error);
    }
}

// 在頁面載入完成後初始化
document.addEventListener('DOMContentLoaded', function() {
    console.log('[map.js] 地圖頁面初始化開始');
    
    // 載入節點位置
    loadNodePositions();
    
    // 先獲取最新的警告數據
    updateWarningTable()
        .then(() => {
            console.log('[map.js] 表格和節點狀態更新完成，準備恢復警告談窗');
            
            // 確保警告談窗被恢復 - 確保與common.js中的警告恢復機制協同工作
            if (typeof window.restoreActiveWarnings === 'function') {
                // 添加延遲確保在頁面完全加載後再恢復警告
                setTimeout(() => {
                    console.log('[map.js] 在地圖頁面恢復警告談窗');
                    window.restoreActiveWarnings();
                }, 500);
            }
        })
        .catch(err => {
            console.error('[map.js] 初始化更新失敗:', err);
            
            // 即使更新失敗也嘗試恢復警告
            if (typeof window.restoreActiveWarnings === 'function') {
                setTimeout(() => window.restoreActiveWarnings(), 500);
            }
        });
    
    // 每 5 秒更新一次表格和節點狀態
    setInterval(() => {
        updateWarningTable();
    }, 5000);

    // 初始化求救清單表格
    updateRescueTable();
    
    // 每30秒自動更新一次求救清單表格
    setInterval(updateRescueTable, 30000);
});

// ==================== 求救清單處理函數 ====================

/**
 * 更新求救清單表格
 * 獲取並顯示所有待處理的求救請求
 */
async function updateRescueTable() {
    try {
        const response = await fetch('/api/rescue/pending');
        if (!response.ok) {
            throw new Error('獲取求救請求失敗');
        }
        rescuesData = await response.json();
        
        // 渲染求救表格
        renderRescueTable();
    } catch (error) {
        console.error('更新求救清單表格失敗:', error);
    }
}

/**
 * 渲染求救清單表格（根據當前排序順序）
 */
function renderRescueTable() {
    const tbody = document.getElementById('rescueTableBody');
    if (!tbody) {
        console.error('找不到求救清單表格體元素');
        return;
    }

    if (rescuesData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: #666;">目前沒有待處理或處理中的求救請求</td></tr>';
        return;
    }

    // 根據排序順序排序數據
    const sortedRescues = rescuesData.slice().sort((a, b) => {
        const timeA = new Date(a.request_time || a.created_at).getTime();
        const timeB = new Date(b.request_time || b.created_at).getTime();
        return rescueSortOrder === 'asc' ? timeA - timeB : timeB - timeA;
    });

    tbody.innerHTML = sortedRescues.map(rescue => {
            // 使用後端格式化的時間（已經是台灣本地時間）
            let timeDisplay = rescue.formatted_request_time || rescue.formatted_created_at || '時間解析失敗';
            
            // 如果後端沒有格式化時間，手動處理
            if (!rescue.formatted_request_time && !rescue.formatted_created_at) {
                try {
                    // 直接使用資料庫中的時間（已經是台灣時區）
                    const dbTime = rescue.request_time || rescue.created_at;
                    if (dbTime) {
                        // 將 MySQL DATETIME 轉換為顯示格式，不進行時區轉換
                        const parts = dbTime.split(/[- :]/);
                        const date = new Date(parts[0], parts[1]-1, parts[2], parts[3], parts[4], parts[5]);
                        timeDisplay = date.toLocaleString('zh-TW', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                            hour12: false
                        });
                    }
                } catch (error) {
                    console.error('時間解析錯誤:', error);
                    timeDisplay = '時間解析失敗';
                }
            }
            
            // 根據狀態設定行的樣式
            const rowClass = rescue.status === 'pending' ? 'status-pending' : 
                           rescue.status === 'processing' ? 'status-processing' : '';
            
            // 格式化位置顯示
            const formatLocation = (location) => {
                if (!location) return '位置未知';
                // 直接顯示位置（如：節點一、節點二）
                return location;
            };
            
            return `
                <tr class="${rowClass}">
                    <td>${timeDisplay}</td>
                    <td><strong>${formatLocation(rescue.location)}</strong></td>
                    <td>
                        <select onchange="updateRescueStatus(${rescue.id}, this.value)" 
                                class="status-select"
                                data-rescue-id="${rescue.id}">
                            <option value="pending" ${rescue.status === 'pending' ? 'selected' : ''}>未處理</option>
                            <option value="processing" ${rescue.status === 'processing' ? 'selected' : ''}>處理中</option>
                            <option value="completed" ${rescue.status === 'completed' ? 'selected' : ''}>已完成</option>
                        </select>
                    </td>
                    <td style="max-width: 200px; word-wrap: break-word;">${rescue.notes || '-'}</td>
                    <td>
                        <button class="action-btn update-btn" onclick="openRescueNotes(${rescue.id})">編輯備註</button>
                        <button class="action-btn delete-btn" onclick="deleteRescue(${rescue.id})">刪除</button>
                    </td>
                </tr>
            `;
        }).join('');
}

/**
 * 更新求救表格排序順序
 */
function updateRescueSortOrder() {
    const selector = document.getElementById('rescueSortOrder');
    if (selector) {
        rescueSortOrder = selector.value;
        renderRescueTable();
    }
}

/**
 * 更新求救請求狀態
 * @param {number} rescueId - 求救請求ID
 * @param {string} status - 新狀態
 */
async function updateRescueStatus(rescueId, status) {
    try {
        const response = await fetch(`/api/rescue/${rescueId}/status`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status })
        });

        if (!response.ok) {
            throw new Error('更新狀態失敗');
        }

        console.log(`求救請求 ${rescueId} 狀態已更新為: ${status}`);
        
        // 重新載入表格
        await updateRescueTable();
        
    } catch (error) {
        console.error('更新求救請求狀態失敗:', error);
        alert('更新狀態失敗: ' + error.message);
    }
}

/**
 * 開啟求救請求備註對話框
 * @param {number} rescueId - 求救請求ID
 */
function openRescueNotes(rescueId) {
    const notes = prompt('請輸入處理備註:');
    if (notes !== null) {
        updateRescueNotes(rescueId, notes);
    }
}

/**
 * 更新求救請求備註
 * @param {number} rescueId - 求救請求ID
 * @param {string} notes - 備註內容
 */
async function updateRescueNotes(rescueId, notes) {
    try {
        const response = await fetch(`/api/rescue/${rescueId}/status`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ 
                status: document.querySelector(`select[data-rescue-id="${rescueId}"]`).value,
                notes 
            })
        });

        if (!response.ok) {
            throw new Error('更新備註失敗');
        }

        alert('備註已保存');
        await updateRescueTable();
        
    } catch (error) {
        console.error('更新求救請求備註失敗:', error);
        alert('更新備註失敗: ' + error.message);
    }
}

/**
 * 刪除求救請求
 * @param {number} rescueId - 求救請求ID
 */
async function deleteRescue(rescueId) {
    if (!confirm('確定要刪除這個求救請求嗎？')) {
        return;
    }

    try {
        const response = await fetch(`/api/rescue/${rescueId}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            throw new Error('刪除失敗');
        }

        alert('求救請求已刪除');
        await updateRescueTable();
        
    } catch (error) {
        console.error('刪除求救請求失敗:', error);
        alert('刪除失敗: ' + error.message);
    }
}

// ==================== WebSocket 連接和通知 ====================

/**
 * 建立 WebSocket 連接以接收即時通知
 */
function connectWebSocket() {
    // 使用當前頁面的主機名和協議建立 WebSocket 連接
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    const ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
        console.log('[WebSocket] 連接已建立');
    };
    
    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            console.log('[WebSocket] 收到訊息:', data);
            
            // 處理求救請求
            if (data.type === 'RescueRequest') {
                console.log('[WebSocket] 收到新的求救請求:', data);
                
                // 顯示彈窗通知
                showEmergencyAlert(data);
                
                // 更新求救清單表格
                updateRescueTable();
            }
            
            // 處理警告訊息
            if (data.type === 'Warning') {
                console.log('[WebSocket] 收到新的警告訊息:', data);
                
                // 顯示中央彈窗通知（可選）
                // showWarningModal(data);
                
                // 更新警告表格（如果有的話）
                if (typeof updateWarningTable === 'function') {
                    updateWarningTable();
                }
            }
            
        } catch (error) {
            console.error('[WebSocket] 解析訊息失敗:', error);
        }
    };
    
    ws.onerror = (error) => {
        console.error('[WebSocket] 連接錯誤:', error);
    };
    
    ws.onclose = () => {
        console.log('[WebSocket] 連接已關閉，5秒後重新連接...');
        // 5秒後自動重新連接
        setTimeout(connectWebSocket, 5000);
    };
    
    return ws;
}

/**
 * 顯示警告訊息中央彈窗通知（可選功能，預設不使用）
 * 註：右上角警告通知已由 common.js 的 showWarningAlert 處理
 * @param {Object} data - 警告數據
 */
function showWarningModal(data) {
    // 創建彈窗容器
    const modal = document.createElement('div');
    modal.id = 'warningModal';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background-color: rgba(0, 0, 0, 0.7);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 10000;
        animation: fadeIn 0.3s ease-in;
    `;
    
    // 創建彈窗內容
    const modalContent = document.createElement('div');
    modalContent.style.cssText = `
        background: white;
        padding: 30px;
        border-radius: 10px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        max-width: 500px;
        width: 90%;
        text-align: center;
        animation: slideIn 0.3s ease-out;
    `;
    
    // 提取MAC address（如果有）
    let displayMessage = data.message || '警告訊息';
    let macAddress = null;
    const macMatch = displayMessage.match(/設備:\s*([0-9A-Fa-f]+)/);
    if (macMatch) {
        macAddress = macMatch[1];
    }
    
    // 格式化時間
    const time = data.timestamp ? new Date(data.timestamp).toLocaleString('zh-TW') : '時間未知';
    
    modalContent.innerHTML = `
        <div style="font-size: 60px; color: #ff9800; margin-bottom: 20px;">
            ⚠️
        </div>
        <h2 style="color: #ff9800; margin-bottom: 15px; font-size: 28px;">
            警告通知！
        </h2>
        <div style="background-color: #fff3cd; padding: 20px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #ff9800;">
            <p style="font-size: 18px; margin: 10px 0; color: #333;">
                <strong>訊息：</strong> ${displayMessage}
            </p>
            ${macAddress ? `
                <p style="font-size: 16px; margin: 10px 0; color: #666;">
                    <strong>設備MAC：</strong> ${macAddress}
                </p>
            ` : ''}
            <p style="font-size: 16px; margin: 10px 0; color: #666;">
                <strong>時間：</strong> ${time}
            </p>
        </div>
        <button id="closeWarningModal" style="
            background-color: #ff9800;
            color: white;
            border: none;
            padding: 12px 30px;
            font-size: 16px;
            border-radius: 5px;
            cursor: pointer;
            transition: background-color 0.3s;
        ">
            我知道了
        </button>
    `;
    
    modal.appendChild(modalContent);
    document.body.appendChild(modal);
    
    // 播放警報音效（如果有）
    try {
        const audio = new Audio('/sounds/alert.mp3');
        audio.play().catch(err => console.log('無法播放音效:', err));
    } catch (err) {
        console.log('音效文件不存在或無法載入');
    }
    
    // 關閉按鈕事件
    document.getElementById('closeWarningModal').onclick = () => {
        modal.style.animation = 'fadeOut 0.3s ease-out';
        setTimeout(() => {
            document.body.removeChild(modal);
        }, 300);
    };
    
    // 點擊背景也可以關閉
    modal.onclick = (e) => {
        if (e.target === modal) {
            modal.style.animation = 'fadeOut 0.3s ease-out';
            setTimeout(() => {
                document.body.removeChild(modal);
            }, 300);
        }
    };
    
    // 添加滑鼠懸停效果
    const closeBtn = document.getElementById('closeWarningModal');
    closeBtn.onmouseover = () => {
        closeBtn.style.backgroundColor = '#f57c00';
    };
    closeBtn.onmouseout = () => {
        closeBtn.style.backgroundColor = '#ff9800';
    };
}

/**
 * 顯示緊急求救彈窗通知
 * @param {Object} data - 求救數據
 */
function showEmergencyAlert(data) {
    // 使用唯一 ID 避免多個彈窗衝突
    const uniqueId = Date.now() + Math.random().toString(36).substr(2, 9);
    
    // 計算已存在的彈窗數量，用於 z-index 遞增
    const existingModals = document.querySelectorAll('.emergency-modal');
    const baseZIndex = 10000;
    const zIndex = baseZIndex + existingModals.length;
    
    // 創建彈窗容器
    const modal = document.createElement('div');
    modal.className = 'emergency-modal';
    modal.setAttribute('data-modal-id', uniqueId);
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background-color: rgba(0, 0, 0, 0.7);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: ${zIndex};
        animation: fadeIn 0.3s ease-in;
    `;
    
    // 創建彈窗內容
    const modalContent = document.createElement('div');
    modalContent.className = 'emergency-modal-content';
    modalContent.style.cssText = `
        background: white;
        padding: 30px;
        border-radius: 10px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        max-width: 500px;
        width: 90%;
        text-align: center;
        animation: slideIn 0.3s ease-out;
        position: relative;
        z-index: ${zIndex + 1};
    `;
    
    // 格式化位置顯示
    let locationDisplay = data.location || '位置未知';
    
    // 格式化時間
    const time = data.requestTime ? new Date(data.requestTime).toLocaleString('zh-TW') : '時間未知';
    
    // 創建關閉按鈕
    const closeButton = document.createElement('button');
    closeButton.className = 'emergency-close-btn';
    closeButton.textContent = '我知道了';
    closeButton.style.cssText = `
        background-color: #4CAF50;
        color: white;
        border: none;
        padding: 12px 30px;
        font-size: 16px;
        border-radius: 5px;
        cursor: pointer;
        transition: background-color 0.3s;
        position: relative;
        z-index: ${zIndex + 2};
    `;
    
    // 創建內容 HTML
    const contentHTML = document.createElement('div');
    contentHTML.innerHTML = `
        <div style="font-size: 60px; color: #d32f2f; margin-bottom: 20px;">
            <div style="width: 80px; height: 80px; background-color: #d32f2f; color: white; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 36px; font-weight: bold; margin: 0 auto;">SOS</div>
        </div>
        <h2 style="color: #d32f2f; margin-bottom: 15px; font-size: 28px;">
            緊急求救通知！
        </h2>
        <div style="background-color: #fff3cd; padding: 20px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #ff9800;">
            <p style="font-size: 18px; margin: 10px 0; color: #333;">
                <strong>位置：</strong> ${locationDisplay}
            </p>
            ${data.nodeId ? `
                <p style="font-size: 18px; margin: 10px 0; color: #333;">
                    <strong>節點：</strong> 節點 ${data.nodeId}
                </p>
            ` : ''}
            <p style="font-size: 16px; margin: 10px 0; color: #666;">
                <strong>時間：</strong> ${time}
            </p>
        </div>
    `;
    
    modalContent.appendChild(contentHTML);
    modalContent.appendChild(closeButton);
    modal.appendChild(modalContent);
    document.body.appendChild(modal);
    
    // 播放警報音效（如果有）
    try {
        const audio = new Audio('/sounds/alert.mp3');
        audio.play().catch(err => console.log('無法播放音效:', err));
    } catch (err) {
        console.log('音效文件不存在或無法載入');
    }
    
    // 關閉按鈕事件 - 使用直接引用而非 ID
    closeButton.onclick = function(e) {
        e.stopPropagation();
        console.log('[緊急求救彈窗] 關閉按鈕被點擊');
        modal.style.animation = 'fadeOut 0.3s ease-out';
        setTimeout(() => {
            if (modal && modal.parentElement) {
                modal.parentElement.removeChild(modal);
                console.log('[緊急求救彈窗] 彈窗已關閉');
            }
        }, 300);
    };
    
    // 防止點擊彈窗內容區域時觸發背景的事件
    modalContent.onclick = function(e) {
        e.stopPropagation();
    };
    
    // 點擊背景不關閉（保留原有行為）
    modal.onclick = function(e) {
        if (e.target === modal) {
            e.stopPropagation();
        }
    };
}

// 添加動畫樣式
const style = document.createElement('style');
style.textContent = `
    @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
    }
    
    @keyframes fadeOut {
        from { opacity: 1; }
        to { opacity: 0; }
    }
    
    @keyframes slideIn {
        from {
            transform: translateY(-50px);
            opacity: 0;
        }
        to {
            transform: translateY(0);
            opacity: 1;
        }
    }
    
    #closeEmergencyModal:hover {
        background-color: #45a049 !important;
    }
`;
document.head.appendChild(style);

// ==================== 系統設定相關功能 ====================

/**
 * 載入斷聯閾值設定
 */
async function loadDisconnectThreshold() {
    try {
        const response = await fetch('/api/settings/disconnect_threshold_minutes');
        if (!response.ok) {
            throw new Error('無法載入斷聯閾值設定');
        }
        
        const data = await response.json();
        const thresholdMinutes = data.value;
        
        // 更新輸入框的值
        document.getElementById('disconnectThreshold').value = thresholdMinutes;
        
        // 更新當前狀態顯示
        updateThresholdInfo(thresholdMinutes);
        
        console.log(`已載入斷聯閾值設定: ${thresholdMinutes} 分鐘`);
    } catch (error) {
        console.error('載入斷聯閾值設定失敗:', error);
        document.getElementById('currentThresholdInfo').textContent = '載入失敗';
    }
}

/**
 * 保存斷聯閾值設定
 */
async function saveDisconnectThreshold() {
    const thresholdInput = document.getElementById('disconnectThreshold');
    const statusElement = document.getElementById('thresholdStatus');
    const thresholdMinutes = parseFloat(thresholdInput.value);
    
    // 驗證輸入
    if (isNaN(thresholdMinutes) || thresholdMinutes < 1 || thresholdMinutes > 60) {
        statusElement.textContent = '❌ 請輸入1-60之間的數值';
        statusElement.style.color = '#e74c3c';
        setTimeout(() => {
            statusElement.textContent = '';
        }, 3000);
        return;
    }
    
    try {
        const response = await fetch('/api/settings/disconnect_threshold_minutes', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ value: thresholdMinutes })
        });
        
        if (!response.ok) {
            throw new Error('保存失敗');
        }
        
        const result = await response.json();
        console.log('斷聯閾值設定已保存:', result);
        
        // 顯示成功訊息
        statusElement.textContent = '✅ 保存成功';
        statusElement.style.color = '#27ae60';
        
        // 更新當前狀態顯示
        updateThresholdInfo(thresholdMinutes);
        
        // 立即更新節點狀態
        updateNodeStatus();
        
        setTimeout(() => {
            statusElement.textContent = '';
        }, 3000);
        
    } catch (error) {
        console.error('保存斷聯閾值設定失敗:', error);
        statusElement.textContent = '❌ 保存失敗';
        statusElement.style.color = '#e74c3c';
        
        setTimeout(() => {
            statusElement.textContent = '';
        }, 3000);
    }
}

/**
 * 更新當前閾值資訊顯示
 * @param {number} minutes - 閾值（分鐘）
 */
function updateThresholdInfo(minutes) {
    const infoElement = document.getElementById('currentThresholdInfo');
    const seconds = Math.round(minutes * 60);
    
    infoElement.innerHTML = `當前閾值：<strong>${minutes} 分鐘</strong>（${seconds} 秒）<span style="margin-left: 8px; color: #95a5a6;">超過此時間未回報顯示為斷聯</span>`;
}

// 自動刷新節點狀態的定時器
let nodeStatusRefreshInterval = null;

/**
 * 啟動自動刷新節點狀態
 * @param {number} intervalSeconds - 刷新間隔（秒），預設30秒
 */
function startNodeStatusAutoRefresh(intervalSeconds = 30) {
    // 清除現有定時器（如果有）
    if (nodeStatusRefreshInterval) {
        clearInterval(nodeStatusRefreshInterval);
    }
    
    // 立即執行一次更新
    updateNodeStatus();
    
    // 設定定時器，定期自動更新
    nodeStatusRefreshInterval = setInterval(() => {
        console.log('自動刷新節點狀態...');
        updateNodeStatus();
    }, intervalSeconds * 1000);
    
    console.log(`節點狀態自動刷新已啟動，間隔: ${intervalSeconds} 秒`);
}

/**
 * 停止自動刷新節點狀態
 */
function stopNodeStatusAutoRefresh() {
    if (nodeStatusRefreshInterval) {
        clearInterval(nodeStatusRefreshInterval);
        nodeStatusRefreshInterval = null;
        console.log('節點狀態自動刷新已停止');
    }
}

// 頁面載入時建立 WebSocket 連接並載入設定
connectWebSocket();
loadDisconnectThreshold();

// 啟動節點狀態自動刷新（每30秒刷新一次）
startNodeStatusAutoRefresh(30); 