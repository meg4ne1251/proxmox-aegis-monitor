# Server Guardian 3D — 宇宙戦艦型サーバー監視システム 要件定義書

> **Version**: 3.1.0
> **Last Updated**: 2026-02-23
> **Status**: Draft

---

## 1. プロジェクト概要

### 1.1 目的

Proxmox上で稼働する自宅サーバーおよびVMの稼働状況を、宇宙艦隊の戦闘指揮システムとしてリアルタイム可視化する。

### 1.2 ビジネスモデル

**オープンコアモデル**を採用する。

| Tier | 名称 | 対象 | 価格 |
|------|------|------|------|
| **Free** | Community Edition | Phase 1: ブリッジビュー（2D） | 無料（MIT License） |
| **Pro** | Pro Edition | Phase 2: スペースバトルビュー（3D） | 買い切り（Stripe決済） |

- Phase 1（ブリッジビュー）は完全にオープンソースとしてGitHubで公開する
- Phase 2（3Dスペースバトルビュー）はライセンスキー認証による有料アドオンとする
- ライセンスキーは買い切り（一度購入すれば永続利用可能）

### 1.3 コアコンセプト

| 概念 | メタファー |
|------|-----------|
| ホストサーバー | 旗艦（戦艦） |
| VM / LXC | 随伴艦（駆逐艦・フリゲート等） |
| CPU負荷 | 戦闘強度 / 敵襲来数 |
| Memory | 艦の防御力（シールド強度） |
| Network | 艦隊航行速度 |

### 1.4 フェーズ構成

| フェーズ | ビュー名 | 概要 | 3D必要 | ライセンス |
|---------|---------|------|--------|-----------|
| **Phase 1** | **ブリッジビュー** | 戦艦CIC風の2Dタクティカルダッシュボード | ❌ | Free |
| **Phase 2** | **スペースバトルビュー** | 3D宇宙空間での艦隊戦闘ビジュアライゼーション | ✅ | **Pro（有料）** |

**重要**: Phase 2実装後も、ブリッジビューはトグルで切り替えて常に利用可能であること。

### 1.5 世界観

SF / ミリタリーSF。暗い背景にネオンカラー（シアン `#00FFFF`、マゼンタ `#FF00FF`、ライムグリーン `#39FF14`、アンバー `#FFB000`）。

### 1.6 動作環境

- **クライアント**: デスクトップブラウザ（Chrome, Firefox, Safari, Edge 最新版）
- **画面**: 横長（最小1280x720、推奨1920x1080）。モバイル対応不要。
- **サーバー**: Proxmoxホスト上のDockerコンテナ

---

## 2. システムアーキテクチャ

### 2.1 全体構成

```
┌────────────────────────────────────────────────────────────────┐
│                        Proxmox Host                            │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │          docker-compose.yml（メイン監視システム）           │  │
│  │  ┌─────────────┐  ┌──────────────┐                       │  │
│  │  │  Frontend    │  │   Backend    │                       │  │
│  │  │  (Nginx+SPA) │◄►│  (Node.js)   │                       │  │
│  │  │  :3000       │  │  :4000       │                       │  │
│  │  └─────────────┘  └──────┬───────┘                       │  │
│  └──────────────────────────┼───────────────────────────────┘  │
│                  Proxmox API (:8006)                            │
│  ┌──────┐  ┌──────┐  ┌──────┐                                  │
│  │ VM1  │  │ VM2  │  │ ...  │                                  │
│  └──────┘  └──────┘  └──────┘                                  │
└────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────┐
│  別ホスト or 同一ホスト（docker-compose.license.yml で独立運用）  │
│  ┌────────────────┐                                            │
│  │  License Server │◄── Stripe Webhook                         │
│  │  (Node.js)     │                                            │
│  │  :4100         │                                            │
│  └───────┬────────┘                                            │
│  ┌───────┴────────┐                                            │
│  │  SQLite DB     │                                            │
│  └────────────────┘                                            │
└────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────┐
│   External Services                │
│  ┌────────────┐  ┌──────────────┐  │
│  │  Stripe    │  │ Email (SMTP) │  │
│  │  (決済)    │  │ (キー配信)    │  │
│  └────────────┘  └──────────────┘  │
└────────────────────────────────────┘
```

リポジトリのルート構成:

```
proxmox-aegis-monitor/
├── shared/              # バックエンド・フロントエンド共有型定義
│   └── types.ts
├── server/              # メインバックエンド（監視）
├── license-server/      # ライセンスサーバー（決済・キー管理）
├── client/              # フロントエンド
├── scripts/             # ライセンスキー生成ツール等
│   └── generate-keypair.ts
├── docker-compose.yml
└── docker-compose.license.yml
```

### 2.2 技術スタック

| レイヤー | 技術 | バージョン |
|---------|------|-----------|
| フロントエンド | React + TypeScript | React 18+ |
| ビルド | Vite | 5+ |
| 状態管理 | Zustand | 4+ |
| 3D（Phase 2・Pro） | Three.js + React Three Fiber + drei | Three.js r150+ |
| エフェクト（Phase 2・Pro） | @react-three/postprocessing | 最新安定版 |
| バックエンド（監視） | Node.js + TypeScript + Express | Node 20 LTS |
| ライセンスサーバー | Node.js + TypeScript + Express | Node 20 LTS |
| データベース（ライセンス） | SQLite (better-sqlite3) | — |
| WebSocket | Socket.io | 4+ |
| 認証 | JWT (jsonwebtoken) | — |
| HTTPセキュリティヘッダー | helmet | 最新安定版 |
| レート制限 | express-rate-limit | 最新安定版 |
| 決済 | Stripe SDK (stripe) | 最新安定版 |
| メール送信 | Nodemailer | 最新安定版 |
| i18n | react-i18next | 最新安定版 |
| コンテナ | Docker + Docker Compose V2 | — |
| Webサーバー | Nginx | — |

**Docker ベースイメージ**: Node.js コンテナは `node:20-alpine` を使用する。Alpine イメージによりイメージサイズを最小化し、攻撃対象領域を削減する。Nginx コンテナは `nginx:stable-alpine` を使用する。`better-sqlite3` はネイティブモジュールを含むため、ライセンスサーバーの Dockerfile ではビルド時に `python3` と `build-base` をインストールし、マルチステージビルドで実行イメージを軽量化すること。

### 2.3 共有型定義

バックエンドとフロントエンドで共通する型（`MetricsUpdate`、`ConnectionStatus`、`LicenseStatus` 等）は **`shared/types.ts`** で一元管理する。

- `server/tsconfig.json` と `client/tsconfig.json` の両方に `paths` エイリアスを設定し、`@shared/types` として参照する。これにより、ディレクトリ階層に依存しない安定したインポートパスを実現する:
  ```json
  // server/tsconfig.json
  {
    "compilerOptions": {
      "baseUrl": ".",
      "paths": {
        "@shared/*": ["../shared/*"]
      }
    }
  }
  // client/tsconfig.json
  {
    "compilerOptions": {
      "baseUrl": ".",
      "paths": {
        "@shared/*": ["../shared/*"]
      }
    }
  }
  ```
  Vite 側では `vite.config.ts` に `resolve.alias` を追加する:
  ```typescript
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  }
  ```
  バックエンド（ts-node / tsx 等）では tsconfig-paths を使用するか、ビルド時にパスを解決すること。
- Dockerビルド時は `docker-compose.yml` の `build.context` をリポジトリルートにし、各 Dockerfile で `shared/` を COPY する（Section 10.1 参照）。
- バックエンドの `proxmox/types.ts` は Proxmox API レスポンスの Raw 型のみを定義し、WebSocket 送受信型は含めない。

---

## 3. Proxmox API 連携仕様

### 3.1 認証

**API Token認証**。環境変数で設定:

```env
PROXMOX_HOST=https://192.168.1.100:8006
PROXMOX_TOKEN_ID=monitoring@pam!server-guardian
PROXMOX_TOKEN_SECRET=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
PROXMOX_VERIFY_SSL=false
PROXMOX_NODE=pve
```

必要権限: `VM.Audit`, `Sys.Audit`, `Datastore.Audit`

ヘッダー: `Authorization: PVEAPIToken={TOKEN_ID}={SECRET}`

### 3.2 監視ノードの選択

`PROXMOX_NODE` で監視対象のノード名を指定する。

- **未指定の場合**: `GET /api2/json/nodes` で取得した最初のノード（`nodes[0].node`）を使用し、起動ログに `[INFO] Monitoring node: {name}` を出力する。
- **指定した場合**: 指定ノードが存在しなければバックエンドは起動時にエラーを出力して終了する（`process.exit(1)`）。
- **複数ノード対応**: Phase 3 での拡張に備えた設計指針は Section 19 を参照。

### 3.3 使用エンドポイント

#### ノード一覧: `GET /api2/json/nodes`

取得フィールド: `node`, `status`, `cpu` (0-1), `maxcpu`, `mem` (bytes), `maxmem` (bytes), `uptime` (秒)

#### ノードステータス: `GET /api2/json/nodes/{node}/status`

取得フィールド: `netin`, `netout` (累積bytes)

**ネットワーク速度計算式**:
```
networkIn  (bytes/sec) = (netin_current  - netin_prev)  / elapsed_seconds
networkOut (bytes/sec) = (netout_current - netout_prev) / elapsed_seconds
```
初回ポーリング時は前回値がないため `networkIn = 0`, `networkOut = 0` とする。
差分が負値になった場合（カウンタリセット・オーバーフロー）は `networkIn = 0`, `networkOut = 0` として扱い、次回ポーリングから正常計算を再開する。

#### QEMU VM一覧: `GET /api2/json/nodes/{node}/qemu`

取得フィールド: `vmid`, `name`, `status`, `cpu` (0-1), `maxcpu`, `mem`, `maxmem`, `uptime`, `netin`, `netout`

ネットワーク速度はノードと同じ差分計算式で求める（VM ごとに前回値を保持）。

#### LXCコンテナ一覧: `GET /api2/json/nodes/{node}/lxc`

QEMUと同じフィールド。LXCも随伴艦として扱う。

### 3.4 ポーリング設定

| 設定 | デフォルト | 環境変数 |
|------|-----------|---------|
| 間隔 | 3秒（最小1000ms） | `POLL_INTERVAL_MS=3000` |
| タイムアウト | 5秒 | `PROXMOX_API_TIMEOUT_MS=5000` |
| リトライ | 3回（指数バックオフ: 初期1秒、倍率2、ジッター±20%） | `PROXMOX_API_RETRY_COUNT=3` |

`POLL_INTERVAL_MS` が1000ms未満に設定された場合、起動ログに `[WARN] POLL_INTERVAL_MS is below minimum (1000ms), using 1000ms` を出力し、1000msに補正する。60000ms（60秒）を超える場合も同様に `[WARN] POLL_INTERVAL_MS exceeds maximum (60000ms), using 60000ms` を出力し、60000msに補正する。

**重複ポーリング防止**: ポーリングは `setInterval` ではなく、前回のポーリング完了後に次の間隔を待つ **逐次実行方式** を採用する。これにより、APIタイムアウト（デフォルト5秒）やリトライ（最大3回・指数バックオフ）によって1回のポーリングがポーリング間隔を超過した場合でも、重複リクエストが発生しない。次のポーリングは前回の完了（成功・失敗問わず）から `POLL_INTERVAL_MS` 後に開始する。

### 3.5 エラーハンドリング

| エラー | バックエンド対応 | フロントエンド表示 |
|--------|---------------|------------------|
| 接続失敗 | `PROXMOX_API_RETRY_COUNT` 回リトライ後 `connection:status` 送信 | 「SIGNAL LOST」赤字表示、最後の状態維持 |
| 認証エラー (401/403) | リトライなし、即座にエラー送信 | 「AUTH FAILED」表示 |
| タイムアウト/5xx | リトライ | 「RECONNECTING...」表示 |

---

## 4. バックエンド仕様（メイン監視サーバー）

### 4.1 ディレクトリ構成

```
server/
├── src/
│   ├── index.ts              # エントリーポイント
│   ├── config/
│   │   └── index.ts          # 環境変数読み込み・バリデーション
│   ├── auth/
│   │   ├── middleware.ts      # JWT認証ミドルウェア
│   │   └── routes.ts         # POST /api/auth/login
│   ├── license/
│   │   ├── validator.ts       # ライセンスキー検証（RSA公開鍵検証）
│   │   ├── routes.ts          # GET /api/license/status, POST /api/license/activate, POST /api/license/deactivate
│   │   └── keys/
│   │       └── public.pem     # RSA公開鍵（ビルド時に埋め込み）
│   ├── proxmox/
│   │   ├── client.ts         # Proxmox APIクライアント
│   │   ├── poller.ts         # ポーリングロジック（エッジ検出・差分計算含む）
│   │   └── types.ts          # Proxmox API レスポンスのRaw型のみ
│   ├── websocket/
│   │   └── handler.ts        # Socket.ioハンドラ
│   └── utils/
│       └── logger.ts         # ロガー
├── Dockerfile
├── package.json
└── tsconfig.json
```

### 4.2 REST API

#### POST /api/auth/login

```json
// Request
{ "username": "string", "password": "string" }

// Response 200
{ "token": "eyJ...", "expiresIn": 86400 }

// Response 401
{ "error": "Invalid credentials" }
```

