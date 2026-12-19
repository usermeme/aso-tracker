import type { CommandOutcome } from '../../command/runCommand.js';
import {
  type Device,
  ITUNES_MAX_RESULTS,
  type ItunesClient,
} from '../../itunes/createItunesClient.js';
import type { ItunesApp } from '../../itunes/itunesApp.js';
import type { Io } from '../../output/renderOutput.js';

export interface TopApp {
  appId: number;
  name: string;
  position: number;
}

export interface RankResult {
  appId: number;
  term: string;
  country: string;
  device: Device;
  status: 'not_in_top_200' | 'ranked';
  position: number | null;
  checkedAt: string;
  top?: TopApp[];
}

interface RankTermsProps {
  appId: number;
  countries: readonly string[];
  device: Device;
  io: Io;
  itunes: ItunesClient;
  now: () => Date;
  terms: readonly string[];
  top?: number;
}

interface RankSearch {
  country: string;
  term: string;
}

const toTopApps = (apps: readonly ItunesApp[], count: number): TopApp[] =>
  apps.slice(0, count).map((app, index) => ({
    appId: app.appId,
    name: app.name,
    position: index + 1,
  }));

const toRankResult = (
  props: RankTermsProps,
  { country, term }: RankSearch,
  apps: readonly ItunesApp[],
): RankResult => {
  const index = apps.findIndex((app) => app.appId === props.appId);
  return {
    appId: props.appId,
    term,
    country,
    device: props.device,
    status: index === -1 ? 'not_in_top_200' : 'ranked',
    position: index === -1 ? null : index + 1,
    checkedAt: props.now().toISOString(),
    ...(props.top !== undefined && { top: toTopApps(apps, props.top) }),
  };
};

/** Finds the app's iTunes search position for every term × country, one throttled search each. */
export const rankTerms = async (
  props: RankTermsProps,
): Promise<CommandOutcome<RankResult>> => {
  const searches = props.countries.flatMap((country) =>
    props.terms.map((term) => ({ country, term })),
  );
  const outcome: CommandOutcome<RankResult> = { errors: [], results: [] };
  for (const [index, search] of searches.entries()) {
    props.io.stderr(
      `[${index + 1}/${searches.length}] "${search.term}" in ${search.country}\n`,
    );
    const response = await props.itunes.search({
      ...search,
      device: props.device,
      limit: ITUNES_MAX_RESULTS,
    });
    if (response.status === 'error') {
      outcome.errors.push({ scope: 'item', ...response.error, ...search });
    } else {
      outcome.results.push(toRankResult(props, search, response.value));
    }
  }
  return outcome;
};
