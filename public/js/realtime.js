/**
 * realtime.js - 處理即時感測數據顯示邏輯
 */

/**
 * 節點ID到名稱的映射
 * @param {string} nodeId - 節點ID (例如: '01', '02')
 * @returns {string} 節點名稱 (例如: '節點一', '節點二')
 */
function getNodeName(nodeId) {
    const nodeMapping = {
        '01': '節點一',
        '02': '節點二',
        '03': '節點三',
        '04': '節點四',
        '05': '節點五',
        '1': '節點一',
        '2': '節點二',
        '3': '節點三',
        '4': '節點四',
        '5': '節點五'
    };
    
    return nodeMapping[nodeId] || `未知節點 (${nodeId || 'unknown'})`;
}

/**
 * 獲取所有節點的感測器數據
 * @returns {Promise<Array>} 感測器數據陣列
 */
async function fetchSensorData() {
    try {
        const response = await fetch('/api/sensors');
        
        if (!response.ok) {
            throw new Error(`API 請求失敗: ${response.status} ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log('獲取到的感測器數據:', data);
        return data;
    } catch (error) {
        console.error('獲取感測器數據失敗:', error);
        throw error;
    }
}


/**
 * 更新感測器數據表格
 */
async function updateSensorData() {
    const tbody = document.getElementById('sensorTableBody');
    if (!tbody) {
        console.error('找不到感測器表格元素');
        return;
    }
    
    showLoading('sensor', true);
    showError('sensor', '');
    
    try {
        // 獲取節點選擇
        const nodeSelector = document.getElementById('nodeSelector');
        const selectedNode = nodeSelector ? nodeSelector.value : 'all';
        
        // 獲取即時數據
        let sensorData = await fetchSensorData();
        
        // 過濾掉無效的節點（node_id 為 null、空字串或不在預期範圍內）
        sensorData = sensorData.filter(node => {
            // 有效的節點 ID：'01', '02', '03', '04', '05', '1', '2', '3', '4', '5'
            const validNodeIds = ['01', '02', '03', '04', '05', '1', '2', '3', '4', '5'];
            return node.node_id && validNodeIds.includes(node.node_id);
        });
        
        // 根據選擇過濾數據
        if (selectedNode !== 'all') {
            sensorData = sensorData.filter(node => node.node_id === selectedNode);
        }
        
        if (!sensorData || sensorData.length === 0) {
            const message = selectedNode !== 'all' 
                ? `節點 ${selectedNode} 暫無數據` 
                : '暫無感測器數據';
            tbody.innerHTML = `<tr><td colspan="4" style="text-align: center;">${message}</td></tr>`;
            return;
        }
        
        // 清空表格
        tbody.innerHTML = '';
        
        // 定義數據項目及其顯示格式
        const dataItems = [
            { name: 'CO2濃度', key: 'co2', unit: 'ppm', decimals: 0 },
            { name: 'TVOC濃度', key: 'tvoc', unit: 'ppb', decimals: 0 },
            { name: '甲醛濃度', key: 'ch2o', unit: 'mg/m³', decimals: 3 },
            { name: 'PM2.5', key: 'pm25', unit: 'μg/m³', decimals: 1 },
            { name: '濕度', key: 'humidity', unit: '%', decimals: 1 },
            { name: '溫度', key: 'temperature', unit: '°C', decimals: 1 },
            { name: 'PM10', key: 'pm10', unit: 'μg/m³', decimals: 1 },
            { name: 'PM1.0', key: 'pm1', unit: 'μg/m³', decimals: 1 },
            { name: '光照度', key: 'light', unit: 'lux', decimals: 0 },
            { name: '電池電量', key: 'battery', unit: '%', decimals: 1 }
        ];
        
        // 為每個節點創建表格行
        sensorData.forEach(node => {
            // 如果選擇了特定節點，添加節點標題
            if (selectedNode === 'all') {
                // 添加節點標題行
                const headerRow = document.createElement('tr');
                headerRow.style.backgroundColor = '#f0f0f0';
                headerRow.style.fontWeight = 'bold';
                headerRow.innerHTML = `
                    <td colspan="4" style="text-align: center; padding: 10px;">
                        ${getNodeName(node.node_id)}
                    </td>
                `;
                tbody.appendChild(headerRow);
            }
            
            dataItems.forEach(item => {
                const tr = document.createElement('tr');
                
                // 監測項目
                const nameCell = document.createElement('td');
                nameCell.textContent = item.name;
                
                // 數值
                const valueCell = document.createElement('td');
                const value = node[item.key];
                if (value !== null && value !== undefined) {
                    valueCell.textContent = parseFloat(value).toFixed(item.decimals);
                    
                    // 根據數值添加顏色指示（PM2.5 和 溫度）
                    if (item.key === 'pm25') {
                        const numValue = parseFloat(value);
                        if (numValue <= 15) {
                            valueCell.style.backgroundColor = '#9AD64D'; // 良好
                        } else if (numValue <= 35) {
                            valueCell.style.backgroundColor = '#FFF200'; // 普通
                        } else if (numValue <= 54) {
                            valueCell.style.backgroundColor = '#FF8800'; // 敏感族群不健康
                        } else if (numValue <= 150) {
                            valueCell.style.backgroundColor = '#FF0000'; // 不健康
                            valueCell.style.color = 'white';
                        } else {
                            valueCell.style.backgroundColor = '#7E0023'; // 危害
                            valueCell.style.color = 'white';
                        }
                    }
                    
                    if (item.key === 'temperature') {
                        const numValue = parseFloat(value);
                        if (numValue < 10) {
                            valueCell.style.backgroundColor = '#87CEEB'; // 冷
                        } else if (numValue > 35) {
                            valueCell.style.backgroundColor = '#FF6347'; // 熱
                            valueCell.style.color = 'white';
                        }
                    }
                    
                    if (item.key === 'humidity') {
                        const numValue = parseFloat(value);
                        if (numValue < 30) {
                            valueCell.style.backgroundColor = '#FFE4B5'; // 乾燥
                        } else if (numValue > 70) {
                            valueCell.style.backgroundColor = '#B0E0E6'; // 潮濕
                        }
                    }
                    
                    if (item.key === 'battery') {
                        const numValue = parseFloat(value);
                        if (numValue < 20) {
                            valueCell.style.backgroundColor = '#FF6347'; // 電量低
                            valueCell.style.color = 'white';
                        } else if (numValue < 50) {
                            valueCell.style.backgroundColor = '#FFA500'; // 電量中
                        }
                    }
                } else {
                    valueCell.textContent = '無數據';
                    valueCell.style.color = '#999';
                }
                
                // 單位
                const unitCell = document.createElement('td');
                unitCell.textContent = item.unit;
                
                // 更新時間（優先使用 sensor_timestamp，這是真實的感測器數據更新時間）
                const timeCell = document.createElement('td');
                const timeSource = node.sensor_timestamp || node.last_update;
                if (timeSource) {
                    const updateTime = new Date(timeSource);
                    timeCell.textContent = updateTime.toLocaleString('zh-TW');
                } else {
                    timeCell.textContent = '-';
                }
                
                // 不再添加節點ID欄位
                tr.appendChild(nameCell);
                tr.appendChild(valueCell);
                tr.appendChild(unitCell);
                tr.appendChild(timeCell);
                
                tbody.appendChild(tr);
            });
        });
        
        // 更新最後更新時間
        document.getElementById('sensorLastUpdated').textContent = 
            `最後更新: ${new Date().toLocaleString('zh-TW')}`;
            
    } catch (error) {
        console.error('更新感測器數據失敗:', error);
        
        let errorMessage = `獲取數據失敗: ${error.message}`;
        if (!navigator.onLine) {
            errorMessage = '網絡連接問題，請檢查您的網絡連接後重試';
        }
        
        showError('sensor', errorMessage);
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #b71c1c;">載入失敗，請重試</td></tr>`;
    } finally {
        showLoading('sensor', false);
    }
}

/**
 * 顯示加載狀態
 * @param {string} section - 區塊名稱
 * @param {boolean} isLoading - 是否正在加載
 */
function showLoading(section, isLoading) {
    const loadingElement = document.getElementById(`${section}Loading`);
    const refreshButton = document.getElementById(`${section}RefreshBtn`);
    
    if (loadingElement && refreshButton) {
        if (isLoading) {
            loadingElement.classList.add('active');
            refreshButton.disabled = true;
        } else {
            loadingElement.classList.remove('active');
            refreshButton.disabled = false;
        }
    }
}

/**
 * 顯示錯誤信息
 * @param {string} section - 區塊名稱
 * @param {string} message - 錯誤信息
 */
function showError(section, message) {
    const errorElement = document.getElementById(`${section}Error`);
    
    if (errorElement) {
        if (message) {
            errorElement.textContent = message;
            errorElement.style.display = 'block';
        } else {
            errorElement.style.display = 'none';
        }
    }
}

// 監聽 WebSocket 實時數據更新
if (window.globalWebSocket) {
    const originalOnMessage = window.globalWebSocket.onmessage;
    
    window.globalWebSocket.addEventListener('message', (event) => {
        try {
            const data = JSON.parse(event.data);
            
            // 如果收到感測器數據更新，自動刷新表格
            if (data.type === 'SensorData') {
                console.log('收到感測器數據更新:', data);
                // 延遲1秒後更新，確保資料庫已寫入
                setTimeout(() => {
                    updateSensorData();
                }, 1000);
            }
        } catch (error) {
            console.error('處理 WebSocket 訊息時發生錯誤:', error);
        }
    });
}


// 頁面加載完成後執行
document.addEventListener('DOMContentLoaded', function() {
    console.log('[realtime.js] 即時數據頁面初始化');
});

