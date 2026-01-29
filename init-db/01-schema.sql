-- ============================================
-- 森林守護者系統 - 資料庫初始化腳本
-- ============================================

-- 設定編碼
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

-- 創建資料庫（如果不存在）
CREATE DATABASE IF NOT EXISTS forest_guardian 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE forest_guardian;
SET NAMES utf8mb4;

-- ============================================
-- 1. 感測器數據表
-- ============================================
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
    last_update DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最後更新時間（任何活動）',
    sensor_timestamp DATETIME DEFAULT NULL COMMENT '感測器數據最後更新時間（僅感測器數據）',
    INDEX idx_last_update (last_update),
    INDEX idx_sensor_timestamp (sensor_timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 2. 警告訊息表
-- ============================================
CREATE TABLE IF NOT EXISTS warnings (
    id INT AUTO_INCREMENT PRIMARY KEY COMMENT '警告ID',
    message TEXT NOT NULL COMMENT '警告訊息內容',
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '警告時間',
    status ENUM('active', 'completed', 'cancelled') DEFAULT 'active' COMMENT '警告狀態',
    INDEX idx_timestamp (timestamp),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 3. 求救請求表
-- ============================================
CREATE TABLE IF NOT EXISTS rescue_requests (
    id INT AUTO_INCREMENT PRIMARY KEY COMMENT '求救ID',
    type VARCHAR(50) DEFAULT 'rescue' COMMENT '求救類型',
    location VARCHAR(255) DEFAULT NULL COMMENT '求救位置',
    latitude DECIMAL(10,8) DEFAULT NULL COMMENT '緯度',
    longitude DECIMAL(11,8) DEFAULT NULL COMMENT '經度',
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '求救時間（保留相容性）',
    request_time DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '求救請求時間',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '記錄建立時間',
    status ENUM('pending', 'processing', 'completed', 'cancelled') DEFAULT 'pending' COMMENT '求救狀態',
    message TEXT DEFAULT NULL COMMENT '求救訊息',
    notes TEXT DEFAULT NULL COMMENT '備註',
    INDEX idx_timestamp (timestamp),
    INDEX idx_request_time (request_time),
    INDEX idx_created_at (created_at),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 4. 用戶表
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY COMMENT '用戶ID',
    username VARCHAR(50) NOT NULL UNIQUE COMMENT '用戶名',
    password VARCHAR(255) NOT NULL COMMENT '密碼（已加密）',
    email VARCHAR(100) DEFAULT NULL COMMENT '電子郵件',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '創建時間',
    last_login DATETIME DEFAULT NULL COMMENT '最後登入時間',
    INDEX idx_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 5. 節點排程表
-- ============================================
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

-- ============================================
-- 6. 系統設定表
-- ============================================
CREATE TABLE IF NOT EXISTS system_settings (
    setting_key VARCHAR(100) NOT NULL PRIMARY KEY COMMENT '設定鍵',
    setting_value TEXT NOT NULL COMMENT '設定值',
    setting_type VARCHAR(20) DEFAULT 'string' COMMENT '設定類型 (string, number, boolean)',
    description TEXT DEFAULT NULL COMMENT '設定說明',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新時間'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 7. 歷史記錄表（感測器數據）
-- ============================================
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

-- ============================================
-- 8. 警告歷史記錄表
-- ============================================
CREATE TABLE IF NOT EXISTS warning_history (
    id INT AUTO_INCREMENT PRIMARY KEY COMMENT '警告ID',
    warning_type VARCHAR(50) DEFAULT NULL COMMENT '警告類型',
    warning_message TEXT NOT NULL COMMENT '警告訊息內容',
    node_id VARCHAR(50) DEFAULT NULL COMMENT '相關節點ID',
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '警告時間',
    status ENUM('pending', 'processing', 'active', 'completed', 'cancelled') DEFAULT 'pending' COMMENT '警告狀態',
    INDEX idx_timestamp (timestamp),
    INDEX idx_node_id (node_id),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================
-- 9. 空氣品質數據緩存表（環境部 API）
-- ============================================
CREATE TABLE IF NOT EXISTS air_quality_cache (
    id INT AUTO_INCREMENT PRIMARY KEY COMMENT '緩存ID',
    station_name VARCHAR(100) NOT NULL COMMENT '測站名稱',
    aqi INT DEFAULT NULL COMMENT '空氣品質指標',
    pm25 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM2.5濃度',
    pm10 DECIMAL(10,2) DEFAULT NULL COMMENT 'PM10濃度',
    status VARCHAR(50) DEFAULT NULL COMMENT '空氣品質狀態',
    data JSON DEFAULT NULL COMMENT '完整數據 (JSON)',
    fetched_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '抓取時間',
    INDEX idx_station (station_name),
    INDEX idx_fetched_at (fetched_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

