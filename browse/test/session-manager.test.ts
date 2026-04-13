import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { SessionManager, SessionConfig, SessionInfo } from '../src/session-manager';

// Mock browser for testing
const mockBrowser = {
  newContext: async (opts?: any) => ({
    pages: () => [],
    close: async () => {},
    newPage: async () => ({
      evaluate: async (fn: any, data?: any) => (data ? data : {}),
      close: async () => {},
    }),
    cookies: async () => [],
    addCookies: async (cookies: any[]) => {},
  }),
};

describe('Session Manager', () => {
  let manager: SessionManager;

  beforeEach(() => {
    // @ts-ignore
    manager = new SessionManager(mockBrowser);
  });

  afterEach(async () => {
    await manager.closeAll();
  });

  it('should create a new session', async () => {
    const config: SessionConfig = { name: 'admin' };
    const context = await manager.createSession(config);

    expect(context).toBeTruthy();
    expect(manager.getActiveContext()).toBe(context);
  });

  it('should prevent duplicate session names', async () => {
    const config: SessionConfig = { name: 'admin' };
    await manager.createSession(config);

    try {
      await manager.createSession(config);
      expect(true).toBe(false); // Should have thrown
    } catch (err) {
      expect((err as Error).message).toContain('already exists');
    }
  });

  it('should list all sessions', async () => {
    await manager.createSession({ name: 'admin' });
    await manager.createSession({ name: 'user' });

    const sessions = manager.listSessions();
    expect(sessions.length).toBe(2);
    expect(sessions[0].name).toBe('admin');
    expect(sessions[1].name).toBe('user');
  });

  it('should switch between sessions', async () => {
    const admin = await manager.createSession({ name: 'admin' });
    const user = await manager.createSession({ name: 'user' });

    manager.switchSession('admin');
    expect(manager.getActiveContext()).toBe(admin);

    manager.switchSession('user');
    expect(manager.getActiveContext()).toBe(user);
  });

  it('should provide session info', async () => {
    await manager.createSession({ name: 'test' });

    const info = manager.getSessionInfo('test');
    expect(info).toBeTruthy();
    expect(info?.name).toBe('test');
    expect(info?.isActive).toBe(true);
  });

  it('should close a session', async () => {
    await manager.createSession({ name: 'admin' });
    await manager.createSession({ name: 'user' });

    await manager.closeSession('admin');

    const sessions = manager.listSessions();
    expect(sessions.find((s) => s.name === 'admin')).toBeUndefined();
    expect(sessions.find((s) => s.name === 'user')).toBeTruthy();
  });

  it('should support multiple isolated sessions', async () => {
    const admin = await manager.createSession({
      name: 'admin',
      userAgent: 'Admin Browser',
    });

    const user = await manager.createSession({
      name: 'user',
      userAgent: 'User Browser',
    });

    const guest = await manager.createSession({
      name: 'guest',
      userAgent: 'Guest Browser',
    });

    expect(manager.listSessions().length).toBe(3);
  });

  it('should export session state', async () => {
    await manager.createSession({ name: 'test' });
    const state = await manager.exportSessionState('test');

    expect(state).toBeTruthy();
    expect(state.name).toBe('test');
    expect(state.cookies).toBeInstanceOf(Array);
    expect(state.localStorage).toBeTruthy();
    expect(state.sessionStorage).toBeTruthy();
    expect(state.exportedAt).toBeTruthy();
  });

  it('should import session state', async () => {
    await manager.createSession({ name: 'test' });

    const state = {
      cookies: [],
      localStorage: { token: 'secret-token' },
      sessionStorage: { temp: 'data' },
    };

    try {
      await manager.importSessionState('test', state);
      expect(true).toBe(true);
    } catch (err) {
      expect(true).toBe(false);
    }
  });

  it('should enable A/B testing pattern', async () => {
    // Control group (A)
    const groupA = await manager.createSession({ name: 'control' });

    // Variant group (B)
    const groupB = await manager.createSession({ name: 'variant' });

    // List to verify both exist
    const sessions = manager.listSessions();
    expect(sessions.find((s) => s.name === 'control')).toBeTruthy();
    expect(sessions.find((s) => s.name === 'variant')).toBeTruthy();
  });

  it('should enable role testing pattern', async () => {
    const roles = ['admin', 'moderator', 'user', 'guest'];

    for (const role of roles) {
      await manager.createSession({ name: role });
    }

    const sessions = manager.listSessions();
    expect(sessions.length).toBe(4);

    for (const role of roles) {
      manager.switchSession(role);
      const context = manager.getActiveContext();
      expect(context).toBeTruthy();
    }
  });
});
