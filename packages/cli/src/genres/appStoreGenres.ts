export interface GenreSource {
  genreId: number;
  name: string;
  parentId: number | null;
}

const GAMES_GENRE_ID = 6014;

/** App Store genres as listed by Apple's genre service: top-level genres and the game subgenres. */
export const appStoreGenres: readonly GenreSource[] = [
  { genreId: 6000, name: 'Business', parentId: null },
  { genreId: 6001, name: 'Weather', parentId: null },
  { genreId: 6002, name: 'Utilities', parentId: null },
  { genreId: 6003, name: 'Travel', parentId: null },
  { genreId: 6004, name: 'Sports', parentId: null },
  { genreId: 6005, name: 'Social Networking', parentId: null },
  { genreId: 6006, name: 'Reference', parentId: null },
  { genreId: 6007, name: 'Productivity', parentId: null },
  { genreId: 6008, name: 'Photo & Video', parentId: null },
  { genreId: 6009, name: 'News', parentId: null },
  { genreId: 6010, name: 'Navigation', parentId: null },
  { genreId: 6011, name: 'Music', parentId: null },
  { genreId: 6012, name: 'Lifestyle', parentId: null },
  { genreId: 6013, name: 'Health & Fitness', parentId: null },
  { genreId: 6014, name: 'Games', parentId: null },
  { genreId: 6015, name: 'Finance', parentId: null },
  { genreId: 6016, name: 'Entertainment', parentId: null },
  { genreId: 6017, name: 'Education', parentId: null },
  { genreId: 6018, name: 'Books', parentId: null },
  { genreId: 6020, name: 'Medical', parentId: null },
  { genreId: 6021, name: 'Magazines & Newspapers', parentId: null },
  { genreId: 6022, name: 'Catalogs', parentId: null },
  { genreId: 6023, name: 'Food & Drink', parentId: null },
  { genreId: 6024, name: 'Shopping', parentId: null },
  { genreId: 6025, name: 'Stickers', parentId: null },
  { genreId: 6026, name: 'Developer Tools', parentId: null },
  { genreId: 6027, name: 'Graphics & Design', parentId: null },
  { genreId: 7001, name: 'Action', parentId: GAMES_GENRE_ID },
  { genreId: 7002, name: 'Adventure', parentId: GAMES_GENRE_ID },
  { genreId: 7003, name: 'Casual', parentId: GAMES_GENRE_ID },
  { genreId: 7004, name: 'Board', parentId: GAMES_GENRE_ID },
  { genreId: 7005, name: 'Card', parentId: GAMES_GENRE_ID },
  { genreId: 7006, name: 'Casino', parentId: GAMES_GENRE_ID },
  { genreId: 7007, name: 'Dice', parentId: GAMES_GENRE_ID },
  { genreId: 7008, name: 'Educational', parentId: GAMES_GENRE_ID },
  { genreId: 7009, name: 'Family', parentId: GAMES_GENRE_ID },
  { genreId: 7011, name: 'Music', parentId: GAMES_GENRE_ID },
  { genreId: 7012, name: 'Puzzle', parentId: GAMES_GENRE_ID },
  { genreId: 7013, name: 'Racing', parentId: GAMES_GENRE_ID },
  { genreId: 7014, name: 'Roleplaying', parentId: GAMES_GENRE_ID },
  { genreId: 7015, name: 'Simulation', parentId: GAMES_GENRE_ID },
  { genreId: 7016, name: 'Sports', parentId: GAMES_GENRE_ID },
  { genreId: 7017, name: 'Strategy', parentId: GAMES_GENRE_ID },
  { genreId: 7018, name: 'Trivia', parentId: GAMES_GENRE_ID },
  { genreId: 7019, name: 'Word', parentId: GAMES_GENRE_ID },
];
