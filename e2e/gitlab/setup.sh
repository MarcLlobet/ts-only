#!/bin/sh
set -eu
npm install --global "gitlab-ci-local@$(node e2e/lib/versions.ts gitlab-ci-local)"
