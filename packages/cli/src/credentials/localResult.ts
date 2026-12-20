/** The outcome of a local operation such as reading a file or parsing a key: expected failures are data. */
export type LocalResult<Value> =
  { status: 'error'; message: string } | { status: 'success'; value: Value };
