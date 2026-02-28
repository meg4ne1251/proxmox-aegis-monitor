# Server Guardian 3D

**宇宙戦艦型 Proxmox サーバー監視システム**

Proxmox VE のホスト・VM・LXC コンテナをリアルタイムに監視し、宇宙戦艦の艦橋をモチーフにした SF 風ダッシュボードで表示するセルフホスト型監視ツールです。

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Docker](https://img.shields.io/badge/docker-compose-2496ED.svg)

## Features

### Bridge View（Free）

- **Fleet Overview** — VM/LXC を艦船カードとして一覧表示（CPU・メモリ・ネットワーク）
- **Tactical Map** — SVG ベースのレーダー風 2D マップでホストと VM の関係を可視化
- **Detail Panel** — 選択した艦の詳細メトリクスをリアルタイム表示
- **Alert Panel** — CPU/メモリの閾値超過・VM オフラインを検出しアラート
- **Log Window** — イベントログをタイムライン表示
- **Overload Alert** — 危機的状態で画面演出が発動
- **VM フィルタリング** — 名前検索・停止中 VM の表示/非表示を切替
- **i18n** — 日本語 / 英語対応

### Space Battle View（Pro）

- **3D 艦隊ビジュアライゼーション** — Three.js / React Three Fiber による 3D 空間
- **メトリクス連動** — CPU → 敵戦闘、メモリ → シールド、ネットワーク → スターフィールド
- **PostProcessing** — Bloom, ChromaticAberration 等の映画的エフェクト

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │     │   Backend       │     │  Proxmox VE     │
│   (React + Vite)│◄───►│   (Express)     │◄───►│  API            │
│   Nginx :80     │ WS  │   :4000         │REST │  :8006          │
└─────────────────┘     └─────────────────┘     └─────────────────┘
        │                       │
        └───── Docker Compose ──┘
```

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Proxmox VE（デモモードの場合は不要）

### 1. Clone & Setup

```bash
git clone https://github.com/meg4ne1251/proxmox-aegis-monitor.git
cd proxmox-aegis-monitor
cp .env.example .env
```

### 2. Configure Environment

`.env` を編集し必須項目を設定:

```env
# ダッシュボード認証（必須）
DASHBOARD_PASSWORD=your-secure-password
JWT_SECRET=your-random-secret-at-least-32-chars

# CORS（必須 — フロントエンドのURLに合わせる）
CORS_ORIGIN=http://localhost:3000
```

#### デモモード（Proxmox 不要）

```env
DEMO_MODE=true
```

#### 本番モード（Proxmox 接続）

```env
DEMO_MODE=false
PROXMOX_HOST=https://192.168.1.100:8006
PROXMOX_TOKEN_ID=monitoring@pam!server-guardian
PROXMOX_TOKEN_SECRET=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
PROXMOX_NODE=pve
```

> **Proxmox API トークンの作成方法**: Proxmox Web UI → `Datacenter` → `Permissions` → `API Tokens` → `Add` から作成。`PVEAuditor` ロールを割り当てることで読み取り専用アクセスが可能です。

### 3. Launch

```bash
docker compose up --build -d
```

### 4. Access

ブラウザで `http://localhost:3000` にアクセスし、設定したユーザー名（デフォルト: `admin`）とパスワードでログイン。

## Environment Variables

### Main System (server + client)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PROXMOX_HOST` | ✅※ | — | Proxmox API URL |
| `PROXMOX_TOKEN_ID` | ✅※ | — | API Token ID |
| `PROXMOX_TOKEN_SECRET` | ✅※ | — | API Token Secret |
| `PROXMOX_VERIFY_SSL` | | `false` | SSL certificate verification |
| `PROXMOX_NODE` | | auto | Target node name |
| `POLL_INTERVAL_MS` | | `3000` | Polling interval (ms) |
| `DASHBOARD_USERNAME` | | `admin` | Dashboard username |
| `DASHBOARD_PASSWORD` | ✅ | — | Dashboard password |
| `JWT_SECRET` | ✅ | — | JWT signing key (32+ chars) |
| `JWT_EXPIRES_IN` | | `24h` | Token expiration |
| `FRONTEND_PORT` | | `3000` | Frontend port |
| `CORS_ORIGIN` | ✅ | — | Allowed CORS origin(s), comma-separated |
| `DEMO_MODE` | | `false` | Enable demo mode (no Proxmox needed) |
| `LICENSE_KEY` | | — | Pro license key |

> ※ `DEMO_MODE=true` の場合は不要

### Frontend (build-time)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_PURCHASE_URL` | | `#` | Pro license purchase page URL |

### License Server

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `LICENSE_SERVER_PORT` | | `4100` | Server port |
| `STRIPE_SECRET_KEY` | ✅ | — | Stripe Secret Key |
| `STRIPE_WEBHOOK_SECRET` | ✅ | — | Stripe Webhook Signing Secret |
| `STRIPE_PRICE_ID` | ✅ | — | Stripe Price ID |
| `CHECKOUT_SUCCESS_URL` | ✅ | — | Post-purchase redirect URL |
| `CHECKOUT_CANCEL_URL` | ✅ | — | Cancel redirect URL |
| `SMTP_HOST` | ✅ | — | SMTP server host |
| `SMTP_PORT` | | `587` | SMTP port |
| `SMTP_USER` | ✅ | — | SMTP auth user |
| `SMTP_PASS` | ✅ | — | SMTP auth password |
| `SMTP_FROM` | ✅ | — | Sender email address |
| `ADMIN_API_KEY` | ✅ | — | Admin API auth key (32+ chars) |

## Pro License

### Free vs Pro

| Feature | Free | Pro |
|---------|:----:|:---:|
| Bridge View (2D) | ✅ | ✅ |
| Fleet Overview | ✅ | ✅ |
| Tactical Map | ✅ | ✅ |
| Alert System | ✅ | ✅ |
| i18n (JA/EN) | ✅ | ✅ |
| Space Battle View (3D) | ❌ | ✅ |
| 3D Models | ❌ | ✅ |
| PostProcessing Effects | ❌ | ✅ |

### Activation

**方法 A**: `.env` に追記して再起動

```bash
# .env
LICENSE_KEY=SG3D-PRO-xxxxx...

docker compose restart
```

**方法 B**: Web UI からアクティベート

ヘッダーの `COMMUNITY` バッジをクリック → ライセンスキーを入力 → `ACTIVATE`

### License Key Generation (Self-Hosted)

```bash
npm run generate-keypair
```

## Development

### Local Development

```bash
# Install dependencies
cd server && npm install && cd ..
cd client && npm install && cd ..

# Start dev servers (backend + frontend concurrent)
npm run dev
```

- Frontend: `http://localhost:5173`  (Vite dev server)
- Backend: `http://localhost:4000`

### Project Structure

```
├── client/                 # Frontend (React + Vite)
│   ├── src/
│   │   ├── components/
│   │   │   ├── bridge/     # Bridge View components
│   │   │   ├── hud/        # HUD components (Header, Alerts, Log)
│   │   │   ├── license/    # License UI components
│   │   │   └── space/      # Space Battle View (Pro)
│   │   ├── hooks/          # React hooks
│   │   ├── stores/         # Zustand stores
│   │   ├── i18n/           # Translations (JA/EN)
│   │   └── styles/         # CSS
│   └── Dockerfile
├── server/                 # Backend (Express + Socket.IO)
│   ├── src/
│   │   ├── auth/           # JWT authentication
│   │   ├── license/        # License validation
│   │   ├── proxmox/        # Proxmox API client & poller
│   │   └── websocket/      # WebSocket handler
│   └── Dockerfile
├── license-server/         # License Server (Stripe + Email)
│   ├── src/
│   │   ├── db/             # SQLite (better-sqlite3)
│   │   ├── license/        # Key generation & admin API
│   │   ├── stripe/         # Checkout & Webhook
│   │   └── email/          # License email delivery
│   └── Dockerfile
├── shared/                 # Shared TypeScript types
├── scripts/                # Utility scripts
├── docker-compose.yml      # Main system
└── docker-compose.license.yml  # License server (separate deploy)
```

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Zustand, Socket.IO Client, react-i18next |
| 3D (Pro) | Three.js, React Three Fiber, drei, postprocessing |
| Backend | Node.js, Express, Socket.IO, JWT |
| License Server | Express, better-sqlite3, Stripe, Nodemailer |
| Infrastructure | Docker, Nginx, Docker Compose |

## License Server Deployment

ライセンスサーバーはメインシステムとは独立してデプロイします:

```bash
docker compose -f docker-compose.license.yml up --build -d
```

### Database Backup

```bash
# Running container safe backup (SQLite WAL mode)
docker compose -f docker-compose.license.yml exec license-server \
  sqlite3 /app/data/licenses.db ".backup /app/data/backup.db"

docker cp $(docker compose -f docker-compose.license.yml ps -q license-server):/app/data/backup.db ./licenses-backup.db
```

## Security

- Proxmox API トークンはバックエンドのみ保持（フロントエンドに露出しない）
- JWT HS256 認証 + WebSocket 接続時検証
- CORS を `CORS_ORIGIN` で制限（必須設定）
- Helmet によるセキュリティヘッダー
- Rate Limiting（ログイン: 5分10回、ライセンス: 5分5回）
- RSA-SHA256 署名によるライセンスキー改ざん防止
- Stripe Webhook 署名検証
- Docker コンテナは non-root ユーザーで実行
- `read_only` ファイルシステム + `no-new-privileges`

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT
