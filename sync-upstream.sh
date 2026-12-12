#!/usr/bin/env bash
# 同步原作者更新：main 快进到 upstream → 合进 qingqing → 装依赖 → 测试 → 部署。
# 任何一步出错就停下；合并冲突不自动解决。
set -euo pipefail

die() { echo "停下了：$*" >&2; exit 1; }

main() {
  cd "$(dirname "$(readlink -f "$0")")"
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  set +u
  . "$NVM_DIR/nvm.sh"
  nvm use 24 >/dev/null
  set -u

  [ "$(git branch --show-current)" = qingqing ] || die "请先切到 qingqing 分支。"
  [ -z "$(git status --porcelain)" ] || die "有没提交的改动，先提交或撤掉再同步。"

  git fetch upstream
  git fetch origin
  git merge --ff-only origin/qingqing || die "本地和 fork 上的 qingqing 分叉了，先手动合一下。"

  # 不切分支，直接把本地 main 快进到原作者的 main（只允许快进）。
  git fetch . upstream/main:main || die "本地 main 上有自己的提交，main 只能用来同步。"
  git push origin main || echo "提醒：main 没推上 fork。如果提示 workflow 权限，运行 gh auth refresh -h github.com -s workflow 再同步一次。"

  git merge --no-edit main || die "合并有冲突。用 git status 看冲突文件；想放弃这次合并就运行 git merge --abort。"
  npm ci --no-audit --no-fund
  ./deploy.sh
  git push origin qingqing
  echo "同步完成。"
}

main "$@"
