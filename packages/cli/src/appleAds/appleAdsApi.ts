import { z } from 'zod';

import { CliError } from '../errors/cliError.js';
import { requestJson, type Sleep } from '../http/requestJson.js';
import {
  type SourceError,
  sourceError,
  type SourceResult,
} from '../http/sourceResult.js';

export const TOKEN_URL = 'https://appleid.apple.com/auth/oauth2/token';
export const API_BASE_URL = 'https://api.ads.apple.com/v1/';

const MAX_ATTEMPTS = 5;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_BAD_REQUEST = 400;

export interface HttpDeps {
  fetch: typeof globalThis.fetch;
  sleep: Sleep;
}

export interface AdAccount {
  adAccountId: number;
  name: string;
  orgId: number;
  roles: string[];
}

const tokenSchema = z.object({ access_token: z.string().min(1) });

const aclsSchema = z.object({
  result: z.object({
    acls: z.array(
      z.object({
        adAccount: z.object({
          id: z.number(),
          name: z.string(),
          orgId: z.number(),
        }),
        roles: z.array(z.string()).default([]),
      }),
    ),
  }),
});

const optionalMetric = z.number().nullish();

const popularityRowSchema = z.object({
  countryOrRegion: z.string(),
  genre: z.string(),
  month: z.string().nullish(),
  rankInGenre: optionalMetric,
  searchPopularity1to5: optionalMetric,
  searchPopularity1to100: optionalMetric,
  searchPopularityInGenre: optionalMetric,
  searchTerm: z.string(),
  week: z.string().nullish(),
});

export type PopularityRow = z.infer<typeof popularityRowSchema>;

const popularityPageSchema = z.object({
  result: z.object({ rows: z.array(popularityRowSchema).default([]) }),
});

/** The error bodies Apple sends, each read as its reason: the observed list, the documented object, OAuth's. */
const errorReasonSchemas = [
  z
    .object({
      error: z.object({
        errors: z.array(z.object({ message: z.string() })).min(1),
      }),
    })
    .transform(({ error }) =>
      error.errors.map(({ message }) => message).join('; '),
    ),
  z
    .object({
      error: z.object({
        code: z.string().optional(),
        message: z.string().nullish(),
      }),
    })
    .transform(({ error }) => error.message ?? error.code),
  z
    .object({ error: z.string(), error_description: z.string().optional() })
    .transform((oauth) => oauth.error_description ?? oauth.error),
];

const parseJson = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};

/** The reason Apple gave in an error body, if the body says one. */
const describeErrorBody = (body: string): string | undefined => {
  const value = parseJson(body);
  for (const schema of errorReasonSchemas) {
    const parsed = schema.safeParse(value);
    if (parsed.success) {
      return parsed.data;
    }
  }
  return undefined;
};

const withReason = (error: SourceError): SourceError => {
  const reason =
    error.response === undefined
      ? undefined
      : describeErrorBody(error.response.body);
  return reason === undefined
    ? error
    : { ...error, message: `${error.message}: ${reason}` };
};

const isAuthFailure = (error: SourceError): boolean =>
  error.response?.status === HTTP_UNAUTHORIZED ||
  error.response?.status === HTTP_FORBIDDEN;

/** Throws `auth_failed` for 401 and 403, which no retry or other item can fix. */
const throwOnAuthFailure = (error: SourceError): void => {
  if (isAuthFailure(error)) {
    throw new CliError(
      'auth_failed',
      `Apple Ads rejected the access token: ${error.message}`,
    );
  }
};

const parseOrFail = <Value>(
  schema: z.ZodType<Value>,
  value: unknown,
  what: string,
): SourceResult<Value> => {
  const parsed = schema.safeParse(value);
  return parsed.success
    ? { status: 'success', value: parsed.data }
    : sourceError('upstream_error', `unexpected Apple Ads response to ${what}`);
};

interface RequestAccessTokenProps extends HttpDeps {
  clientId: string;
  clientSecret: string;
}

/**
 * Exchanges the client secret for an access token, valid for an hour. Throws `auth_failed` when Apple rejects the
 * credentials (HTTP 400 or 401 with an OAuth error), or the source error when Apple can't be reached.
 */
export const requestAccessToken = async ({
  clientId,
  clientSecret,
  fetch,
  sleep,
}: RequestAccessTokenProps): Promise<string> => {
  const response = await requestJson({
    fetch,
    init: {
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'client_credentials',
        scope: 'searchadsorg',
      }).toString(),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      method: 'POST',
    },
    maxAttempts: MAX_ATTEMPTS,
    sleep,
    url: new URL(TOKEN_URL),
  });
  if (response.status === 'error') {
    const error = withReason(response.error);
    const rejected =
      error.response?.status === HTTP_BAD_REQUEST || isAuthFailure(error);
    throw new CliError(rejected ? 'auth_failed' : error.code, error.message);
  }
  const token = parseOrFail(tokenSchema, response.value, 'the token request');
  if (token.status === 'error') {
    throw new CliError(token.error.code, token.error.message);
  }
  return token.value.access_token;
};

interface CallProps {
  adAccountId?: number;
  body?: object;
  path: string;
}

export interface PopularityQuery {
  adAccountId: number;
  body: object;
}

export interface AppleAdsApi {
  /** The ad accounts the token can access. Throws the error as a `command` error. */
  listAdAccounts: () => Promise<AdAccount[]>;
  /** One page of the search term popularity query. Throws `auth_failed`; other failures are data. */
  queryPopularity: (
    query: PopularityQuery,
  ) => Promise<SourceResult<PopularityRow[]>>;
}

/** A client for the Apple Ads Platform API, authorized with one access token. */
export const createAppleAdsApi = ({
  accessToken,
  fetch,
  sleep,
}: HttpDeps & { accessToken: string }): AppleAdsApi => {
  const call = async ({
    adAccountId,
    body,
    path,
  }: CallProps): Promise<SourceResult<unknown>> => {
    const response = await requestJson({
      fetch,
      init: {
        ...(body !== undefined && { body: JSON.stringify(body) }),
        headers: {
          authorization: `Bearer ${accessToken}`,
          ...(body !== undefined && { 'content-type': 'application/json' }),
          ...(adAccountId !== undefined && {
            'x-ap-context': `adAccountId=${adAccountId}`,
          }),
        },
        method: body === undefined ? 'GET' : 'POST',
      },
      maxAttempts: MAX_ATTEMPTS,
      sleep,
      url: new URL(path, API_BASE_URL),
    });
    if (response.status === 'success') {
      return response;
    }
    const error = withReason(response.error);
    throwOnAuthFailure(error);
    return { status: 'error', error };
  };

  return {
    listAdAccounts: async () => {
      const response = await call({ path: 'acls' });
      const acls =
        response.status === 'error'
          ? response
          : parseOrFail(aclsSchema, response.value, 'GET /v1/acls');
      if (acls.status === 'error') {
        throw new CliError(acls.error.code, acls.error.message);
      }
      return acls.value.result.acls.map(({ adAccount, roles }) => ({
        adAccountId: adAccount.id,
        name: adAccount.name,
        orgId: adAccount.orgId,
        roles,
      }));
    },
    queryPopularity: async ({ adAccountId, body }) => {
      const response = await call({
        adAccountId,
        body,
        path: 'insights/apps/search-term-popularity/query',
      });
      if (response.status === 'error') {
        return response;
      }
      const page = parseOrFail(
        popularityPageSchema,
        response.value,
        'the popularity query',
      );
      return page.status === 'error'
        ? page
        : { status: 'success', value: page.value.result.rows };
    },
  };
};
