#!/bin/sh
# Gets Kirja from GitHub into the folder kirja and starts the setup:
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/example/kirja/main/install.sh)"
# Started again later it brings the scripts up to date. .env and the data stay.
#   KIRJA_REPOSITORY  owner/name on GitHub
#   KIRJA_VERSION     a tag such as v1.0.0, or main
#   KIRJA_FOLDER      where to put it
# What comes after the command goes to setup.sh, for example: sh -c "$(curl ...)" kirja --defaults
set -eu

KIRJA_REPOSITORY=${KIRJA_REPOSITORY:-example/kirja}
version=${KIRJA_VERSION:-main}
folder=${KIRJA_FOLDER:-kirja}
export KIRJA_REPOSITORY

for tool in curl tar; do
  command -v $tool > /dev/null || { echo "$tool is missing" >&2; exit 1; }
done
if [ -d "$folder/.git" ]; then
  echo "$folder is a clone, use git pull there" >&2
  exit 1
fi

archive=$(mktemp)
trap 'rm -f "${archive:?}"' EXIT
curl -fsSL "https://github.com/$KIRJA_REPOSITORY/archive/$version.tar.gz" -o "$archive" || {
  echo "Could not download $KIRJA_REPOSITORY ($version) from GitHub" >&2
  exit 1
}
mkdir -p "$folder"
tar -xzf "$archive" -C "$folder" --strip-components 1

cd "$folder"
if [ -f .env ]; then
  echo "Updated the files in $PWD. Continue with ./kirja.sh update"
  exit 0
fi
./setup.sh "$@"
