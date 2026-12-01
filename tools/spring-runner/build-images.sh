#!/usr/bin/env bash
# Builds the two offline Spring grading images (codemaster/spring-runner, codemaster/spring-runner-security).
# Same steps as build-images.ps1. Set MVN to choose the Maven binary.
set -euo pipefail

root="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$root/../.." && pwd)"
staging="$root/.build"
mvn_bin="${MVN:-mvn}"

build_one() {
  local harness="$1" image="$2"
  local stage="$staging/$harness"
  rm -rf "$stage"
  mkdir -p "$stage/lib" "$stage/src"

  echo "Resolving dependencies for $harness"
  "$mvn_bin" -B -q -f "$repo/tools/$harness/pom.xml" dependency:copy-dependencies \
    -DincludeScope=test -DoutputDirectory="$stage/lib"

  # Harness sources only, plus the driver.
  cp -R "$repo/tools/$harness/src/main/java/." "$stage/src/"
  cp -R "$root/driver/." "$stage/src/"
  cp "$root/Dockerfile" "$stage/"

  echo "Building $image"
  docker build -t "$image" "$stage"
}

build_one spring-grader codemaster/spring-runner:3.5
build_one spring-grader-security codemaster/spring-runner-security:3.5
echo "Built codemaster/spring-runner:3.5 and codemaster/spring-runner-security:3.5"
