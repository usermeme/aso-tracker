import { createInterface } from 'node:readline/promises';

/** Asks one question on stderr, keeping stdout for data, and returns the line typed on stdin. */
export const prompt = async (question: string): Promise<string> => {
  const readline = createInterface({
    input: process.stdin,
    output: process.stderr,
  });
  try {
    return await readline.question(question);
  } finally {
    readline.close();
  }
};
