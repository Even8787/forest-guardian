/**
 * 森林守護者系統 - 主要後端伺服器
 * 負責處理來自前端的HTTP請求，管理MySQL資料庫連接，
 * 處理MQTT訊息並通過WebSocket推送實時數據。
 * 
 * 主要功能:
 * 1. 提供API端點用於獲取和更新感測器數據
 * 2. 處理MQTT來自感測器的實時數據
 * 3. 管理警告訊息和歷史記錄
 * 4. 從環境部API獲取空氣品質數據
 */

// 引入所需的模組
const express = require('express'); // Express 框架，用於建立 Web 服務器
const bodyParser = require('body-parser'); // 用於解析 HTTP 請求中的 JSON 資料
const cors = require('cors'); // 跨來源資源共用，允許不同域的請求
const mqtt = require('mqtt'); // MQTT 協議客戶端，用於物聯網設備通訊
const mysql = require('mysql2'); // MySQL 資料庫連接器
const WebSocket = require('ws'); // WebSocket 伺服器，用於即時通訊
const https = require('https'); // Node.js 內建的 HTTPS 模組，用於發送 HTTPS 請求

// 建立 Express 應用程式
const app = express();
const port = process.env.PORT || 3000; // 設定伺服器監聽的端口（支援環境變數）

// 啟用 CORS 和 JSON 解析中間件
app.use(cors());
app.use(bodyParser.json());

// 修改登入檢查中間件 - 要在靜態文件中間件之前
app.use((req, res, next) => {
    // 允許直接訪問的路徑，不需要登入驗證
    const allowedPaths = [
        '/login.html',
        '/css/',
        '/js/',
        '/api/',
        '/images/'
    ];
    
    // 檢查請求的路徑是否為允許的路徑
    if (allowedPaths.some(path => req.path.startsWith(path))) {
        return next();
    }
    
    // 如果是根路徑，重定向到登入頁面
    if (req.path === '/') {
        return res.redirect('/login.html');
    }
    
    // 如果是其他頁面（如 map.html, realtime.html 等），允許訪問
    // 實際的登入狀態檢查將在前端進行
    next();
});

// 靜態文件中間件放在登入檢查之後，用於提供靜態文件服務
app.use(express.static('public'));
app.use('/images', express.static('images'));

// 添加登入 API 路由
app.post('/api/login', (req, res) => {
    const { username, password } = req.body; // 從請求中獲取用戶名和密碼
    
    // 使用原本的帳號密碼進行驗證（簡單驗證，實際應用應使用加密方式）
    if (username === 'wood' && password === '123') {
        res.json({ 
            success: true, 
            message: '登入成功',
            redirectTo: '/map.html' // 指定登入成功後的重定向頁面
        });
    } else {
        res.status(401).json({ 
            success: false, 
            message: '帳號或密碼錯誤！'
        });
    }
});

// 建立 MySQL 連接池
// 支援環境變數配置（Docker 部署）或本地配置
// 使用連接池可以自動處理連接重連問題
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root', // 使用者名稱
    password: process.env.DB_PASSWORD || '', // 密碼留空
    database: process.env.DB_NAME || 'forest_guardian', // 資料庫名稱
    port: process.env.DB_PORT || 3306,
    charset: 'utf8mb4', // 確保正確的字符集以支援中文
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
});

