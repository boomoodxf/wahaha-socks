# Wahaha Socks Android

“袜哈哈”是一个面向 Android 的丝袜/裤袜商品记录应用，用于整理、查看和管理个人商品收藏。

## 平台

本项目只发布 Android App。项目中的 React/Vite 代码是 Android Capacitor WebView 的应用资源，不作为独立网页平台发布。

当前版本：**1.3.1**

## 开发与构建

```bash
npm install
npm run lint
npm run build
npm run android
```

生成 Android 工程后，在 Android Studio 中打开 `android/`，或在终端执行：

```bash
cd android
./gradlew assembleDebug --no-daemon
```

Debug APK 输出位置：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## 正式签名与发布

正式版本必须始终使用同一个 Android keystore。本地签名信息放在被 Git 忽略的
`android/keystore.properties` 中，签名文件应保存在项目目录之外并做好离线备份。

构建下一个补丁版本并自动增加 `versionName`、`versionCode`：

```bash
npm run release:android
```

也可以指定递增类型：

```bash
npm run release:android -- patch
npm run release:android -- minor
npm run release:android -- major
```

生成的正式 APK 会统一命名为：

```text
release-artifacts/wahaha-release-版本号.apk
```

GitHub Actions 的 `Release signed Android APK` 工作流采用相同的顺序递增规则，
自动构建签名 APK、创建版本提交和标签，并发布 GitHub Release。工作流需要配置：

```text
ANDROID_KEYSTORE_BASE64
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS
ANDROID_KEY_PASSWORD
```

## 后端

应用使用 Supabase 数据库和 Storage 保存商品数据及图片。运行前请配置 `.env` 中的 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`。

## 开源协议

本项目基于 MIT 协议开源，详见 `LICENSE` 文件。
