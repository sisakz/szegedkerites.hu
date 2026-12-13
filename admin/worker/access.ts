export type Identity = { email: string; emailVerified: boolean };

export function allowed(list: string, user?: Identity | null) {
  if (
    !user ||
    user.emailVerified !== true ||
    !/^[^@\s]+@[^@\s]+$/.test(user.email)
  )
    return false;
  return list
    .toLowerCase()
    .split(",")
    .some((entry) => entry.trim() === user.email.toLowerCase());
}

export function googleAllowed(
  list: string,
  provider: string | undefined,
  profile: unknown,
) {
  if (provider !== "google" || !profile || typeof profile !== "object")
    return false;
  const data = profile as Record<string, unknown>;
  return (
    typeof data.email === "string" &&
    allowed(list, {
      email: data.email,
      emailVerified: data.email_verified === true,
    })
  );
}
