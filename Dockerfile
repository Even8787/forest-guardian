# 使用官方 Node.js 18 LTS 版本作為基礎映像
FROM node:18-alpine

# 設定工作目錄
WORKDIR /app

# 複製 package.json 和 package-lock.json
COPY package*.json ./

# 安裝專案依賴（使用 npm ci 以確保乾淨安裝）
RUN npm ci --only=production

# 複製專案所有文件到容器中
COPY . .

# 暴露應用程式端口
EXPOSE 3000

# 健康檢查
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/sensor-data', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# 啟動應用程式
CMD ["node", "app.js"]

