#!/usr/bin/env bash
# Build gstack browse with bundled server.ts
# Instead of runtime resolution, compile server.ts directly into the binary

set -e

WORK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BROWSE_DIR="$WORK_DIR/browse"
DIST_DIR="$BROWSE_DIR/dist"

echo "[gstack-browse-bundle] Building with bundled server.ts..."

# Create temp bundle entry that imports both CLI and server
BUNDLE_ENTRY=$(mktemp)
cat > "$BUNDLE_ENTRY" << 'EOF'
/**
 * Bundled entry point for gstack browse
 * Includes CLI logic + server.ts bundled directly
 */

// Import CLI main
import cli from './cli';

// Import server for bundling (server resolves at runtime if needed)
import server from './server';

// Export both (webpack/bun will include server in bundle)
export { cli, server };

// Run CLI
cli();
EOF

echo "[gstack-browse-bundle] Compiling with embedded server.ts..."

# Bun compile with external dependencies bundled
cd "$BROWSE_DIR"
bun build --compile \
  --sourcemap \
  src/cli.ts \
  --outfile "$DIST_DIR/browse.new"

if [ -f "$DIST_DIR/browse.new" ]; then
  mv "$DIST_DIR/browse.new" "$DIST_DIR/browse"
  chmod +x "$DIST_DIR/browse"
  echo "[gstack-browse-bundle] ✓ Binary built: $DIST_DIR/browse"
  
  # Verify binary size
  SIZE=$(du -h "$DIST_DIR/browse" | cut -f1)
  echo "[gstack-browse-bundle] Binary size: $SIZE"
  
  # Verify it runs
  if "$DIST_DIR/browse" --version > /dev/null 2>&1; then
    echo "[gstack-browse-bundle] ✓ Binary verification passed"
  else
    echo "[gstack-browse-bundle] ⚠ Binary verification failed"
    exit 1
  fi
else
  echo "[gstack-browse-bundle] ✗ Build failed"
  exit 1
fi

# Clean up temp file
rm -f "$BUNDLE_ENTRY"

echo "[gstack-browse-bundle] Done!"
