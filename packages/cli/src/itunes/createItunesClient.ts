import { createThrottle } from '../http/createThrottle.js';
import { requestJson, type Sleep } from '../http/requestJson.js';
import { sourceError, type SourceResult } from '../http/sourceResult.js';
import { type ItunesApp, itunesResponseSchema } from './itunesApp.js';

export type Device = 'ipad' | 'iphone';

export interface ItunesSearchProps {
  country: string;
  device: Device;
  limit: number;
  term: string;
}

export interface ItunesLookupProps {
  appIds: readonly number[];
  country: string;
}

export interface ItunesClient {
  lookup: (props: ItunesLookupProps) => Promise<SourceResult<ItunesApp[]>>;
  search: (props: ItunesSearchProps) => Promise<SourceResult<ItunesApp[]>>;
}

interface CreateItunesClientProps {
  fetch: typeof globalThis.fetch;
  now: () => number;
  sleep: Sleep;
}

const ITUNES_BASE_URL = 'https://itunes.apple.com';
export const ITUNES_REQUEST_INTERVAL_MS = 3000;
export const ITUNES_MAX_RESULTS = 200;

const deviceEntities: Record<Device, string> = {
  ipad: 'iPadSoftware',
  iphone: 'software',
};

/** Client for the public iTunes Search and Lookup APIs, throttled to about 20 requests a minute. */
export const createItunesClient = ({
  fetch,
  now,
  sleep,
}: CreateItunesClientProps): ItunesClient => {
  const waitForSlot = createThrottle({
    intervalMs: ITUNES_REQUEST_INTERVAL_MS,
    now,
    sleep,
  });

  const getApps = async (
    path: string,
    params: Record<string, string>,
  ): Promise<SourceResult<ItunesApp[]>> => {
    await waitForSlot();
    const url = new URL(path, ITUNES_BASE_URL);
    url.search = new URLSearchParams(params).toString();
    const response = await requestJson({ fetch, sleep, url });
    if (response.status === 'error') {
      return response;
    }
    const parsed = itunesResponseSchema.safeParse(response.value);
    return parsed.success
      ? { status: 'success', value: parsed.data }
      : sourceError(
          'upstream_error',
          `unexpected iTunes response from ${path}`,
        );
  };

  return {
    lookup: ({ appIds, country }) =>
      getApps('/lookup', {
        country,
        entity: 'software',
        id: appIds.join(','),
      }),
    search: ({ country, device, limit, term }) =>
      getApps('/search', {
        country,
        entity: deviceEntities[device],
        limit: String(limit),
        term,
      }),
  };
};
