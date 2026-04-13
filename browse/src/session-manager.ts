/**
 * Browser Sessions — Isolated Playwright Contexts
 *
 * Create named, isolated browser contexts with separate cookies/storage/history.
 * Enables parallel testing of different roles, A/B test verification, clean auth state.
 *
 * Architecture:
 *   - SessionManager: Create, list, switch, destroy sessions
 *   - Session = Playwright BrowserContext (isolated state)
 *   - Each session has independent cookies, localStorage, sessionStorage
 *   - Can run multiple parallel sessions in same browser instance
 *
 * Use Cases:
 *   - Test admin vs. user role in same app
 *   - A/B test with different user states
 *   - Parallel login flows (no cross-contamination)
 *   - Test logout/login cycles (separate from production session)
 */

import { Browser, BrowserContext, Page } from 'playwright';

export interface SessionConfig {
  name: string;
  userAgent?: string;
  locale?: string;
  timezone?: string;
  preserveState?: boolean; // Save/restore cookies + storage on create/destroy
}

export interface SessionInfo {
  name: string;
  isActive: boolean;
  pageCount: number;
  cookies: number;
  createdAt: number;
}

/**
 * Manages named browser sessions (isolated contexts)
 */
export class SessionManager {
  private browser: Browser;
  private sessions: Map<string, BrowserContext> = new Map();
  private activeSession: string | null = null;
  private sessionData: Map<string, SessionConfig> = new Map();

  constructor(browser: Browser) {
    this.browser = browser;
  }

  /**
   * Create a new named session
   */
  async createSession(config: SessionConfig): Promise<BrowserContext> {
    if (this.sessions.has(config.name)) {
      throw new Error(`Session "${config.name}" already exists`);
    }

    const context = await this.browser.newContext({
      userAgent: config.userAgent,
      locale: config.locale,
      timezoneId: config.timezone,
    });

    this.sessions.set(config.name, context);
    this.sessionData.set(config.name, config);
    this.activeSession = config.name;

    console.log(`[gstack] Created session: "${config.name}"`);
    return context;
  }

  /**
   * Get active session context
   */
  getActiveContext(): BrowserContext | null {
    if (!this.activeSession) return null;
    return this.sessions.get(this.activeSession) || null;
  }

  /**
   * Switch to a different session
   */
  switchSession(name: string): BrowserContext {
    if (!this.sessions.has(name)) {
      throw new Error(`Session "${name}" not found`);
    }
    this.activeSession = name;
    console.log(`[gstack] Switched to session: "${name}"`);
    return this.sessions.get(name)!;
  }

  /**
   * List all sessions
   */
  listSessions(): SessionInfo[] {
    const result: SessionInfo[] = [];
    for (const [name, context] of this.sessions.entries()) {
      result.push({
        name,
        isActive: name === this.activeSession,
        pageCount: context.pages().length,
        cookies: (context as any)._cookies?.length || 0,
        createdAt: Date.now(),
      });
    }
    return result;
  }

  /**
   * Get session info
   */
  getSessionInfo(name: string): SessionInfo | null {
    const context = this.sessions.get(name);
    if (!context) return null;

    return {
      name,
      isActive: name === this.activeSession,
      pageCount: context.pages().length,
      cookies: (context as any)._cookies?.length || 0,
      createdAt: Date.now(),
    };
  }

  /**
   * Close a session
   */
  async closeSession(name: string): Promise<void> {
    const context = this.sessions.get(name);
    if (!context) {
      throw new Error(`Session "${name}" not found`);
    }

    await context.close();
    this.sessions.delete(name);
    this.sessionData.delete(name);

    if (this.activeSession === name) {
      // Switch to another session or null
      this.activeSession = this.sessions.keys().next().value || null;
    }

    console.log(`[gstack] Closed session: "${name}"`);
  }

  /**
   * Close all sessions
   */
  async closeAll(): Promise<void> {
    const sessionNames = Array.from(this.sessions.keys());
    for (const name of sessionNames) {
      await this.closeSession(name);
    }
  }

  /**
   * Create a page in the active session
   */
  async newPage(): Promise<Page> {
    const context = this.getActiveContext();
    if (!context) {
      throw new Error('No active session');
    }
    return context.newPage();
  }

  /**
   * Save session state to JSON (cookies + storage)
   */
  async exportSessionState(name: string): Promise<any> {
    const context = this.sessions.get(name);
    if (!context) {
      throw new Error(`Session "${name}" not found`);
    }

    const page = await context.newPage();
    const localStorage = await page.evaluate(() => ({ ...window.localStorage }));
    const sessionStorage = await page.evaluate(() => ({ ...window.sessionStorage }));
    const cookies = await context.cookies();

    await page.close();

    return {
      name,
      cookies,
      localStorage,
      sessionStorage,
      exportedAt: new Date().toISOString(),
    };
  }

  /**
   * Restore session state from JSON
   */
  async importSessionState(name: string, state: any): Promise<void> {
    const context = this.sessions.get(name);
    if (!context) {
      throw new Error(`Session "${name}" not found`);
    }

    if (state.cookies && state.cookies.length > 0) {
      await context.addCookies(state.cookies);
    }

    const page = await context.newPage();

    // Restore localStorage
    if (state.localStorage) {
      await page.evaluate((data) => {
        for (const [key, value] of Object.entries(data)) {
          window.localStorage.setItem(key, value as string);
        }
      }, state.localStorage);
    }

    // Restore sessionStorage
    if (state.sessionStorage) {
      await page.evaluate((data) => {
        for (const [key, value] of Object.entries(data)) {
          window.sessionStorage.setItem(key, value as string);
        }
      }, state.sessionStorage);
    }

    await page.close();
  }
}
