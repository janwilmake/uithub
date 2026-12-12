import { describe, it } from "node:test";
import assert from "node:assert";
import { getSessionFromCookie, seal, type Env } from "./auth.ts";

const env = { SESSION_SECRET: "a".repeat(64) } as Env;
const otherEnv = { SESSION_SECRET: "b".repeat(64) } as Env;

const session = {
  user: { id: 1, login: "testuser", avatar_url: "https://example.com/a.png" },
  accessToken: "example-token",
  scopes: "repo",
};

const makeRequest = (cookie: string) =>
  new Request("https://example.com", { headers: { Cookie: cookie } });

const empty = { accessToken: null, user: null, scopes: "" };

describe("getSessionFromCookie", () => {
  it("reads a session made with the same secret", async () => {
    const value = await seal("session", session, 3600, env);
    const result = await getSessionFromCookie(
      makeRequest(`a=b=c; __Host-uithub_session=${value}; broken=%E0%A4%A`),
      env,
    );
    assert.deepStrictEqual(result, session);
  });

  it("keeps Unicode characters", async () => {
    const user = { ...session.user, login: "王小明" };
    const value = await seal("session", { ...session, user }, 3600, env);
    const result = await getSessionFromCookie(
      makeRequest(`__Host-uithub_session=${value}`),
      env,
    );
    assert.strictEqual(result.user.login, "王小明");
  });

  it("returns no session for an expired, changed or otherwise sealed value", async () => {
    const value = await seal("session", session, 3600, env);
    const changed = (value[20] === "A" ? "B" : "A") + value.slice(21);
    for (const bad of [
      await seal("session", session, -1, env),
      await seal("session", session, 3600, otherEnv),
      await seal("state", session, 3600, env),
      value.slice(0, 20) + changed,
      "abc",
    ]) {
      const result = await getSessionFromCookie(
        makeRequest(`__Host-uithub_session=${bad}`),
        env,
      );
      assert.deepStrictEqual(result, empty);
    }
  });

  it("returns no session without a cookie", async () => {
    const result = await getSessionFromCookie(
      new Request("https://example.com"),
      env,
    );
    assert.deepStrictEqual(result, empty);
  });

  it("stops when the secret is not set", async () => {
    await assert.rejects(seal("session", session, 3600, {} as Env));
  });
});
