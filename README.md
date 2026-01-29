# 森林守護者系統 (Forest Guardian)

森林環境監測與緊急救援系統，整合 IoT 感測器、LoRa 通訊和即時警報功能。

## 功能特色

- 🌡️ **即時環境監測**：溫度、濕度、PM2.5、CO2、TVOC、甲醛等
- 🚨 **警告通知**：節點入侵警告，即時彈窗通知
- 🆘 **緊急求救**：支援 iBeacon 定位的緊急求救功能
- 📊 **歷史記錄**：感測器數據、警告、求救記錄查詢
- ⏰ **時間排程**：可設定各節點的警告接收時間
- 🗺️ **地圖監控**：視覺化節點狀態顯示

## 快速部署（Docker）

### 前置需求
- Docker
- Docker Compose

### 部署步驟

```bash
# 1. 克隆專案
git clone https://github.com/Even8787/forest-guardian.git
cd forest-guardian

# 2. 啟動服務
docker-compose up -d

# 3. 訪問網站
# http://localhost:3000/
```

### 常用命令

```bash
# 查看狀態
docker-compose ps

# 查看日誌
docker-compose logs -f

# 停止服務（保留數據）
docker-compose down

# 停止服務（清除數據）
docker-compose down -v
```

## 本地開發

### 前置需求
- Node.js 18+
- MySQL 8.0
- MQTT Broker

### 安裝步驟

```bash
# 安裝依賴
npm install

# 啟動應用
node app.js
```

## 專案結構

```
├── app.js              # 主應用程式
├── package.json        # Node.js 依賴
├── Dockerfile          # Docker 映像定義
├── docker-compose.yml  # Docker 服務編排
├── public/             # 前端靜態文件
│   ├── css/
│   ├── js/
│   └── *.html
└── init-db/            # 資料庫初始化腳本
```

## 環境變數

| 變數 | 說明 | 預設值 |
|------|------|--------|
| DB_HOST | MySQL 主機 | localhost |
| DB_USER | MySQL 用戶 | root |
| DB_PASSWORD | MySQL 密碼 | (空) |
| DB_NAME | 資料庫名稱 | forest_guardian |
| MQTT_HOST | MQTT Broker | www.coolerd.net |
| MQTT_PORT | MQTT 端口 | 1883 |

## 預設帳號

- 帳號：`admin`
- 密碼：`admin123`

## 技術棧

- **後端**：Node.js + Express
- **資料庫**：MySQL 8.0
- **即時通訊**：WebSocket + MQTT
- **容器化**：Docker + Docker Compose

## 授權

MIT License
