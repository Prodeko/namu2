import { getAppSession } from "@/auth/session";
import { InvalidSessionError } from "@/server/exceptions/exception";

/** Assert that the caller is signed in, and return their session. */
export const requireSession = async () => {
  const session = await getAppSession();
  if (!session) {
    throw new InvalidSessionError({
      message: "Sign in required",
      cause: "missing_session",
    });
  }
  return session;
};
