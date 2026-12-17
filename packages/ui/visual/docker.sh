#!/bin/sh
# Run the visual suite in the pinned Playwright image, the same one CI uses.
# Usage: visual/docker.sh [test|update]   (default: test)
set -eu

cd "$(dirname "$0")/../../.."
mode="${1:-test}"
case "$mode" in
  test) script=test:visual ;;
  update) script=test:visual:update ;;
  *) echo "usage: $0 [test|update]" >&2; exit 2 ;;
esac

version=$(node -p "require('./packages/ui/node_modules/@playwright/test/package.json').version")
image="mcr.microsoft.com/playwright:v${version}-noble"
pnpm_version=$(node -p "require('./package.json').packageManager.split('@')[1]")

# Named volumes keep Linux node_modules out of the host's; only the workspaces solune-ui needs are installed.
docker run --rm --ipc=host \
  -e CI=1 -e TURBO_TELEMETRY_DISABLED=1 \
  -v "$PWD:/work" -w /work \
  -v reservo-visual-root-nm:/work/node_modules \
  -v reservo-visual-ui-nm:/work/packages/ui/node_modules \
  -v reservo-visual-eslint-nm:/work/packages/eslint-config/node_modules \
  -v reservo-visual-tsconfig-nm:/work/packages/tsconfig/node_modules \
  -v reservo-visual-pnpm-store:/root/.local/share/pnpm \
  "$image" sh -c "
    set -e
    npm install -g pnpm@${pnpm_version} >/dev/null
    pnpm install --frozen-lockfile --filter solune-ui...
    pnpm --filter solune-ui build-storybook
    pnpm --filter solune-ui ${script}
  "