認証情報: `DASHBOARD_USERNAME` (default: `admin`), `DASHBOARD_PASSWORD` (必須)
JWT: `JWT_SECRET` (必須, 32文字以上), `JWT_EXPIRES_IN` (default: `24h`), **署名アルゴリズム: HS256**（`jsonwebtoken` のデフォルト。明示的に `{ algorithm: 'HS256' }` を指定すること）

**パスワード比較**: `DASHBOARD_PASSWORD` との比較には `crypto.timingSafeEqual` を使用し、タイミング攻撃を防止する。`timingSafeEqual` はバッファ長が異なると例外をスローするため、**両方の値を SHA-256 でハッシュしてから比較**する（ハッシュは常に32バイト固定長）:

```typescript
import { timingSafeEqual, createHash } from 'crypto';

function verifyPassword(input: string, stored: string): boolean {
  const inputHash = createHash('sha256').update(input).digest();
  const storedHash = createHash('sha256').update(stored).digest();
  return timingSafeEqual(inputHash, storedHash);
}
```

**起動時バリデーション**: 以下の環境変数が未設定の場合、バックエンドは起動時にエラーメッセージを出力して `process.exit(1)` で終了する:
- **常に必須**: `DASHBOARD_PASSWORD`, `JWT_SECRET`, `CORS_ORIGIN`
- **`DEMO_MODE=false`（デフォルト）の場合のみ必須**: `PROXMOX_HOST`, `PROXMOX_TOKEN_ID`, `PROXMOX_TOKEN_SECRET`

`JWT_SECRET` が32文字未満の場合も同様にエラー終了する。`DEMO_MODE=true` の場合は Proxmox 関連変数のバリデーションをスキップし、デモデータで動作する。

#### GET /api/health（認証不要）

```json
{ "status": "ok" }
```

認証不要のため、**内部状態の詳細（Proxmox接続状況・稼働時間等）は公開しない**。詳細なヘルスチェック情報が必要な場合は認証済みWebSocket接続の `connection:status` イベントを使用する。

#### GET /api/license/status（認証必要）

現在のライセンス状態を返す。

```json
// Pro ライセンス有効時
{
  "valid": true,
  "tier": "pro",
  "features": ["space_battle_view", "3d_models", "post_processing"],
  "licensee": "user@example.com",
  "activatedAt": "2026-01-15T00:00:00Z"
}

// Free（未アクティベート）時
{
  "valid": true,
  "tier": "free",
  "features": ["bridge_view"],
  "licensee": null,
  "activatedAt": null
}
```

#### POST /api/license/activate（認証必要）

ライセンスキーをアクティベートする。

```json
// Request
{ "licenseKey": "SG3D-PRO-XXXX-XXXX-XXXX-XXXX" }

// Response 200
{
  "success": true,
  "tier": "pro",
  "features": ["space_battle_view", "3d_models", "post_processing"],
  "licensee": "user@example.com"
}

// Response 400（不正なキー）
{ "success": false, "error": "INVALID_KEY", "message": "The license key is invalid." }

// Response 400（改ざん検出）
{ "success": false, "error": "SIGNATURE_INVALID", "message": "License key signature verification failed." }
```

#### POST /api/license/deactivate（認証必要）

現在のメモリ上のライセンス状態を Free Tier にリセットする。これは**ローカル操作のみ**であり、ライセンスサーバー側のライセンス状態（`active`/`revoked`）には影響しない。主な用途はライセンスキーの入れ替え時や、トラブルシューティング時の一時的な無効化。

**フロントエンド連動**: deactivate成功時、フロントエンドは `localStorage` の `sg3d_view` を `bridge` にリセットし、スペースバトルビューが表示中の場合はブリッジビューに自動切替する。これにより、deactivate後にアクセス不可のビューが選択されたままになることを防ぐ。

```json
// Response 200
{
  "success": true,
  "message": "License deactivated locally. Remove LICENSE_KEY from your .env file and restart to complete."
}
```

> **注**: ライセンスサーバー側でのライセンス取り消し（不正利用対応等）は管理API `POST /admin/licenses/:id/revoke`（Section 9.7）で行う。ただし、オフライン検証方式のため、既に発行済みのキーは取り消し後もローカルでは引き続き有効となる。この制限はセルフホスト型ソフトウェアの設計上のトレードオフとして許容する（Section 14.1 参照）。

### 4.3 WebSocket (Socket.io)

接続時にJWTを `auth.token` で送信。無効なら `connect_error`。

**Socket.io サーバー CORS 設定**: Socket.io の CORS は Express の CORS ミドルウェアとは独立して設定する必要がある。本番環境では Nginx リバースプロキシ経由のため同一オリジンとなるが、防御的に設定する:

```typescript
const io = new Server(httpServer, {
  cors: {
    origin: config.corsOrigin,  // CORS_ORIGIN と同じ値を使用
    methods: ['GET', 'POST'],
  },
  // WebSocket 優先。初回接続でポーリングをバイパスし、LAN 環境でのレイテンシを最小化する
  transports: ['websocket', 'polling'],
});
```

#### サーバー→クライアント: `metrics:update`

```typescript
// shared/types.ts に定義

interface HostMetrics {
  name: string;
  status: "online" | "offline";
  cpu: number;          // 0-100 (%)
  cpuCores: number;     // コア数（maxcpu）
  memoryUsed: number;   // 0-100 (%)
  memoryTotal: number;  // bytes
  networkIn: number;    // bytes/sec (受信レート)
  networkOut: number;   // bytes/sec (送信レート)
  uptime: number;       // 秒
}

interface GuestMetrics {
  id: string;           // "qemu/100" or "lxc/101"
  vmid: number;
  name: string;
  type: "qemu" | "lxc";
  status: "running" | "stopped" | "paused";
  cpu: number;          // 0-100
  cpuCores: number;     // コア数（maxcpu）
  memoryUsed: number;   // 0-100
  memoryTotal: number;  // bytes
  networkIn: number;    // bytes/sec (受信レート)
  networkOut: number;   // bytes/sec (送信レート)
  uptime: number;       // 秒
}

interface MetricsUpdate {
  timestamp: number;
  host: HostMetrics;
  guests: GuestMetrics[];
}
```

#### サーバー→クライアント: `connection:status`

```typescript
interface ConnectionStatus {
  connected: boolean;
  error?: "AUTH_FAILED" | "TIMEOUT" | "CONNECTION_REFUSED";
  retryIn?: number;  // 次のリトライまでの秒数
}
```

#### サーバー→クライアント: `license:status`

ライセンス状態の変更を通知する。接続時にも初回送信する。

```typescript
interface LicenseInfo {
  tier: "free" | "pro";
  features: string[];
}
```

#### サーバー→クライアント: `sg3d:auth_expired`

JWT 期限切れを検知した際、サーバーがこのイベントを emit してから接続を切断する。
クライアントはこのイベントを受信したら `localStorage` のトークンを削除して `/login` にリダイレクトする。

**JWT期限切れ検出方式**: Socket.ioの`connection`ミドルウェアは初回接続時のみ実行されるため、接続中のJWT期限切れは以下の方式で検出する:
- `metrics:update` を emit する直前に、接続時に保存したJWTの`exp`クレームを現在時刻と比較する
- 期限切れの場合、`metrics:update` の代わりに `sg3d:auth_expired` を emit し、`socket.disconnect(true)` で切断する
- この方式により、ポーリング間隔（デフォルト3秒）以内に期限切れが検出される

### 4.4 Graceful Shutdown

バックエンドは `SIGTERM` / `SIGINT` 受信時に以下の順序でクリーンアップを行う:

1. ポーリングタイマーを停止する
2. 全WebSocket接続クライアントに切断通知を送信する
3. Socket.ioサーバーをクローズする
4. HTTPサーバーをクローズする
5. `process.exit(0)` で終了する

タイムアウト: クリーンアップが10秒以内に完了しない場合、強制終了する。

---

## 5. フロントエンド共通仕様

### 5.1 ディレクトリ構成

```
client/
├── public/
│   └── locales/
│       ├── ja/translation.json
│       └── en/translation.json
├── src/
│   ├── main.tsx
│   ├── App.tsx                    # ルーティング
│   ├── config/
│   │   └── constants.ts           # 閾値・カラー定数
│   ├── hooks/
│   │   ├── useAuth.ts             # JWT保存・取得・有効期限チェック
│   │   ├── useSocket.ts           # Socket.io接続管理のみ
│   │   ├── useMetrics.ts          # metricsStoreからデータを取得するselectorフック
│   │   └── useLicense.ts          # ライセンス状態管理・機能ゲート
│   ├── i18n/
│   │   └── index.ts
│   ├── stores/
│   │   ├── metricsStore.ts        # Zustand store
│   │   └── licenseStore.ts        # ライセンス状態ストア
│   ├── types/
│   │   └── index.ts               # shared/types.tsの再エクスポート + フロントエンド固有型
│   ├── utils/
│   │   ├── thresholds.ts          # 閾値→演出変換
│   │   └── featureGate.ts         # 機能ゲートユーティリティ
│   ├── components/
│   │   ├── LoginPage.tsx
│   │   ├── DashboardLayout.tsx    # ビュー切替管理
│   │   ├── ViewToggle.tsx         # ブリッジ⇔スペースバトル切替ボタン
│   │   ├── hud/                   # 共通HUDコンポーネント
│   │   │   ├── Header.tsx
│   │   │   ├── LogWindow.tsx
│   │   │   ├── AlertOverlay.tsx
│   │   │   └── ConnectionStatus.tsx
│   │   ├── bridge/                # Phase 1: ブリッジビュー（Free）
│   │   │   ├── BridgeView.tsx
│   │   │   ├── TacticalMap.tsx
│   │   │   ├── ShipStatusPanel.tsx
│   │   │   ├── FleetOverview.tsx
│   │   │   ├── FleetFilter.tsx
│   │   │   ├── AlertPanel.tsx
│   │   │   └── DetailPanel.tsx
│   │   ├── space/                 # Phase 2: スペースバトルビュー（Pro）
│   │   │   ├── SpaceScene.tsx
│   │   │   ├── Mothership.tsx
│   │   │   ├── Shield.tsx
│   │   │   ├── Drone.tsx
│   │   │   ├── DroneFormation.tsx
│   │   │   ├── Enemy.tsx
│   │   │   ├── EnemySpawner.tsx
│   │   │   ├── Beam.tsx
│   │   │   ├── Explosion.tsx
│   │   │   ├── Starfield.tsx
│   │   │   └── PostEffects.tsx
│   │   └── license/               # ライセンス関連UI
│   │       ├── UpgradePrompt.tsx   # アップグレード誘導モーダル
│   │       ├── LicenseActivation.tsx # キー入力・アクティベーション
│   │       ├── LicenseBadge.tsx    # ヘッダーのライセンス状態表示
│   │       └── ProFeatureGate.tsx  # Pro機能ゲートラッパー
│   └── styles/
│       ├── global.css
│       ├── bridge.css
│       ├── license.css
│       └── login.css
├── index.html
├── Dockerfile
├── nginx.conf                # Nginx serverブロック設定
├── nginx-http.conf           # Nginx httpブロック設定（limit_conn_zone等）
├── security-headers.conf     # セキュリティヘッダー共通定義
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### 5.2 状態管理設計

状態管理は **Zustand** を使用する。

| ファイル | 責務 |
|---------|------|
| `useSocket.ts` | Socket.io 接続の確立・切断・イベントリスナー登録のみ。受信データは `metricsStore` に書き込む。`license:status` イベントは `licenseStore` に書き込む。再接続は Socket.io の組み込み再接続機能を使用する（下記参照）。 |
| `metricsStore.ts` | `MetricsUpdate` の最新状態・接続ステータス・アラート履歴・ログエントリ・フィルタ状態を保持する Zustand ストア。 |
| `licenseStore.ts` | ライセンス状態（`tier`、`features`、アクティベーション状態）を保持する Zustand ストア。 |
| `useMetrics.ts` | `metricsStore` から必要なデータを取得する selector フック。コンポーネントはこのフック経由のみでデータを取得する。フィルタ適用後の `filteredGuests` もここで算出する。 |
| `useLicense.ts` | `licenseStore` から機能ゲート判定を提供する selector フック。`hasFeature('space_battle_view')` のようなAPIを提供。 |
| `useAuth.ts` | `localStorage` での JWT 保存・取得・有効期限チェック。 |

#### WebSocket再接続戦略

`useSocket.ts` は Socket.io クライアントの再接続オプションを以下のように設定する:

| 設定 | 値 | 説明 |
|------|-----|------|
| `reconnection` | `true` | 自動再接続を有効化 |
| `reconnectionAttempts` | `10` | 最大再接続試行回数 |
| `reconnectionDelay` | `1000` | 初回再接続までの待機時間(ms) |
| `reconnectionDelayMax` | `30000` | 再接続待機時間の上限(ms)。指数バックオフで増加 |

最大試行回数に達した場合、`metricsStore` の接続ステータスを `disconnected` に設定し、画面上に「SIGNAL LOST — MANUAL RECONNECT REQUIRED」と手動再接続ボタンを表示する。

### 5.3 ページ・ルーティング

| パス | コンポーネント | 認証 |
|------|-------------|------|
| `/login` | LoginPage | 不要 |
| `/` | DashboardLayout | 必要 |

未認証で `/` → リダイレクト `/login`。
JWT は `localStorage` に保存（キー: `sg3d_token`）。

> **セキュリティ注記**: `localStorage` は XSS 攻撃でトークンが窃取されるリスクがある。本プロジェクトでは CSP ヘッダーによる XSS 軽減策を適用し（Section 10.3 参照）、自宅LAN内での個人利用を前提としてこのリスクを許容する。より高いセキュリティが求められる環境では `httpOnly` cookie + CSRF 対策への移行を検討すること。

ページロード時に `useAuth.ts` がトークンの有効期限をチェックし、期限切れなら即座に `/login` にリダイレクトする。

### 5.4 ビュー切替とライセンスゲート

- `DashboardLayout` 内にトグルボタン（`ViewToggle`）を配置
- 状態: `bridge` | `space`
- **Free Tier**: `space` ボタンクリック時に `UpgradePrompt` モーダルを表示（ビュー切替はしない）
- **Pro Tier**: `space` ボタンが有効化され、自由に切り替え可能
- 選択状態は `localStorage` に保存（キー: `sg3d_view`）
- ビュー切替時、Phase 2の3DシーンはDOMからアンマウントしてGPUリソースを解放する

#### ViewToggle の表示状態

| ライセンス | Bridgeボタン | Spaceボタン |
|-----------|-------------|-------------|
| Free | `active` / 選択可能 | `locked` + 🔒アイコン + 「PRO」バッジ |
| Pro（未アクティベート） | `active` / 選択可能 | `locked` + 🔒アイコン + 「PRO」バッジ |
| Pro（アクティベート済） | 選択可能 | 選択可能 |

### 5.5 ログインページ

- SF風デザイン（暗い背景、ネオンアクセント）
- フィールド: Username, Password
- エラー時: 赤字メッセージ
- i18n対応

### 5.6 開発環境プロキシ設定

開発時（`vite dev`）は Vite の proxy 設定でバックエンドに転送する。

```typescript
// vite.config.ts
server: {
  proxy: {
    '/api': 'http://localhost:4000',
    '/socket.io': {
      target: 'http://localhost:4000',
      ws: true,
    },
  },
}
```

---

## 6. Phase 1: ブリッジビュー仕様（Free Tier）

### 6.1 コンセプト

宇宙戦艦のCIC（Combat Information Center / 戦闘指揮所）を模した2Dダッシュボード。艦長席から戦術ディスプレイを見ているイメージ。HTML/CSS/SVGのみで実装し、Three.jsは不要。

### 6.2 全体レイアウト

```
┌────────────────────────────────────────────────────────────────┐
│ [Header]                                                       │
│ SERVER GUARDIAN | Fleet: BATTLEGROUP ALPHA | ▲Bridge 🔒Space   │
├──────────┬─────────────────────────────────────────┬───────────┤
│          │                                         │           │
│  Fleet   │          Tactical Map                   │  Detail   │
│  Overview│          (中央メイン)                    │  Panel    │
│  (左)    │                                         │  (右)     │
│          │    ◆ HOST (旗艦)                        │           │
│ ┌──────┐ │         ▽vm-1  ▽vm-2                  │ Ship:     │
│ │HOST  │ │      ▽vm-3        ▽vm-4               │ vm-web    │
│ │CPU 34│ │                                         │ ─────── │
│ │MEM 67│ │                                         │ CPU: 45% │
│ ├──────┤ │                                         │ MEM: 62% │
│ │vm-1  │ │                                         │ NET↑ 1.2 │
│ │CPU 45│ │                                         │ NET↓ 0.9 │
│ │MEM 62│ │                                         │ Type:QEMU│
│ ├──────┤ │                                         │ Up: 3d2h │
│ │vm-2  │ │                                         │           │
│ │CPU 12│ │                                         │           │
│ └──────┘ │                                         │           │
│ [Filter] │                                         │           │
├──────────┴──────────────────────────┬──────────────┴───────────┤
│ [Log Window]                        │ [Alert Panel]            │
│ 19:42:01 vm-web CPU > 80%          │ ⚠ vm-web HIGH LOAD      │
│ 19:42:00 vm-db started             │ ⚠ HOST MEM > 75%        │
└─────────────────────────────────────┴─────────────────────────┘
```

### 6.3 共通デザインルール

- **背景色**: `#0a0a1a`（深い暗藍色）
- **パネル背景**: `#0d1117` + `border: 1px solid #1a3a4a`
- **テキストカラー**: 通常 `#C0D0E0`、強調 `#00FFFF`
- **フォント**: `Orbitron`（見出し）、`JetBrains Mono` or `Source Code Pro`（データ表示）
- **フォント読み込み**: Google Fonts CDN を使用する。`client/index.html` の `<head>` 内に `<link>` タグで読み込む:
  ```html
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700&family=JetBrains+Mono:wght@400;700&display=swap" rel="stylesheet">
  ```
  これは CSP の `style-src https://fonts.googleapis.com` および `font-src https://fonts.gstatic.com` 許可と整合する。
