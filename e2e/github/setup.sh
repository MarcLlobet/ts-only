#!/bin/sh
set -eu
version=$(node e2e/lib/versions.ts nektos/act)
archive=$(mktemp)
curl -fsSL -o "$archive" "https://github.com/nektos/act/releases/download/$version/act_Linux_x86_64.tar.gz"
sudo tar -xzf "$archive" -C /usr/local/bin act
act --version
