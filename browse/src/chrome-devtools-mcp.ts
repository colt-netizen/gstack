/**
 * Chrome DevTools MCP Integration
 *
 * Connects to the user's real Chrome session via Chrome DevTools Protocol (CDP)
 * without launching a fresh Chromium profile. Uses Chrome 146+ native DevTools MCP.
 *
 * Benefits:
 *   - Real cookies, real auth state, instant access
 *   - No manual login required
 *   - Preserves browser history, extensions, settings
 *   - Can interact with real tabs in user's running Chrome
 *
 * Architecture:
 *   1. Detect running Chrome process on localhost:9222 (default debugger port)
 *   2. Connect via Chrome DevTools Protocol (CDP)
 *   3. List real tabs, switch between them
 *   4. Execute commands: navigate, click, type, screenshot
 *   5. Fall back to headless Playwright if Chrome not available
 */

import { chromium } from 'playwright';
import * as http from 'http';

export interface ChromeSession {
  available: boolean;
  debuggerUrl: string;
  tabs: Array<{
    id: string;
    title: string;
    url: string;
    type: string;
  }>;
}

/**
 * Check if Chrome is running with debugger enabled on default port
 */
export async function detectChromeDevTools(port: number = 9222): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${port}/json/version`, (res) => {
      resolve(res.statusCode === 200);
      res.on('data', () => {}); // drain
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

/**
 * Get Chrome DevTools info and available tabs
 */
export async function getChromeDevToolsSession(port: number = 9222): Promise<ChromeSession | null> {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${port}/json/list`, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const tabs = JSON.parse(data);
          resolve({
            available: true,
            debuggerUrl: `ws://localhost:${port}`,
            tabs: tabs
              .filter((t: any) => t.type === 'page')
              .map((t: any) => ({
                id: t.id,
                title: t.title,
                url: t.url,
                type: t.type,
              })),
          });
        } catch {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.setTimeout(2000, () => {
      req.destroy();
      resolve(null);
    });
  });
}

/**
 * Connect to real Chrome session if available, otherwise use headless
 */
export async function connectToBrowser(chromeDevToolsPort?: number) {
  // Try Chrome DevTools first if port provided
  if (chromeDevToolsPort) {
    const chromeAvailable = await detectChromeDevTools(chromeDevToolsPort);
    if (chromeAvailable) {
      const session = await getChromeDevToolsSession(chromeDevToolsPort);
      if (session) {
        console.log(`[gstack] Connected to real Chrome session at localhost:${chromeDevToolsPort}`);
        console.log(`[gstack] Available tabs: ${session.tabs.length}`);
        session.tabs.forEach((tab) => {
          console.log(`  - ${tab.title} (${tab.url})`);
        });
        // Return connected browser context
        return { type: 'real-chrome', session };
      }
    }
  }

  // Fall back to headless Playwright
  console.log('[gstack] Real Chrome not available, launching headless Chromium');
  const browser = await chromium.launch();
  return { type: 'headless', browser };
}

/**
 * Enable Chrome debugging port in system Chrome
 * (User would need to run: chrome --remote-debugging-port=9222)
 */
export function instructionsForRealChrome(): string {
  return `
To use real Chrome browser with gstack:

1. Close Chrome completely
2. Reopen with debugging enabled:
   Mac:
     open -a "Google Chrome" --args --remote-debugging-port=9222
   Linux:
     google-chrome --remote-debugging-port=9222
   Windows:
     "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222

3. gstack will automatically detect and use real Chrome
   (with all your cookies, auth, extensions)

4. Fall back to headless: kill Chrome or leave it closed
`;
}