- **CRTエフェクト**: 各パネルに薄い走査線を `::before` 疑似要素で適用（`repeating-linear-gradient`、opacity 0.03）
- **角丸**: パネルは `border-radius: 4px`
- **グロー効果**: 重要な数値やアイコンに `text-shadow: 0 0 8px {color}`

### 6.4 ヘッダー

- **左**: 「SERVER GUARDIAN」（Orbitron、シアン発光）
- **中央**: 艦隊名表示「FLEET: {ホスト名}」 + 稼働時間（`Xd Xh Xm`）
- **右**: ビュー切替トグル、`LicenseBadge`（Free/Pro表示）、言語切替（JA/EN）、ログアウトアイコン
- **高さ**: 48px
- **背景**: `#0d1117` + 下部ボーダー `#00FFFF` (1px, glow付き)

### 6.5 Fleet Overview（左パネル、幅 240px）

全艦の一覧をカード形式で縦スクロール表示。パネル最下部にフィルタバーを固定配置（Section 18 参照）。

#### 6.5.1 艦カード

```
┌─────────────────────────┐
│ ◆ pve-host         [旗艦] │  ← 艦種アイコン + 名前
│ ███████████░░ CPU  78%   │  ← プログレスバー + 数値
│ █████████░░░ MEM  65%   │
│ ▲ 12.5 MB/s ▼ 3.2 MB/s  │  ← In/Out 別表示
│ Status: ONLINE           │
└─────────────────────────┘
```

- **ホスト（旗艦）**: カード上部に `金色ボーダー (#FFD700)` で強調
- **VM（随伴艦）**: 通常ボーダー `#1a3a4a`
- **カードクリック**: 右側の Detail Panel に詳細を表示
- **選択中カード**: ボーダーが `#00FFFF` に変化 + 背景が少し明るくなる

#### 6.5.2 ステータスカラーコーディング

プログレスバーと数値テキストの色:

| 使用率 | カラー | ラベル |
|--------|--------|--------|
| 0% ≤ x < 50% | `#39FF14` (緑) | NOMINAL |
| 50% ≤ x < 75% | `#FFB000` (アンバー) | ELEVATED |
| 75% ≤ x < 90% | `#FF6600` (橙) | WARNING |
| 90% ≤ x ≤ 100% | `#FF0000` (赤、点滅) | CRITICAL |

#### 6.5.3 VMステータス表示

| ステータス | 表示 |
|-----------|------|
| `running` | 通常表示、ステータス「ONLINE」（緑） |
| `stopped` | カード全体 opacity 0.4、ステータス「OFFLINE」（グレー） |
| `paused` | カード全体 opacity 0.6、ステータス「STANDBY」（黄） |

#### 6.5.4 艦種アイコン（テキストベース）

| 種別 | アイコン | ラベル |
|------|---------|--------|
| ホスト | `◆` | FLAGSHIP |
| QEMU VM | `▽` | DESTROYER |
| LXC | `△` | FRIGATE |

### 6.6 Tactical Map（中央パネル）

戦術マップ。**SVGで実装する**2Dレーダー風表示。背景グリッド（同心円・十字線）、接続線、艦アイコン配置をすべてSVGで構成し、CSSアニメーションで走査線・パルスエフェクトを適用する。

#### 6.6.1 背景

- **暗い円形グリッド**: SVG `<circle>` で同心円3本（レーダー風）+ `<line>` で十字線
- グリッド色: `#1a2a3a`（暗い線）
- 中心点にホストアイコン

#### 6.6.2 艦の配置

- **ホスト（旗艦）**: 中心に大きめのアイコン（`◆`、サイズ 24px、金色）
- **VM（随伴艦）**: ホストの**下方向（手前、6時方向）を0°**として -60°〜+60° の扇形範囲にVM数で等間隔配置
  - 半径: マップ幅の 30%
  - VM数が7台超: 角度範囲を -120°〜+120° に自動拡大
  - VM数が12台超（重なりが発生する場合）: アイコンを 12px に縮小し、ラベルはホバー時のみ表示
  - アイコン: `▽` or `△`（通常 16px）
  - **色**: ステータスカラーコーディングに従う（CPU使用率ベース）

#### 6.6.3 アニメーション

- **レーダースイープ**: SVG `<line>` を中心から放射状に CSS animation で回転（4秒/回転）、半透明シアン
- **パルス**: 各艦アイコンの周囲に `@keyframes` で脈動する SVG `<circle>` リング
  - NOMINAL: 緩やかな脈動（2秒周期）
  - WARNING/CRITICAL: 速い脈動（0.5秒周期）
- **艦同士の接続線**: ホストと各VMを SVG `<line>` で接続（色はVM状態に連動）

#### 6.6.4 マップ上のラベル

各艦アイコンの下に SVG `<text>` で:

- VM名（12px）
- CPU%（10px、ステータスカラー）

#### 6.6.5 マップクリック

艦アイコンをクリック → Fleet Overviewの対応カードが選択状態になり、Detail Panelに情報表示。

### 6.7 Detail Panel（右パネル、幅 280px）

Fleet Overview またはTactical Mapで選択された艦の詳細情報。

#### 6.7.1 内容

```
┌──────────────────────────┐
│ ▽ vm-web-server          │  ← 艦種アイコン + 名前
│ Type: QEMU DESTROYER     │
│ VMID: 100                │
│ Status: ONLINE           │
│ ─────────────────────── │
│ ■ CPU                    │
│  Usage:    45.2%          │
│  Cores:    4              │
│  ██████████░░░░░░░░░     │
│ ■ MEMORY                 │
│  Usage:    62.8%          │
│  Used:     2.51 GB        │
│  Total:    4.00 GB        │
│  █████████████░░░░░░     │
│ ■ NETWORK                │
│  ▲ In:    1.2 MB/s        │
│  ▼ Out:   0.9 MB/s        │
│ ─────────────────────── │
│ Uptime: 3d 2h 15m        │
└──────────────────────────┘
```

- 未選択時: 「SELECT A SHIP TO VIEW DETAILS」とグレー表示
- プログレスバーはステータスカラーコーディングに従う
- 数値は小数点1桁まで表示
- メモリは人間可読形式（B/KB/MB/GB自動変換）
- ネットワーク速度も人間可読形式

### 6.8 Alert Panel（右下パネル）

アクティブなアラート一覧。

| 条件 | アラートレベル | 表示文 |
|------|-------------|--------|
| CPU ≥ 80% | WARNING | `⚠ {name} CPU HIGH: {value}%` |
| CPU ≥ 90% | CRITICAL | `🔴 {name} CPU CRITICAL: {value}%` |
| MEM ≥ 75% | WARNING | `⚠ {name} MEM HIGH: {value}%` |
| MEM ≥ 90% | CRITICAL | `🔴 {name} MEM CRITICAL: {value}%` |
| VM停止 | INFO | `ℹ {name} WENT OFFLINE` |
| Proxmox接続断 | CRITICAL | `🔴 SIGNAL LOST` |

**アラートレベルの表示スタイル:**

| レベル | テキストカラー | 点滅 |
|--------|------------|------|
| INFO | `#8080A0`（グレーブルー） | なし |
| WARNING | `#FFB000`（アンバー） | なし |
| CRITICAL | `#FF0000`（赤） | あり（1Hz） |

- 条件が解消されたアラートは自動削除
- 最大表示: 10件

### 6.9 Log Window（左下パネル）

イベントログ。

- 表示イベント: VM起動/停止、閾値超過・回復、接続エラー/回復
- **ログ出力トリガー**: Alert Panel（Section 6.8）と同じ閾値を使用する: CPU ≥ 80%（WARNING）、CPU ≥ 90%（CRITICAL）、MEM ≥ 75%（WARNING）、MEM ≥ 90%（CRITICAL）
- **ログ出力タイミング**: ポーリングごとではなく**状態遷移（エッジ）検出時のみ**出力する
  - 閾値超過: 「前回ポーリング時に未超過 → 今回超過」の遷移時のみ（WARNING→CRITICALの遷移もログ出力）
  - 閾値回復: 「前回ポーリング時に超過 → 今回正常（WARNINGレベル未満）」の遷移時のみ
  - VM起動/停止/一時停止: ステータスが変化した時のみ
