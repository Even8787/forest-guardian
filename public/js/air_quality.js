/**
 * air_quality.js - 用於獲取台灣環境部空氣品質數據
 */

/**
 * 獲取南投鹿谷的空氣品質數據
 * @returns {Promise<Object>} 空氣品質數據
 */
async function fetchLuguAirQualityData() {
    try {
        // 使用我們的代理 API 獲取環境部數據
        const response = await fetch('/api/air-quality');

        if (!response.ok) {
            throw new Error(`API 請求失敗: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        
        // 如果返回的是錯誤信息而不是數據
        if (data.error) {
            throw new Error(`API 錯誤: ${data.error}`);
        }
        
        // 輸出API返回的數據格式以便調試
        console.log('環境部API返回數據示例:', data.records[0]);
        
        // 從返回的數據中找出南投鹿谷的測站數據
        const luguStation = data.records.find(station => 
            station.sitename === '鹿谷' || 
            station.sitename === 'Lugu' ||
            station.county === '南投縣' && station.sitename.includes('鹿谷')
        );

        if (!luguStation) {
            throw new Error('找不到南投鹿谷測站的數據');
        }
        
        // 輸出找到的測站數據以便調試
        console.log('獲取到的鹿谷測站數據:', luguStation);

        // 嘗試可能的 PM2.5 欄位名稱 (增加更多可能的欄位名稱)
        const pm25Value = luguStation.pm25_hr || 
                          luguStation['pm25_hr'] || 
                          luguStation.pm2_5_hr || 
                          luguStation['pm2.5_hr'] || 
                          luguStation.pm2_5 || 
                          luguStation['pm2.5'] || 
                          luguStation.pm25 || 
                          luguStation.PM25 || 
                          luguStation.PM2_5 || 
                          '';
        
        console.log('PM2.5 數值:', pm25Value);
        
        return {
            siteName: luguStation.sitename || luguStation.site_name,
            county: luguStation.county,
            pm25: pm25Value,
            o3: luguStation.o3,
            co: luguStation.co,
            so2: luguStation.so2,
            no2: luguStation.no2,
            aqi: luguStation.aqi,
            status: luguStation.status,
            publishTime: luguStation.publishtime || luguStation.publish_time
        };
    } catch (error) {
        console.error('獲取空氣品質數據失敗:', error);
        throw error;
    }
}

/**
 * 獲取所有測站的空氣品質數據
 * @returns {Promise<Array>} 所有測站的空氣品質數據
 */
async function fetchAllStationsData() {
    try {
        // 使用我們的代理 API 獲取環境部數據
        const response = await fetch('/api/air-quality');

        if (!response.ok) {
            throw new Error(`API 請求失敗: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        
        // 如果返回的是錯誤信息而不是數據
        if (data.error) {
            throw new Error(`API 錯誤: ${data.error}`);
        }
        
        // 確保 records 存在
        if (!data.records || !Array.isArray(data.records)) {
            throw new Error('API 返回的數據格式不正確');
        }
        
        // 輸出API返回的數據格式以便調試
        if (data.records.length > 0) {
            console.log('環境部API返回數據示例 (fetchAllStationsData):', data.records[0]);
        }
        
        // 返回所有測站資料，使用pm2.5小時濃度
        return data.records.map(station => {
            // 嘗試可能的 PM2.5 欄位名稱 (增加更多可能的欄位名稱)
            const pm25Value = station.pm25_hr || 
                           station['pm25_hr'] || 
                           station.pm2_5_hr || 
                           station['pm2.5_hr'] || 
                           station.pm2_5 || 
                           station['pm2.5'] || 
                           station.pm25 || 
                           station.PM25 || 
                           station.PM2_5 || 
                           '';
            
            return {
                siteName: station.sitename || station.site_name,
                county: station.county,
                pm25: pm25Value,
                o3: station.o3,
                co: station.co,
                so2: station.so2,
                no2: station.no2,
                aqi: station.aqi,
                status: station.status,
                publishTime: station.publishtime || station.publish_time
            };
        });
    } catch (error) {
        console.error('獲取所有測站數據失敗:', error);
        throw error;
    }
}

/**
 * 將空氣品質數據更新到表格中
 * @param {string} tableBodyId - 表格 body 的 ID
 * @returns {Promise<void>} - 返回一個 Promise，用於等待數據更新完成
 */
async function updateAirQualityTable(tableBodyId) {
    const tbody = document.getElementById(tableBodyId);
    if (!tbody) {
        throw new Error(`找不到 ID 為 ${tableBodyId} 的表格元素`);
    }

    try {
        // 先嘗試獲取鹿谷測站的數據
        let stationData;
        try {
            stationData = [await fetchLuguAirQualityData()];
        } catch (error) {
            // 只要是 API 失敗（如 503），顯示友善訊息
            if (error.message && error.message.includes('503')) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #b71c1c; background: #fff3cd;">環境部 API 服務暫時無法連線，請稍後再試。</td></tr>`;
                return;
            }
            // 其他錯誤，顯示簡化訊息
            tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #b71c1c; background: #fff3cd;">無法獲取空氣品質數據，請稍後再試。</td></tr>`;
            return;
        }

        // 如果沒有獲取到任何測站數據
        if (!stationData || stationData.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center;">
                        沒有可用的空氣品質數據
                    </td>
                </tr>
            `;
            return;
        }

        // 清空表格
        tbody.innerHTML = '';
        
        // 定義顯示的數據項
        const dataItems = [
            { name: 'PM2.5', key: 'pm25', unit: 'μg/m³' },
            { name: '臭氧 (O₃)', key: 'o3', unit: 'ppb' },
            { name: '一氧化碳 (CO)', key: 'co', unit: 'ppm' },
            { name: '二氧化硫 (SO₂)', key: 'so2', unit: 'ppb' },
            { name: '二氧化氮 (NO₂)', key: 'no2', unit: 'ppb' }
        ];

        // 為每個測站創建表格行
        stationData.forEach(station => {
            dataItems.forEach(item => {
                const tr = document.createElement('tr');
                
                const stationCell = document.createElement('td');
                stationCell.textContent = `${station.county} ${station.siteName}`;
                
                const nameCell = document.createElement('td');
                nameCell.textContent = item.name;
                
                const valueCell = document.createElement('td');
                const value = station[item.key];
                valueCell.textContent = value || '無數據';
                
                // 根據數值添加顏色指示 (PM2.5 的例子)
                if (item.key === 'pm25' && value !== undefined) {
                    const numValue = parseFloat(value);
                    if (!isNaN(numValue)) {
                        if (numValue <= 15) {
                            valueCell.style.backgroundColor = '#9AD64D'; // 良好
                        } else if (numValue <= 35) {
                            valueCell.style.backgroundColor = '#FFF200'; // 普通
                        } else if (numValue <= 54) {
                            valueCell.style.backgroundColor = '#FF8800'; // 敏感族群不健康
                        } else if (numValue <= 150) {
                            valueCell.style.backgroundColor = '#FF0000'; // 不健康
                        } else if (numValue <= 250) {
                            valueCell.style.backgroundColor = '#B3006B'; // 非常不健康
                        } else {
                            valueCell.style.backgroundColor = '#7E0023'; // 危害
                        }
                    }
                }
                
                const unitCell = document.createElement('td');
                unitCell.textContent = item.unit;
                
                const timeCell = document.createElement('td');
                timeCell.textContent = station.publishTime || new Date().toLocaleString();
                
                tr.appendChild(stationCell);
                tr.appendChild(nameCell);
                tr.appendChild(valueCell);
                tr.appendChild(unitCell);
                tr.appendChild(timeCell);
                
                tbody.appendChild(tr);
            });
        });
    } catch (error) {
        // 捕捉所有異常，顯示友善訊息
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #b71c1c; background: #fff3cd;">無法獲取空氣品質數據，請稍後再試。</td></tr>`;
    }
} 