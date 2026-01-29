-- ============================================
-- 森林守護者系統 - 預設數據
-- ============================================

USE forest_guardian;
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

-- ============================================
-- 1. 預設管理員帳號
-- ============================================
-- 密碼：admin123 (請在生產環境中更改！)
-- 注意：這是明文密碼的簡單範例，實際應用中應使用加密
INSERT INTO users (username, password, email) VALUES 
('admin', 'admin123', 'admin@forest-guardian.com')
ON DUPLICATE KEY UPDATE username=username;

-- ============================================
-- 2. 節點排程預設值
-- ============================================
INSERT INTO node_schedules (node_id, node_name, start_time, end_time, is_all_day, is_enabled) VALUES 
(1, '節點1', '17:00:00', '08:00:00', true, true),
(2, '節點2', '17:00:00', '08:00:00', true, true),
(3, '節點3', '17:00:00', '08:00:00', true, true)
ON DUPLICATE KEY UPDATE 
    node_name=VALUES(node_name),
    start_time=VALUES(start_time),
    end_time=VALUES(end_time),
    is_all_day=VALUES(is_all_day),
    is_enabled=VALUES(is_enabled);

-- ============================================
-- 3. 系統設定預設值
-- ============================================
INSERT INTO system_settings (setting_key, setting_value, setting_type, description) VALUES 
('disconnect_threshold', '5', 'number', '節點斷聯判定標準（分鐘）'),
('rescue_dedupe_seconds', '15', 'number', '求救訊息防重複間隔（秒）'),
('warning_auto_close', 'false', 'boolean', '警告訊息是否自動關閉'),
('sensor_update_interval', '60', 'number', '感測器數據更新間隔（秒）'),
('epa_api_station', '桃園', 'string', '環境部 API 查詢的測站名稱'),
('epa_api_cache_duration', '600', 'number', 'EPA API 緩存時間（秒）')
ON DUPLICATE KEY UPDATE 
    setting_value=VALUES(setting_value),
    setting_type=VALUES(setting_type),
    description=VALUES(description);

-- ============================================
-- 4. 感測器數據初始化（使用正確的 node_id 格式：01, 02, 03）
-- ============================================
INSERT INTO sensor_data (node_id, temperature, humidity, pm25, battery, last_update, sensor_timestamp) VALUES 
('01', NULL, NULL, NULL, NULL, NOW(), NULL),
('02', NULL, NULL, NULL, NULL, NOW(), NULL),
('03', NULL, NULL, NULL, NULL, NOW(), NULL)
ON DUPLICATE KEY UPDATE 
    last_update=NOW();

-- ============================================
-- 完成訊息
-- ============================================
SELECT '資料庫初始化完成！' AS Status;
SELECT CONCAT('共建立 ', COUNT(*), ' 個資料表') AS TableCount FROM information_schema.tables WHERE table_schema = 'forest_guardian';