- 形式: `HH:MM:SS > {message}`
- 最大50行（古い行は自動削除）
- フォント: monospace 12px、色 `#39FF14`
- 背景: `rgba(0, 0, 0, 0.8)`

### 6.10 Overloadアラート（Host CPU 90%超）

この演出は**ホストのCPU 90%超のみ**がトリガー。VMのCPU 90%超は Alert Panel の CRITICAL 表示のみで演出は行わない。

Phase 1でも画面全体の演出を行う:

- 画面外枠に赤いビネットオーバーレイ（CSS `box-shadow: inset`）
- 点滅周期: 1Hz
- ヘッダーバーが赤に変色

---

## 7. Phase 2: スペースバトルビュー仕様（Pro Tier）

> **ライセンス要件**: このビューのすべての機能は Pro ライセンスが必要。フロントエンドの `ProFeatureGate` コンポーネントで保護する。

### 7.1 概要

React Three Fiber (R3F) を使用した3D宇宙空間。母艦（ホスト）をドローン（VM）が護衛し、CPU負荷に応じた敵を迎撃する。

### 7.2 機能ゲート動作

`ViewToggle` で「Space」を選択した際:

1. `licenseStore` から現在の tier を確認
2. **Free（未アクティベート）**: `UpgradePrompt` モーダルを表示し、ビュー切替をブロック
3. **Pro（アクティベート済み）**: 3Dシーンをマウントし、スペースバトルビューに切り替え

> **注**: ライセンスは買い切り（有効期限なし）のため、「期限切れ」状態は存在しない。`LICENSE_KEY` が不正な場合は起動時に Free Tier にフォールバックする（Section 8.5 参照）。

3Dモジュールは **動的インポート（`React.lazy`）** でロードする。Free Tier ユーザーの初回ロード時に3Dアセットをダウンロードしない:

```typescript
// DashboardLayout.tsx
const SpaceScene = React.lazy(() => import('./space/SpaceScene'));

// ProFeatureGate で保護
{license.tier === 'pro' && view === 'space' && (
  <Suspense fallback={<LoadingScreen message="INITIALIZING 3D COMBAT SYSTEMS..." />}>
    <SpaceScene />
  </Suspense>
)}
```

### 7.3 カメラ

- PerspectiveCamera, FOV 60
- 位置: `(0, 8, 20)`、ターゲット: `(0, 0, -5)`
- OrbitControls（drei）、ズーム制限 `minDistance:10, maxDistance:50`

### 7.4 母艦（Mothership）

**Phase 2初期**: `BoxGeometry(3, 1, 5)`, カラー `#1a1a2e`, エッジ `#00FFFF` 発光
**将来**: `modelUrl` プロパティでGLTF/GLBに差替可能
位置: `(0, 0, 0)`, **Y軸ホバリング**: `position.y = sin(t * 0.5) * 0.2`（上下±0.2ユニットの位置移動）

### 7.5 シールド（Memory連動）

`SphereGeometry(5, 32, 32)` 半透明球体。

| メモリ% | opacity | color | 追加演出 |
|---------|---------|-------|---------|
| 0–50 | 0.15 | `#00BFFF` | なし |
| 50–75 | 0.25 | `#FFD700` | なし |
| 75–90 | 0.35 | `#FF6600` | ヒビ表現 |
| 90–100 | 0.45 | `#FF0000` | ヒビ+点滅0.5Hz |

### 7.6 ドローン（VM連動）

**形状**: `ConeGeometry(0.3, 1, 4)` 横倒し。

**固有色**: VMIDをもとにHSLで各VMに固有色を割り当てる:
```typescript
// 黄金角分割で色相が均等に分散する
hue = (vmid * 137.508) % 360
color = `hsl(${hue}, 80%, 60%)`
```

**配置**: 半径6の円弧、ホスト下方向（6時方向）を0°として -60°〜+60° 範囲に等間隔。

**CPU→攻撃頻度:**

| CPU% | 攻撃間隔 | ビーム |
|------|---------|--------|
| 0–20 | なし | 待機 |
| 20–50 | 3秒 | 細い単発 |
| 50–80 | 1秒 | 通常 |
| 80–100 | 0.3秒 | 太い弾幕 |

**Memory→機体状態:**

| MEM% | オーラ色 | 演出 |
|------|---------|------|
| 0–60 | `#E0E0FF` | 通常 |
| 60–80 | `#FFD700` | — |
| 80–95 | `#FF4500` | 煙パーティクル |
| 95–100 | `#FF0000` | 煙+攻撃停止+揺れ |

**ステータス**: running→表示, stopped→フェードアウト, paused→半透明+停止

### 7.7 敵（Host CPU連動）

`IcosahedronGeometry(0.4, 0)`, カラー `#FF1493` +Bloom

| CPU% | spawnRate(個/秒) | 速度(units/sec) |
|------|-----------------|----------------|
| 0–20 | 0.5 | 2 |
| 20–50 | 2 | 3 |
| 50–80 | 5 | 4 |
| 80–100 | 10 | 5 |

スポーン: `z=-40, x=random(-15,15), y=random(-5,5)` → Z正方向に直進
**最大同時存在数**: 50体。上限到達時は新規スポーンを一時停止し、撃破または画面外通過で枠が空き次第スポーンを再開する。オブジェクトプーリングで管理する。
撃破: ビームと敵距離 ≤1.5 → 爆発
衝突（画面外通過）: `z>3` でCameraShake(0.3秒)+赤フラッシュ、敵オブジェクトはプールに返却

### 7.8 エフェクト

- **ビーム**: Line(drei), ドローン→敵, 寿命0.15秒
- **爆発**: PointsMaterial 20パーティクル, 0.5秒
- **星空**: Stars(drei) 2000個、Network速度で流速変化
  ```
  // MB = 1024 * 1024 (1 MiB = 1,048,576 bytes)
  speed = clamp(0.5 + (networkIn + networkOut) / (100 * MB) * 3.5, 0.5, 4.0)
  ```
- **Bloom**: 強度1.5, 閾値0.6, 半径0.8
- **Chromatic Aberration**: CPU90%超で `offset:(0.005,0.005)`, 衝突時 `(0.01,0.01)` 0.3秒

### 7.9 HUD（Space View用）

- VMラベル: Html(drei)で追従表示 `VM名|CPU%|MEM%`
- ステータスバー: 右下にHost CPU/MEM/NET(In+Out)数値表示

### 7.10 3Dモデル拡張

全3Dオブジェクト（Mothership, Drone, Enemy）は `modelUrl?: string` プロパティ対応。
未指定→プリミティブ、指定→`useGLTF`(drei)でロード。

---

## 8. ライセンスシステム仕様

### 8.1 概要

自己ホスト型ソフトウェアに適した**RSA署名ベースのオフラインライセンス検証**方式を採用する。ユーザーの環境からライセンスサーバーへの定期的な通信（フォンホーム）は不要。

```
┌──────────────────────────────────────────────────────────────┐
│                    ライセンスフロー                            │
│                                                              │
│  ┌──────────┐    Stripe     ┌─────────────────┐             │
│  │   User   │──── 購入 ────►│ License Server  │             │
│  │          │◄── キー発行 ──│ (license-server) │             │
│  └────┬─────┘              └─────────────────┘             │
│       │                                                      │
│       │ LICENSE_KEY を .env に設定                            │
│       ▼                                                      │
│  ┌──────────────────────────────┐                           │
│  │  Server Guardian (server/)   │                           │
│  │  ┌────────────────────────┐  │                           │
│  │  │  license/validator.ts  │  │  RSA公開鍵で署名検証      │
│  │  │  + public.pem          │  │  （ネットワーク通信不要）   │
│  │  └────────────────────────┘  │                           │
│  └──────────────────────────────┘                           │
└──────────────────────────────────────────────────────────────┘
```

### 8.2 ライセンスキー形式

ライセンスキーは **Base64エンコードされたJSON + RSA-SHA256署名** で構成する。

#### キーの構造

```
SG3D-PRO-{base64_payload}.{base64_signature}
```

#### ペイロード（JSON）

```typescript
interface LicensePayload {
  // ライセンスID（UUID v4）
  id: string;
  // ライセンスタイプ
  type: "pro";
  // ライセンシー情報
  licensee: {
    email: string;
    name?: string;
  };
  // 含まれる機能
  features: LicenseFeature[];
  // 発行日時（ISO 8601）
  issuedAt: string;
  // ライセンスバージョン（将来の形式変更に対応）
  version: 1;
}

type LicenseFeature =
  | "space_battle_view"   // 3Dスペースバトルビュー
  | "3d_models"           // カスタム3Dモデル読み込み
  | "post_processing";    // ポストプロセッシングエフェクト
```

#### 署名アルゴリズム

```
signature = RSA-SHA256(JSON.stringify(payload), privateKey)
```

- **鍵長**: RSA 4096-bit
- **秘密鍵**: ライセンスサーバーのみが保持（`license-server/keys/private.pem`）
- **公開鍵**: メインバックエンドに埋め込み（`server/src/license/keys/public.pem`）

### 8.3 鍵ペア生成

セットアップスクリプト `scripts/generate-keypair.ts` で生成する。

```typescript
// scripts/generate-keypair.ts
import { generateKeyPairSync } from 'crypto';
import { writeFileSync, mkdirSync } from 'fs';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 4096,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

// ライセンスサーバー用（秘密鍵）
mkdirSync('license-server/keys', { recursive: true });
writeFileSync('license-server/keys/private.pem', privateKey);

// メインサーバー用（公開鍵）
mkdirSync('server/src/license/keys', { recursive: true });
writeFileSync('server/src/license/keys/public.pem', publicKey);

console.log('RSA key pair generated successfully.');
console.log('  Private key: license-server/keys/private.pem');
console.log('  Public key:  server/src/license/keys/public.pem');
```

**重要**: `private.pem` は `.gitignore` に追加し、絶対にリポジトリにコミットしない。

### 8.4 ライセンス検証フロー（メインサーバー）

```typescript
// server/src/license/validator.ts

import { createVerify } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';

const PUBLIC_KEY = readFileSync(
  join(__dirname, 'keys', 'public.pem'),
  'utf-8'
);

interface ValidationResult {
  valid: boolean;
  payload?: LicensePayload;
  error?: 'INVALID_FORMAT' | 'SIGNATURE_INVALID' | 'DECODE_ERROR';
}

function validateLicenseKey(licenseKey: string): ValidationResult {
  // 1. プレフィックス除去
  const stripped = licenseKey.replace(/^SG3D-PRO-/, '');

  // 2. ペイロードと署名を分離
  const lastDot = stripped.lastIndexOf('.');
  if (lastDot === -1) {
    return { valid: false, error: 'INVALID_FORMAT' };
  }
  const payloadB64 = stripped.substring(0, lastDot);
  const signatureB64 = stripped.substring(lastDot + 1);

  // 3. ペイロードをデコード
  // 重要: 署名検証には生のJSON文字列（デコード後、パース前）を使用する。
  // JSON.parse → JSON.stringify のラウンドトリップではキー順序・空白が
  // 変化し署名不一致となる可能性があるため、生バイト列で検証する。
  let payloadJson: string;
  let payload: LicensePayload;
  try {
    payloadJson = Buffer.from(payloadB64, 'base64').toString('utf-8');
    payload = JSON.parse(payloadJson);
  } catch {
    return { valid: false, error: 'DECODE_ERROR' };
  }

  // 4. RSA-SHA256 署名検証（生のJSON文字列で検証）
  const verify = createVerify('RSA-SHA256');
  verify.update(payloadJson);
  const isValid = verify.verify(PUBLIC_KEY, signatureB64, 'base64');

  if (!isValid) {
    return { valid: false, error: 'SIGNATURE_INVALID' };
  }

  // 5. ペイロード構造バリデーション（署名が有効でも構造が不正なケースを防止）
  if (
    typeof payload.id !== 'string' ||
    payload.type !== 'pro' ||
    !Array.isArray(payload.features) ||
    typeof payload.licensee?.email !== 'string' ||
    payload.version !== 1
  ) {
    return { valid: false, error: 'INVALID_FORMAT' };
  }

  return { valid: true, payload };
}
```

### 8.5 ライセンス状態管理（メインサーバー）

メインサーバー起動時に以下の順序でライセンスを評価する:

1. 環境変数 `LICENSE_KEY` を読み取る
2. 未設定 → Free Tier で動作
3. 設定済み → `validateLicenseKey()` で検証
4. 検証成功 → Pro Tier で動作、起動ログに `[INFO] License: Pro (licensee: user@example.com)` を出力
5. 検証失敗 → Free Tier で動作、起動ログに `[WARN] Invalid license key, falling back to Free tier` を出力

ライセンス状態はメモリに保持し、WebSocket 接続時に `license:status` イベントで全クライアントに通知する。

### 8.6 ライセンスキーのアクティベーション

ユーザーが Web UI からライセンスキーを入力する場合のフロー:

1. フロントエンドの `LicenseActivation` コンポーネントでキーを入力
2. `POST /api/license/activate` にキーを送信
3. バックエンドが `validateLicenseKey()` で検証
4. 成功時:
   - ライセンス状態をメモリ上で Pro に更新
   - `license:status` イベントを全接続クライアントに emit
   - レスポンスに「`LICENSE_KEY` を `.env` に設定してください」という永続化手順を含める