// 測試 MySQL 連接
db.getConnection((err, connection) => {
    if (err) {
        console.error('無法連接到 MySQL:', err);
        return;
    }
    console.log('已連接到 MySQL 連接池');
    connection.release(); // 釋放連接回池中
    
    // 建立感測器數據主表
    const createSensorDataTable = `
        CREATE TABLE IF NOT EXISTS sensor_data (
            node_id VARCHAR(50) NOT NULL PRIMARY KEY COMMENT '節點ID',
            temperature DECIMAL(5,2) DEFAULT NULL COMMENT '溫度(°C)',
            humidity DECIMAL(5,2) DEFAULT NULL COMMENT '濕度(%)',
            pm25 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM2.5濃度',
            pm10 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM10濃度',
            pm1 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM1.0濃度',
            co2 INT DEFAULT NULL COMMENT 'CO2濃度(ppm)',
            tvoc INT DEFAULT NULL COMMENT 'TVOC濃度(ppb)',
            ch2o INT DEFAULT NULL COMMENT '甲醛濃度',
            light INT DEFAULT NULL COMMENT '光照強度',
            battery INT DEFAULT NULL COMMENT '電池電量(%)',
            capacity DECIMAL(10,2) DEFAULT NULL COMMENT '電池容量',
            last_update DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最後更新時間',
            sensor_timestamp DATETIME DEFAULT NULL COMMENT '感測器數據更新時間',
            INDEX idx_last_update (last_update),
            INDEX idx_sensor_timestamp (sensor_timestamp)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;
    
    // 建立感測器歷史數據表
    const createSensorHistoryTable = `
        CREATE TABLE IF NOT EXISTS sensor_history (
            id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '記錄ID',
            node_id VARCHAR(50) NOT NULL COMMENT '節點ID',
            temperature DECIMAL(5,2) DEFAULT NULL COMMENT '溫度(°C)',
            humidity DECIMAL(5,2) DEFAULT NULL COMMENT '濕度(%)',
            pm25 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM2.5濃度',
            pm10 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM10濃度',
            pm1 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM1.0濃度',
            co2 INT DEFAULT NULL COMMENT 'CO2濃度(ppm)',
            tvoc INT DEFAULT NULL COMMENT 'TVOC濃度(ppb)',
            ch2o INT DEFAULT NULL COMMENT '甲醛濃度',
            light INT DEFAULT NULL COMMENT '光照強度',
            battery INT DEFAULT NULL COMMENT '電池電量(%)',
            capacity DECIMAL(10,2) DEFAULT NULL COMMENT '電池容量',
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '記錄時間',
            INDEX idx_node_timestamp (node_id, timestamp),
            INDEX idx_timestamp (timestamp)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;
    
    // 建立時間排程設定資料表
    const createScheduleTable = `
        CREATE TABLE IF NOT EXISTS node_schedules (
            node_id INT NOT NULL PRIMARY KEY COMMENT '節點ID (1, 2, 3)',
            node_name VARCHAR(50) NOT NULL COMMENT '節點名稱',
            start_time TIME NOT NULL COMMENT '開始時間',
            end_time TIME NOT NULL COMMENT '結束時間',
            is_all_day BOOLEAN DEFAULT FALSE COMMENT '是否全天候監控',
            is_enabled BOOLEAN DEFAULT TRUE COMMENT '是否啟用此排程',
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新時間',
            INDEX idx_node_name (node_name)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;
    
    // 建立系統設定資料表
    const createSystemSettingsTable = `
        CREATE TABLE IF NOT EXISTS system_settings (
            setting_key VARCHAR(100) NOT NULL PRIMARY KEY COMMENT '設定鍵',
            setting_value TEXT NOT NULL COMMENT '設定值',
            setting_type VARCHAR(20) DEFAULT 'string' COMMENT '設定類型 (string, number, boolean)',
            description TEXT DEFAULT NULL COMMENT '設定說明',
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新時間'
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;
    
    // 依序建立資料表
    db.query(createSensorDataTable, (err, results) => {
        if (err) {
            console.error('建立感測器數據表失敗:', err);
        } else {
            console.log('感測器數據表已準備就緒');
        }
    });
    
    db.query(createSensorHistoryTable, (err, results) => {
        if (err) {
            console.error('建立感測器歷史數據表失敗:', err);
        } else {
            console.log('感測器歷史數據表已準備就緒');
        }
    });
    
    db.query(createScheduleTable, (err, results) => {
        if (err) {
            console.error('建立時間排程資料表失敗:', err);
        } else {
            console.log('時間排程資料表已準備就緒');
            
            // 插入預設的時間排程設定
            const defaultSchedules = [
                [1, '節點1', '17:00:00', '08:00:00', true],
                [2, '節點2', '18:00:00', '06:00:00', true],
                [3, '節點3', '17:00:00', '08:00:00', true]
            ];
            
            const insertDefaultQuery = `
                INSERT IGNORE INTO node_schedules (node_id, node_name, start_time, end_time, is_enabled)
                VALUES ?
            `;
            
            db.query(insertDefaultQuery, [defaultSchedules], (err, results) => {
                if (err) {
                    console.error('插入預設時間排程失敗:', err);
                } else {
                    console.log('預設時間排程設定已建立');
                }
            });
        }
    });
    
    db.query(createSystemSettingsTable, (err, results) => {
        if (err) {
            console.error('建立系統設定資料表失敗:', err);
        } else {
            console.log('系統設定資料表已準備就緒');
            
            // 插入預設的系統設定
            const defaultSettings = `
                INSERT IGNORE INTO system_settings (setting_key, setting_value, setting_type, description)
                VALUES 
                    ('disconnect_threshold_minutes', '5', 'number', '節點斷聯判定閾值（分鐘）'),
                    ('disconnect_threshold_seconds', '300', 'number', '節點斷聯判定閾值（秒）'),
                    ('rescue_dedupe_seconds', '60', 'number', '求救訊息去重時間間隔（秒）')
            `;
            
            db.query(defaultSettings, (err, results) => {
                if (err) {
                    console.error('插入預設系統設定失敗:', err);
                } else {
                    console.log('預設系統設定已建立');
                }
            });
        }
    });
});

// 設置 MQTT 連接
// 支援環境變數配置（Docker 部署）或本地配置
const mqttHost = process.env.MQTT_HOST || process.env.EXTERNAL_MQTT_HOST || 'www.coolerd.net';
const mqttPort = process.env.MQTT_PORT || process.env.EXTERNAL_MQTT_PORT || 1883;
const mqttUrl = `mqtt://${mqttHost}`;

console.log(`正在連接到 MQTT Broker: ${mqttUrl}:${mqttPort}`);

const mqttClient = mqtt.connect(mqttUrl, {
    port: parseInt(mqttPort)
});

// 修改 MQTT 訂閱主題
const topic = 'sensors';

// 訂閱主題
mqttClient.on('connect', () => {
    mqttClient.subscribe(topic, err => {
        if (err) {
            console.error('訂閱失敗:', err);
        } else {
            console.log(`已訂閱主題: ${topic}`);
        }
    });
});

// 修改 Express 伺服器啟動部分
const server = app.listen(port, () => {
    console.log(`伺服器正在運行於 http://localhost:${port}`);
});

// WebSocket 設置，用於即時通訊
const wss = new WebSocket.Server({ server });

// 儲存所有連接的客戶端
const clients = new Set();

// 求救訊息去重：記錄每個節點最後一次求救的時間
// 格式：{ nodeId: timestamp }
const lastRescueTime = new Map();

// 時間檢查函數 - 檢查當前時間是否在節點的允許時間範圍內
function isNodeScheduleActive(nodeId) {
    return new Promise((resolve) => {
        const query = 'SELECT start_time, end_time, is_enabled, is_all_day FROM node_schedules WHERE node_id = ?';
        
        db.query(query, [nodeId], (err, results) => {
            if (err) {
                console.error(`檢查節點${nodeId}時間排程失敗:`, err);
                resolve(true); // 錯誤時預設允許
                return;
            }
            
            if (results.length === 0) {
                console.log(`節點${nodeId}沒有時間排程設定，預設允許`);
                resolve(true); // 沒有設定時預設允許
                return;
            }
            
            const schedule = results[0];
            
            if (!schedule.is_enabled) {
                console.log(`節點${nodeId}的時間排程已停用`);
                resolve(false);
                return;
            }
            
            // 如果是全天模式，直接允許
            if (schedule.is_all_day) {
                console.log(`節點${nodeId}設定為全天24小時模式，允許接收警告`);
                resolve(true);
                return;
            }
            
            // 取得台北時間
            const now = new Date();
            const taipeiTime = new Date(now.toLocaleString("en-US", {timeZone: "Asia/Taipei"}));
            const currentTime = taipeiTime.getHours() * 60 + taipeiTime.getMinutes(); // 轉換為分鐘
            
            // 解析開始和結束時間
            const [startHour, startMin] = schedule.start_time.split(':').map(Number);
            const [endHour, endMin] = schedule.end_time.split(':').map(Number);
            const startTime = startHour * 60 + startMin;
            const endTime = endHour * 60 + endMin;
            
            let isActive = false;
            
            if (startTime <= endTime) {
                // 同一天的時間範圍 (例如 09:00-17:00)
                isActive = currentTime >= startTime && currentTime <= endTime;
            } else {
                // 跨日的時間範圍 (例如 17:00-08:00)
                isActive = currentTime >= startTime || currentTime <= endTime;
            }
            
            const formatTime = (minutes) => {
                const hours = Math.floor(minutes / 60);
                const mins = minutes % 60;
                return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
            };
            
            console.log(`節點${nodeId}時間檢查: 當前時間 ${formatTime(currentTime)}, 排程時間 ${schedule.start_time}-${schedule.end_time}, 是否啟用: ${isActive}`);
            resolve(isActive);
        });
    });
}

// WebSocket 連接處理
wss.on('connection', (ws) => {
    console.log('新的 WebSocket 連接');
    clients.add(ws);
    
    ws.on('close', () => {
        console.log('WebSocket 連接關閉');
        clients.delete(ws);
    });
});

/**
 * 解析MQTT十六進制感測器數據封包
 * 封包格式：從機位址(1) + 功能碼(1) + CO2(2) + TVOC(2) + CH2O(2) + PM2.5(2) + 濕度(2) + 溫度(2) + PM10(2) + PM1.0(2) + 光照度(2) + 電池電量(2)
 * @param {Buffer|string} message - MQTT消息
 * @returns {Object|null} 解析後的感測器數據
 */
function parseSensorData(message) {
    try {
        let buffer;
        
        // 如果是字符串，嘗試解析為十六進制
        if (typeof message === 'string') {
            // 移除空格和常見分隔符（支援空格分隔格式）
            const hexStr = message.replace(/[\s,:]/g, '');
            
            // 檢查是否為有效的十六進制字符串
            if (!/^[0-9A-Fa-f]+$/.test(hexStr)) {
                return null;
            }
            
            // 檢查長度是否為24字節（48個十六進制字符）
            if (hexStr.length !== 48) {
                console.log(`封包長度不正確: ${hexStr.length} 字符，預期48字符（24字節）`);
                console.log(`收到的封包內容: "${message}"`);
                console.log(`移除空格後: "${hexStr}"`);
                return null;
            }
            
            console.log(`成功接收封包，長度正確: ${hexStr.length} 字符`);
            
            // 轉換為Buffer
            buffer = Buffer.from(hexStr, 'hex');
        } else if (Buffer.isBuffer(message)) {
            // 如果是Buffer，先嘗試轉為字符串再解析
            try {
                const bufferStr = message.toString('utf-8');
                const hexStr = bufferStr.replace(/[\s,:]/g, '');
                
                if (!/^[0-9A-Fa-f]+$/.test(hexStr)) {
                    return null;
                }
                
                if (hexStr.length !== 48) {
                    console.log(`封包長度不正確: ${hexStr.length} 字符，預期48字符（24字節）`);
                    return null;
                }
                
                buffer = Buffer.from(hexStr, 'hex');
            } catch (err) {
                console.log('Buffer轉換失敗:', err);
                return null;
            }
        } else {
            return null;
        }
        
        // 解析封包
        const nodeId = buffer.readUInt8(0).toString().padStart(2, '0'); // 從機位址
        const functionCode = buffer.readUInt8(1); // 功能碼
        
        // 讀取各感測器數據（大端序，2字節）
        const co2 = buffer.readUInt16BE(2);          // 偏移 2
        const tvoc = buffer.readUInt16BE(4);         // 偏移 4
        const ch2o = buffer.readUInt16BE(6);         // 偏移 6
        const pm25 = buffer.readUInt16BE(8);         // 偏移 8
        const humidity = buffer.readUInt16BE(10);    // 偏移 10
        const temperature = buffer.readUInt16BE(12); // 偏移 12
        const pm10 = buffer.readUInt16BE(14);        // 偏移 14
        const pm1 = buffer.readUInt16BE(16);         // 偏移 16
        const light = buffer.readUInt16BE(18);       // 偏移 18
        const soc = buffer.readUInt16BE(20);         // 偏移 20 (SOC電量)
        const capacity = buffer.readUInt16BE(22);    // 偏移 22 (剩餘容量)
        
        // 數據轉換（新格式規則）
        const sensorData = {
            nodeId: nodeId,
            functionCode: functionCode,
            co2: co2,                           // CO2 (ppm) - 直接使用
            tvoc: tvoc,                         // TVOC (μg/m³) - 直接使用，單位已改變
            ch2o: ch2o,                         // 甲醛 (μg/m³) - 直接使用，單位已改變
            pm25: pm25,                         // PM2.5 (μg/m³) - 直接使用
            humidity: humidity / 100,           // 濕度 (%RH) - 除以100
            temperature: temperature / 100,     // 溫度 (°C) - 除以100
            pm10: pm10,                         // PM10 (μg/m³) - 直接使用
            pm1: pm1,                           // PM1.0 (μg/m³) - 直接使用
            light: light,                       // 光照度 (lux) - 直接使用
            battery: soc,                       // 電池電量 SOC (%) - 直接使用
            capacity: capacity / 10             // 剩餘容量 (Ah) - 除以10
        };
        
        console.log('成功解析感測器數據:', sensorData);
        return sensorData;
    } catch (error) {
        console.error('解析感測器數據失敗:', error);
        return null;
    }
}

// 更新節點 last_update 時間的輔助函數
const updateNodeLastUpdate = (nodeId) => {
    return new Promise((resolve, reject) => {
        const updateQuery = `
            INSERT INTO sensor_data (node_id, last_update)
            VALUES (?, NOW())
            ON DUPLICATE KEY UPDATE last_update = NOW()
        `;
        
        db.query(updateQuery, [nodeId], (err, results) => {
            if (err) {
                console.error(`更新節點${nodeId}的last_update失敗:`, err);
                reject(err);
            } else {
                console.log(`✅ 已更新節點${nodeId}的last_update時間（來源：警告/求救訊息）`);
                resolve(results);
            }
        });
    });
};

// 修改 MQTT 訊息處理
mqttClient.on('message', async (topic, message) => {
    try {
        // 取得訊息字串
        const messageStr = message.toString();
        console.log(`收到 MQTT 原始訊息: ${messageStr}`);

        let isWarning = false;
        let warningMessage = '';
        let warningId = null;
        let nodeId = null;
            
        // 檢查是否為求救訊息格式: 01 04 53D8AE76A690,EMERGENCY_DEVICE
        const emergencyMatch = messageStr.match(/^(\d{2})\s+04\s+([0-9A-Fa-f]+)\s*,?\s*EMERGENCY_DEVICE/i);
        if (emergencyMatch) {
            const nodeId = emergencyMatch[1]; // 節點ID
            const beaconUuid = emergencyMatch[2]; // Beacon UUID
            
            // 將數字轉換為中文
            const nodeNames = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
            const nodeIdNum = parseInt(nodeId);
            const nodeName = nodeIdNum <= 10 ? nodeNames[nodeIdNum] : nodeId;
            const location = `節點${nodeName}`;
            
            console.log('收到緊急求救訊息:', { nodeId, beaconUuid, location });
            
            // 檢查求救去重：查詢去重時間間隔設定
            const dedupeQuery = "SELECT setting_value FROM system_settings WHERE setting_key = 'rescue_dedupe_seconds'";
            db.query(dedupeQuery, (err, dedupeResults) => {
                let dedupeSeconds = 60; // 預設60秒
                
                if (!err && dedupeResults && dedupeResults.length > 0) {
                    dedupeSeconds = parseInt(dedupeResults[0].setting_value);
                }
                
                // 檢查是否在去重時間內
                const now = Date.now();
                const lastTime = lastRescueTime.get(nodeId);
                
                if (lastTime && (now - lastTime < dedupeSeconds * 1000)) {
                    const timeSinceLastRescue = Math.round((now - lastTime) / 1000);
                    console.log(`節點${nodeId}的求救訊息被去重忽略（距離上次求救 ${timeSinceLastRescue} 秒，去重間隔 ${dedupeSeconds} 秒）`);
                    return; // 忽略重複的求救訊息
                }
                
                // 更新最後求救時間
                lastRescueTime.set(nodeId, now);
                console.log(`節點${nodeId}求救訊息通過去重檢查，記錄時間戳: ${now}`);
            
            // 插入求救請求到資料庫
            const insertRescueQuery = `
                INSERT INTO rescue_requests (type, location, request_time, status)
                VALUES (?, ?, NOW(), 'pending')
            `;
            
            db.query(insertRescueQuery, ['emergency', location], async (err, results) => {
                if (err) {
                    console.error('緊急求救請求插入失敗:', err);
                } else {
                    console.log(`緊急求救請求已記錄，ID: ${results.insertId}，節點: ${nodeId}，位置: ${location}`);
                    
                    // 更新節點的 last_update 時間（避免被判定為斷聯）
                    try {
                        await updateNodeLastUpdate(nodeId);
                    } catch (updateErr) {
                        console.error('更新節點last_update失敗（但求救訊息已記錄）:', updateErr);
                    }
                    
                    // 通過 WebSocket 廣播新的求救請求通知
                    const rescueData = JSON.stringify({
                        type: 'RescueRequest',
                        id: results.insertId,
                        location: location,
                        nodeId: nodeId,
                        requestTime: new Date().toISOString(),
                        status: 'pending',
                        timestamp: new Date().toISOString()
                    });
                    
                    let sentCount = 0;
                    clients.forEach(client => {
                        if (client.readyState === WebSocket.OPEN) {
                            try {
                                client.send(rescueData);
                                sentCount++;
                            } catch (error) {
                                console.error('發送緊急求救請求通知失敗:', error);
                            }
                        }
                    });
                    console.log(`緊急求救請求通知發送完成，成功發送到 ${sentCount} 個客戶端`);
                }
            });
            }); // 結束 dedupeQuery 的回調
            
            return; // 處理完畢，退出
        }
        
        // 檢查是否為警告訊息格式: 01 03, 02 03, 03 03 等
        const warningMatch = messageStr.match(/^(\d{2})\s+03\b/i);
        if (warningMatch) {
            nodeId = parseInt(warningMatch[1]); // 節點ID
            isWarning = true;
            warningMessage = `有人誤闖節點${nodeId}`;
            console.log('識別為警告訊息:', { nodeId, message: warningMessage });
        } else {
            // 首先嘗試解析為十六進制感測器數據（傳入字符串形式）
            const sensorData = parseSensorData(messageStr);
            
            if (sensorData) {
                // 成功解析為感測器數據，儲存到資料庫
                console.log('處理感測器數據:', sensorData);
                
                // 更新主表（最新數據）
                const updateQuery = `
                    INSERT INTO sensor_data (node_id, co2, tvoc, ch2o, pm25, humidity, temperature, pm10, pm1, light, battery, sensor_timestamp)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                    ON DUPLICATE KEY UPDATE 
                        co2 = VALUES(co2),
                        tvoc = VALUES(tvoc),
                        ch2o = VALUES(ch2o),
                        pm25 = VALUES(pm25),
                        humidity = VALUES(humidity),
                        temperature = VALUES(temperature),
                        pm10 = VALUES(pm10),
                        pm1 = VALUES(pm1),
                        light = VALUES(light),
                        battery = VALUES(battery),
                        sensor_timestamp = NOW(),
                        last_update = CURRENT_TIMESTAMP
                `;
                
                db.query(updateQuery, [
                    sensorData.nodeId,
                    sensorData.co2,
                    sensorData.tvoc,
                    sensorData.ch2o,
                    sensorData.pm25,
                    sensorData.humidity,
                    sensorData.temperature,
                    sensorData.pm10,
                    sensorData.pm1,
                    sensorData.light,
                    sensorData.battery
                ], (err, results) => {
                    if (err) {
                        console.error('感測器數據更新失敗:', err);
                    } else {
                        console.log(`節點 ${sensorData.nodeId} 感測器數據已更新`);
                    }
                });
                
                // 插入歷史記錄
                const insertHistoryQuery = `
                    INSERT INTO sensor_history (node_id, co2, tvoc, ch2o, pm25, humidity, temperature, pm10, pm1, light, battery)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `;
                
                db.query(insertHistoryQuery, [
                    sensorData.nodeId,
                    sensorData.co2,
                    sensorData.tvoc,
                    sensorData.ch2o,
                    sensorData.pm25,
                    sensorData.humidity,
                    sensorData.temperature,
                    sensorData.pm10,
                    sensorData.pm1,
                    sensorData.light,
                    sensorData.battery
                ], (err, results) => {
                    if (err) {
                        console.error('感測器歷史數據插入失敗:', err);
                    } else {
                        console.log(`節點 ${sensorData.nodeId} 感測器歷史數據已記錄`);
                    }
                });
                
                // 通過 WebSocket 廣播感測器數據給所有連接的客戶端
                const sensorDataMessage = JSON.stringify({
                    type: 'SensorData',
                    data: sensorData,
                    timestamp: new Date().toISOString()
                });
                
                let sentCount = 0;
                clients.forEach(client => {
                    if (client.readyState === WebSocket.OPEN) {
                        try {
                            client.send(sensorDataMessage);
                            sentCount++;
                        } catch (error) {
                            console.error('發送感測器數據失敗:', error);
                        }
                    }
                });
                console.log(`感測器數據已廣播到 ${sentCount} 個客戶端`);
                
                return; // 處理完畢，退出
            }
            
            // 不是感測器數據，嘗試解析為JSON格式
            console.log('非十六進制感測器數據，嘗試解析為JSON格式');
            try {
                // 嘗試解析為JSON格式的感測器數據
                const data = JSON.parse(messageStr);
                
                // 檢查是否為求救請求（支援 location 或 beacon_uuid）
                if (data && data.type === 'emergency' && (data.location || data.beacon_uuid) && data.time) {
                    // 處理求救請求
                    const { type, time } = data;
                    
                    // Beacon UUID 到節點名稱的映射
                    const beaconToNode = {
                        'FDA50693-A4E2-4FB1-AFCF-C6EB07647830': '節點一',
                        'FDA50693-A4E2-4FB1-AFCF-C6EB07647825': '節點二',
                        'FDA50693-A4E2-4FB1-AFCF-C6EB07647835': '節點三'
                    };
                    
                    // 確定位置資訊
                    let location;
                    if (data.location) {
                        // 優先使用 location 欄位
                        location = data.location;
                    } else if (data.beacon_uuid) {
                        // 將 beacon_uuid 轉換為大寫以進行比對（不區分大小寫）
                        const beaconUpper = data.beacon_uuid.toUpperCase();
                        // 檢查是否有對應的節點名稱
                        location = beaconToNode[beaconUpper] || `未知節點 (${data.beacon_uuid})`;
                    } else {
                        location = '未知位置';
                    }
                    
                    console.log('收到求救請求:', { type, location, time, beacon_uuid: data.beacon_uuid });
                    
                    // 驗證位置資訊長度
                    if (location.length > 255) {
                        console.error('位置資訊超過255字元:', location);
                        return;
                    }
                    
                    // 從 location 中提取節點ID（用於去重）
                    // 例如: "節點一" -> "01", "節點二" -> "02"
                    let extractedNodeId = null;
                    const nodeMapping = {
                        '節點一': '01',
                        '節點二': '02',
                        '節點三': '03',
                        '節點1': '01',
                        '節點2': '02',
                        '節點3': '03',
                        'Node One': '01',
                        'Node Two': '02',
                        'Node Three': '03'
                    };
                    extractedNodeId = nodeMapping[location] || location;
                    
                    // 檢查求救去重
                    const dedupeQuery = "SELECT setting_value FROM system_settings WHERE setting_key = 'rescue_dedupe_seconds'";
                    db.query(dedupeQuery, (err, dedupeResults) => {
                        let dedupeSeconds = 60; // 預設60秒
                        
                        if (!err && dedupeResults && dedupeResults.length > 0) {
                            dedupeSeconds = parseInt(dedupeResults[0].setting_value);
                        }
                        
                        // 檢查是否在去重時間內
                        const now = Date.now();
                        const lastTime = lastRescueTime.get(extractedNodeId);
                        
                        if (lastTime && (now - lastTime < dedupeSeconds * 1000)) {
                            const timeSinceLastRescue = Math.round((now - lastTime) / 1000);
                            console.log(`節點${extractedNodeId}的求救訊息被去重忽略（距離上次求救 ${timeSinceLastRescue} 秒，去重間隔 ${dedupeSeconds} 秒）`);
                            return; // 忽略重複的求救訊息
                        }
                        
                        // 更新最後求救時間
                        lastRescueTime.set(extractedNodeId, now);
                        console.log(`節點${extractedNodeId}求救訊息通過去重檢查，記錄時間戳: ${now}`);
                    
                    // 將時間格式轉換為 MySQL DATETIME 格式
                    let mysqlDateTime;
                    try {
                        // 檢查時間字符串是否包含時區信息
                        const hasTimezone = time.includes('Z') || time.includes('+') || time.includes('-', 10);
                        
                        if (hasTimezone) {
                            // 如果有時區信息，轉換為台灣時區
                            const isoDate = new Date(time);
                            if (isNaN(isoDate.getTime())) {
                                throw new Error('無效的時間格式');
                            }
                            
                            // 使用 toLocaleString 轉換為台灣時區
                            const taiwanTime = new Date(isoDate.toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
                            const year = taiwanTime.getFullYear();
                            const month = String(taiwanTime.getMonth() + 1).padStart(2, '0');
                            const day = String(taiwanTime.getDate()).padStart(2, '0');
                            const hours = String(taiwanTime.getHours()).padStart(2, '0');
                            const minutes = String(taiwanTime.getMinutes()).padStart(2, '0');
                            const seconds = String(taiwanTime.getSeconds()).padStart(2, '0');
                            mysqlDateTime = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
                        } else {
                            // 如果沒有時區信息，假設已經是本地時間，直接格式化
                            // 格式：2026-01-30T03:11:05.123456 -> 2026-01-30 03:11:05
                            mysqlDateTime = time.replace('T', ' ').split('.')[0];
                        }
                        
                        console.log('時間轉換:', time, '=>', mysqlDateTime);
                    } catch (timeError) {
                        console.error('時間格式轉換失敗:', timeError);
                        return;
                    }
                    
                    // 插入求救請求到資料庫
                    const insertRescueQuery = `
                        INSERT INTO rescue_requests (type, location, request_time, status)
                        VALUES (?, ?, ?, 'pending')
                    `;
                    
                    db.query(insertRescueQuery, [type, location, mysqlDateTime], async (err, results) => {
                        if (err) {
                            console.error('求救請求插入失敗:', err);
                        } else {
                            console.log(`求救請求已記錄，ID: ${results.insertId}，位置: ${location}，時間: ${time}`);
                            
                            // 更新節點的 last_update 時間（避免被判定為斷聯）
                            try {
                                await updateNodeLastUpdate(extractedNodeId);
                            } catch (updateErr) {
                                console.error('更新節點last_update失敗（但求救訊息已記錄）:', updateErr);
                            }
                            
                            // 通過 WebSocket 廣播新的求救請求通知
                            const rescueData = JSON.stringify({
                                type: 'RescueRequest',
                                id: results.insertId,
                                location: location,
                                requestTime: mysqlDateTime, // 使用已轉換為台灣時區的時間
                                status: 'pending',
                                timestamp: new Date().toISOString()
                            });
                            
                            let sentCount = 0;
                            clients.forEach(client => {
                                if (client.readyState === WebSocket.OPEN) {
                                    try {
                                        client.send(rescueData);
                                        sentCount++;
                                    } catch (error) {
                                        console.error('發送求救請求通知失敗:', error);
                                    }
                                }
                            });
                            console.log(`求救請求通知發送完成，成功發送到 ${sentCount} 個客戶端`);
                        }
                    });
                    }); // 結束 dedupeQuery 的回調
                    
                    return; // 處理完畢，退出
                }
                
                if (data && data.sensor_name) {
            // 處理感測器數據
            const { sensor_name, sensor_value, unit } = data;

            // 更新 MySQL 中對應感測器的數據
            const updateQuery = `
                INSERT INTO sensor_data (sensor_name, sensor_value, unit)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE sensor_value = VALUES(sensor_value), last_update = CURRENT_TIMESTAMP;
            `;
            db.query(updateQuery, [sensor_name, sensor_value, unit], (err, results) => {
                if (err) {
                    console.error('數據更新失敗:', err);
                } else {
                    console.log(`感測器 ${sensor_name} 數據已更新`);
                }
            });

            // 插入歷史數據到對應的歷史紀錄表
            let historyTable = '';
            switch (sensor_name) {
                case 'Temperature Sensor':
                    historyTable = 'temperature_sensor_history';
                    break;
                case 'Humidity Sensor':
                    historyTable = 'humidity_sensor_history';
                    break;
                case 'Negative Ion Sensor':
                    historyTable = 'negative_ion_sensor_history';
                    break;
                case 'PM2.5 Sensor':
                    historyTable = 'pm25_sensor_history';
                    break;
                default:
                    console.error('未知的感測器:', sensor_name);
                    return;
            }

                    // 將數據儲存到歷史紀錄表中
            const insertHistoryQuery = `
                INSERT INTO ${historyTable} (sensor_value, unit)
                VALUES (?, ?);
            `;
            db.query(insertHistoryQuery, [sensor_value, unit], (err, results) => {
                if (err) {
                    console.error(`無法插入 ${sensor_name} 歷史數據:`, err);
                } else {
                    console.log(`感測器 ${sensor_name} 歷史數據已插入`);
                }
            });
        } else {
                    console.log('無法識別的JSON格式訊息，不作處理');
                }
            } catch (jsonError) {
                console.log('非警告訊息且JSON解析失敗，忽略此訊息');
            }
        }

        // 統一處理警告訊息
        if (isWarning && warningMessage && nodeId) {
            // 首先檢查時間排程
            const isScheduleActive = await isNodeScheduleActive(nodeId);
            
            if (!isScheduleActive) {
                console.log(`節點${nodeId}警告訊息被時間排程過濾，當前時間不在允許範圍內`);
                return; // 不在時間範圍內，直接返回，不處理警告
            }
            
            console.log(`節點${nodeId}警告訊息通過時間排程檢查，繼續處理`);
            
            // 檢查節點狀態的函數 - 如果節點已是紅色或藍色狀態，返回 true
            const checkNodeStatus = async (nodeNumber) => {
                try {
                    // 查詢資料庫中是否有此節點的活動警告
                    const query = `
                        SELECT * FROM warning_history 
                        WHERE (warning_message LIKE ? OR warning_message LIKE ? OR warning_message LIKE ?)
                        AND status IN ('pending', 'processing')
                    `;
                    
                    return new Promise((resolve, reject) => {
                        db.query(
                            query, 
                            [
                                `%節點${nodeNumber}%`, 
                                `%node${nodeNumber}%`,
                                `%Node${nodeNumber}%`
                            ], 
                            (err, results) => {
                                if (err) {
                                    console.error(`檢查節點${nodeNumber}狀態時出錯:`, err);
                                    resolve(false); // 出錯時預設允許寫入
                                } else {
                                    // 如果有活動警告，則節點已處於警告狀態
                                    const hasActiveWarning = results.length > 0;
                                    console.log(`節點${nodeNumber}狀態檢查: ${hasActiveWarning ? '已有活動警告' : '無活動警告'}`);
                                    resolve(hasActiveWarning);
                                }
                            }
                        );
                    });
                } catch (error) {
                    console.error(`檢查節點${nodeNumber}狀態時出錯:`, error);
                    return false; // 出錯時預設允許寫入
                }
            };
            
            (async () => {
                let shouldSaveToDatabase = true;
                let insertedId = null;
                
                // 檢查是否為節點1警告
                if (warningMessage.includes('節點1') || 
                    warningMessage.toLowerCase().includes('node1') ||
                    messageStr.includes('WARNING:1')) {
                    const node1HasWarning = await checkNodeStatus(1);
                    if (node1HasWarning) {
                        console.log('節點1已處於警告狀態（紅色或藍色），不將警告寫入資料庫');
                        shouldSaveToDatabase = false;
                    }
                }
                
                // 檢查是否為節點2警告
                if (warningMessage.includes('節點2') || 
                    warningMessage.toLowerCase().includes('node2') ||
                    messageStr.includes('WARNING:2')) {
                    const node2HasWarning = await checkNodeStatus(2);
                    if (node2HasWarning) {
                        console.log('節點2已處於警告狀態（紅色或藍色），不將警告寫入資料庫');
                        shouldSaveToDatabase = false;
                    }
                }
                
                // 只有在需要時才寫入資料庫
                if (shouldSaveToDatabase) {
                    // 儲存警告訊息到資料庫
                    const query = 'INSERT INTO warning_history (warning_message, status) VALUES (?, "pending")';
                    db.query(query, [warningMessage], async (err, results) => {
                        if (err) {
                            console.error('警告訊息儲存失敗:', err);
                        } else {
                            console.log('警告訊息已儲存到資料庫');
                            insertedId = results.insertId;
                            
                            // 更新節點的 last_update 時間（避免被判定為斷聯）
                            // nodeId 格式為數字，需轉換為兩位數字符串
                            const nodeIdStr = String(nodeId).padStart(2, '0');
                            try {
                                await updateNodeLastUpdate(nodeIdStr);
                            } catch (updateErr) {
                                console.error('更新節點last_update失敗（但警告訊息已記錄）:', updateErr);
                            }
                            
                            // 廣播警告訊息給所有連接的客戶端，帶上ID
                            const warningData = JSON.stringify({
                                type: 'Warning',
                                id: insertedId,
                                message: `#${insertedId} ${warningMessage}`,
                                timestamp: new Date().toISOString()
                            });
                            let sentCount = 0;
                            clients.forEach(client => {
                                if (client.readyState === WebSocket.OPEN) {
                                    try {
                                        client.send(warningData);
                                        sentCount++;
                                    } catch (error) {
                                        console.error('發送警告訊息失敗:', error);
                                    }
                                }
                            });
                            console.log(`警告訊息發送完成，成功發送到 ${sentCount} 個客戶端`);
                        }
                    });
                } else {
                    // 不寫入資料庫時，仍然廣播（但無ID）
                    const warningData = JSON.stringify({
                        type: 'Warning',
                        id: null,
                        message: warningMessage,
                        timestamp: new Date().toISOString()
                    });
                    let sentCount = 0;
                    clients.forEach(client => {
                        if (client.readyState === WebSocket.OPEN) {
                            try {
                                client.send(warningData);
                                sentCount++;
                            } catch (error) {
                                console.error('發送警告訊息失敗:', error);
                            }
                        }
                    });
                    console.log(`警告訊息發送完成，成功發送到 ${sentCount} 個客戶端`);
                }
            })();
        }
    } catch (error) {
        console.error('處理 MQTT 訊息時發生錯誤:', error);
    }
});

// ==================== 感測器數據 API 端點 ====================

// 獲取所有節點的最新感測器數據
app.get('/api/sensors', (req, res) => {
    const query = 'SELECT * FROM sensor_data ORDER BY node_id';
    db.query(query, (err, results) => {
        if (err) {
            console.error('獲取感測器數據失敗:', err);
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        res.json(results);
    });
});

// 獲取特定節點的最新感測器數據
app.get('/api/sensors/node/:nodeId', (req, res) => {
    const { nodeId } = req.params;
    const query = 'SELECT * FROM sensor_data WHERE node_id = ?';
    db.query(query, [nodeId], (err, results) => {
        if (err) {
            console.error('獲取節點感測器數據失敗:', err);
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        if (results.length === 0) {
            return res.status(404).json({ error: '找不到該節點的數據' });
        }
        res.json(results[0]);
    });
});

// 獲取節點連接狀態（檢查是否斷聯）
app.get('/api/sensors/status', (req, res) => {
    // 先從資料庫獲取斷聯閾值設定
    const settingQuery = "SELECT setting_value FROM system_settings WHERE setting_key = 'disconnect_threshold_seconds'";
    
    db.query(settingQuery, (err, settingResults) => {
        let DISCONNECT_THRESHOLD = 300000; // 預設5分鐘（毫秒）
        
        if (!err && settingResults && settingResults.length > 0) {
            // 將秒數轉換為毫秒
            DISCONNECT_THRESHOLD = parseInt(settingResults[0].setting_value) * 1000;
        }
        
        const query = 'SELECT node_id, last_update FROM sensor_data';
        db.query(query, (err, results) => {
            if (err) {
                console.error('獲取節點狀態失敗:', err);
                return res.status(500).json({ error: '資料獲取失敗' });
            }
            
            const now = new Date();
            const nodeStatus = {};
            
            results.forEach(row => {
                const lastUpdate = new Date(row.last_update);
                const timeDiff = now - lastUpdate;
                const isConnected = timeDiff < DISCONNECT_THRESHOLD;
                
                nodeStatus[row.node_id] = {
                    node_id: row.node_id,
                    last_update: lastUpdate,
                    time_since_update: timeDiff,
                    is_connected: isConnected,
                    status: isConnected ? 'connected' : 'disconnected',
                    threshold_used: DISCONNECT_THRESHOLD
                };
            });
            
            res.json(nodeStatus);
        });
    });
});

// 獲取感測器歷史數據
app.get('/api/sensors/history', (req, res) => {
    const { nodeId, startDate, endDate, limit } = req.query;
    
    let query = 'SELECT * FROM sensor_history WHERE 1=1';
    const params = [];
    
    // 添加節點ID過濾
    if (nodeId) {
        query += ' AND node_id = ?';
        params.push(nodeId);
    }
    
    // 添加日期範圍過濾
    if (startDate) {
        query += ' AND timestamp >= ?';
        params.push(new Date(startDate));
    }
    
    if (endDate) {
        query += ' AND timestamp <= ?';
        const endDateTime = new Date(endDate);
        endDateTime.setHours(23, 59, 59, 999);
        params.push(endDateTime);
    }
    
    // 按時間戳排序並限制結果數量
    query += ' ORDER BY timestamp DESC';
    
    if (limit) {
        query += ' LIMIT ?';
        params.push(parseInt(limit));
    } else {
        query += ' LIMIT 100'; // 預設最多100筆
    }
    
    db.query(query, params, (err, results) => {
        if (err) {
            console.error('獲取感測器歷史數據失敗:', err);
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        res.json(results);
    });
});

// 設置 API 路由來獲取特定感測器數據
app.get('/api/sensors/:sensor_name', (req, res) => {
    const sensorName = req.params.sensor_name;
    const query = 'SELECT * FROM sensor_data WHERE sensor_name = ?';
    db.query(query, [sensorName], (err, results) => {
        if (err) {
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        if (results.length === 0) {
            return res.status(404).json({ error: '感測器未找到' });
        }
        res.json(results[0]);
    });
});

// 設置 API 路由來獲取感測器的歷史數據
app.get('/api/sensors/history/:sensor_name', (req, res) => {
    const sensorName = req.params.sensor_name;
    const { startDate, endDate } = req.query; // 從查詢參數中獲取日期範圍
    
    // 根據感測器名稱確定對應的歷史數據表
    let historyTable = '';

    switch (sensorName) {
        case 'Temperature Sensor':
            historyTable = 'temperature_sensor_history';
            break;
        case 'Humidity Sensor':
            historyTable = 'humidity_sensor_history';
            break;
        case 'Negative Ion Sensor':
            historyTable = 'negative_ion_sensor_history';
            break;
        case 'PM2.5 Sensor':
            historyTable = 'pm25_sensor_history';
            break;
        default:
            return res.status(404).json({ error: '未知的感測器' });
    }

    // 構建基本查詢
    let query = `SELECT * FROM ${historyTable} WHERE 1=1`;
    const params = [];
    
    // 添加日期範圍過濾
    if (startDate) {
        query += ' AND timestamp >= ?';
        params.push(new Date(startDate));
    }
    
    if (endDate) {
        query += ' AND timestamp <= ?';
        const endDateTime = new Date(endDate);
        endDateTime.setHours(23, 59, 59, 999); // 設置為當天結束時間
        params.push(endDateTime);
    }
    
    // 限制查詢結果並按時間戳排序
    query += ' ORDER BY timestamp DESC LIMIT 100'; // 獲取最近 100 筆歷史紀錄
    
    // 執行查詢
    db.query(query, params, (err, results) => {
        if (err) {
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        res.json(results);
    });
});

// 設置 API 路由來更新特定感測器數據
app.post('/api/sensors/:sensor_name', (req, res) => {
    const sensorName = req.params.sensor_name;
    const { sensor_value, unit } = req.body; // 獲取請求主體中的數據

    // 驗證必要的數據是否存在
    if (sensor_value === undefined || unit === undefined) {
        return res.status(400).json({ error: '缺少必要的數據' });
    }

    // 更新 MySQL 中對應感測器的數據
    const updateQuery = `
        INSERT INTO sensor_data (sensor_name, sensor_value, unit)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE sensor_value = VALUES(sensor_value), last_update = CURRENT_TIMESTAMP;
    `;
    db.query(updateQuery, [sensorName, sensor_value, unit], (err, results) => {
        if (err) {
            console.error('數據更新失敗:', err);
            return res.status(500).json({ error: '數據更新失敗' });
        }
        res.json({ message: `感測器 ${sensorName} 數據已更新` });
    });
});

// 設置 API 路由來刪除特定感測器數據
app.delete('/api/sensors/:sensor_name', (req, res) => {
    const sensorName = req.params.sensor_name;
    const deleteQuery = 'DELETE FROM sensor_data WHERE sensor_name = ?';
    
    db.query(deleteQuery, [sensorName], (err, results) => {
        if (err) {
            return res.status(500).json({ error: '資料刪除失敗' });
        }
        res.json({ message: `感測器 ${sensorName} 已被刪除` });
    });
});

// 刪除警告記錄
app.delete('/api/warnings/:id', (req, res) => {
    const { id } = req.params;
    const deleteQuery = 'DELETE FROM warning_history WHERE id = ?';
    
    db.query(deleteQuery, [id], (err, results) => {
        if (err) {
            return res.status(500).json({ error: '刪除失敗' });
        }
        res.json({ message: `警告記錄 ${id} 已被刪除` });
    });
});

// ============ 時間排程管理 API ============

// 取得所有節點的時間排程設定
app.get('/api/schedules', (req, res) => {
    const query = 'SELECT * FROM node_schedules ORDER BY node_id';
    db.query(query, (err, results) => {
        if (err) {
            console.error('取得時間排程失敗:', err);
            return res.status(500).json({ error: '取得時間排程失敗' });
        }
        res.json(results);
    });
});

// 取得特定節點的時間排程設定
app.get('/api/schedules/:nodeId', (req, res) => {
    const { nodeId } = req.params;
    const query = 'SELECT * FROM node_schedules WHERE node_id = ?';
    db.query(query, [nodeId], (err, results) => {
        if (err) {
            console.error('取得節點時間排程失敗:', err);
            return res.status(500).json({ error: '取得節點時間排程失敗' });
        }
        
        if (results.length === 0) {
            return res.status(404).json({ error: '找不到指定節點的時間排程' });
        }
        
        res.json(results[0]);
    });
});

// 新增或更新節點的時間排程設定
app.post('/api/schedules', (req, res) => {
    const { node_id, node_name, start_time, end_time, is_enabled, is_all_day } = req.body;
    
    // 驗證必要欄位
    if (!node_id || !node_name || !start_time || !end_time) {
        return res.status(400).json({ error: '缺少必要的欄位 (node_id, node_name, start_time, end_time)' });
    }
    
    // 驗證時間格式 (HH:MM:SS 或 HH:MM)
    const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/;
    if (!timeRegex.test(start_time) || !timeRegex.test(end_time)) {
        return res.status(400).json({ error: '時間格式錯誤，請使用 HH:MM 或 HH:MM:SS 格式' });
    }
    
    // 確保時間是 HH:MM:SS 格式
    const formatTime = (time) => {
        return time.length === 5 ? time + ':00' : time;
    };
    
    const formattedStartTime = formatTime(start_time);
    const formattedEndTime = formatTime(end_time);
    const enabled = is_enabled !== undefined ? is_enabled : true;
    const allDay = is_all_day !== undefined ? is_all_day : false;
    
    const query = `
        INSERT INTO node_schedules (node_id, node_name, start_time, end_time, is_enabled, is_all_day)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
            node_name = VALUES(node_name),
            start_time = VALUES(start_time),
            end_time = VALUES(end_time),
            is_enabled = VALUES(is_enabled),
            is_all_day = VALUES(is_all_day),
            updated_at = CURRENT_TIMESTAMP
    `;
    
    db.query(query, [node_id, node_name, formattedStartTime, formattedEndTime, enabled, allDay], (err, results) => {
        if (err) {
            console.error('儲存時間排程失敗:', err);
            return res.status(500).json({ error: '儲存時間排程失敗' });
        }
        
        const action = results.affectedRows === 1 ? '新增' : '更新';
        console.log(`節點${node_id}的時間排程已${action}，全天模式: ${allDay}`);
        
        res.json({
            message: `節點${node_id}的時間排程已${action}`,
            schedule: {
                node_id,
                node_name,
                start_time: formattedStartTime,
                end_time: formattedEndTime,
                is_enabled: enabled,
                is_all_day: allDay
            }
        });
    });
});

// 更新節點時間排程的啟用狀態
app.put('/api/schedules/:nodeId/status', (req, res) => {
    const { nodeId } = req.params;
    const { is_enabled } = req.body;
    
    if (is_enabled === undefined) {
        return res.status(400).json({ error: '缺少 is_enabled 欄位' });
    }
    
    const query = 'UPDATE node_schedules SET is_enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE node_id = ?';
    
    db.query(query, [is_enabled, nodeId], (err, results) => {
        if (err) {
            console.error('更新時間排程狀態失敗:', err);
            return res.status(500).json({ error: '更新時間排程狀態失敗' });
        }
        
        if (results.affectedRows === 0) {
            return res.status(404).json({ error: '找不到指定的節點時間排程' });
        }
        
        console.log(`節點${nodeId}的時間排程狀態已更新為: ${is_enabled ? '啟用' : '停用'}`);
        
        res.json({
            message: `節點${nodeId}的時間排程狀態已更新`,
            node_id: nodeId,
            is_enabled: is_enabled
        });
    });
});

// 刪除節點的時間排程設定
app.delete('/api/schedules/:nodeId', (req, res) => {
    const { nodeId } = req.params;
    const query = 'DELETE FROM node_schedules WHERE node_id = ?';
    
    db.query(query, [nodeId], (err, results) => {
        if (err) {
            console.error('刪除時間排程失敗:', err);
            return res.status(500).json({ error: '刪除時間排程失敗' });
        }
        
        if (results.affectedRows === 0) {
            return res.status(404).json({ error: '找不到指定的節點時間排程' });
        }
        
        console.log(`節點${nodeId}的時間排程已刪除`);
        res.json({ message: `節點${nodeId}的時間排程已刪除` });
    });
});

// 檢查節點當前是否在時間排程範圍內
app.get('/api/schedules/:nodeId/status', async (req, res) => {
    const { nodeId } = req.params;
    
    try {
        const isActive = await isNodeScheduleActive(parseInt(nodeId));
        
        // 取得當前台北時間
        const now = new Date();
        const taipeiTime = new Date(now.toLocaleString("en-US", {timeZone: "Asia/Taipei"}));
        
        res.json({
            node_id: parseInt(nodeId),
            is_schedule_active: isActive,
            current_taipei_time: taipeiTime.toLocaleString('zh-TW', {
                timeZone: 'Asia/Taipei',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            }),
            message: isActive ? '節點目前在允許時間範圍內' : '節點目前不在允許時間範圍內'
        });
    } catch (error) {
        console.error('檢查節點時間排程狀態失敗:', error);
        res.status(500).json({ error: '檢查節點時間排程狀態失敗' });
    }
});

// ============ 以下是原有的警告管理 API ============

// 獲取活動中的警告（未完成的警告）- 要放在 /api/warnings/:id 之前
app.get('/api/warnings/active', (req, res) => {
    const query = 'SELECT * FROM warning_history WHERE status != "completed" ORDER BY timestamp DESC';
    db.query(query, (err, results) => {
        if (err) {
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        res.json(results);
    });
});

// 添加 API 路由來獲取日期範圍內的歷史警告記錄 - 要放在 /api/warnings/:id 之前
app.get('/api/warnings/history', (req, res) => {
    const { startDate, endDate, status } = req.query;
    
    // 構建基本查詢
    let query = 'SELECT * FROM warning_history WHERE 1=1';
    const params = [];
    
    // 添加日期範圍過濾
    if (startDate) {
        query += ' AND timestamp >= ?';
        params.push(new Date(startDate));
    }
    
    if (endDate) {
        query += ' AND timestamp <= ?';
        const endDateTime = new Date(endDate);
        endDateTime.setHours(23, 59, 59, 999); // 設置為當天結束時間
        params.push(endDateTime);
    }
    
    // 添加狀態過濾
    if (status && ['pending', 'processing', 'completed'].includes(status)) {
        query += ' AND status = ?';
        params.push(status);
    }
    
    // 按時間戳排序
    query += ' ORDER BY timestamp DESC';
    
    // 執行查詢
    db.query(query, params, (err, results) => {
        if (err) {
            console.error('獲取歷史警告失敗:', err);
            return res.status(500).json({ error: '獲取歷史警告失敗' });
        }
        res.json(results);
    });
});

// 一般警告查詢，獲取所有警告記錄
app.get('/api/warnings', (req, res) => {
    const query = 'SELECT * FROM warning_history ORDER BY timestamp DESC';
    db.query(query, (err, results) => {
        if (err) {
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        res.json(results);
    });
});

// 獲取單個特定ID的警告記錄
app.get('/api/warnings/:id', (req, res) => {
    const { id } = req.params;
    const query = 'SELECT * FROM warning_history WHERE id = ?';
    db.query(query, [id], (err, results) => {
        if (err) {
            return res.status(500).json({ error: '資料獲取失敗' });
        }
        
        if (results.length === 0) {
            return res.status(404).json({ error: '找不到指定的警告記錄' });
        }
        
        res.json(results[0]);
    });
});

// 修改警告狀態更新路由
app.put('/api/warnings/:id/status', (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    
    console.log('收到狀態更新請求:', { id, status }); // 調試日誌
    
    // 驗證狀態值是否有效
    if (!['pending', 'processing', 'completed'].includes(status)) {
        return res.status(400).json({ error: '無效的狀態值' });
    }
    
    // 更新警告狀態
    const query = 'UPDATE warning_history SET status = ? WHERE id = ?';
    db.query(query, [status, id], (err, results) => {
        if (err) {
            console.error('狀態更新失敗:', err);
            return res.status(500).json({ error: '狀態更新失敗: ' + err.message });
        }
        
        // 檢查是否有記錄被更新
        if (results.affectedRows === 0) {
            return res.status(404).json({ error: '找不到指定的警告記錄' });
        }
        
        console.log('狀態更新成功:', { id, status, results }); // 調試日誌
        res.json({ 
            message: '狀態已更新',
            id,
            status,
            timestamp: new Date()
        });
    });
});

// 環境部 API 金鑰 - 請替換為您自己的API金鑰
const EPA_API_KEY = 'cbbd74c4-b9eb-4c29-87d2-52e29a36e4a1';

// 環境部空氣品質 API 代理
app.get('/api/air-quality', (req, res) => {
    // 使用常用的空氣品質測項資料端點（含 PM2.5 等數據）
    const apiUrl = `https://data.moenv.gov.tw/api/v2/aqx_p_432?offset=0&limit=1000&api_key=${EPA_API_KEY}&format=json`;
    
    console.log('請求環境部 API:', apiUrl);
    
    https.get(apiUrl, (apiResponse) => {
        let data = '';
        
        apiResponse.on('data', (chunk) => {
            data += chunk;
        });
        
        apiResponse.on('end', () => {
            try {
                const parsedData = JSON.parse(data);
                
                // 檢查返回的數據結構
                if (parsedData && parsedData.records && parsedData.records.length > 0) {
                    const sample = parsedData.records[0];
                    console.log('環境部 API 返回數據範例:');
                    console.log('- 測站名稱:', sample.sitename);
                    console.log('- 縣市:', sample.county);
                    console.log('- PM2.5 相關欄位:');
                    
                    // 檢查可能的 PM2.5 欄位
                    const possiblePM25Fields = ['pm2_5', 'PM2.5', 'pm25', 'PM25', 'pm2_5_avg', 'pm25_avg'];
                    possiblePM25Fields.forEach(field => {
                        if (field in sample) {
                            console.log(`  - ${field}: ${sample[field]}`);
                        }
                    });
                }
                
                res.json(parsedData);
            } catch (error) {
                console.error('解析環境部 API 返回數據失敗:', error);
                // 不使用模擬數據，而是發送錯誤回應
                if (!res.headersSent) {
                    res.status(500).json({ error: '無法解析環境部 API 數據' });
                }
            }
        });
    }).on('error', (error) => {
        console.error('環境部 API 請求失敗:', error);
        // 不使用模擬數據，而是發送錯誤回應
        if (!res.headersSent) {
            res.status(503).json({ 
                error: '無法連接到環境部 API',
                message: error.message,
                code: error.code
            });
        }
    });
});

// 中央氣象署 API 代理
app.get('/api/weather', (req, res) => {
    // 氣象署API金鑰
    const CWA_API_KEY = 'CWA-D7C417EE-342C-43F8-A6D1-BF9E0167DDAB';
    
    // 獲取查詢參數
    const locationName = req.query.locationName || '鹿谷';
    const elementName = req.query.elementName || 'TEMP,HUMD';
    
    // 構建氣象署API URL
    const apiUrl = `https://opendata.cwb.gov.tw/api/v1/rest/datastore/O-A0001-001?Authorization=${CWA_API_KEY}&locationName=${encodeURIComponent(locationName)}&elementName=${encodeURIComponent(elementName)}`;
    
    console.log('請求中央氣象署 API:', apiUrl);
    
    // 設置請求選項，添加用戶代理和其他標頭
    const options = {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json',
            'Accept-Language': 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7'
        }
    };
    
    https.get(apiUrl, options, (apiResponse) => {
        let data = '';
        
        apiResponse.on('data', (chunk) => {
            data += chunk;
        });
        
        apiResponse.on('end', () => {
            try {
                const parsedData = JSON.parse(data);
                
                // 檢查是否成功
                if (!parsedData.success) {
                    console.error('中央氣象署 API 返回錯誤:', parsedData);
                    return res.status(500).json({ 
                        error: '中央氣象署 API 返回錯誤',
                        message: parsedData.message || '未知錯誤'
                    });
    }
    
                // 檢查返回的數據結構
                if (parsedData && parsedData.records && parsedData.records.location && parsedData.records.location.length > 0) {
                    const sample = parsedData.records.location[0];
                    console.log('中央氣象署 API 返回數據範例:');
                    console.log('- 測站名稱:', sample.locationName);
                    console.log('- 觀測時間:', sample.time?.obsTime);
                    
                    // 輸出溫度和濕度數據
                    const tempElement = sample.weatherElement.find(element => element.elementName === 'TEMP');
                    const humdElement = sample.weatherElement.find(element => element.elementName === 'HUMD');
                    
                    if (tempElement) {
                        console.log('- 溫度:', tempElement.elementValue, '°C');
    }
    
                    if (humdElement) {
                        console.log('- 相對濕度:', parseFloat(humdElement.elementValue) * 100, '%');
                    }
                } else {
                    console.log('找不到任何測站數據');
                    
                    // 提供更多診斷信息
                    if (parsedData && parsedData.records && (!parsedData.records.location || parsedData.records.location.length === 0)) {
                        console.log('API返回了有效響應，但沒有找到任何符合條件的測站');
                        
                        // 嘗試取得可用的測站列表
                        if (parsedData.records.locations && parsedData.records.locations.length > 0) {
                            console.log('可用的測站有:');
                            parsedData.records.locations.forEach(loc => {
                                console.log(`- ${loc.locationName}`);
                            });
                        }
                    }
                }
                
                res.json(parsedData);
            } catch (error) {
                console.error('解析中央氣象署 API 返回數據失敗:', error);
                if (!res.headersSent) {
                    res.status(500).json({ error: '無法解析中央氣象署 API 數據' });
        }
            }
        });
    }).on('error', (error) => {
        console.error('中央氣象署 API 請求失敗:', error);
        if (!res.headersSent) {
            res.status(503).json({ 
                error: '無法連接到中央氣象署 API',
                message: error.message,
                code: error.code
            });
        }
    });
});

// 環境部空氣品質歷史數據 API 代理
app.get('/api/air-quality/history', (req, res) => {
    // 暫時停用環境部空氣品質歷史數據API功能
    res.json({
        status: 'disabled',
        message: '空氣品質歷史數據功能暫時停用',
        total: 0,
        records: []
    });
});

// ==================== 求救請求 API 端點 ====================

// 獲取待處理的求救請求（包含未處理和處理中）
app.get('/api/rescue/pending', (req, res) => {
    const query = `
        SELECT 
            id, type, location, status, notes,
            request_time,
            created_at,
            DATE_FORMAT(request_time, '%Y/%m/%d %H:%i:%s') as formatted_request_time,
            DATE_FORMAT(created_at, '%Y/%m/%d %H:%i:%s') as formatted_created_at
        FROM rescue_requests 
        WHERE status IN ("pending", "processing") 
        ORDER BY created_at ASC
    `;
    
    db.query(query, (err, results) => {
        if (err) {
            console.error('獲取待處理求救請求失敗:', err);
            return res.status(500).json({ error: '獲取求救請求失敗' });
        }
        res.json(results);
    });
});

// 獲取所有求救紀錄歷史
app.get('/api/rescue/history', (req, res) => {
    const { startDate, endDate, status } = req.query;
    
    let query = `
        SELECT 
            id, type, location, status, notes,
            request_time,
            created_at,
            DATE_FORMAT(request_time, '%Y/%m/%d %H:%i:%s') as formatted_request_time,
            DATE_FORMAT(created_at, '%Y/%m/%d %H:%i:%s') as formatted_created_at
        FROM rescue_requests 
        WHERE 1=1
    `;
    const params = [];
    
    if (startDate) {
        query += ' AND DATE(created_at) >= ?';
        params.push(startDate);
    }
    
    if (endDate) {
        query += ' AND DATE(created_at) <= ?';
        params.push(endDate);
    }
    
    if (status) {
        query += ' AND status = ?';
        params.push(status);
    }
    
    query += ' ORDER BY created_at DESC';
    
    db.query(query, params, (err, results) => {
        if (err) {
            console.error('獲取求救紀錄歷史失敗:', err);
            return res.status(500).json({ error: '獲取求救紀錄歷史失敗' });
        }
        res.json(results);
    });
});

// 更新求救請求狀態
app.put('/api/rescue/:id/status', (req, res) => {
    const rescueId = req.params.id;
    const { status, notes } = req.body;
    
    if (!['pending', 'processing', 'completed'].includes(status)) {
        return res.status(400).json({ error: '無效的狀態值' });
    }
    
    const query = 'UPDATE rescue_requests SET status = ?, notes = ? WHERE id = ?';
    
    db.query(query, [status, notes || null, rescueId], (err, results) => {
        if (err) {
            console.error('更新求救請求狀態失敗:', err);
            return res.status(500).json({ error: '更新狀態失敗' });
        }
        
        if (results.affectedRows === 0) {
            return res.status(404).json({ error: '找不到指定的求救請求' });
        }
        
        res.json({ message: '狀態更新成功' });
    });
});

// 刪除求救請求
app.delete('/api/rescue/:id', (req, res) => {
    const rescueId = req.params.id;
    
    const query = 'DELETE FROM rescue_requests WHERE id = ?';
    
    db.query(query, [rescueId], (err, results) => {
        if (err) {
            console.error('刪除求救請求失敗:', err);
            return res.status(500).json({ error: '刪除失敗' });
        }
        
        if (results.affectedRows === 0) {
            return res.status(404).json({ error: '找不到指定的求救請求' });
        }
        
        res.json({ message: '刪除成功' });
    });
});

// ==================== 系統設定 API 端點 ====================

// 獲取所有系統設定
app.get('/api/settings', (req, res) => {
    const query = 'SELECT * FROM system_settings ORDER BY setting_key';
    
    db.query(query, (err, results) => {
        if (err) {
            console.error('獲取系統設定失敗:', err);
            return res.status(500).json({ error: '獲取系統設定失敗' });
        }
        
        // 將結果轉換為更友好的格式
        const settings = {};
        results.forEach(row => {
            let value = row.setting_value;
            
            // 根據類型轉換值
            if (row.setting_type === 'number') {
                value = parseFloat(value);
            } else if (row.setting_type === 'boolean') {
                value = value === 'true' || value === '1';
            } else if (row.setting_type === 'json') {
                try {
                    value = JSON.parse(value);
                } catch (e) {
                    console.error('JSON解析失敗:', e);
                }
            }
            
            settings[row.setting_key] = {
                value: value,
                type: row.setting_type,
                description: row.description
            };
        });
        
        res.json(settings);
    });
});

// 獲取特定系統設定
app.get('/api/settings/:key', (req, res) => {
    const { key } = req.params;
    const query = 'SELECT * FROM system_settings WHERE setting_key = ?';
    
    db.query(query, [key], (err, results) => {
        if (err) {
            console.error('獲取系統設定失敗:', err);
            return res.status(500).json({ error: '獲取系統設定失敗' });
        }
        
        if (results.length === 0) {
            return res.status(404).json({ error: '找不到指定的設定' });
        }
        
        const row = results[0];
        let value = row.setting_value;
        
        // 根據類型轉換值
        if (row.setting_type === 'number') {
            value = parseFloat(value);
        } else if (row.setting_type === 'boolean') {
            value = value === 'true' || value === '1';
        } else if (row.setting_type === 'json') {
            try {
                value = JSON.parse(value);
            } catch (e) {
                console.error('JSON解析失敗:', e);
            }
        }
        
        res.json({
            key: row.setting_key,
            value: value,
            type: row.setting_type,
            description: row.description
        });
    });
});

// 更新系統設定
app.put('/api/settings/:key', (req, res) => {
    const { key } = req.params;
    const { value } = req.body;
    
    if (value === undefined) {
        return res.status(400).json({ error: '缺少 value 欄位' });
    }
    
    // 先檢查設定是否存在
    const checkQuery = 'SELECT * FROM system_settings WHERE setting_key = ?';
    
    db.query(checkQuery, [key], (err, results) => {
        if (err) {
            console.error('檢查系統設定失敗:', err);
            return res.status(500).json({ error: '檢查系統設定失敗' });
        }
        
        if (results.length === 0) {
            return res.status(404).json({ error: '找不到指定的設定' });
        }
        
        const setting = results[0];
        let valueToSave = value;
        
        // 根據類型轉換和驗證值
        if (setting.setting_type === 'number') {
            valueToSave = parseFloat(value);
            if (isNaN(valueToSave)) {
                return res.status(400).json({ error: '數值格式錯誤' });
            }
            valueToSave = valueToSave.toString();
        } else if (setting.setting_type === 'boolean') {
            valueToSave = value ? '1' : '0';
        } else if (setting.setting_type === 'json') {
            try {
                valueToSave = JSON.stringify(value);
            } catch (e) {
                return res.status(400).json({ error: 'JSON格式錯誤' });
            }
        } else {
            valueToSave = value.toString();
        }
        
        // 更新設定
        const updateQuery = 'UPDATE system_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?';
        
        db.query(updateQuery, [valueToSave, key], (err, results) => {
            if (err) {
                console.error('更新系統設定失敗:', err);
                return res.status(500).json({ error: '更新系統設定失敗' });
            }
            
            console.log(`系統設定 ${key} 已更新為: ${valueToSave}`);
            
            // 如果更新的是斷聯閾值，同時更新另一個相關設定
            if (key === 'disconnect_threshold_minutes') {
                const seconds = Math.round(parseFloat(value) * 60);
                const updateSecondsQuery = 'UPDATE system_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?';
                db.query(updateSecondsQuery, [seconds.toString(), 'disconnect_threshold_seconds'], (err) => {
                    if (err) {
                        console.error('同步更新秒數設定失敗:', err);
                    }
                });
            } else if (key === 'disconnect_threshold_seconds') {
                const minutes = parseFloat(value) / 60;
                const updateMinutesQuery = 'UPDATE system_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?';
                db.query(updateMinutesQuery, [minutes.toFixed(2), 'disconnect_threshold_minutes'], (err) => {
                    if (err) {
                        console.error('同步更新分鐘數設定失敗:', err);
                    }
                });
            }
            
            res.json({
                message: '設定更新成功',
                key: key,
                value: value
            });
        });
    });
});
