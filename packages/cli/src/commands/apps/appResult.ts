import type { ItunesApp } from '../../itunes/itunesApp.js';
import type { TableColumn } from '../../output/formatTable.js';

export interface AppResult extends ItunesApp {
  country: string;
}

export const toAppResult = (app: ItunesApp, country: string): AppResult => ({
  appId: app.appId,
  country,
  name: app.name,
  developer: app.developer,
  primaryGenreId: app.primaryGenreId,
  genreIds: app.genreIds,
  rating: app.rating,
  ratingCount: app.ratingCount,
  url: app.url,
});

export const appColumns: readonly TableColumn<AppResult>[] = [
  { header: 'App ID', value: (app) => app.appId },
  { header: 'Country', value: (app) => app.country },
  { header: 'Name', value: (app) => app.name },
  { header: 'Developer', value: (app) => app.developer },
  { header: 'Genre', value: (app) => app.primaryGenreId },
  { header: 'Rating', value: (app) => app.rating?.toFixed(1) ?? null },
  { header: 'Ratings', value: (app) => app.ratingCount },
];
