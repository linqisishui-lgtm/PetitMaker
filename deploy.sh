#!/usr/bin/env bash
# 测试 → 构建 → 发布到网页目录。
#   ./deploy.sh          全部测试（慢，同步上游时用这个）
#   ./deploy.sh --quick  只跑和本地改动相关的测试
set -euo pipefail

main() {
  cd "$(dirname "$(readlink -f "$0")")"
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  set +u
  . "$NVM_DIR/nvm.sh"
  nvm use 24 >/dev/null
  set -u

  local web_root="${PETIT_WEB_ROOT:-$HOME/www/petitmaker}"

  case "${1:-}" in
    --quick) npx vitest run --project 'unit-*' --changed main --passWithNoTests ;;
    "")      node qingqing/test-gate.mjs ;;
    *)       echo "用法：./deploy.sh [--quick]" >&2; exit 2 ;;
  esac

  # 2G 内存的机器：压低构建内存；真不够时让系统先杀构建，不误伤别的服务。
  NODE_OPTIONS="--max-old-space-size=1024" RAYON_NUM_THREADS=1 TOKIO_WORKER_THREADS=1 \
    choom -n 1000 -- npm run build
  [ -f dist/index.html ] || { echo "构建产物不完整，不发布。" >&2; exit 1; }

  mkdir -p "$web_root"
  # 先传资源、最后换首页，发布过程中打开页面也不会缺文件。
  rsync -a --exclude index.html dist/ "$web_root/"
  rsync -a dist/index.html "$web_root/index.html"
  rsync -a --delete dist/ "$web_root/"
  echo "已发布到 $web_root"
}

main "$@"
