#!/usr/bin/env bash
# 把当前提交发布到网页：推到 fork → GitHub Actions 测试 + 打包 → 下载成品 → 发布。
# 这台 VPS 内存不够本地打包，所以测试和打包都在 GitHub 上跑。测试不过就不会发布。
set -euo pipefail

die() { echo "停下了：$*" >&2; exit 1; }

main() {
  cd "$(dirname "$(readlink -f "$0")")"
  export PATH="$HOME/.local/bin:$PATH"

  local web_root="${PETIT_WEB_ROOT:-$HOME/www/petitmaker}"
  local repo sha run="" tmp
  repo="$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')"

  [ "$(git branch --show-current)" = qingqing ] || die "请先切到 qingqing 分支。"
  [ -z "$(git status --porcelain)" ] || die "有没提交的改动，先提交再部署。"

  git push origin qingqing
  sha="$(git rev-parse HEAD)"

  echo "等 GitHub 开始处理 ${sha:0:8} …"
  for _ in $(seq 1 24); do
    # 流程文件不在默认分支上，不能用 -w 按文件名查，只能按提交和流程名筛。
    run="$(gh run list -R "$repo" -c "$sha" --json databaseId,workflowName \
      --jq 'map(select(.workflowName == "qingqing build"))[0].databaseId // empty' || true)"
    [ -n "$run" ] && break
    sleep 5
  done
  [ -n "$run" ] || die "GitHub 没有开始打包，去 https://github.com/$repo/actions 看一下。"

  echo "测试 + 打包中（十几分钟）：https://github.com/$repo/actions/runs/$run"
  gh run watch "$run" -R "$repo" --exit-status --interval 20 >/dev/null \
    || die "测试或打包没通过，没有发布。看原因：gh run view $run -R $repo --log-failed"

  tmp="$(mktemp -d)"
  trap "rm -rf '$tmp'" EXIT
  gh run download "$run" -R "$repo" -n dist -D "$tmp"
  [ -f "$tmp/index.html" ] && [ -d "$tmp/assets" ] || die "成品不完整，没有发布。"
  chmod -R u=rwX,go=rX "$tmp"

  mkdir -p "$web_root"
  # 先传资源、最后换首页，发布过程中打开页面也不会缺文件。
  rsync -a --exclude /index.html "$tmp/" "$web_root/"
  rsync -a "$tmp/index.html" "$web_root/index.html"
  rsync -a --delete "$tmp/" "$web_root/"
  echo "已发布 ${sha:0:8} 到 $web_root"
}

main "$@"
