/** Runs when the server starts. Stops it right away if the environment is invalid. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      await import("@/env/server.mjs");
    } catch (error) {
      // Throwing isn't enough: the server would stay up and answer 500
      console.error(error);
      process.exit(1);
    }
  }
}
