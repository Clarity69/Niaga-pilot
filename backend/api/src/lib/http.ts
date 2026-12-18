// Error HTTP dengan pesan manusiawi (Bahasa Indonesia) yang aman ditampilkan ke pengguna.
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