5. 失敗時: エラーメッセージを返却

**注意**: Web UI からのアクティベーションはメモリ上の状態のみを変更する。サーバー再起動後も有効にするには、ユーザーが手動で `.env` に `LICENSE_KEY` を追記する必要がある。この手順はアクティベーション成功画面に明確に表示する。

---

## 9. ライセンスサーバー仕様

### 9.1 概要

ライセンスキーの発行・管理を行う独立したマイクロサービス。Stripe Webhook を受信してライセンスキーを自動生成し、購入者にメールで配信する。

**デプロイ構成**: メイン監視サーバーとは別に運用する。同一Proxmoxホスト上でも別ホストでも可。`docker-compose.license.yml` で管理する。

**起動時バリデーション**: 以下の環境変数が未設定の場合、ライセンスサーバーは起動時にエラーメッセージを出力して `process.exit(1)` で終了する: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`, `CHECKOUT_SUCCESS_URL`, `CHECKOUT_CANCEL_URL`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `ADMIN_API_KEY`。`ADMIN_API_KEY` が32文字未満の場合も同様にエラー終了する（ブルートフォース耐性のため）。また、`keys/private.pem` が存在しない場合も同様にエラー終了する。

### 9.2 ディレクトリ構成

```
license-server/
├── src/
│   ├── index.ts              # エントリーポイント
│   ├── config/
│   │   └── index.ts          # 環境変数読み込み
│   ├── db/
│   │   ├── schema.ts         # SQLiteスキーマ定義
│   │   └── client.ts         # better-sqlite3 クライアント
│   ├── license/
│   │   ├── generator.ts      # ライセンスキー生成（RSA署名）
│   │   └── routes.ts         # 管理API
│   ├── stripe/
│   │   ├── webhook.ts        # Stripe Webhookハンドラ
│   │   └── checkout.ts       # Checkout Session作成
│   ├── email/
│   │   └── sender.ts         # ライセンスキーメール送信
│   └── utils/
│       └── logger.ts
├── keys/
│   └── private.pem           # RSA秘密鍵（.gitignore対象）
├── data/
│   └── licenses.db           # SQLiteデータベース（永続化ボリューム）
├── Dockerfile
├── package.json
└── tsconfig.json
```

### 9.3 データベーススキーマ（SQLite）

**WALモード**: データベース接続時に `PRAGMA journal_mode=WAL;` を実行してWALモードを有効化する。これにより、コンテナ稼働中の安全なバックアップ（Section 10.2）および読み書きの並行性が向上する。`better-sqlite3` では接続オプションまたは接続直後のPRAGMA実行で設定する。

```sql
-- ライセンステーブル
CREATE TABLE IF NOT EXISTS licenses (
    id TEXT PRIMARY KEY,                  -- UUID v4
    stripe_payment_intent_id TEXT UNIQUE, -- Stripe Payment Intent ID
    stripe_customer_id TEXT,              -- Stripe Customer ID
    licensee_email TEXT NOT NULL,         -- 購入者メールアドレス
    licensee_name TEXT,                   -- 購入者名
    license_key TEXT NOT NULL UNIQUE,     -- 生成されたライセンスキー
    type TEXT NOT NULL DEFAULT 'pro',     -- ライセンスタイプ
    features TEXT NOT NULL,               -- JSON配列: ["space_battle_view", ...]
    status TEXT NOT NULL DEFAULT 'active', -- active | revoked
    issued_at TEXT NOT NULL,              -- ISO 8601
    revoked_at TEXT,                      -- ISO 8601（取り消し時）
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- メール送信ログ
CREATE TABLE IF NOT EXISTS email_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    license_id TEXT NOT NULL REFERENCES licenses(id),
    to_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL,  -- sent | failed
    error_message TEXT,
    sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- インデックス
CREATE INDEX IF NOT EXISTS idx_licenses_email ON licenses(licensee_email);
CREATE INDEX IF NOT EXISTS idx_licenses_stripe_pi ON licenses(stripe_payment_intent_id);
CREATE INDEX IF NOT EXISTS idx_email_log_license_id ON email_log(license_id);
```

### 9.4 Stripe連携

#### 9.4.1 Stripe設定

Stripeダッシュボードで以下を設定する:

1. **Product**: 「Server Guardian 3D - Pro License」を作成
2. **Price**: 買い切り（one-time）価格を設定
3. **Webhook Endpoint**: ライセンスサーバーの `/stripe/webhook` を登録
4. **Webhook Events**: `checkout.session.completed` のみをサブスクライブ

#### 9.4.2 Checkout Session 作成

購入フローの起点。ランディングページ（別途ホスト）または GitHub README のリンクから呼び出す。

```typescript
// license-server/src/stripe/checkout.ts
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

async function createCheckoutSession(priceId: string): Promise<string> {
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    customer_email: undefined,  // ユーザーが入力
    success_url: `${process.env.CHECKOUT_SUCCESS_URL}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: process.env.CHECKOUT_CANCEL_URL!,
    metadata: {
      product: 'server-guardian-3d-pro',
    },
  });
  return session.url!;
}
```

#### 9.4.3 Webhook ハンドラ

**重要: Express ミドルウェア設定**: Stripe Webhook の署名検証には raw body（未パースのバイト列）が必要。Webhook ルートには `express.raw()` を適用し、デフォルトの JSON パーサーをバイパスする:

```typescript
// license-server/src/index.ts（ミドルウェア登録順序）

// 1. Webhook ルートに raw body パーサーを適用（JSON パーサーより前に登録）
app.post('/stripe/webhook', express.raw({ type: 'application/json' }), handleWebhook);

// 2. その他のルートには JSON パーサーを適用
app.use(express.json());
```

`handleWebhook` 内では `req.body` が `Buffer` 型として渡される。これをそのまま `stripe.webhooks.constructEvent()` に渡す:

```typescript
// license-server/src/stripe/webhook.ts
import Stripe from 'stripe';

async function handleWebhook(req: Request, res: Response) {
  const sig = req.headers['stripe-signature']!;
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,          // raw body
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    return res.status(400).send('Webhook signature verification failed.');
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;

    // 冪等性チェック: 同じ payment_intent で既にライセンス発行済みか確認
    const existing = db.findByPaymentIntent(session.payment_intent as string);
    if (existing) {
      return res.status(200).json({ received: true, duplicate: true });
    }

    // ライセンスキー生成
    const license = generateLicenseKey({
      email: session.customer_details?.email || session.customer_email!,
      name: session.customer_details?.name || undefined,
      stripePaymentIntentId: session.payment_intent as string,
      stripeCustomerId: session.customer as string,
    });

    // DB保存
    db.insertLicense(license);

    // メール送信
    await sendLicenseEmail(license);
  }

  res.status(200).json({ received: true });
}
```

### 9.5 ライセンスキー生成

```typescript
// license-server/src/license/generator.ts
import { createSign, randomUUID } from 'crypto';
import { readFileSync } from 'fs';

const PRIVATE_KEY = readFileSync('keys/private.pem', 'utf-8');

interface GenerateInput {
  email: string;
  name?: string;
  stripePaymentIntentId: string;
  stripeCustomerId: string;
}

interface GeneratedLicense {
  id: string;
  licenseKey: string;
  payload: LicensePayload;
  stripePaymentIntentId: string;
  stripeCustomerId: string;
}

function generateLicenseKey(input: GenerateInput): GeneratedLicense {
  const payload: LicensePayload = {
    id: randomUUID(),
    type: 'pro',
    licensee: {
      email: input.email,
      name: input.name,
    },
    features: ['space_battle_view', '3d_models', 'post_processing'],
    issuedAt: new Date().toISOString(),
    version: 1,
  };

  // JSON → Base64
  // 重要: 署名対象は JSON.stringify の出力そのもの。
  // 検証側（validator.ts）はBase64デコード後の生JSON文字列で検証するため、
  // ここで生成したJSON文字列がそのまま署名対象となる。
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadJson).toString('base64');

  // RSA-SHA256 署名（payloadJson の生文字列に対して署名）
  const sign = createSign('RSA-SHA256');
  sign.update(payloadJson);
  const signatureB64 = sign.sign(PRIVATE_KEY, 'base64');

  // ライセンスキー組み立て
  const licenseKey = `SG3D-PRO-${payloadB64}.${signatureB64}`;

  return {
    id: payload.id,
    licenseKey,
    payload,
    stripePaymentIntentId: input.stripePaymentIntentId,
    stripeCustomerId: input.stripeCustomerId,
  };
}
```

### 9.6 メール送信

```typescript
// license-server/src/email/sender.ts
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function sendLicenseEmail(license: GeneratedLicense): Promise<void> {
  const mailOptions = {
    from: `"Server Guardian 3D" <${process.env.SMTP_FROM}>`,
    to: license.payload.licensee.email,
    subject: 'Your Server Guardian 3D Pro License Key',
    html: `
      <h1>Thank you for purchasing Server Guardian 3D Pro!</h1>
      <p>Your license key:</p>
      <pre style="background: #1a1a2e; color: #00FFFF; padding: 16px; border-radius: 4px; font-size: 14px; word-break: break-all;">
${license.licenseKey}
      </pre>
      <h2>Activation Instructions</h2>
      <ol>
        <li>Add the following to your <code>.env</code> file:
          <pre>LICENSE_KEY=${license.licenseKey}</pre>
        </li>
        <li>Restart your Server Guardian containers:
          <pre>docker compose restart</pre>
        </li>
        <li>Or activate via the Web UI: Settings → License → Enter Key</li>
      </ol>
      <p><strong>License ID:</strong> ${license.id}</p>
      <p>Keep this email safe. If you need your key re-sent, contact support.</p>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    db.logEmail(license.id, license.payload.licensee.email, mailOptions.subject, 'sent');
  } catch (error) {
    db.logEmail(license.id, license.payload.licensee.email, mailOptions.subject, 'failed', error.message);
    // メール送信失敗はログに記録するが、例外は再スローしない。
    // ライセンスキーはDB に保存済みのため、管理API の resend-email で再送可能。
    // Webhook ハンドラに例外を伝播させると Stripe がリトライし、
    // 冪等性チェックにより重複発行は防がれるがメールも再送されない。
    logger.error(`Failed to send license email to ${license.payload.licensee.email}: ${error.message}`);
  }
}
```

### 9.7 管理API

ライセンス管理用のAPIエンドポイント。管理者トークン（`ADMIN_API_KEY`）で認証する。メール再送信やライセンス取り消し等の運用操作に必要なため、`ADMIN_API_KEY` は起動時の必須環境変数とする（Section 9.1 参照）。

| メソッド | パス | 説明 |
|---------|------|------|
| `GET` | `/admin/licenses` | ライセンス一覧取得（ページネーション対応） |
| `GET` | `/admin/licenses/:id` | ライセンス詳細取得 |
| `POST` | `/admin/licenses/generate` | 手動ライセンス発行（テスト・ギフト用） |
| `POST` | `/admin/licenses/:id/revoke` | ライセンス取り消し |
| `POST` | `/admin/licenses/:id/resend-email` | ライセンスメール再送信 |

すべての管理APIは `Authorization: Bearer {ADMIN_API_KEY}` ヘッダーで認証する。

#### 9.7.1 ページネーション（`GET /admin/licenses`）

| パラメータ | 型 | デフォルト | 説明 |
|---------|------|-----------|------|
| `page` | number | `1` | ページ番号（1始まり） |
| `limit` | number | `20` | 1ページあたりの件数（最大100） |
| `status` | string | — | `active` / `revoked` でフィルタ |
| `email` | string | — | メールアドレスで部分一致検索 |

```json
// Response 200
{
  "data": [
    {
      "id": "uuid",
      "licensee_email": "user@example.com",
      "type": "pro",
      "status": "active",
      "issued_at": "2026-01-15T00:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```

#### 9.7.2 手動ライセンス発行（`POST /admin/licenses/generate`）

```json
// Request
{
  "email": "user@example.com",
  "name": "User Name",
  "sendEmail": true
}

// Response 201
{
  "id": "uuid",
  "licenseKey": "SG3D-PRO-...",
  "licensee_email": "user@example.com",
  "issued_at": "2026-02-28T00:00:00Z"
}
```

`sendEmail` が `true` の場合、ライセンスキーをメールで送信する。`stripe_payment_intent_id` は `null` で保存される（手動発行のため）。

**セキュリティ推奨事項**: 管理APIはDocker Composeのネットワーク設定やファイアウォールルールにより、信頼されたネットワーク（内部ネットワーク・VPN等）からのみアクセス可能に制限すること。ポート `4100` を外部に公開する場合は、リバースプロキシによるIPホワイトリストの適用を強く推奨する。

### 9.8 REST API（公開）

| メソッド | パス | 説明 |
|---------|------|------|
| `POST` | `/checkout/create-session` | Stripe Checkout Session を作成し URL を返す |
| `POST` | `/stripe/webhook` | Stripe Webhook 受信 |
| `GET` | `/health` | ヘルスチェック |

```json
// POST /checkout/create-session Response
{ "url": "https://checkout.stripe.com/c/pay/..." }

// GET /health Response（認証不要）
{ "status": "ok" }
```

認証不要のため、**内部状態の詳細（Stripe接続状況・DB状態等）は公開しない**。メインサーバーの `/api/health` と同じ方針を採用する。詳細なヘルスチェック情報が必要な場合は管理API（`ADMIN_API_KEY` 認証）経由で提供する。

**レート制限**: `/checkout/create-session` にはIPベースのレート制限を適用する（5分間10回まで）。Stripe Checkout Session の不正な大量作成を防止する。

### 9.9 Graceful Shutdown

ライセンスサーバーは `SIGTERM` / `SIGINT` 受信時に以下の順序でクリーンアップを行う:

1. HTTPサーバーの新規接続受付を停止する
2. 処理中のリクエストの完了を待つ
3. SQLiteデータベース接続をクローズする
4. `process.exit(0)` で終了する

タイムアウト: クリーンアップが10秒以内に完了しない場合、強制終了する。

---

## 10. Docker構成

### 10.1 docker-compose.yml（メイン：監視システム）

`build.context` をリポジトリルートにすることで、`shared/` ディレクトリを各コンテナの Dockerfile でコピーできる。

**コンテナセキュリティ要件**: 各 Dockerfile は non-root ユーザーでアプリケーションを実行すること。Node.js コンテナは `USER node`、Nginx コンテナは `USER nginx` を使用する。

**HEALTHCHECK**: 各 Dockerfile に `HEALTHCHECK` 命令を含める。バックエンド・ライセンスサーバーは `curl -f http://localhost:{port}/health || exit 1`（間隔30秒、タイムアウト5秒、リトライ3回）。フロントエンド（Nginx）は `curl -f http://localhost:80/ || exit 1`。`curl` が含まれない軽量イメージの場合は、Node.js の簡易スクリプトやwgetで代替する。

```yaml
services:
  frontend:
    build:
      context: .
      dockerfile: client/Dockerfile
    ports:
      - "${FRONTEND_PORT:-3000}:80"
    depends_on:
      backend:
        condition: service_healthy
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp
      - /var/cache/nginx
      - /var/run

  backend:
    build:
      context: .
      dockerfile: server/Dockerfile
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
    # バックエンドはNginx（frontendコンテナ）経由でアクセスするため、
    # ホストネットワークには公開せず、Docker内部ネットワークのみで通信する。
    # デバッグ時にホストから直接アクセスする場合は以下のコメントを解除:
    # ports:
    #   - "127.0.0.1:4000:4000"
    expose:
      - "4000"
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp
    environment:
      - PROXMOX_HOST=${PROXMOX_HOST}
      - PROXMOX_TOKEN_ID=${PROXMOX_TOKEN_ID}
      - PROXMOX_TOKEN_SECRET=${PROXMOX_TOKEN_SECRET}
      - PROXMOX_VERIFY_SSL=${PROXMOX_VERIFY_SSL:-false}
      - PROXMOX_NODE=${PROXMOX_NODE:-}
      - PROXMOX_API_TIMEOUT_MS=${PROXMOX_API_TIMEOUT_MS:-5000}
      - PROXMOX_API_RETRY_COUNT=${PROXMOX_API_RETRY_COUNT:-3}
      - POLL_INTERVAL_MS=${POLL_INTERVAL_MS:-3000}
      - DASHBOARD_USERNAME=${DASHBOARD_USERNAME:-admin}
      - DASHBOARD_PASSWORD=${DASHBOARD_PASSWORD}
      - JWT_SECRET=${JWT_SECRET}
      - JWT_EXPIRES_IN=${JWT_EXPIRES_IN:-24h}
      - CORS_ORIGIN=${CORS_ORIGIN}
      - DEMO_MODE=${DEMO_MODE:-false}
      - LICENSE_KEY=${LICENSE_KEY:-}
    restart: unless-stopped
```

> **注**: `CORS_ORIGIN` にデフォルト値を設定しない。本番環境では必ず Proxmox ホストの IP を含めた URL を指定すること（例: `http://192.168.1.100:3000`）。

### 10.2 docker-compose.license.yml（ライセンスサーバー）

ライセンスサーバーは独立してデプロイする。

```yaml
services:
  license-server:
    build:
      context: .
      dockerfile: license-server/Dockerfile
    ports:
      - "${LICENSE_SERVER_PORT:-4100}:4100"
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp
    environment:
      - STRIPE_SECRET_KEY=${STRIPE_SECRET_KEY}
      - STRIPE_WEBHOOK_SECRET=${STRIPE_WEBHOOK_SECRET}
      - STRIPE_PRICE_ID=${STRIPE_PRICE_ID}
      - CHECKOUT_SUCCESS_URL=${CHECKOUT_SUCCESS_URL}
      - CHECKOUT_CANCEL_URL=${CHECKOUT_CANCEL_URL}
      - SMTP_HOST=${SMTP_HOST}
      - SMTP_PORT=${SMTP_PORT:-587}
      - SMTP_SECURE=${SMTP_SECURE:-false}
      - SMTP_USER=${SMTP_USER}
      - SMTP_PASS=${SMTP_PASS}
      - SMTP_FROM=${SMTP_FROM}
      - ADMIN_API_KEY=${ADMIN_API_KEY}
    volumes:
      - license-data:/app/data
      - ./license-server/keys:/app/keys:ro
    restart: unless-stopped

volumes:
  license-data:
```

**ライセンスDBのバックアップ**: `license-data` ボリュームに格納される `licenses.db`（SQLite）は定期的にバックアップすること。バックアップ例:
```bash
# コンテナが稼働中でも安全にバックアップ可能（SQLiteのWALモード）
docker compose -f docker-compose.license.yml exec license-server \
  sqlite3 /app/data/licenses.db ".backup /app/data/backup.db"
docker cp $(docker compose -f docker-compose.license.yml ps -q license-server):/app/data/backup.db ./licenses-backup.db
```

### 10.3 Nginx設定 (client/nginx.conf)

**注意**: Nginxの仕様上、`location`ブロック内で`add_header`を使用すると、`server`レベルの`add_header`がすべて上書きされる。そのため、セキュリティヘッダーは`include`ディレクティブで各locationに確実に継承させる。

```nginx
# client/security-headers.conf（セキュリティヘッダー共通定義）
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none';" always;
```

```nginx
# client/nginx.conf
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    # セキュリティヘッダー（全locationに適用）
    include /etc/nginx/security-headers.conf;

    # 静的アセットキャッシュ（Viteのハッシュ付きファイル名により安全にキャッシュ可能）
    location /assets/ {
        include /etc/nginx/security-headers.conf;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://backend:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /socket.io/ {
        proxy_pass http://backend:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 86400s;
        # WebSocket同時接続数の制限（IPあたり）
        limit_conn ws_zone 10;
    }
}
```

`client/Dockerfile` で `security-headers.conf` を `/etc/nginx/security-headers.conf` にコピーすること。

Nginx の `http` ブロック設定として、`client/nginx-http.conf` を作成し、Dockerfileで `/etc/nginx/conf.d/00-http-settings.conf` にコピーする:

```nginx
# client/nginx-http.conf
# WebSocket接続数制限ゾーン定義
limit_conn_zone $binary_remote_addr zone=ws_zone:10m;
```

**Dockerfile での設定例:**
```dockerfile
COPY client/security-headers.conf /etc/nginx/security-headers.conf
COPY client/nginx-http.conf /etc/nginx/conf.d/00-http-settings.conf
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
```

---

## 11. フロントエンド ライセンスUI仕様

### 11.1 LicenseBadge（ヘッダー表示）

ヘッダー右側にライセンス状態を常時表示する小さなバッジ。

| Tier | 表示 | スタイル |
|------|------|---------|
| Free | `COMMUNITY` | グレーテキスト `#8080A0`、ボーダーなし |
| Pro | `PRO` | ゴールドテキスト `#FFD700`、`border: 1px solid #FFD700`、微弱グロー |

クリック時: `LicenseActivation` モーダルを表示。

### 11.2 UpgradePrompt（アップグレード誘導モーダル）

Free ユーザーが Space ビューを選択した際に表示するモーダル。

```
┌──────────────────────────────────────────────┐
│                                              │
│   ⚡ UPGRADE TO PRO                          │
│                                              │
│   Unlock the 3D Space Battle View:           │
│                                              │
│   ✦ Real-time 3D fleet visualization         │
│   ✦ CPU-driven enemy combat simulation       │
│   ✦ Memory-reactive shield effects           │
│   ✦ Network-speed star field                 │
│   ✦ Post-processing cinematic effects        │
│                                              │
│   ┌──────────────────────────────────────┐   │
│   │        PURCHASE LICENSE              │   │ ← Stripe Checkout へ遷移
│   └──────────────────────────────────────┘   │
│                                              │
│   Already have a key?                        │
│   [Enter License Key]                        │ ← LicenseActivation へ遷移
│                                              │
│                            [Close]           │
└──────────────────────────────────────────────┘
```

- **「PURCHASE LICENSE」ボタン**: 環境変数 `VITE_PURCHASE_URL` で設定された購入ページURLに遷移（新しいタブ）
- **「Enter License Key」リンク**: `LicenseActivation` モーダルに遷移
- SF風デザイン、背景は半透明ブラックオーバーレイ

### 11.3 LicenseActivation（キー入力モーダル）

```
┌──────────────────────────────────────────────┐
│                                              │
│   🔑 ACTIVATE PRO LICENSE                    │
│                                              │
│   ┌──────────────────────────────────────┐   │
│   │ SG3D-PRO-                            │   │ ← テキストエリア
│   │                                      │   │
│   └──────────────────────────────────────┘   │
│                                              │
│   ┌──────────────────────────────────────┐   │
│   │           ACTIVATE                   │   │
│   └──────────────────────────────────────┘   │
│                                              │
│   [Cancel]                                   │
└──────────────────────────────────────────────┘
```

**アクティベーション成功時**:

```
┌──────────────────────────────────────────────┐
│                                              │
│   ✅ PRO LICENSE ACTIVATED                   │
│                                              │
│   Welcome aboard, Commander!                 │
│   3D Space Battle View is now available.     │
│                                              │
│   ⚠ IMPORTANT: To persist this license      │
│   across restarts, add to your .env file:    │
│                                              │
│   LICENSE_KEY=SG3D-PRO-xxxxx...             │
│                                              │
│   [Copy to Clipboard]                        │
│                                              │
│   ┌──────────────────────────────────────┐   │
│   │       LAUNCH SPACE BATTLE VIEW       │   │
│   └──────────────────────────────────────┘   │
└──────────────────────────────────────────────┘
```

### 11.4 ProFeatureGate（機能ゲートラッパー）

Pro 機能を保護する汎用ラッパーコンポーネント。

```typescript
// components/license/ProFeatureGate.tsx
interface ProFeatureGateProps {
  feature: LicenseFeature;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

function ProFeatureGate({ feature, children, fallback }: ProFeatureGateProps) {
  const { hasFeature } = useLicense();

  if (!hasFeature(feature)) {
    return fallback ?? null;
  }

  return <>{children}</>;
}
```

### 11.5 ライセンスストア

```typescript
// stores/licenseStore.ts
import { create } from 'zustand';

interface LicenseState {
  tier: 'free' | 'pro';
  features: string[];
  licensee: string | null;
  activatedAt: string | null;
  loading: boolean;

  // Actions
  setLicenseInfo: (info: LicenseInfo) => void;
  fetchLicenseStatus: () => Promise<void>;
  activateLicense: (key: string) => Promise<ActivationResult>;
}

interface ActivationResult {
  success: boolean;
  error?: string;
  message?: string;
}
```

### 11.6 useLicense フック

```typescript
// hooks/useLicense.ts
function useLicense() {
  const tier = useLicenseStore(s => s.tier);
  const features = useLicenseStore(s => s.features);

  const isPro = tier === 'pro';
  const hasFeature = (feature: string) => features.includes(feature);
  const canAccessSpaceBattle = hasFeature('space_battle_view');

  return { tier, isPro, hasFeature, canAccessSpaceBattle };
}
```

---

## 12. 国際化（i18n）

### 12.1 対応言語

| 言語 | コード | デフォルト条件 |
|------|--------|-------------|
| 日本語 | `ja` | ブラウザ言語が日本語 |
| 英語 | `en` | それ以外 |

### 12.2 実装

- `react-i18next` + `i18next-browser-languagedetector`
- 翻訳ファイル: `public/locales/{lang}/translation.json`
- ヘッダーのトグルで即時切替、`localStorage` に保持（キー: `sg3d_lang`）

### 12.3 翻訳キー例

```json
{
  "header.title": "SERVER GUARDIAN",
  "header.fleet": "艦隊",
  "header.uptime": "稼働時間",
  "bridge.fleetOverview": "艦隊一覧",
  "bridge.tacticalMap": "戦術マップ",
  "bridge.details": "艦艇詳細",
  "bridge.selectShip": "艦を選択してください",
  "bridge.filter.placeholder": "艦を検索...",
  "bridge.filter.showStopped": "停泊中の艦を表示",
  "bridge.filter.reset": "全解除",
  "ship.flagship": "旗艦",
  "ship.destroyer": "駆逐艦",
  "ship.frigate": "フリゲート",
  "ship.status.online": "作戦行動中",
  "ship.status.offline": "停泊中",
  "ship.status.standby": "待機中",
  "status.nominal": "正常",
  "status.elevated": "上昇",
  "status.warning": "警告",
  "status.critical": "危機的",
  "alert.overload": "⚠ オーバーロード",
  "alert.signalLost": "信号喪失",
  "alert.reconnecting": "再接続中...",
  "alert.cpuHigh": "{{name}} CPU 高負荷: {{value}}%",
  "alert.cpuCritical": "{{name}} CPU 危機的: {{value}}%",
  "alert.memHigh": "{{name}} MEM 高負荷: {{value}}%",
  "alert.memCritical": "{{name}} MEM 危機的: {{value}}%",
  "alert.vmOffline": "{{name}} が交信途絶",
  "log.vmStarted": "{{name}} が作戦行動を開始",
  "log.vmStopped": "{{name}} が停泊",
  "log.cpuWarning": "{{name}} の戦闘負荷が {{value}}% に上昇",
  "log.cpuRecovered": "{{name}} の戦闘負荷が正常範囲に回復",
  "log.memWarning": "{{name}} の防御力が {{value}}% まで低下",
  "log.memRecovered": "{{name}} の防御力が回復",
  "log.connectionLost": "艦隊通信網との接触を喪失",
  "log.connectionRestored": "艦隊通信網に再接続",
  "login.title": "認証",
  "login.username": "士官ID",
  "login.password": "認証コード",
  "login.submit": "乗艦",
  "login.error": "認証に失敗しました",
  "license.badge.free": "COMMUNITY",
  "license.badge.pro": "PRO",
  "license.upgrade.title": "PRO にアップグレード",
  "license.upgrade.description": "3D スペースバトルビューをアンロック",
  "license.upgrade.feature1": "リアルタイム3D艦隊ビジュアライゼーション",
  "license.upgrade.feature2": "CPU連動の敵戦闘シミュレーション",
  "license.upgrade.feature3": "メモリ連動シールドエフェクト",
  "license.upgrade.feature4": "ネットワーク速度連動スターフィールド",
  "license.upgrade.feature5": "ポストプロセッシング映画的エフェクト",
  "license.upgrade.purchase": "ライセンスを購入",
  "license.upgrade.hasKey": "既にキーをお持ちですか？",
  "license.upgrade.enterKey": "ライセンスキーを入力",
  "license.activate.title": "PRO ライセンスを有効化",
  "license.activate.placeholder": "SG3D-PRO-...",
  "license.activate.submit": "有効化",
  "license.activate.success": "PRO ライセンスが有効化されました",
  "license.activate.welcome": "ようこそ、司令官！3Dスペースバトルビューが利用可能になりました。",
  "license.activate.persistWarning": "再起動後もライセンスを維持するには、.env ファイルに追加してください:",
  "license.activate.copyKey": "クリップボードにコピー",
  "license.activate.launchSpace": "スペースバトルビューを起動",
  "license.activate.error.invalid": "ライセンスキーが無効です",
  "license.activate.error.signature": "ライセンスキーの署名検証に失敗しました",
  "license.activate.error.unknown": "ライセンスの有効化に失敗しました"
}
```

---

## 13. パフォーマンス要件

| 指標 | 目標 |
|------|------|
| ブリッジビュー FPS | 60fps |
| スペースバトル FPS | 60fps (MacBook M1 Pro) |
| WebSocket遅延 | < 100ms (LAN) |
| ブラウザメモリ | < 500MB |
| 初回ロード（Free） | < 3秒 (LAN)、3Dアセット不要 |
| 初回ロード（Pro・3D切替時） | < 5秒（動的インポート） |
| 最大ドローン/随伴艦 | 20 |
| 最大敵機（Phase 2） | 50体 |

Phase 2最適化: InstancedMesh、オブジェクトプーリング、Frustum Culling。

**重要**: Free Tier ユーザーのバンドルには Three.js / R3F を含めない。`React.lazy()` による動的インポートで、Pro ユーザーが3Dビューに切り替えた時点で初めてロードする。これにより Free Tier の初回ロードサイズを大幅に削減する。

---

## 14. セキュリティ要件

| 項目 | 対策 |
|------|------|
| Proxmoxトークン | バックエンドのみ保持 |
| ダッシュボード認証 | JWT HS256、有効期限付き |
| CORS | `CORS_ORIGIN` で制限（デフォルト値なし、必須設定）。複数オリジン指定時はカンマで分割して配列として `cors()` に渡す: `cors({ origin: process.env.CORS_ORIGIN.split(',').map(s => s.trim()) })` |
| WebSocket認証 | 接続時JWT検証、無効→即切断 |
| Helmet | Express に適用。**CSP は Nginx 側で一元管理するため、Helmet では無効化**する: `helmet({ contentSecurityPolicy: false })`。X-Frame-Options, X-Content-Type-Options 等その他のヘッダーは Helmet が設定する |
| Rate Limiting | `express-rate-limit`（メモリストア）を使用。ログイン: IPあたり5分間10回まで、ライセンスアクティベーション: IPあたり5分間5回まで。コンテナ再起動でカウンタはリセットされるが、個人用途のため許容する |
| RSA秘密鍵 | ライセンスサーバーのみ保持、`.gitignore`対象 |
| RSA公開鍵 | メインサーバーに埋め込み（公開情報のため問題なし） |
| Stripe Webhook | `stripe-signature` ヘッダーで署名検証 |
| Stripe Secret Key | ライセンスサーバーの環境変数のみ |
| 管理API | `ADMIN_API_KEY` ヘッダー認証 |
| ライセンスキー | RSA-SHA256署名により改ざん不可。キー生成は秘密鍵保持者のみ可能 |
| Raw Body (Webhook) | Stripe Webhook は Express の JSON パーサーをバイパスし、raw body で署名検証する |

### 14.1 ライセンスセキュリティの制限事項

オープンソースプロジェクトにおけるクライアントサイド保護の限界を認識する:

- **コード可視性**: Pro 機能のソースコードはリポジトリ上で公開される。技術的にはライセンスチェックをバイパスして自前ビルドすることが可能
- **対策方針**: 法的保護（ライセンス規約）と利便性（正規購入者はワンクリックでアクティベート可能）で対応する。技術的な難読化やDRMは採用しない
- **理由**: セルフホスト型ソフトウェアの性質上、過度な技術的保護はユーザー体験を損なう。正直なユーザーが簡単に使えることを優先する

---

## 15. エラー・ログ仕様

**バックエンドログ形式**: `[ISO8601] [LEVEL] [MODULE] message`
レベル: `INFO`, `WARN`, `ERROR`

**ログ出力先**: 標準出力（stdout/stderr）に出力する。Docker環境ではDockerのログドライバ（デフォルト: `json-file`）で管理し、`docker-compose.yml` で `logging` オプションによるローテーションを設定する（`max-size: 10m`, `max-file: 3`）。

**フロントエンドエラー対応:**

| 状況 | 表示 |
|------|------|
| WebSocket切断 | 「SIGNAL LOST」+ 再接続カウントダウン |
| JWT期限切れ（接続中） | サーバーが `sg3d:auth_expired` を emit → フロントエンドがトークンを削除 → `/login` にリダイレクト |
| JWT期限切れ（ページロード時） | `useAuth.ts` が有効期限を確認し、期限切れなら即座に `/login` にリダイレクト |
| 3Dエラー（Phase 2） | フォールバック: ブリッジビューに自動切替 + エラーメッセージ表示 |
| 予期しないレンダリングエラー | React Error Boundary でキャッチし、エラーメッセージと「RELOAD」ボタンを表示。`App.tsx` のルートレベルと `SpaceScene` のビューレベルの2階層で Error Boundary を配置する |
| ライセンスキー無効 | `LicenseActivation` にエラーメッセージ表示 |
| ライセンス未検出 | Free Tier として正常動作（エラーではない） |

**ライセンスサーバーログ:**

| イベント | レベル | メッセージ例 |
|---------|--------|-------------|
| キー生成成功 | INFO | `License generated: {id} for {email}` |
| メール送信成功 | INFO | `License email sent to {email}` |
| メール送信失敗 | ERROR | `Failed to send license email to {email}: {error}` |
| Webhook受信 | INFO | `Stripe webhook received: {event_type}` |
| Webhook署名エラー | WARN | `Stripe webhook signature verification failed` |
| 重複Webhook | INFO | `Duplicate webhook for payment_intent: {id}` |

---

## 16. 開発ロードマップ

### Phase 1: ブリッジビュー + 基盤 + ライセンス基盤

- [ ] プロジェクト初期化（Vite + React、Node.js + Express）
- [ ] `shared/types.ts` 作成（`HostMetrics`, `GuestMetrics`, `MetricsUpdate`, `ConnectionStatus`, `LicenseInfo`, `LicensePayload`）
- [ ] Docker Compose構成（`shared/` をビルドコンテキストに含める）
- [ ] ログインページ + JWT認証
- [ ] バックエンド: Proxmox APIクライアント + ポーリング（差分計算・エッジ検出含む）+ WebSocket配信
- [ ] デモモード（ダミーデータ生成）
- [ ] **RSA鍵ペア生成スクリプト作成**
- [ ] **バックエンド: ライセンス検証モジュール（`license/validator.ts`）**
- [ ] **バックエンド: ライセンスAPI（`GET /api/license/status`, `POST /api/license/activate`）**
- [ ] **フロントエンド: `licenseStore` + `useLicense` フック**
- [ ] **フロントエンド: `LicenseBadge`, `UpgradePrompt`, `LicenseActivation` コンポーネント**
- [ ] **フロントエンド: `ProFeatureGate` コンポーネント**
- [ ] ブリッジビュー全体レイアウト
- [ ] Fleet Overview（艦カード一覧）
- [ ] VMフィルタリング（Section 18）
- [ ] Tactical Map（SVGレーダー風2D表示）
- [ ] Detail Panel（選択艦詳細）
- [ ] Alert Panel + Log Window
- [ ] Overloadアラート（画面演出）
- [ ] ビュー切替トグル（Space側は🔒アイコン付きdisabled）
- [ ] i18n（JA/EN）— ライセンス関連キーを含む

### Phase 2: スペースバトルビュー（Pro機能）

- [ ] R3Fセットアップ + SpaceScene（`React.lazy` 動的インポート）
- [ ] 母艦 + シールド + ドローン編隊
- [ ] 敵スポーン + ビーム + 爆発
- [ ] 全メトリクス連動（CPU/MEM/NET→ビジュアル）
- [ ] HUD（VMラベル、ステータスバー）
- [ ] PostProcessing（Bloom, ChromaticAberration）
- [ ] `ProFeatureGate` によるビュー切替ゲート有効化
- [ ] **ライセンスサーバー構築**
- [ ] **Stripe連携（Checkout Session + Webhook）**
- [ ] **メール送信（ライセンスキー配信）**
- [ ] **管理API実装**
- [ ] **`docker-compose.license.yml` 作成**

### Phase 3: ブラッシュアップ + 拡張

- [ ] GLTF/GLBモデル対応
- [ ] 効果音（SE）
- [ ] パフォーマンス最適化
- [ ] 複数ノード（クラスター）対応（Section 19の設計を実装）
- [ ] ランディングページ（購入フロー入口）
- [ ] README.md作成

---

## 17. テスト方針

| 種別 | 対象 | ツール |
|------|------|--------|
| ユニット | バックエンド: APIクライアント、認証、**ライセンス検証** | Vitest |
| ユニット | フロントエンド: hooks、utils、**useLicense**, **ProFeatureGate** | Vitest + RTL |
| ユニット | **ライセンスサーバー: キー生成、Webhookハンドラ** | Vitest |
| 結合 | WebSocket通信、**ライセンス状態同期** | Vitest |
| 手動 | ビジュアル、アニメーション | ブラウザ目視 |
| 手動 | **Stripe購入フロー（テストモード）** | Stripe テストカード |

### 17.1 ライセンス検証テスト

```typescript
// テストケース
describe('License Validator', () => {
  it('should validate a correctly signed license key');
  it('should reject a tampered payload');
  it('should reject an invalid signature');
  it('should reject a malformed key format');
  it('should extract features from valid license');
  it('should handle empty/undefined license key gracefully');
});
```

### 17.2 Stripe Webhookテスト

```typescript
describe('Stripe Webhook Handler', () => {
  it('should generate license on checkout.session.completed');
  it('should reject invalid webhook signatures');
  it('should handle duplicate webhooks idempotently');
  it('should send email after license generation');
  it('should log email failures without crashing');
});
```

### 17.3 デモモード

`DEMO_MODE=true`: Proxmox不要のダミーデータ生成。

```typescript
// 固定構成
host: { name: "pve-demo", maxcpu: 8, maxmem: 32 * GB }

// VM一覧（固定3台）
guests: [
  { vmid: 100, name: "vm-web",   type: "qemu", maxcpu: 4, maxmem: 8  * GB, cpuCycleSec: 45 },
  { vmid: 101, name: "vm-db",    type: "qemu", maxcpu: 8, maxmem: 16 * GB, cpuCycleSec: 70 },
  { vmid: 102, name: "ct-proxy", type: "lxc",  maxcpu: 2, maxmem: 2  * GB, cpuCycleSec: 20 },
]

// 動的変動（t = 起動からの経過秒数）
hostCpu    = clamp(sin(t / 30 * 2π) * 0.45 + 0.5, 0, 1)   // 5%〜95%（Overloadアラート演出を確認可能）
hostMem    = 0.55 + sin(t / 120 * 2π) * 0.1               // 45%〜65%
hostNetIn  = abs(sin(t / 10 * 2π)) * 50 * MB              // 0〜50 MB/s
hostNetOut = abs(cos(t / 15 * 2π)) * 20 * MB              // 0〜20 MB/s

// 各VMのCPU: 自身の cpuCycleSec 周期のサイン波
vmCpu[i]  = clamp(sin(t / cpuCycleSec[i] * 2π) * 0.4 + 0.5, 0, 1)
vmMem[i]  = 0.4 + sin(t / (cpuCycleSec[i] * 2) * 2π) * 0.2
vmNetIn[i]  = abs(sin(t / cpuCycleSec[i] * 2π)) * 10 * MB
vmNetOut[i] = abs(cos(t / cpuCycleSec[i] * 2π)) * 5 * MB

// 60秒ごとに vm-web (vmid: 100) を stopped → running → stopped とトグル
// このステータス変化で Log Window にイベントが出力されることを確認できる
```

**デモモードでのライセンス動作**: `DEMO_MODE=true` + `LICENSE_KEY` 未設定の場合は Free Tier で動作。`LICENSE_KEY` を設定すれば Pro 機能もデモモードで確認可能。

---

## 18. VMフィルタリング機能

### 18.1 概要

VM/LXC 台数が増えた環境でもすばやく目的の艦を見つけられるよう、Fleet Overview と Tactical Map に連動したフィルタリング機能を提供する。フィルタはフロントエンドのみで完結し、バックエンドへのリクエストは発生しない。

### 18.2 フィルタUI

Fleet Overview 左パネル最下部に固定表示するフィルタバー（`FleetFilter.tsx`）:

```
┌──────────────────────────┐
│ 🔍 [艦を検索...        ] │  ← テキスト入力（VM名の部分一致）
│ [■ 停泊中を表示] [全解除] │  ← チェックボックス + リセットボタン
└──────────────────────────┘
```

- **テキストフィルタ**: VM名の部分一致（大文字小文字を区別しない）
- **停泊中を表示/非表示**: `stopped` ステータスのVMを表示するかどうかのトグル（デフォルト: 表示）
- **全解除ボタン**: テキストをクリア、「停泊中を表示」をONに戻す
- フィルタ状態は `localStorage` に保存（キー: `sg3d_filter`）

### 18.3 フィルタの適用範囲

| エリア | 動作 |
|--------|------|
| Fleet Overview | フィルタ条件に一致しないカードを非表示 |
| Tactical Map | フィルタ条件に一致しない艦アイコン・接続線を非表示 |
| Detail Panel | フィルタで非表示になった艦が選択中の場合、選択解除して「SELECT A SHIP」表示に戻る |
| Alert Panel | フィルタの影響を受けない（全VMのアラートを常に表示） |
| Log Window | フィルタの影響を受けない（全VMのログを常に表示） |

### 18.4 フィルタ状態のデータ構造

```typescript
// client/src/types/index.ts に定義（フロントエンド固有型のため shared/types.ts には含めない）
interface FilterState {
  searchText: string;
  showStopped: boolean;
}
```

`metricsStore` に `filterState: FilterState` として保持。`useMetrics.ts` の `filteredGuests` selector でフィルタ適用済みリストを算出する。

**localStorage との同期**: `metricsStore` の `filterState` 更新時に `localStorage`（キー: `sg3d_filter`）へ自動保存する。ストア初期化時に `localStorage` から復元し、存在しない場合はデフォルト値（`searchText: ''`, `showStopped: true`）を使用する。Zustand の `subscribe` で変更を監視し、デバウンス（300ms）後に `localStorage.setItem` を実行する:

```typescript
filteredGuests = guests.filter(g => {
  if (!filterState.showStopped && g.status === "stopped") return false;
  if (filterState.searchText && !g.name.toLowerCase().includes(filterState.searchText.toLowerCase())) return false;
  return true;
});
```

---

## 19. 複数ノード対応の設計余地

### 19.1 概要

Phase 1〜2 では単一Proxmoxノードを対象とするが、将来的なクラスター対応（Phase 3）に備えてデータ構造を拡張しやすい形で設計する。

### 19.2 Phase 1〜2 での設計方針

`MetricsUpdate` の型は単一ノード前提のフラット構造で実装するが、バックエンドの内部処理はノード名を引数に取る関数として設計する。これにより Phase 3 での複数ノード並行ポーリングへの移行コストを最小化する。

```typescript
// server/proxmox/poller.ts （Phase 1〜2 の内部設計）
async function pollNode(nodeName: string): Promise<{ host: HostMetrics; guests: GuestMetrics[] }>
```

### 19.3 Phase 3 での拡張方針

Phase 3 では `MetricsUpdate` の型を以下に変更し、フロントエンドを更新する（破壊的変更）:

```typescript
// Phase 3 で追加する型
interface NodeMetrics {
  nodeName: string;
  host: HostMetrics;
  guests: GuestMetrics[];
}

interface MetricsUpdate {  // Phase 3 での変更後
  timestamp: number;
  nodes: NodeMetrics[];
}
```

| 項目 | 内容 |
|------|------|
| 環境変数 | `PROXMOX_NODES=pve1,pve2,pve3`（カンマ区切り複数指定）。`PROXMOX_NODE`（単数）との両立をサポート。 |
| バックエンド | 各ノードを並行ポーリング（`Promise.allSettled`）。`MetricsUpdate.nodes` に全ノードのデータを格納。 |
| ブリッジビュー | Fleet Overview にノード別グループヘッダーを追加。Tactical Map にノードゾーンを区切り、ホストを複数表示。 |
| スペースバトルビュー | ノードごとに母艦を配置（複数艦隊編成）。 |

---

## 付録A: 全環境変数

### A.1 メイン監視システム（server + client）

| 変数 | 必須 | デフォルト | 説明 |
|------|------|-----------|------|
| `PROXMOX_HOST` | ✅※1 | — | Proxmox APIのURL（例: `https://192.168.1.100:8006`） |
| `PROXMOX_TOKEN_ID` | ✅※1 | — | APIトークンID（例: `monitoring@pam!server-guardian`） |
| `PROXMOX_TOKEN_SECRET` | ✅※1 | — | APIトークンシークレット |
| `PROXMOX_VERIFY_SSL` | ❌ | `false` | SSL証明書検証（自己署名証明書環境では `false`） |
| `PROXMOX_NODE` | ❌ | 最初のノード | 監視対象ノード名（例: `pve`）。未指定は `nodes[0]` を使用 |
| `PROXMOX_API_TIMEOUT_MS` | ❌ | `5000` | APIリクエストのタイムアウト(ms) |
| `PROXMOX_API_RETRY_COUNT` | ❌ | `3` | 失敗時のリトライ回数（指数バックオフ） |
| `POLL_INTERVAL_MS` | ❌ | `3000` | ポーリング間隔(ms) |
| `DASHBOARD_USERNAME` | ❌ | `admin` | ダッシュボードユーザー名 |
| `DASHBOARD_PASSWORD` | ✅ | — | ダッシュボードパスワード |
| `JWT_SECRET` | ✅ | — | JWT署名鍵(32文字以上) |
| `JWT_EXPIRES_IN` | ❌ | `24h` | トークン有効期限 |
| `FRONTEND_PORT` | ❌ | `3000` | フロントエンドの公開ポート |
| `CORS_ORIGIN` | ✅ | — | CORS許可オリジン（例: `http://192.168.1.100:3000`）。複数指定する場合はカンマ区切り（例: `http://192.168.1.100:3000,http://localhost:3000`）。**必ず設定すること** |
| `DEMO_MODE` | ❌ | `false` | デモモード（Proxmox不要のダミーデータ生成） |
| `LICENSE_KEY` | ❌ | — | Pro ライセンスキー。未設定の場合 Free Tier で動作 |

### A.2 フロントエンド（ビルド時環境変数）

| 変数 | 必須 | デフォルト | 説明 |
|------|------|-----------|------|
| `VITE_PURCHASE_URL` | ❌ | `#` | Pro ライセンス購入ページのURL。`UpgradePrompt` の購入ボタンリンク先 |

### A.3 ライセンスサーバー（license-server）

| 変数 | 必須 | デフォルト | 説明 |
|------|------|-----------|------|
| `LICENSE_SERVER_PORT` | ❌ | `4100` | ライセンスサーバーのポート |
| `STRIPE_SECRET_KEY` | ✅ | — | Stripe Secret Key（`sk_live_...` or `sk_test_...`） |
| `STRIPE_WEBHOOK_SECRET` | ✅ | — | Stripe Webhook Signing Secret（`whsec_...`） |
| `STRIPE_PRICE_ID` | ✅ | — | Stripe Price ID（`price_...`） |
| `CHECKOUT_SUCCESS_URL` | ✅ | — | 購入完了後のリダイレクトURL |
| `CHECKOUT_CANCEL_URL` | ✅ | — | 購入キャンセル時のリダイレクトURL |
| `SMTP_HOST` | ✅ | — | SMTPサーバーホスト |
| `SMTP_PORT` | ❌ | `587` | SMTPポート |
| `SMTP_SECURE` | ❌ | `false` | TLS使用（465の場合 `true`） |
| `SMTP_USER` | ✅ | — | SMTP認証ユーザー |
| `SMTP_PASS` | ✅ | — | SMTP認証パスワード |
| `SMTP_FROM` | ✅ | — | 送信元メールアドレス |
| `ADMIN_API_KEY` | ✅ | — | 管理API認証キー（32文字以上必須、起動時にバリデーション） |

> **※1**: `DEMO_MODE=true` の場合は不要。`DEMO_MODE=false`（デフォルト）の場合のみ必須。バックエンド起動時に `DEMO_MODE=false` かつこれらが未設定の場合、エラーメッセージを出力して `process.exit(1)` で終了する。

---

## 付録B: .gitignore 追加項目

ライセンスシステム導入に伴い、以下を `.gitignore` に追加する:

```gitignore
# License keys (CRITICAL - never commit)
license-server/keys/private.pem

# License database
license-server/data/

# Environment files
.env
.env.local
.env.production
```

### B.1 `.env.example` テンプレート

リポジトリルートに `.env.example` を配置し、必要な環境変数のテンプレートを提供する。セットアップ手順の明確化と設定漏れ防止のため、このファイルはリポジトリにコミットする:

```env
# ===== メイン監視システム =====

# Proxmox API接続（DEMO_MODE=true の場合は不要）
PROXMOX_HOST=https://192.168.1.100:8006
PROXMOX_TOKEN_ID=monitoring@pam!server-guardian
PROXMOX_TOKEN_SECRET=
PROXMOX_VERIFY_SSL=false
PROXMOX_NODE=pve

# ダッシュボード認証（必須）
DASHBOARD_USERNAME=admin
DASHBOARD_PASSWORD=
JWT_SECRET=
JWT_EXPIRES_IN=24h

# CORS（必須）
CORS_ORIGIN=http://192.168.1.100:3000

# ポート
FRONTEND_PORT=3000

# ポーリング
POLL_INTERVAL_MS=3000

# デモモード
DEMO_MODE=false

# ライセンス（任意）
LICENSE_KEY=
```

---

## 付録C: 購入フロー全体図

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          ユーザー購入フロー                               │
│                                                                         │
│  1. GitHub README / ランディングページで「Purchase Pro」をクリック         │
│     │                                                                   │
│  2. ライセンスサーバー POST /checkout/create-session                     │
│     │                                                                   │
│  3. Stripe Checkout ページにリダイレクト                                  │
│     │                                                                   │
│  4. カード情報入力 → 決済完了                                            │
│     │                                                                   │
│  5. Stripe → Webhook (checkout.session.completed)                       │
│     │                                                                   │
│  6. ライセンスサーバーがキー生成 + DB保存 + メール送信                    │
│     │                                                                   │
│  7. ユーザーがメールでライセンスキーを受信                                │
│     │                                                                   │
│  8. アクティベーション（以下のいずれか）:                                 │
│     ├─ A) .env に LICENSE_KEY=... を追記して docker compose restart      │
│     └─ B) Web UI → Settings → License → キー入力 → Activate            │
│                                                                         │
│  9. 3Dスペースバトルビューがアンロック 🎉                                 │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 付録D: ライセンスタイプの将来拡張

現在は `pro` のみだが、将来的に以下のような拡張が可能な設計とする:

```typescript
// 将来の拡張例
type LicenseType = 'pro' | 'enterprise';

// Enterprise では追加機能を含む
type LicenseFeature =
  | "space_battle_view"
  | "3d_models"
  | "post_processing"
  | "multi_node"          // Phase 3: 複数ノード対応
  | "custom_themes"       // カスタムテーマ
  | "api_access";         // 外部API公開
```

`LicensePayload.features` 配列で機能を個別に制御できるため、ライセンスタイプを増やしても `ProFeatureGate` の判定ロジックを変更する必要はない。
