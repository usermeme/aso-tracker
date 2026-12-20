import { runCommand } from '../../command/runCommand.js';
import { genres, searchGenres } from '../../genres/genres.js';
import {
  type PopularityGenre,
  popularityGenreOf,
} from '../../genres/popularityGenres.js';
import type { TableColumn } from '../../output/formatTable.js';
import type { RegisterCommand } from '../../program/createProgram.js';

interface GenreResult {
  genreId: number;
  name: string;
  slug: string;
  parentId: number | null;
  popularityGenre: PopularityGenre | null;
}

const genreColumns: readonly TableColumn<GenreResult>[] = [
  { header: 'ID', value: (genre) => genre.genreId },
  { header: 'Slug', value: (genre) => genre.slug },
  { header: 'Name', value: (genre) => genre.name },
  { header: 'Parent', value: (genre) => genre.parentId },
  { header: 'Popularity genre', value: (genre) => genre.popularityGenre },
];

export const registerGenresCommand: RegisterCommand = ({
  deps,
  getGlobalOptions,
  program,
  setExitCode,
}) => {
  program
    .command('genres')
    .description('list App Store genre ids and names (offline)')
    .option('--search <text>', 'only genres whose name contains the text')
    .action(async (options: { search?: string }) => {
      const matching =
        options.search === undefined ? genres : searchGenres(options.search);
      setExitCode(
        await runCommand({
          columns: genreColumns,
          command: 'genres',
          deps,
          globalOptions: getGlobalOptions(),
          source: 'bundled',
          work: () =>
            Promise.resolve({
              errors: [],
              results: matching.map((genre) => ({
                genreId: genre.genreId,
                name: genre.name,
                slug: genre.slug,
                parentId: genre.parentId,
                popularityGenre: popularityGenreOf(genre),
              })),
            }),
        }),
      );
    });
};
