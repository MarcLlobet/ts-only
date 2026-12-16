#!/bin/sh
# One integration's end-to-end tests: installs what they need (e2e/<id>/setup.sh,
# if there is one) and runs them. The E2E workflow has a job for each.
#
#   sh e2e/run.sh lefthook
set -eu
if [ -f "e2e/$1/setup.sh" ]; then sh "e2e/$1/setup.sh"; fi
node --test --test-concurrency=1 --test-reporter=spec "e2e/$1/tool.test.ts"
