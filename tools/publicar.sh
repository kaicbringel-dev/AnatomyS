#!/bin/sh
# Gera o site e envia para o ramo gh-pages, que o GitHub Pages coloca no ar.
set -e
npm run build
touch dist/.nojekyll
GIT_INDEX_FILE="$(mktemp -u)"; export GIT_INDEX_FILE
git --work-tree=dist add -A -f .
arvore=$(git write-tree)
rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
pai=''
if git fetch -q origin gh-pages 2>/dev/null; then pai="-p $(git rev-parse FETCH_HEAD)"; fi
versao=$(node -p "require('./package.json').version")
envio=$(git commit-tree "$arvore" $pai -m "Publica $versao")
git push origin "$envio:refs/heads/gh-pages"
