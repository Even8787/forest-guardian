# 森林守護者系統 - 架設教學

## 專案網址
```
https://github.com/Even8787/forest-guardian
```

---

# Windows 版本

## 步驟 1：安裝 Docker Desktop

1. 下載：https://www.docker.com/products/docker-desktop/
2. 執行安裝檔，按照指示完成安裝
3. **重啟電腦**

### 如果出現 WSL 錯誤

以**管理員身份**打開 PowerShell：
```powershell
wsl --update
wsl --set-default-version 2
```

若失敗，手動下載 WSL 2 核心：https://aka.ms/wsl2kernel

## 步驟 2：安裝 Git

下載：https://git-scm.com/download/win

安裝時全部選預設即可。

## 步驟 3：下載專案

打開 PowerShell：
```powershell
cd C:\
git clone https://github.com/Even8787/forest-guardian.git
cd forest-guardian
```

## 步驟 4：啟動服務

```powershell
docker-compose up -d
```

首次執行會自動下載所需映像（約 5-10 分鐘）。

## 步驟 5：訪問網站

```
http://localhost:3000/
```

## 常用命令

```powershell
# 查看運行狀態
docker-compose ps

# 查看日誌
docker-compose logs -f

# 停止服務（保留數據）
docker-compose down

# 停止服務（清除所有數據）
docker-compose down -v

# 重啟服務
docker-compose restart
```

## 防火牆設定（讓其他設備訪問）

以管理員身份執行：
```powershell
netsh advfirewall firewall add rule name="Forest Guardian" dir=in action=allow protocol=tcp localport=3000
```

然後其他設備可透過 `http://你的IP:3000/` 訪問。

---

# Linux 版本（Ubuntu/Debian）

## 步驟 1：安裝 Docker

```bash
# 更新套件
sudo apt update

# 安裝 Docker
sudo apt install docker.io docker-compose -y

# 啟動 Docker 服務
sudo systemctl start docker
sudo systemctl enable docker

# 讓當前用戶可以使用 Docker（免 sudo）
sudo usermod -aG docker $USER

# 重新登入讓權限生效
exit
# 重新 SSH 登入
```

## 步驟 2：安裝 Git

```bash
sudo apt install git -y
```

## 步驟 3：下載專案

```bash
cd ~
git clone https://github.com/Even8787/forest-guardian.git
cd forest-guardian
```

## 步驟 4：啟動服務

```bash
docker-compose up -d
```

## 步驟 5：訪問網站

```
http://伺服器IP:3000/
```

## 常用命令

```bash
# 查看運行狀態
docker-compose ps

# 查看日誌
docker-compose logs -f

# 停止服務
docker-compose down

# 停止並清除數據
docker-compose down -v

# 重啟
docker-compose restart
```

## 防火牆設定

```bash
# Ubuntu（ufw）
sudo ufw allow 3000/tcp

# CentOS（firewalld）
sudo firewall-cmd --permanent --add-port=3000/tcp
sudo firewall-cmd --reload
```

---

# 更改端口（可選）

如果 3000 端口被占用，修改 `docker-compose.yml`：

找到：
```yaml
ports:
  - "3000:3000"
```

改成（例如 8080）：
```yaml
ports:
  - "8080:3000"
```

重啟服務：
```bash
docker-compose down
docker-compose up -d
```

---

# 更新專案

當專案有新版本時：

```bash
cd forest-guardian
git pull
docker-compose down
docker-compose build --no-cache
docker-compose up -d
```

---

# 預設帳號

| 帳號 | 密碼 |
|------|------|
| admin | admin123 |

⚠️ **請在正式環境中修改預設密碼！**

---

# 快速對照表

| 步驟 | Windows | Linux |
|------|---------|-------|
| 安裝 Docker | Docker Desktop | `apt install docker.io` |
| 安裝 Git | git-scm.com | `apt install git` |
| 下載專案 | `git clone ...` | `git clone ...` |
| 啟動 | `docker-compose up -d` | `docker-compose up -d` |
| 訪問 | http://localhost:3000 | http://IP:3000 |

---

# 故障排除

| 問題 | 解決方法 |
|------|----------|
| WSL 錯誤（Windows） | `wsl --update` 並重啟 |
| 端口被占用 | 修改 docker-compose.yml 的端口 |
| 權限不足（Linux） | `sudo usermod -aG docker $USER` |
| 無法連接 | 檢查防火牆是否放行端口 |
| 容器啟動失敗 | `docker-compose logs` 查看錯誤 |
| 中文亂碼 | 確認資料庫編碼為 utf8mb4 |

---

# 系統需求

## 最低配置
- CPU：2 核心
- RAM：4 GB
- 硬碟：10 GB 可用空間
- 網路：穩定的網路連接（用於 MQTT）

## 推薦配置
- CPU：4 核心以上
- RAM：8 GB 以上
- 硬碟：20 GB 以上 SSD
- 網路：固定 IP（用於遠端訪問）

---

# 技術支援

如有問題，請在 GitHub Issues 回報：
https://github.com/Even8787/forest-guardian/issues
