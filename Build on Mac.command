#!/bin/bash
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo '请先安装 Node.js 24，再重新打开此文件。'
  exit 1
fi
if ! xcrun --find swiftc >/dev/null 2>&1; then
  echo '请先在终端运行 xcode-select --install 安装 Command Line Tools。'
  exit 1
fi
npm ci
npm run package
open "release/darwin-$(node -p 'process.arch')"
