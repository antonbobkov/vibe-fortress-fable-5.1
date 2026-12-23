#!/bin/bash
# wait.sh <run id>
until [ "$(gh run view $1 --json status -q .status 2>/dev/null)" = completed ]; do sleep 45; done
gh run view $1 --json conclusion -q .conclusion
