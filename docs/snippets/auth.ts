/** Stands in for your own server's session check. */
export async function getUser(request: Request): Promise<{ id: string } | null> {
  const token = request.headers.get('authorization')?.replace('Bearer ', '');
  return token ? { id: token } : null;
}
