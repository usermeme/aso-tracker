import { vi } from 'vitest';

import { API_BASE_URL, TOKEN_URL } from '../appleAds/appleAdsApi.js';

export interface FakeAccount {
  id: number;
  name: string;
  orgId?: number;
  roles?: string[];
}

export interface FakeRequest {
  body: unknown;
  headers: Record<string, string>;
  path: string;
}

interface FakeAppleAdsOptions {
  accounts?: FakeAccount[];
  /** Answers each popularity query with rows, or with an HTTP status and body. */
  popularity?: (
    request: FakeRequest,
  ) => unknown[] | { body: unknown; status: number };
  tokenStatus?: number;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' },
    status,
  });

const toHeaders = (init: RequestInit | undefined): Record<string, string> =>
  Object.fromEntries(new Headers(init?.headers).entries());

const parseBody = (init: RequestInit | undefined): unknown =>
  typeof init?.body === 'string' && init.body.startsWith('{')
    ? (JSON.parse(init.body) as unknown)
    : init?.body;

/**
 * A fetch that plays Apple's OAuth token endpoint and the Apple Ads Platform API: the token request, `GET /v1/acls`
 * and the popularity query. Every API request is recorded with its headers and parsed body.
 */
export const fakeAppleAds = ({
  accounts = [{ id: 111, name: 'Main' }],
  popularity = () => [],
  tokenStatus = 200,
}: FakeAppleAdsOptions = {}) => {
  const requests: FakeRequest[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
    const url = input instanceof URL ? input.href : String(input);
    if (url === TOKEN_URL) {
      return Promise.resolve(
        tokenStatus === 200
          ? json({ access_token: 'token-1', expires_in: 3600 })
          : json({ error: 'invalid_client' }, tokenStatus),
      );
    }
    const request = {
      body: parseBody(init),
      headers: toHeaders(init),
      path: url.replace(API_BASE_URL, ''),
    };
    requests.push(request);
    if (request.path === 'acls') {
      return Promise.resolve(
        json({
          result: {
            acls: accounts.map(
              ({ id, name, orgId = 9, roles = ['API Account Read Only'] }) => ({
                adAccount: { id, name, orgId },
                roles,
              }),
            ),
          },
        }),
      );
    }
    const answer = popularity(request);
    return Promise.resolve(
      Array.isArray(answer)
        ? json({
            result: { rows: answer },
            pagination: { offset: 0, pageSize: 5000 },
          })
        : json(answer.body, answer.status),
    );
  });
  return { fetch, requests };
};
