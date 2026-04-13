import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import {
  detectChromeDevTools,
  getChromeDevToolsSession,
  instructionsForRealChrome,
} from '../src/chrome-devtools-mcp';

describe('Chrome DevTools MCP Integration', () => {
  it('should detect if Chrome debugger is running', async () => {
    const available = await detectChromeDevTools(9999); // invalid port
    expect(available).toBe(false);
  });

  it('should return null for Chrome session if not available', async () => {
    const session = await getChromeDevToolsSession(9999);
    expect(session).toBeNull();
  });

  it('should provide setup instructions', () => {
    const instructions = instructionsForRealChrome();
    expect(instructions).toContain('remote-debugging-port');
    expect(instructions).toContain('Google Chrome');
  });

  it('should handle connection gracefully', async () => {
    // Test that detectChromeDevTools doesn't throw
    const result = await detectChromeDevTools();
    expect(typeof result).toBe('boolean');
  });
});
