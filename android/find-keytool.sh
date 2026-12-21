#!/bin/sh
# #1670 (5): prints a keytool that runs, or nothing. keytool comes with the JDK but is often not on PATH (Homebrew's
# openjdk is keg-only), and macOS's /usr/bin/keytool is a stub that fails when no Java is registered. Tried in order:
# JAVA_HOME, PATH, beside the java on PATH (following its links), macOS's java_home.
try() { [ -n "$1" ] && [ -x "$1" ] && "$1" -help >/dev/null 2>&1 && { echo "$1"; exit 0; }; }
[ -n "$JAVA_HOME" ] && try "$JAVA_HOME/bin/keytool"
try "$(command -v keytool 2>/dev/null)"
JAVA_BIN=$(command -v java 2>/dev/null || true)
while [ -n "$JAVA_BIN" ]; do
  try "$(dirname "$JAVA_BIN")/keytool"
  NEXT=$(readlink "$JAVA_BIN" 2>/dev/null || true)
  [ -z "$NEXT" ] && break
  case "$NEXT" in /*) JAVA_BIN=$NEXT ;; *) JAVA_BIN="$(dirname "$JAVA_BIN")/$NEXT" ;; esac
done
[ -x /usr/libexec/java_home ] && try "$(/usr/libexec/java_home 2>/dev/null)/bin/keytool"
exit 0
